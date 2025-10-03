import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import cors from "cors";
import dotenv from "dotenv";
import mime from "mime-types";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 200);

// ensure upload dir exists
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// CORS
app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(",") ?? "*",
    credentials: true
  })
);

// Multer storage to disk !!!
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // timestamped filename (no path traversal)
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext).replace(/[^\w\-]+/g, "_");
    const safe = `${Date.now()}_${base}${ext.toLowerCase()}`;
    cb(null, safe);
  }
});

// restrict to images/videos only
const fileFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg","image/png","image/gif","image/webp","image/heic",
    "video/mp4","video/quicktime","video/webm","video/x-matroska"
  ];
  if (allowed.includes(file.mimetype)) return cb(null, true);
  cb(new Error("Only image/video files are allowed."));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 }
});

// API: upload one or many
app.post("/api/upload", upload.array("files", 10), (req, res) => {
  const files = (req.files || []).map(f => ({
    filename: f.filename,
    originalname: f.originalname,
    mimetype: f.mimetype,
    size: f.size,
    url: `/uploads/${f.filename}`
  }));
  res.json({ ok: true, files });
});

// API: list files -> improved.... because of the video issue
app.get("/api/files", (req, res) => {
  const list = fs.readdirSync(UPLOAD_DIR).map(name => {
    const full = path.join(UPLOAD_DIR, name);
    const stat = fs.statSync(full);
    if (!stat.isFile()) return null;

    // robust mimetype detection
    let mimeType = mime.lookup(name) || "";
    if (!mimeType || mimeType === "application/octet-stream") {
      const lower = name.toLowerCase();
      if (/\.(mp4)$/.test(lower)) mimeType = "video/mp4";
      else if (/\.(mov)$/.test(lower)) mimeType = "video/quicktime";
      else if (/\.(webm)$/.test(lower)) mimeType = "video/webm";
      else if (/\.(mkv)$/.test(lower)) mimeType = "video/x-matroska";
      else if (/\.(png)$/.test(lower)) mimeType = "image/png";
      else if (/\.(jpe?g)$/.test(lower)) mimeType = "image/jpeg";
      else if (/\.(gif)$/.test(lower)) mimeType = "image/gif";
      else if (/\.(webp)$/.test(lower)) mimeType = "image/webp";
      else if (/\.(heic)$/.test(lower)) mimeType = "image/heic";
      else mimeType = "application/octet-stream";
    }

    return {
      filename: name,
      size: stat.size,
      uploadedAt: stat.birthtimeMs || stat.ctimeMs,
      url: `/uploads/${name}`,
      mimetype: mimeType
    };
  }).filter(Boolean).sort((a, b) => b.uploadedAt - a.uploadedAt);

  res.json({ ok: true, files: list });
});


// API: delete a file
app.delete("/api/files/:filename", (req, res) => {
  const fname = path.basename(req.params.filename);
  const full = path.join(UPLOAD_DIR, fname);
  if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: "Not found" });
  fs.unlinkSync(full);
  res.json({ ok: true });
});

//video issue fix
app.get("/uploads/:filename", (req, res) => {
  const fname = path.basename(req.params.filename);
  const filePath = path.join(UPLOAD_DIR, fname);
  if (!fs.existsSync(filePath)) return res.sendStatus(404);

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const type = mime.lookup(filePath) || "application/octet-stream";

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize) {
      res.status(416).set({
        "Content-Range": `bytes */${fileSize}`
      }).end();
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
});


// serve static files safely
app.use("/uploads", express.static(UPLOAD_DIR, {
  setHeaders: (res, filePath) => {
    // simple content type
    const type = mime.lookup(filePath);
    if (type) res.setHeader("Content-Type", type);
    // cache for a week
    res.setHeader("Cache-Control", "public, max-age=604800, immutable");
  }
}));

app.get("/", (_req, res) => res.send("banana"));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ ok: false, error: err.message || "Upload error" });
});

app.listen(PORT, () => {
  console.log(`Server on http://localhost:${PORT}`);
});
