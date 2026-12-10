const buckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [id, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(id);
  }
}, 60 * 1000).unref();

const clientIp = (req) => req.ip || req.socket?.remoteAddress || "unknown";
export const emailKey = (req) => String(req.body?.email || "").trim().toLowerCase();

export const rateLimit = ({ name, windowMs, max, message, key = () => "", byIp = true, countWhen = () => true }) =>
  (req, res, next) => {
    const id = [name, byIp ? clientIp(req) : "", key(req)].join("|");
    const now = Date.now();
    let bucket = buckets.get(id);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(id, bucket);
    }
    if (bucket.count >= max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ message, retryAfter });
    }
    res.on("finish", () => {
      if (countWhen(res.statusCode)) bucket.count += 1;
    });
    return next();
  };

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const failedSignIn = (status) => status === 401;
const signInMessage = "Too many failed sign-in attempts. Please wait 15 minutes and try again.";

export const loginLimits = [
  rateLimit({ name: "login-ip-email", windowMs: FIFTEEN_MINUTES, max: 5, key: emailKey, countWhen: failedSignIn, message: signInMessage }),
  rateLimit({ name: "login-email", windowMs: FIFTEEN_MINUTES, max: 20, key: emailKey, byIp: false, countWhen: failedSignIn, message: signInMessage }),
];

export const adminLoginLimits = [
  rateLimit({ name: "admin-login-ip-email", windowMs: FIFTEEN_MINUTES, max: 5, key: emailKey, countWhen: failedSignIn, message: signInMessage }),
  rateLimit({ name: "admin-login-email", windowMs: FIFTEEN_MINUTES, max: 20, key: emailKey, byIp: false, countWhen: failedSignIn, message: signInMessage }),
];

export const forgotPasswordLimit = rateLimit({
  name: "forgot-password",
  windowMs: ONE_HOUR,
  max: 5,
  message: "Too many password reset requests. Please try again later.",
});

export const registerLimit = rateLimit({
  name: "register",
  windowMs: ONE_HOUR,
  max: 10,
  message: "Too many registrations from this network. Please try again later.",
});
