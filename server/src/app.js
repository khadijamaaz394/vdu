import express from "express";
import cors from "cors";
import mime from "mime-types";
import { CORS_ORIGIN, UPLOAD_DIR } from "./config/env.js";
import { connectDB } from "./config/db.js";           // <-- add this
import mediaRoutes from "./routes/media.routes.js";
import { streamUpload } from "./controllers/media.controller.js";

const app = express();

app.use(cors({
  origin: CORS_ORIGIN,               
  credentials: true,
  methods: ["GET","HEAD","PUT","PATCH","POST","DELETE","OPTIONS"],
  allowedHeaders: ["Content-Type","Authorization"],
}));

app.use((req, res, next) => {
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (_req, res) => res.send("Uploader API running"));

// API routes
app.use("/api/files", mediaRoutes);

// Range-aware streaming for DISK files (before static)
app.get("/uploads/:filename", streamUpload);
app.use("/uploads", express.static(UPLOAD_DIR, {
  setHeaders: (res, filePath) => {
    const type = mime.lookup(filePath);
    if (type) res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=604800, immutable");
  }
}));

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ ok: false, error: err.message || "Server error" });
});

// Connect DB on boot
await connectDB();

export default app;
