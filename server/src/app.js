import express from "express";
import cors from "cors";
import mime from "mime-types";
import { connectDB } from "./config/db.js";
import { CORS_ORIGIN, PORT, UPLOAD_DIR } from "./config/env.js";
import mediaRoutes from "./routes/media.routes.js";
import { streamUpload } from "./controllers/media.controller.js";

const app = express();

// CORS
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

// Health
app.get("/", (_req, res) => res.send("Uploader API running"));

// API routes
app.use("/api/files", mediaRoutes);

// Stream route for uploads (with Range support)
app.get("/uploads/:filename", streamUpload);
app.use("/uploads", express.static(UPLOAD_DIR));

// Static files (cache + content-type)
app.use(
  "/uploads",
  express.static(UPLOAD_DIR, {
    setHeaders: (res, filePath) => {
      const type = mime.lookup(filePath);
      if (type) res.setHeader("Content-Type", type);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
    }
  })
);

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ ok: false, error: err.message || "Server error" });
});

await connectDB();

export default app;
