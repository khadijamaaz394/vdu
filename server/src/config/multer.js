import multer from "multer";
import path from "path";
import { MAX_FILE_SIZE_MB, STORAGE_DRIVER, UPLOAD_DIR } from "./env.js";

/** Restrict to common images/videos */
const allowed = new Set([
  "image/jpeg","image/png","image/gif","image/webp","image/heic",
  "video/mp4","video/quicktime","video/webm","video/x-matroska"
]);
const fileFilter = (req, file, cb) => {
  if (allowed.has(file.mimetype)) return cb(null, true);
  cb(new Error("Only image/video files are allowed."));
};

/** Disk storage rn.S3 later w/ Multer-S3. */
function diskStorage() {
  return multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      const base = path.basename(file.originalname, ext).replace(/[^\w\-]+/g, "_");
      cb(null, `${Date.now()}_${base}${ext.toLowerCase()}`);
    }
  });
}

const storage =
  STORAGE_DRIVER === "disk"
    ? diskStorage()
    : diskStorage(); // placeholder; swap to S3 engine later

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 }
});
