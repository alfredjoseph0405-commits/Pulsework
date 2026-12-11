import express from "express";
import multer from "multer";
import aiRateLimit from "../middleware/ai-rate-limit.js";
import { authenticate } from "../middleware/auth.js";
import { MAX_DOCUMENT_SIZE } from "../validation.js";
import {
  askDocuments,
  listDocuments,
  uploadDocument,
  viewDocument,
} from "../controllers/documentController.js";

const router = express.Router();
const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_SIZE, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!["application/pdf", "application/x-pdf", "application/octet-stream"].includes(file.mimetype)) {
      return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "file"));
    }
    return callback(null, true);
  },
});

function receivePdf(request, response, next) {
  uploadPdf.single("file")(request, response, (error) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return response.status(413).json({ error: "PDF documents must be 10 MB or smaller." });
    }
    if (error instanceof multer.MulterError && error.code === "LIMIT_UNEXPECTED_FILE") {
      return response.status(400).json({ error: "Only PDF documents are supported." });
    }
    if (error) return next(error);
    return next();
  });
}

router.get("/", authenticate, listDocuments);
router.get("/:documentId/view", authenticate, viewDocument);
router.post("/", authenticate, aiRateLimit, receivePdf, uploadDocument);
router.post("/ask", authenticate, aiRateLimit, askDocuments);

export default router;
