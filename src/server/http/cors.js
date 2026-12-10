// Same behaviour as the cors() middleware the Express server used with its
// default options: allow every origin, answer preflight requests, and echo
// back whatever headers the browser asked to send.

const ALLOWED_METHODS = "GET,HEAD,PUT,PATCH,POST,DELETE";

export const cors = () => (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", ALLOWED_METHODS);
    const requested = req.headers["access-control-request-headers"];
    if (requested) {
      res.setHeader("Access-Control-Allow-Headers", requested);
      res.setHeader("Vary", "Access-Control-Request-Headers");
    }
    res.setHeader("Content-Length", "0");
    return res.status(204).end();
  }

  return next();
};

export default cors;
