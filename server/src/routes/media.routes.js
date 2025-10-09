import { Router } from "express";
import { upload } from "../config/multer.js";
import {
  uploadFiles,
  listFiles,
  deleteFile,
  streamUpload
} from "../controllers/media.controller.js";

const router = Router();

// API endpoints
router.post("/upload", upload.array("files", 10), uploadFiles);
router.get("/", listFiles);
router.delete("/:idOrFilename", deleteFile);

// Public file streaming 
router.get("/../uploads/:filename", streamUpload); // mounted stream in app.js 

export default router;
