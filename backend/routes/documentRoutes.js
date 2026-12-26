import express from "express";
import {
  deleteDocument,
  getUserDocuments,
  processDocument,
  uploadDocument,
} from "../controllers/documentController.js";
import protect from "../middleware/authMiddleware.js";
import uploadSinglePdf from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/upload", uploadSinglePdf, uploadDocument);
router.post("/:id/process", processDocument);
router.get("/", getUserDocuments);
router.delete("/:id", deleteDocument);

export default router;
