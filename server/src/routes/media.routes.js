import { Router } from "express";
import { upload } from "../config/multer.js";
import {
  uploadFiles,
  listFiles,
  deleteFile,
  streamChanges
} from "../controllers/media.controller.js";
import { purgeByKey } from "../controllers/media.controller.js";


const router = Router();

router.post("/upload", upload.array("files", 10), uploadFiles); 
router.get("/", listFiles);                                     
router.get("/changes", streamChanges);                          
router.delete("/:idOrFilename", deleteFile);                    
router.delete("/purge/:key", purgeByKey);   

export default router;
