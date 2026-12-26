import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.join(__dirname, "..", "uploads");
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const PDF_MAGIC_HEADER = "%PDF-";

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const removeFileIfExists = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error(`Failed to remove file ${filePath}: ${error.message}`);
    }
  }
};

const hasPdfSignature = async (filePath) => {
  let fileHandle;
  try {
    fileHandle = await fs.promises.open(filePath, "r");
    const buffer = Buffer.alloc(PDF_MAGIC_HEADER.length);
    const { bytesRead } = await fileHandle.read(buffer, 0, buffer.length, 0);
    return (
      bytesRead === PDF_MAGIC_HEADER.length &&
      buffer.toString("ascii") === PDF_MAGIC_HEADER
    );
  } finally {
    if (fileHandle) {
      await fileHandle.close();
    }
  }
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}.pdf`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const isPdfMime = file.mimetype === "application/pdf";

  if (extension !== ".pdf" || !isPdfMime) {
    return cb(new Error("Only PDF files are allowed."));
  }

  return cb(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter,
});

const uploadSinglePdf = (req, res, next) => {
  upload.single("file")(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            message: "File size exceeds the 10 MB limit.",
          });
        }
        if (err.code === "LIMIT_UNEXPECTED_FILE") {
          return res.status(400).json({
            message: "Unexpected file field. Use form-data key 'file'.",
          });
        }
        return res.status(400).json({
          message: err.message,
        });
      }

      return res.status(400).json({
        message: err.message || "Invalid file upload.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "No PDF file uploaded. Attach a PDF using form-data key 'file'.",
      });
    }

    try {
      const isValidPdf = await hasPdfSignature(req.file.path);
      if (!isValidPdf) {
        await removeFileIfExists(req.file.path);
        return res.status(400).json({
          message: "Invalid PDF file. File signature does not match PDF format.",
        });
      }

      return next();
    } catch (validationError) {
      await removeFileIfExists(req.file.path);
      return res.status(500).json({
        message: "Failed to validate uploaded PDF file.",
      });
    }
  });
};

export default uploadSinglePdf;
