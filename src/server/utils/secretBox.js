import crypto from "crypto";
import { env } from "../config/env.js";

// AES-256-GCM for secrets kept in the database (e.g. the email password).
// The key comes from JWT_SECRET, so if JWT_SECRET changes the secret has to
// be entered again.
const keyFor = (purpose) => crypto.createHash("sha256").update(`${purpose}:${env.jwtSecret}`).digest();

export const sealSecret = (plain, purpose) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyFor(purpose), iv);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
};

export const openSecret = (sealed, purpose) => {
  if (!sealed) return null;
  try {
    const [version, iv, tag, data] = String(sealed).split(":");
    if (version !== "v1") return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", keyFor(purpose), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
};
