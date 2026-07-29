const {
  S3Client,
  DeleteObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { Upload } = require("@aws-sdk/lib-storage");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const env = require("../../config/env");
const logger = require("../../utils/logger");

// Works against real AWS S3 as well as any S3-compatible service (MinIO,
// DigitalOcean Spaces, Cloudflare R2, ...) via S3_ENDPOINT / S3_FORCE_PATH_STYLE.
const client = new S3Client({
  region: env.s3.region,
  endpoint: env.s3.endpoint,
  forcePathStyle: env.s3.forcePathStyle,
  credentials: env.s3.accessKeyId
    ? { accessKeyId: env.s3.accessKeyId, secretAccessKey: env.s3.secretAccessKey }
    : undefined, // falls back to the default AWS credential chain
});

function isNotFoundError(err) {
  return (
    err.name === "NotFound" ||
    err.name === "NoSuchKey" ||
    (err.$metadata && err.$metadata.httpStatusCode === 404)
  );
}

/**
 * Uploads the buffer Multer held in memory (see upload.middleware.js) to
 * the bucket under `multerFile.storageKey`. Uses lib-storage's Upload so
 * large files are automatically sent as multipart uploads.
 */
async function persist(multerFile) {
  const upload = new Upload({
    client,
    params: {
      Bucket: env.s3.bucket,
      Key: multerFile.storageKey,
      Body: multerFile.buffer,
      ContentType: multerFile.mimetype,
    },
  });
  await upload.done();
}

async function remove(key) {
  try {
    await client.send(new DeleteObjectCommand({ Bucket: env.s3.bucket, Key: key }));
  } catch (err) {
    if (isNotFoundError(err)) return;
    logger.error(`Failed to delete object from S3: ${key} - ${err.message}`);
    throw err;
  }
}

async function exists(key) {
  try {
    await client.send(new HeadObjectCommand({ Bucket: env.s3.bucket, Key: key }));
    return true;
  } catch (err) {
    if (isNotFoundError(err)) return false;
    throw err;
  }
}

async function size(key) {
  const head = await client.send(new HeadObjectCommand({ Bucket: env.s3.bucket, Key: key }));
  return BigInt(head.ContentLength);
}

/**
 * Returns a short-lived presigned GET URL instead of streaming the file
 * through this server. The controller 302-redirects the client to it.
 */
async function getDownloadDescriptor(key, { originalName, mimeType } = {}) {
  const command = new GetObjectCommand({
    Bucket: env.s3.bucket,
    Key: key,
    ResponseContentDisposition: originalName
      ? `attachment; filename="${encodeURIComponent(originalName)}"`
      : undefined,
    ResponseContentType: mimeType,
  });
  const url = await getSignedUrl(client, command, {
    expiresIn: env.s3.signedUrlExpirySeconds,
  });
  return { type: "redirect", url };
}

module.exports = { name: "s3", persist, remove, exists, size, getDownloadDescriptor };
