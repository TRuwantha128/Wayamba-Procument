// Builds the `res` object the API code expects.
//
// It is a real Node writable stream, so code that pipes into it keeps
// working untouched:
//     doc.pipe(res)            (PDF reports)
//     fileStream.pipe(res)     (stored documents)
//     out.Body.pipe(res)       (documents read back from S3)
// and it carries the Express helpers the project uses:
//     status() json() send() type() setHeader() sendFile() end()
//     headersSent  statusCode  on("finish") / on("close")

import fs from "node:fs";
import { Writable } from "node:stream";

const STATUS_TEXT = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  413: "Payload Too Large",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

export class ApiResponse extends Writable {
  constructor() {
    super();
    this.statusCode = 200;
    this.statusMessage = "OK";
    this.headersSent = false;
    this.finished = false;
    this._headers = new Map();
    this._chunks = [];
    this._done = new Promise((resolve) => {
      this._resolveDone = resolve;
    });

    // `finish` fires when end() has been called, `close` after the stream is
    // fully done. Both are listened for in the project's code.
    this.once("finish", () => {
      this.finished = true;
      this.emit("close");
      this._resolveDone();
    });
  }

  // ── writable stream plumbing ──────────────────────────────────────────────
  _write(chunk, _encoding, callback) {
    this.headersSent = true;
    this._chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    callback();
  }

  // Once end() has been called the reply is committed, which is what
  // errorHandler checks through res.headersSent.
  end(...args) {
    this.headersSent = true;
    return super.end(...args);
  }

  // ── header helpers ────────────────────────────────────────────────────────
  setHeader(name, value) {
    this._headers.set(String(name).toLowerCase(), value);
    return this;
  }

  getHeader(name) {
    return this._headers.get(String(name).toLowerCase());
  }

  getHeaders() {
    return Object.fromEntries(this._headers);
  }

  removeHeader(name) {
    this._headers.delete(String(name).toLowerCase());
    return this;
  }

  hasHeader(name) {
    return this._headers.has(String(name).toLowerCase());
  }

  writeHead(code, reasonOrHeaders, maybeHeaders) {
    this.statusCode = code;
    const headers = typeof reasonOrHeaders === "object" ? reasonOrHeaders : maybeHeaders;
    if (typeof reasonOrHeaders === "string") this.statusMessage = reasonOrHeaders;
    if (headers) {
      for (const [name, value] of Object.entries(headers)) this.setHeader(name, value);
    }
    this.headersSent = true;
    return this;
  }

  flushHeaders() {
    this.headersSent = true;
    return this;
  }

  // ── Express-style helpers ─────────────────────────────────────────────────
  status(code) {
    this.statusCode = code;
    this.statusMessage = STATUS_TEXT[code] || "";
    return this;
  }

  sendStatus(code) {
    this.status(code);
    return this.send(STATUS_TEXT[code] || String(code));
  }

  type(value) {
    const known = {
      json: "application/json; charset=utf-8",
      html: "text/html; charset=utf-8",
      text: "text/plain; charset=utf-8",
      xml: "application/xml",
      pdf: "application/pdf",
    };
    this.setHeader("Content-Type", known[value] || value);
    return this;
  }

  set(name, value) {
    if (typeof name === "object") {
      for (const [key, val] of Object.entries(name)) this.setHeader(key, val);
      return this;
    }
    return this.setHeader(name, value);
  }

  json(payload) {
    if (!this.hasHeader("Content-Type")) {
      this.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    return this.end(JSON.stringify(payload === undefined ? null : payload));
  }

  send(payload) {
    if (payload === undefined || payload === null) return this.end();

    if (Buffer.isBuffer(payload)) {
      if (!this.hasHeader("Content-Type")) this.setHeader("Content-Type", "application/octet-stream");
      return this.end(payload);
    }

    if (typeof payload === "string") {
      if (!this.hasHeader("Content-Type")) {
        const looksLikeHtml = /^\s*<(!doctype|html|svg)/i.test(payload);
        this.setHeader("Content-Type", looksLikeHtml ? "text/html; charset=utf-8" : "text/plain; charset=utf-8");
      }
      return this.end(payload);
    }

    if (payload instanceof Uint8Array) {
      if (!this.hasHeader("Content-Type")) this.setHeader("Content-Type", "application/octet-stream");
      return this.end(Buffer.from(payload));
    }

    return this.json(payload);
  }

  // Streams a file from disk, the same job Express's res.sendFile did.
  sendFile(filePath, options, callback) {
    const done = typeof options === "function" ? options : callback;
    try {
      const stat = fs.statSync(filePath);
      if (!this.hasHeader("Content-Length")) this.setHeader("Content-Length", String(stat.size));
    } catch (err) {
      const notFound = new Error("File not found on server");
      notFound.statusCode = 404;
      if (done) return done(notFound);
      this.status(404);
      return this.json({ message: "File not found on server" });
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!this.finished) this.end();
    });
    stream.pipe(this);
    if (done) this.once("finish", () => done());
    return this;
  }

  download(filePath, name) {
    this.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(name || "file")}"`);
    return this.sendFile(filePath);
  }

  redirect(statusOrUrl, maybeUrl) {
    const code = typeof statusOrUrl === "number" ? statusOrUrl : 302;
    const location = typeof statusOrUrl === "number" ? maybeUrl : statusOrUrl;
    this.status(code).setHeader("Location", location);
    return this.end();
  }

  // ── turn everything written into a web Response ───────────────────────────
  async toResponse() {
    await this._done;

    const headers = new Headers();
    for (const [name, value] of this._headers) {
      if (Array.isArray(value)) value.forEach((v) => headers.append(name, String(v)));
      else if (value !== undefined && value !== null) headers.set(name, String(value));
    }

    const body = Buffer.concat(this._chunks);
    const noBody = this.statusCode === 204 || this.statusCode === 304 || body.length === 0;

    // Content-Length is recalculated here: PDF and Excel files are built in
    // memory, so the real byte length is only known once they are finished.
    if (!noBody) headers.set("Content-Length", String(body.length));
    else headers.delete("Content-Length");

    return new Response(noBody ? null : body, {
      status: this.statusCode,
      statusText: this.statusMessage || undefined,
      headers,
    });
  }
}

export const createResponse = () => new ApiResponse();
