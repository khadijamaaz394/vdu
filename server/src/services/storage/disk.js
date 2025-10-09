import fs from "fs";
import path from "path";
import mime from "mime-types";
import { UPLOAD_DIR } from "../../config/env.js";

/** Builds public URL for the file saved on disk */
export function publicUrl(filename) {
  return `/uploads/${filename}`;
}

/** Remove a file from disk */
export function removeFile(filename) {
  const full = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

export function guessMimeByName(name) {
  const type = mime.lookup(name) || "";
  if (type && type !== "application/octet-stream") return type;

  const lower = name.toLowerCase();
  if (/\.(mp4)$/.test(lower)) return "video/mp4";
  if (/\.(mov)$/.test(lower)) return "video/quicktime";
  if (/\.(webm)$/.test(lower)) return "video/webm";
  if (/\.(mkv)$/.test(lower)) return "video/x-matroska";
  if (/\.(png)$/.test(lower)) return "image/png";
  if (/\.(jpe?g)$/.test(lower)) return "image/jpeg";
  if (/\.(gif)$/.test(lower)) return "image/gif";
  if (/\.(webp)$/.test(lower)) return "image/webp";
  if (/\.(heic)$/.test(lower)) return "image/heic";
  return "application/octet-stream";
}
