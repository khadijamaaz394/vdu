import mongoose from "mongoose";

const MediaSchema = new mongoose.Schema(
  {
    storage: { type: String, enum: ["disk", "s3"], default: "disk", index: true },
    filename: { type: String, required: true, index: true }, // stored (safe) name
    originalname: { type: String },
    mimetype: { type: String, required: true, index: true },
    size: { type: Number },
    url: { type: String, required: true },

    // disk-specific
    path: { type: String },   // absolute path on the server (disk)

    // s3-specific (for later)
    bucket: { type: String },
    key: { type: String },
    etag: { type: String }
  },
  { timestamps: true }
);

export const Media = mongoose.model("Media", MediaSchema);
