// The single place where a Next.js request becomes the req/res pair the API
// code expects, and where the reply becomes a Next.js Response.

import app from "../app.js";
import { bootstrap } from "../bootstrap.js";
import { createRequest } from "./req.js";
import { createResponse } from "./res.js";

export const handleApiRequest = async (webRequest) => {
  // The database must be prepared before any route runs. After the first
  // request this resolves immediately.
  try {
    await bootstrap();
  } catch (error) {
    return Response.json(
      { message: `Database not ready: ${error?.message || "unknown error"}` },
      { status: 503 },
    );
  }

  const req = createRequest(webRequest);
  const res = createResponse();

  app.handle(req, res, (err) => {
    if (res.headersSent) return;
    if (err) {
      console.error("Unhandled API error:", err);
      return res.status(500).json({ message: `Server error: ${err?.message || "unknown"}` });
    }
    return res.status(404).json({ message: "Route not found" });
  });

  return res.toResponse();
};

export default handleApiRequest;
