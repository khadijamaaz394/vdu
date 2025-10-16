import {
  S3Client,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  S3_BUCKET,
  S3_REGION,
  S3_ENDPOINT,
  S3_FORCE_PATH_STYLE,
  S3_PUBLIC_URL_BASE,
  S3_SIGNED_URL_TTL,
} from "../../config/env.js";

// Build the S3 client (works for AWS, LocalStack, MinIO)
export const s3 = new S3Client({
  region: S3_REGION,
  endpoint: S3_ENDPOINT || undefined,
  forcePathStyle:
    S3_FORCE_PATH_STYLE === "true" || S3_FORCE_PATH_STYLE === true || false,
});

// Log S3 config on boot
console.log(
  `[S3] bucket=${S3_BUCKET} endpoint=${S3_ENDPOINT || "aws"} region=${
    S3_REGION
  } pathStyle=${!!(
    S3_FORCE_PATH_STYLE === "true" || S3_FORCE_PATH_STYLE === true
  )}`
);

export function s3ObjectKey(safeName) {
  return safeName;
}

export async function s3UploadBuffer({ key, contentType, body }) {
  const uploader = new Upload({
    client: s3,
    params: {
      Bucket: S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    },
  });
  return uploader.done(); 
}

export async function s3Delete(key) {
  return s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
}

// HEAD to check object existence
export async function s3Exists(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    return true;
  } catch (e) {
    const code = e?.$metadata?.httpStatusCode;
    if (code === 404 || e?.name === "NotFound" || e?.name === "NoSuchKey") {
      return false;
    }
    throw e; 
  }
}

// Public URL (for public buckets or when using a CDN domain)
export function s3PublicUrl(
  key,
  { asAttachment = false, filename } = {}
) {
  const base = S3_PUBLIC_URL_BASE
    ? S3_PUBLIC_URL_BASE.replace(/\/$/, "")
    : `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com`;
  let url = `${base}/${encodeURIComponent(key)}`;
  if (asAttachment) {
    const disp = `attachment; filename="${encodeURIComponent(
      filename || key
    )}"`;
    url +=
      (url.includes("?") ? "&" : "?") +
      `response-content-disposition=${encodeURIComponent(disp)}`;
  }
  return url;
}

// GET for private buckets / LocalStack dev
export async function s3SignedGetUrl(
  key,
  { expiresIn = Number(S3_SIGNED_URL_TTL || 0), asAttachment = false, filename } = {}
) {
  const params = { Bucket: S3_BUCKET, Key: key };
  if (asAttachment) {
    params.ResponseContentDisposition = `attachment; filename="${encodeURIComponent(
      filename || key
    )}"`;
  }
  const cmd = new GetObjectCommand(params);
  return getSignedUrl(s3, cmd, { expiresIn: expiresIn || 3600 });
}
