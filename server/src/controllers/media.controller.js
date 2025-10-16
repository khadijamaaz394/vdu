import fs from "fs";
import path from "path";
import mime from "mime-types";
import mongoose from "mongoose";
import { Media } from "../models/Media.js";
import { UPLOAD_DIR, STORAGE_DRIVER, S3_SIGNED_URL_TTL } from "../config/env.js";
import {
  publicUrl as diskPublicUrl,
  removeFile as diskRemove,
  guessMimeByName,
} from "../services/storage/disk.js";
import {
  s3UploadBuffer,
  s3Delete,
  s3Exists,
  s3ObjectKey,
  s3PublicUrl,
  s3SignedGetUrl,
} from "../services/storage/s3.js";

// ---------- helpers ----------
function safeName(originalname) {
  const ext = path.extname(originalname || "");
  const base =
    path.basename(originalname || "", ext).replace(/[^\w\-]+/g, "_") || "file";
  return `${Date.now()}_${base}${ext.toLowerCase()}`;
}
const isVideoMime = (m) => String(m || "").startsWith("video/");
const isPrivateS3 = () => Boolean(S3_SIGNED_URL_TTL);

// ---------- POST /api/files/upload ----------
export async function uploadFiles(req, res, next) {
  try {
    if (STORAGE_DRIVER === "s3") {
      const created = [];
      for (const f of req.files || []) {
        const filename = safeName(f.originalname);
        const key = s3ObjectKey(filename);
        const mimetype = f.mimetype || guessMimeByName(filename);

        await s3UploadBuffer({ key, contentType: mimetype, body: f.buffer });

        const doc = await Media.create({
          storage: "s3",
          filename,
          originalname: f.originalname,
          mimetype,
          size: f.size,
          bucket: process.env.S3_BUCKET,
          key,
          url: s3PublicUrl(key),
        });
        created.push(doc);
      }

      const files = await Promise.all(
        created.map(async (m) => {
          let viewUrl, downloadUrl;
          if (isPrivateS3()) {
            viewUrl = await s3SignedGetUrl(m.key);
            if (isVideoMime(m.mimetype)) {
              downloadUrl = await s3SignedGetUrl(m.key, {
                asAttachment: true,
                filename: m.filename,
              });
            }
          } else {
            viewUrl = s3PublicUrl(m.key);
            if (isVideoMime(m.mimetype)) {
              downloadUrl = s3PublicUrl(m.key, {
                asAttachment: true,
                filename: m.filename,
              });
            }
          }
          return {
            _id: m._id,
            filename: m.filename,
            originalname: m.originalname,
            mimetype: m.mimetype,
            size: m.size,
            url: viewUrl,
            downloadUrl,
          };
        })
      );

      return res.json({ ok: true, files });
    }

    // DISK driver
    const docs = (req.files || []).map((f) => ({
      storage: "disk",
      filename: f.filename,
      originalname: f.originalname,
      mimetype: f.mimetype || guessMimeByName(f.filename),
      size: f.size,
      url: diskPublicUrl(f.filename),
      path: path.join(UPLOAD_DIR, f.filename),
    }));
    const created = await Media.insertMany(docs);

    return res.json({
      ok: true,
      files: created.map((m) => ({
        _id: m._id,
        filename: m.filename,
        originalname: m.originalname,
        mimetype: m.mimetype,
        size: m.size,
        url: m.url,
      })),
    });
  } catch (err) {
    next(err);
  }
}

// ---------- GET /api/files ----------
export async function listFiles(_req, res, next) {
  try {
    const rows = await Media.find().sort({ createdAt: -1 }).lean();

    const files = await Promise.all(
      rows.map(async (m) => {
        let viewUrl = m.url;
        let downloadUrl;

        if (m.storage === "s3") {
          if (isPrivateS3()) {
            viewUrl = await s3SignedGetUrl(m.key);
            if (isVideoMime(m.mimetype)) {
              downloadUrl = await s3SignedGetUrl(m.key, {
                asAttachment: true,
                filename: m.filename,
              });
            }
          } else {
            viewUrl = s3PublicUrl(m.key);
            if (isVideoMime(m.mimetype)) {
              downloadUrl = s3PublicUrl(m.key, {
                asAttachment: true,
                filename: m.filename,
              });
            }
          }
        }

        return {
          _id: m._id,
          filename: m.filename,
          size: m.size,
          uploadedAt: new Date(m.createdAt).getTime(),
          url: viewUrl,
          downloadUrl,
          mimetype: m.mimetype,
        };
      })
    );

    res.json({ ok: true, files });
  } catch (err) {
    next(err);
  }
}

// ---------- DELETE /api/files/:idOrFilename ----------
export async function deleteFile(req, res, next) {
  try {
    const { idOrFilename } = req.params;
    const byId = mongoose.isValidObjectId(idOrFilename);

    const doc = byId
      ? await Media.findById(idOrFilename)
      : await Media.findOne({ filename: idOrFilename });

    if (!doc) return res.status(404).json({ ok: false, error: "Not found" });

    if (doc.storage === "s3" && doc.key) {
      console.log("[DELETE] s3 key ->", doc.key);
      await s3Delete(doc.key);

      // verify deletion 
      const stillThere = await s3Exists(doc.key);
      if (stillThere) {
        console.error("[DELETE] S3 object still exists after delete:", doc.key);
        return res.status(500).json({
          ok: false,
          error:
            "S3 delete failed (object still exists). Check S3 endpoint/region/pathStyle/bucket.",
        });
      }
      console.log("[DELETE] s3 object removed");
    } else if (doc.storage === "disk" && doc.filename) {
      try {
        diskRemove(doc.filename);
        console.log("[DELETE] disk file removed:", doc.filename);
      } catch (e) {
        console.warn("[DELETE] disk remove failed:", e?.message);
      }
    }

    await doc.deleteOne();
    console.log(
      "[DELETE] metadata removed:",
      doc._id?.toString() || doc.filename
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error("[DELETE] fatal:", err);
    next(err);
  }
}

// ---------- GET /uploads/:filename (disk streaming with Range support) ----------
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
      "Cache-Control": "public, max-age=604800, immutable",
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=604800, immutable",
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

// ---------- GET /api/files/changes (SSE via Mongo change streams) ----------
export async function streamChanges(req, res, next) {
  try {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    const pipeline = [
      { $match: { operationType: { $in: ["insert", "delete"] } } },
    ];
    const cs = Media.watch(pipeline, { fullDocument: "updateLookup" });

    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    const keepAlive = setInterval(() => res.write(": ping\n\n"), 20000);

    cs.on("change", (change) => {
      if (change.operationType === "insert") {
        const d = change.fullDocument;
        send({ op: "insert", id: String(d._id), filename: d.filename });
      } else if (change.operationType === "delete") {
        send({ op: "delete", id: String(change.documentKey?._id) });
      }
    });

    cs.on("error", (err) => {
      console.error("Change stream error:", err);
      clearInterval(keepAlive);
      try {
        cs.close();
      } catch {}
      res.end();
    });

    req.on("close", () => {
      clearInterval(keepAlive);
      try {
        cs.close();
      } catch {}
    });
  } catch (err) {
    next(err);
  }
}

export async function purgeByKey(req, res, next) {
  try {
    const { key } = req.params;
    const exists = await s3Exists(key);
    if (!exists) return res.status(404).json({ ok: false, error: "S3 object not found" });

    await s3Delete(key);
    const stillThere = await s3Exists(key);
    if (stillThere) {
      return res.status(500).json({ ok: false, error: "S3 delete failed (object still exists)" });
    }
    return res.json({ ok: true, note: "S3 object deleted; no metadata row" });
  } catch (err) {
    next(err);
  }
}