import dotenv from "dotenv";
import path from "path";
import fs from "fs";

dotenv.config();

export const PORT = process.env.PORT || 4000;
export const CORS_ORIGIN = (process.env.CORS_ORIGIN || "*").split(",");
export const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 200);
export const STORAGE_DRIVER = process.env.STORAGE_DRIVER || "disk";
export const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/uploader";

export const ROOT_DIR = process.cwd();
export const UPLOAD_DIR = path.join(ROOT_DIR, "uploads");

if (STORAGE_DRIVER === "disk") {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const S3_BUCKET = process.env.S3_BUCKET;
export const S3_REGION = process.env.S3_REGION || "ap-south-1";
export const S3_ENDPOINT = process.env.S3_ENDPOINT || "";
export const S3_FORCE_PATH_STYLE = process.env.S3_FORCE_PATH_STYLE || "";
export const S3_PUBLIC_URL_BASE = process.env.S3_PUBLIC_URL_BASE || "";
export const S3_SIGNED_URL_TTL = process.env.S3_SIGNED_URL_TTL || "";

