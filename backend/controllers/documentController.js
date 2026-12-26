import mongoose from "mongoose";
import Chat from "../models/Chat.js";
import Document from "../models/Document.js";
import { GeminiServiceError } from "../config/gemini.js";
import { removeFileIfExists } from "../middleware/uploadMiddleware.js";
import { chunkPages } from "../services/chunkService.js";
import { generateChunkEmbeddings } from "../services/embeddingService.js";
import {
  extractTextFromPdf,
  PdfProcessingError,
} from "../services/pdfService.js";
import {
  deleteDocumentVectors,
  storeDocumentChunks,
  VectorServiceError,
} from "../services/vectorService.js";

const formatDocumentSummary = (doc) => ({
  id: doc._id,
  filename: doc.originalName,
  originalName: doc.originalName,
  fileSize: doc.fileSize,
  status: doc.status,
  totalPages: doc.totalPages,
  totalChunks: doc.totalChunks,
  errorMessage: doc.errorMessage || null,
  createdAt: doc.createdAt,
  processedAt: doc.processedAt,
});

const formatProcessingSummary = (doc) => ({
  id: doc._id,
  filename: doc.originalName,
  status: doc.status,
  totalPages: doc.totalPages,
  totalChunks: doc.totalChunks,
});

const getSafeErrorDetails = (error) => {
  if (
    error instanceof PdfProcessingError ||
    error instanceof GeminiServiceError ||
    error instanceof VectorServiceError
  ) {
    return {
      statusCode: error.statusCode,
      message: error.message,
      isKnownError: true,
    };
  }

  return {
    statusCode: 500,
    message: "Failed to process PDF document.",
    isKnownError: false,
  };
};

const findOwnedDocument = async (id, userId, actionVerb) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return { errorStatus: 400, errorMessage: "Invalid document ID." };
  }

  const document = await Document.findById(id);
  if (!document) {
    return { errorStatus: 404, errorMessage: "Document not found." };
  }

  if (document.userId.toString() !== userId) {
    return {
      errorStatus: 403,
      errorMessage: `Access denied. You do not have permission to ${actionVerb} this document.`,
    };
  }

  return { document };
};

const runDocumentProcessingPipeline = async (document, userId) => {
  document.status = "processing";
  document.errorMessage = null;
  await document.save();

  try {
    const pages = await extractTextFromPdf(document.filePath);
    const chunks = chunkPages(pages, {
      documentId: document._id,
      userId,
    });

    if (chunks.length === 0) {
      throw new PdfProcessingError(
        "No valid text chunks could be generated from this PDF.",
        422
      );
    }

    const chunksWithEmbeddings = await generateChunkEmbeddings(chunks);
    await storeDocumentChunks(chunksWithEmbeddings);

    document.status = "processed";
    document.totalPages = pages.length;
    document.totalChunks = chunks.length;
    document.errorMessage = null;
    document.processedAt = new Date();
    await document.save();

    console.log(
      `Processed and indexed document ${document._id}: ${pages.length} pages, ${chunks.length} chunks`
    );

    return { pages, chunks };
  } catch (error) {
    try {
      await deleteDocumentVectors(userId, document._id);
    } catch (cleanupError) {
      console.error(
        `Vector cleanup skipped for document ${document._id}: ${cleanupError.message}`
      );
    }

    const { message } = getSafeErrorDetails(error);
    document.status = "failed";
    document.errorMessage = message;
    await document.save();
    throw error;
  }
};

export const uploadDocument = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No PDF file uploaded.",
    });
  }

  let document = null;

  try {
    document = await Document.create({
      userId: req.user.id,
      originalName: req.file.originalname,
      fileName: req.file.filename,
      filePath: req.file.path,
      fileSize: req.file.size,
      status: "uploaded",
    });

    await runDocumentProcessingPipeline(document, req.user.id);

    return res.status(201).json({
      success: true,
      message: "PDF uploaded and processed successfully",
      document: formatProcessingSummary(document),
    });
  } catch (error) {
    await removeFileIfExists(req.file?.path);

    const { statusCode, message, isKnownError } = getSafeErrorDetails(error);
    return res.status(statusCode).json({
      success: false,
      message: isKnownError
        ? message
        : "Server error while uploading and processing the PDF.",
      ...(document && {
        document: {
          id: document._id,
          filename: document.originalName,
          status: document.status,
          errorMessage: document.errorMessage || null,
        },
      }),
    });
  }
};

export const processDocument = async (req, res) => {
  try {
    const { document, errorStatus, errorMessage } = await findOwnedDocument(
      req.params.id,
      req.user.id,
      "process"
    );
    if (errorStatus) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage,
      });
    }

    if (document.status === "processing") {
      return res.status(409).json({
        success: false,
        message: "Document is already being processed.",
      });
    }

    await runDocumentProcessingPipeline(document, req.user.id);

    return res.status(200).json({
      success: true,
      message: "PDF processed successfully",
      document: formatProcessingSummary(document),
    });
  } catch (error) {
    const { statusCode, message, isKnownError } = getSafeErrorDetails(error);
    return res.status(statusCode).json({
      success: false,
      message: isKnownError
        ? message
        : "Server error while processing the PDF.",
    });
  }
};

export const getUserDocuments = async (req, res) => {
  try {
    const documents = await Document.find({ userId: req.user.id }).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: documents.length,
      documents: documents.map(formatDocumentSummary),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error while fetching documents.",
    });
  }
};

export const deleteDocument = async (req, res) => {
  try {
    const { document, errorStatus, errorMessage } = await findOwnedDocument(
      req.params.id,
      req.user.id,
      "delete"
    );
    if (errorStatus) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage,
      });
    }

    if (document.status === "processed") {
      await deleteDocumentVectors(req.user.id, document._id);
    } else {
      try {
        await deleteDocumentVectors(req.user.id, document._id);
      } catch (cleanupError) {
        console.error(
          `Vector cleanup skipped for non-processed document ${document._id}: ${cleanupError.message}`
        );
      }
    }
    await removeFileIfExists(document.filePath);
    await Chat.deleteMany({ userId: req.user.id, documentId: document._id });
    await Document.deleteOne({ _id: document._id });

    return res.status(200).json({
      success: true,
      message: "Document and associated vectors deleted successfully.",
    });
  } catch (error) {
    const { statusCode, message, isKnownError } = getSafeErrorDetails(error);
    return res.status(statusCode).json({
      success: false,
      message: isKnownError
        ? message
        : "Server error while deleting the document.",
    });
  }
};
