import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";
import { ApiError } from "./apiError.js";
import { setStoredFileHeaders } from "./sendStoredFile.js";

// Where uploaded documents live.
//   STORAGE_DRIVER=local (default) -> a folder on the server (UPLOAD_DIR, default Backend/uploads)
//   STORAGE_DRIVER=s3              -> any S3-compatible bucket (Supabase Storage, MinIO, AWS S3, Cloudflare R2)
// Multer always writes the upload to the local folder first. In s3 mode the
// file is then moved to the bucket and the database keeps "s3://bucket/key".
// Reading is decided by the saved value, so files saved before a switch keep working.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const S3_PREFIX = "s3://";

export const UPLOAD_ROOT = env.storage.uploadDir
  ? path.resolve(env.storage.uploadDir)
  : path.resolve(__dirname, "../../uploads");

export const storageDriver = env.storage.driver;

export const uploadDir = (sub) => {
  const dir = path.join(UPLOAD_ROOT, sub);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};

let s3Module = null;
let s3Client = null;
const s3 = async () => {
  if (!s3Client) {
    try {
      s3Module = await import("@aws-sdk/client-s3");
    } catch {
      throw new Error("STORAGE_DRIVER=s3 needs the @aws-sdk/client-s3 package. Run npm install in Backend.");
    }
    const c = env.storage.s3;
    s3Client = new s3Module.S3Client({
      region: c.region,
      endpoint: c.endpoint || undefined,
      forcePathStyle: c.forcePathStyle,
      credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
    });
  }
  return { client: s3Client, cmd: s3Module };
};

const isS3 = (stored) => typeof stored === "string" && stored.startsWith(S3_PREFIX);

const parseS3 = (stored) => {
  const rest = stored.slice(S3_PREFIX.length);
  const slash = rest.indexOf("/");
  return { bucket: rest.slice(0, slash), key: rest.slice(slash + 1) };
};

const keyFor = (localPath) => {
  const rel = path.relative(UPLOAD_ROOT, localPath).split(path.sep).join("/");
  return rel.startsWith("..") ? `misc/${path.basename(localPath)}` : rel;
};

// A database copied from another computer keeps that computer's absolute
// path (e.g. E:\Project\Backend\uploads\requests\x.pdf). If it is not found
// as-is, look for the same file under this server's upload folder.
export const resolveLocalPath = (stored) => {
  if (!stored) return null;
  if (fs.existsSync(stored)) return stored;
  const normalized = String(stored).replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/uploads/");
  if (idx >= 0) {
    const candidate = path.join(UPLOAD_ROOT, ...normalized.slice(idx + "/uploads/".length).split("/"));
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
};

const removeLocal = (p) => {
  try { if (p) fs.unlinkSync(p); } catch { /* already gone */ }
};

const collectFiles = (req) => {
  const list = [];
  if (req.file) list.push(req.file);
  if (Array.isArray(req.files)) list.push(...req.files);
  else if (req.files && typeof req.files === "object") Object.values(req.files).forEach((arr) => list.push(...arr));
  return list;
};

const putFile = async (localPath, contentType) => {
  const { client, cmd } = await s3();
  const bucket = env.storage.s3.bucket;
  const key = keyFor(localPath);
  await client.send(new cmd.PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: fs.createReadStream(localPath),
    ContentLength: fs.statSync(localPath).size,
    ContentType: contentType || "application/octet-stream",
  }));
  return `${S3_PREFIX}${bucket}/${key}`;
};

// Put right after a multer middleware. Local mode: nothing changes.
export const persistUploads = async (req, _res, next) => {
  if (storageDriver !== "s3") return next();
  const files = collectFiles(req);
  try {
    for (const f of files) {
      const localPath = f.path;
      f.path = await putFile(localPath, f.mimetype);
      removeLocal(localPath);
    }
    return next();
  } catch (err) {
    files.forEach((f) => { if (!isS3(f.path)) removeLocal(f.path); });
    return next(new Error(`Could not save the uploaded file to storage: ${err.message}`));
  }
};

export const fileExists = async (stored) => {
  if (!stored) return false;
  if (!isS3(stored)) return !!resolveLocalPath(stored);
  try {
    const { client, cmd } = await s3();
    const { bucket, key } = parseS3(stored);
    await client.send(new cmd.HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
};

// Streams the stored file. Headers must already be set by the caller.
export const pipeStoredFile = async (res, stored) => {
  if (!isS3(stored)) {
    const local = resolveLocalPath(stored);
    if (!local) throw new ApiError(404, "File not found on server");
    return res.sendFile(path.resolve(local));
  }
  const { client, cmd } = await s3();
  const { bucket, key } = parseS3(stored);
  let out;
  try {
    out = await client.send(new cmd.GetObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    if (err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404) {
      throw new ApiError(404, "File not found on server");
    }
    throw err;
  }
  if (out.ContentLength) res.setHeader("Content-Length", String(out.ContentLength));
  await new Promise((resolve, reject) => {
    out.Body.on("error", reject);
    res.on("close", resolve);
    out.Body.pipe(res);
  });
};

// Whole file as a Buffer (for email attachments).
export const readStoredFile = async (stored) => {
  if (!stored) throw new ApiError(404, "File not found on server");
  if (!isS3(stored)) {
    const local = resolveLocalPath(stored);
    if (!local) throw new ApiError(404, "File not found on server");
    return fs.promises.readFile(local);
  }
  const { client, cmd } = await s3();
  const { bucket, key } = parseS3(stored);
  const out = await client.send(new cmd.GetObjectCommand({ Bucket: bucket, Key: key }));
  const chunks = [];
  for await (const chunk of out.Body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
};

export const sendFromStorage = async (res, stored, originalName, forceDownload = false) => {
  if (!(await fileExists(stored))) throw new ApiError(404, "File not found on server");
  setStoredFileHeaders(res, stored, originalName, forceDownload);
  await pipeStoredFile(res, stored);
};

export const removeStoredFile = async (stored) => {
  if (!stored) return;
  if (!isS3(stored)) return removeLocal(resolveLocalPath(stored));
  try {
    const { client, cmd } = await s3();
    const { bucket, key } = parseS3(stored);
    await client.send(new cmd.DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch { /* already gone */ }
};

export const storageInfo = () => ({
  driver: storageDriver,
  location: storageDriver === "s3"
    ? `${env.storage.s3.bucket}${env.storage.s3.endpoint ? ` @ ${env.storage.s3.endpoint}` : ""}`
    : UPLOAD_ROOT,
});

// Writes, reads back and deletes a small file so the admin can confirm storage works.
export const testStorage = async () => {
  const dir = uploadDir("_healthcheck");
  const local = path.join(dir, `check-${Date.now()}.txt`);
  const body = `storage check ${new Date().toISOString()}`;
  fs.writeFileSync(local, body);
  let stored = local;
  try {
    if (storageDriver === "s3") {
      stored = await putFile(local, "text/plain");
      removeLocal(local);
      const { client, cmd } = await s3();
      const { bucket, key } = parseS3(stored);
      const out = await client.send(new cmd.GetObjectCommand({ Bucket: bucket, Key: key }));
      const text = await out.Body.transformToString();
      if (text !== body) throw new Error("File read back from the bucket did not match");
    } else if (fs.readFileSync(local, "utf8") !== body) {
      throw new Error("File read back from the folder did not match");
    }
    return { ok: true, ...storageInfo() };
  } finally {
    await removeStoredFile(stored);
  }
};
