import { ApiError } from "../utils/apiError.js";

export const notFoundHandler = (req, res) => {
  res.status(404).json({ message: "Route not found" });
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ message: err.message });
  }

  if (err?.name === "MulterError") {
    const message = err.code === "LIMIT_FILE_SIZE" ? "The file is too large" : err.message || "File upload failed";
    return res.status(400).json({ message });
  }

  const status = Number(err?.statusCode || err?.status);
  if (status >= 400 && status < 500) {
    const message = err.type === "entity.parse.failed" ? "The request body is not valid JSON" : err.message;
    return res.status(status).json({ message: message || "Invalid request" });
  }

  console.error(err);
  return res.status(500).json({ message: "Something went wrong on the server. Please try again." });
};
