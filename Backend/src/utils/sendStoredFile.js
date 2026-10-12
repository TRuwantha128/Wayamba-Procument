import path from "path";

const INLINE_TYPES = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
};

export const sendStoredFile = (res, filePath, originalName, forceDownload = false) => {
  const inlineType = INLINE_TYPES[path.extname(String(filePath)).toLowerCase()];
  const inline = !forceDownload && !!inlineType;
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", inline ? inlineType : "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(originalName || "file")}"`,
  );
  res.sendFile(path.resolve(filePath));
};
