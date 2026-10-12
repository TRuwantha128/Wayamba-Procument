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

export const env = {
  port: Number(process.env.PORT || 3000),
  databaseUrl:
    normalizeDatabaseUrl(process.env.DATABASE_URL) ||
    buildDatabaseUrlFromParts(),
  jwtSecret: requireJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
};
