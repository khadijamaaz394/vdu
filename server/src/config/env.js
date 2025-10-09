// src/config/env.js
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

// Ensure uploads/ exists when using disk storage
if (STORAGE_DRIVER === "disk") {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
