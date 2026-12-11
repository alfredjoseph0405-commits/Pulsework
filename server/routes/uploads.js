import express from "express";
import multer from "multer";
import { MAX_UPLOAD_SIZE } from "../validation.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { uploadFile } from "../controllers/uploadController.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE"));
    }
    return callback(null, true);
  },
});

router.post("/", authenticate, requireRole("admin", "manager"), upload.single("file"), uploadFile);

export default router;
