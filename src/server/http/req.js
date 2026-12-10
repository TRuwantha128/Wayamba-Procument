// Builds the `req` object the API code expects.
//
// It is a real Node readable stream carrying the request body, so libraries
// that read the body as a stream (multer / busboy for file uploads) work
// exactly as they did on the Express server. The extra properties
// (params, query, body, ip, get(), protocol, ...) match what the
// controllers and middleware in this project read.

import { Readable } from "node:stream";

const parseQuery = (searchParams) => {
  const query = {};
  for (const [key, value] of searchParams.entries()) {
    if (key in query) {
      if (Array.isArray(query[key])) query[key].push(value);
      else query[key] = [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
};

const headersToObject = (headers) => {
  const out = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
};

// x-forwarded-for can be a list; the left-most entry is the original client.
const clientIp = (headers) => {
  const forwarded = headers["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim();
  return headers["x-real-ip"] || "127.0.0.1";
};

export const createRequest = (webRequest) => {
  const url = new URL(webRequest.url);
  const headers = headersToObject(webRequest.headers);

  const hasBody = !!webRequest.body && webRequest.method !== "GET" && webRequest.method !== "HEAD";

  // Upload handling (multer / busboy) only parses a request that announces a
  // body through Content-Length or Transfer-Encoding. A streamed request of
  // unknown length carries neither, so say so explicitly — otherwise file
  // uploads would be skipped silently.
  if (hasBody && !headers["content-length"] && !headers["transfer-encoding"]) {
    headers["transfer-encoding"] = "chunked";
  }

  const req = hasBody ? Readable.fromWeb(webRequest.body) : Readable.from([]);

  const fullPath = `${url.pathname}${url.search}`;
  const ip = clientIp(headers);

  req.method = webRequest.method.toUpperCase();
  req.url = fullPath;
  req.originalUrl = fullPath;
  req.baseUrl = "";
  req.path = url.pathname;
  req.headers = headers;
  req.rawHeaders = Object.entries(headers).flat();
  req.query = parseQuery(url.searchParams);
  req.params = {};
  req.httpVersion = "1.1";

  req.protocol = (headers["x-forwarded-proto"] || url.protocol.replace(":", "") || "http")
    .split(",")[0]
    .trim();
  req.secure = req.protocol === "https";
  req.hostname = (headers["x-forwarded-host"] || headers.host || url.host).split(",")[0].trim();
  req.ip = ip;
  req.ips = headers["x-forwarded-for"]
    ? String(headers["x-forwarded-for"]).split(",").map((s) => s.trim())
    : [];

  // Some libraries look at req.socket / req.connection.
  req.socket = { remoteAddress: ip, encrypted: req.secure };
  req.connection = req.socket;

  req.get = (name) => {
    const key = String(name).toLowerCase();
    if (key === "referer" || key === "referrer") {
      return headers.referer || headers.referrer;
    }
    return headers[key];
  };
  req.header = req.get;

  return req;
};

// Replaces express.json(): fills req.body for JSON requests and leaves the
// stream untouched for everything else (so file uploads still stream).
export const jsonBody = () => async (req, res, next) => {
  if (req.body !== undefined) return next();

  const type = String(req.headers["content-type"] || "");
  const isJson = /^application\/(.+\+)?json\b/i.test(type);

  if (!isJson) {
    // Express leaves req.body as {} when there is nothing to parse.
    if (!/multipart\/form-data/i.test(type)) req.body = {};
    return next();
  }

  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8");
    req.body = raw.length ? JSON.parse(raw) : {};
    return next();
  } catch {
    const err = new Error("The request body is not valid JSON");
    err.status = 400;
    err.type = "entity.parse.failed";
    return next(err);
  }
};

// Replaces the urlencoded form parser for the few places a browser posts a
// plain HTML form. Runs only when the content type says so.
export const urlencodedBody = () => async (req, res, next) => {
  if (req.body !== undefined) return next();
  const type = String(req.headers["content-type"] || "");
  if (!/^application\/x-www-form-urlencoded\b/i.test(type)) return next();

  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    req.body = parseQuery(new URLSearchParams(Buffer.concat(chunks).toString("utf8")));
    return next();
  } catch {
    req.body = {};
    return next();
  }
};
