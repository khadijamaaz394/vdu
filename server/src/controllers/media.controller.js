import fs from "fs";
import path from "path";
import mime from "mime-types";
import mongoose from "mongoose";
import { Media } from "../models/Media.js";
import { UPLOAD_DIR } from "../config/env.js";
import { publicUrl, removeFile, guessMimeByName } from "../services/storage/disk.js";

/** POST /api/files/upload  (multer has stored to disk already) */
export async function uploadFiles(req, res, next) {
  try {
    const docs = (req.files || []).map((f) => ({
      storage: "disk",
      filename: f.filename,
      originalname: f.originalname,
      mimetype: f.mimetype || guessMimeByName(f.filename),
      size: f.size,
      url: publicUrl(f.filename),
      path: path.join(UPLOAD_DIR, f.filename)
    }));

    const created = await Media.insertMany(docs);
    res.json({
      ok: true,
      files: created.map((m) => ({
        _id: m._id,
        filename: m.filename,
        originalname: m.originalname,
        mimetype: m.mimetype,
        size: m.size,
        url: m.url
      }))
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/files  (list from Mongo metadata, newest first) */
export async function listFiles(_req, res, next) {
  try {
    const files = await Media.find().sort({ createdAt: -1 }).lean();
    res.json({
      ok: true,
      files: files.map((m) => ({
        _id: m._id,
        filename: m.filename,
        size: m.size,
        uploadedAt: new Date(m.createdAt).getTime(),
        url: m.url,
        mimetype: m.mimetype
      }))
    });
  } catch (err) {
    next(err);
  }
}

/** DELETE /api/files/:idOrFilename  */
export async function deleteFile(req, res, next) {
  try {
    const { idOrFilename } = req.params;
    let doc;

    if (mongoose.isValidObjectId(idOrFilename)) {
      doc = await Media.findById(idOrFilename);
    } else {
      doc = await Media.findOne({ filename: idOrFilename });
    }
    if (!doc) return res.status(404).json({ ok: false, error: "Not found" });

    if (doc.storage === "disk" && doc.filename) {
      removeFile(doc.filename);
    }
    await doc.deleteOne();

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

/** GET /uploads/:filename  (range/seek support for video) */
export function streamUpload(req, res) {
  const fname = path.basename(req.params.filename);
  const filePath = path.join(UPLOAD_DIR, fname);
  if (!fs.existsSync(filePath)) return res.sendStatus(404);

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const type = mime.lookup(filePath) || "application/octet-stream";

  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, "").split("-");
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize) {
      res.status(416).set({ "Content-Range": `bytes */${fileSize}` }).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunkSize,
      "Content-Type": type,
      "Cache-Control": "public, max-age=604800, immutable"
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=604800, immutable"
    });
    fs.createReadStream(filePath).pipe(res);
  }
}
