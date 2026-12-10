import dotenv from "dotenv";

dotenv.config({ override: true });

const normalizeDatabaseUrl = (rawValue) => {
  const value = rawValue?.trim();
  if (!value) return null;

  if (value.startsWith("jdbc:postgresql://")) {
    return value.replace("jdbc:", "");
  }

  return value;
};

const buildDatabaseUrlFromParts = () => {
  const host = process.env.PGHOST || "localhost";
  const port = process.env.PGPORT || "5432";
  const user = process.env.PGUSER || "postgres";
  const password = process.env.PGPASSWORD || process.env.PASSWORD || "";
  const database = process.env.PGDATABASE || "procurement";

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
};

const requireJwtSecret = () => {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (secret.length < 32) {
    throw new Error(
      "JWT_SECRET is missing or too short. Set JWT_SECRET in Backend/.env to a random value of at least 32 characters.",
    );
  }
  return secret;
};

const readStorage = () => {
  const driver = (process.env.STORAGE_DRIVER || "local").trim().toLowerCase();
  if (!["local", "s3"].includes(driver)) {
    throw new Error(`STORAGE_DRIVER must be "local" or "s3" (got "${driver}").`);
  }
  const s3 = {
    endpoint: (process.env.S3_ENDPOINT || "").trim() || null,
    region: (process.env.S3_REGION || "").trim() || "auto",
    bucket: (process.env.S3_BUCKET || "").trim(),
    accessKeyId: (process.env.S3_ACCESS_KEY_ID || "").trim(),
    secretAccessKey: (process.env.S3_SECRET_ACCESS_KEY || "").trim(),
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || "true").trim().toLowerCase() !== "false",
  };
  if (driver === "s3" && (!s3.bucket || !s3.accessKeyId || !s3.secretAccessKey)) {
    throw new Error("STORAGE_DRIVER=s3 needs S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY in Backend/.env.");
  }
  return { driver, uploadDir: (process.env.UPLOAD_DIR || "").trim() || null, s3 };
};

export const env = {
  port: Number(process.env.PORT || 3000),
  databaseUrl:
    normalizeDatabaseUrl(process.env.DATABASE_URL) ||
    buildDatabaseUrlFromParts(),
  jwtSecret: requireJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  storage: readStorage(),
};
