// A small router that behaves like the Express router this project used
// before, so that every route file, middleware and controller keeps working
// exactly as it was written.
//
// Supported on purpose (this is everything the project uses):
//   Router()                      - make a router
//   router.use(fn)                - middleware for every request
//   router.use(path, fn|router)   - mount middleware or a nested router
//   router.get/post/put/patch/delete/all(path, ...fns)
//   next() / next(err)            - same meaning as in Express
//   4-argument middleware         - treated as an error handler
//   req.params from ":name"       - merged with the parent router's params
//
// Matching order is the order the routes were declared, exactly like Express,
// so declarations such as "/attachments/:id" before "/:id" keep their meaning.

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

// "/jobs/:jobId/suppliers/:supplierId" -> regex + ["jobId", "supplierId"]
const compilePath = (path, end) => {
  const keys = [];

  if (path === "*" || path === "/*" || path === "/(.*)") {
    keys.push("0");
    return { regex: /^\/?(.*)$/, keys };
  }

  let p = String(path || "/");
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);

  // A mount point of "/" is the whole application, so it matches every path
  // and takes nothing off the front of the URL (this is `router.use(fn)`).
  if (!end && p === "/") return { regex: /^/, keys };

  const source = p
    // escape regex characters, but leave "/", ":" and "*" to be handled below
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\/:([A-Za-z0-9_]+)/g, (_m, key) => {
      keys.push(key);
      return "/([^/]+)";
    })
    .replace(/\*/g, "(.*)");

  // A route must match the whole path; a mount point only the beginning.
  const regex = new RegExp(`^${source}${end ? "\\/?$" : "(?=\\/|$)"}`, "i");
  return { regex, keys };
};

const decodeParam = (value) => {
  if (typeof value !== "string" || value.indexOf("%") === -1) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const isRouter = (fn) => !!fn && typeof fn.handle === "function" && fn.__isRouter === true;

const flatten = (values) =>
  values
    .flat(Infinity)
    .filter((fn) => typeof fn === "function" || isRouter(fn));

export const Router = () => {
  const stack = [];

  const router = {
    __isRouter: true,
    stack,

    use(...args) {
      const path = typeof args[0] === "string" ? args.shift() : "/";
      for (const handler of flatten(args)) {
        stack.push({
          mount: true,
          method: null,
          ...compilePath(path, false),
          handler,
          isErrorHandler: !isRouter(handler) && handler.length === 4,
        });
      }
      return router;
    },

    route(path) {
      // Minimal chainable .route() support (not used by this project, kept
      // so the router stays a drop-in replacement).
      const chain = {};
      for (const method of [...METHODS, "all"]) {
        chain[method] = (...fns) => {
          router[method](path, ...fns);
          return chain;
        };
      }
      return chain;
    },

    handle(req, res, out) {
      let index = 0;
      const parentParams = req.params || {};
      const parentUrl = req.url;
      const parentBaseUrl = req.baseUrl || "";

      const restore = () => {
        req.url = parentUrl;
        req.baseUrl = parentBaseUrl;
        req.params = parentParams;
      };

      const next = (err) => {
        const layer = stack[index];
        index += 1;

        if (!layer) {
          restore();
          return out(err);
        }

        // Error handlers only run while an error is travelling; normal
        // middleware is skipped while an error is travelling. Same as Express.
        if (err && !layer.isErrorHandler) return next(err);
        if (!err && layer.isErrorHandler) return next();

        if (layer.method && layer.method !== req.method.toLowerCase()) return next(err);

        const pathOnly = (req.url || "/").split("?")[0] || "/";
        const match = layer.regex.exec(pathOnly);
        if (!match) return next(err);

        // Collect ":name" values for this layer.
        const params = { ...parentParams };
        layer.keys.forEach((key, i) => {
          const value = match[i + 1];
          if (value !== undefined) params[key] = decodeParam(value);
        });
        req.params = params;

        const runNext = (nextErr) => {
          restore();
          next(nextErr);
        };

        try {
          if (isRouter(layer.handler)) {
            // Nested router: hide the part of the path it was mounted on.
            const matched = match[0] === "/" ? "" : match[0];
            req.baseUrl = parentBaseUrl + matched;
            req.url = (parentUrl || "/").slice(matched.length) || "/";
            if (!req.url.startsWith("/")) req.url = `/${req.url}`;
            return layer.handler.handle(req, res, runNext);
          }

          if (layer.mount && !layer.method) {
            // Plain middleware mounted on a path prefix.
            const matched = match[0] === "/" ? "" : match[0];
            if (matched) {
              req.baseUrl = parentBaseUrl + matched;
              req.url = (parentUrl || "/").slice(matched.length) || "/";
              if (!req.url.startsWith("/")) req.url = `/${req.url}`;
            }
          }

          if (layer.isErrorHandler) return layer.handler(err, req, res, runNext);
          return layer.handler(req, res, runNext);
        } catch (thrown) {
          restore();
          return next(thrown);
        }
      };

      next();
    },
  };

  for (const method of METHODS) {
    router[method] = (path, ...fns) => {
      for (const handler of flatten(fns)) {
        stack.push({
          mount: false,
          method,
          ...compilePath(path, true),
          handler,
          isErrorHandler: false,
        });
      }
      return router;
    };
  }

  router.all = (path, ...fns) => {
    for (const handler of flatten(fns)) {
      stack.push({
        mount: false,
        method: null,
        ...compilePath(path, true),
        handler,
        isErrorHandler: false,
      });
    }
    return router;
  };

  return router;
};

export default Router;
