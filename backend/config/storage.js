import crypto from "node:crypto";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Railway Storage Buckets are S3-compatible. Railway exposes credentials either
// with its own names (BUCKET, ENDPOINT, ...) or the AWS SDK preset (AWS_*).
// Both are accepted here.
const env = (...names) => names.map((n) => process.env[n]).find(Boolean);

const bucket = env("BUCKET", "AWS_S3_BUCKET_NAME", "S3_BUCKET");
const endpoint = env("ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL", "S3_ENDPOINT");
const region = env("REGION", "AWS_DEFAULT_REGION", "AWS_REGION", "S3_REGION") || "auto";
const accessKeyId = env("ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID", "S3_ACCESS_KEY_ID");
const secretAccessKey = env("SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY", "S3_SECRET_ACCESS_KEY");

const IMAGE_ROUTE = "/api/images";
const PRESIGN_SECONDS = 60 * 60; // presigned GET links last 1 hour

let client;

export const isStorageConfigured = () => Boolean(bucket && endpoint && accessKeyId && secretAccessKey);

const getClient = () => {
  if (!isStorageConfigured()) {
    throw new Error(
      "Railway bucket is not configured. Set BUCKET, ENDPOINT, ACCESS_KEY_ID and SECRET_ACCESS_KEY (or the AWS_* equivalents)."
    );
  }
  client ??= new S3Client({
    region,
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  });
  return client;
};

export const connectStorage = () => {
  if (isStorageConfigured()) {
    console.log(`Railway bucket configured: ${bucket}`);
  } else {
    console.warn("Railway bucket env vars missing: image uploads will fail until they are set.");
  }
};

// Public base URL of this API, used to build stable image links stored in the DB.
// Railway sets RAILWAY_PUBLIC_DOMAIN automatically; PUBLIC_API_URL overrides it.
export const getPublicApiUrl = (req) => {
  const explicit = env("PUBLIC_API_URL", "BACKEND_URL")?.trim();
  if (explicit) {
    // Without a scheme, browsers treat the link as a relative path and the image breaks.
    const withScheme = /^https?:\/\//i.test(explicit) ? explicit : `https://${explicit}`;
    return withScheme.replace(/\/+$/, "");
  }
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  if (req) return `${req.protocol}://${req.get("host")}`;
  throw new Error("Cannot determine public API URL: set PUBLIC_API_URL.");
};

export const imageUrlForKey = (key, req) => `${getPublicApiUrl(req)}${IMAGE_ROUTE}/${key}`;

const extensionFor = (originalName = "", mimeType = "") => {
  const ext = path.extname(originalName).toLowerCase();
  if (ext && ext.length <= 6) return ext;
  const fromMime = mimeType.split("/")[1];
  return fromMime ? `.${fromMime.replace("jpeg", "jpg")}` : "";
};

export const uploadImage = async ({ buffer, mimeType, originalName }, req, folder = "products") => {
  const key = `${folder}/${Date.now()}-${crypto.randomUUID()}${extensionFor(originalName, mimeType)}`;
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType || "application/octet-stream",
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
  return imageUrlForKey(key, req);
};

// Upload multer (memoryStorage) files and return their public URLs, in order.
export const uploadMulterFiles = (files, req) =>
  Promise.all(
    files.map((file) =>
      uploadImage({ buffer: file.buffer, mimeType: file.mimetype, originalName: file.originalname }, req)
    )
  );

export const getImageSignedUrl = (key) =>
  getSignedUrl(getClient(), new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: PRESIGN_SECONDS,
  });

// Extract the bucket key from a URL we generated, or null if it is not ours.
export const keyFromImageUrl = (url) => {
  const marker = `${IMAGE_ROUTE}/`;
  const i = typeof url === "string" ? url.indexOf(marker) : -1;
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
};

export const deleteImage = (key) => getClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));

export { IMAGE_ROUTE, PRESIGN_SECONDS };
