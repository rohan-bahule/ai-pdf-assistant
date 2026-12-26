import mongoose from "mongoose";
import Document from "../models/Document.js";
import { generateEmbedding } from "./embeddingService.js";
import { searchSimilarChunks } from "./vectorService.js";
import { generateAnswer } from "./aiService.js";

const FALLBACK_NO_CONTEXT_ANSWER =
  "I could not find enough relevant information in this document to answer your question.";

export class RagError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "RagError";
    this.statusCode = statusCode;
  }
}

export const answerDocumentQuestion = async (question, userId, documentId) => {
  if (typeof question !== "string" || question.trim().length === 0) {
    throw new RagError("Question must be a non-empty string.", 400);
  }

  if (!userId) {
    throw new RagError("Authenticated user ID is required.", 401);
  }

  if (!documentId || !mongoose.Types.ObjectId.isValid(documentId)) {
    throw new RagError("Valid documentId is required.", 400);
  }

  const document = await Document.findById(documentId);
  if (!document) {
    throw new RagError("Document not found.", 404);
  }

  if (document.userId.toString() !== String(userId)) {
    throw new RagError(
      "Access denied. You do not have permission to ask questions about this document.",
      403
    );
  }

  if (document.status !== "processed") {
    throw new RagError(
      `Document is not ready for questioning (current status: ${document.status}).`,
      409
    );
  }

  const trimmedQuestion = question.trim();
  const queryEmbedding = await generateEmbedding(trimmedQuestion);
  const relevantChunks = await searchSimilarChunks(
    queryEmbedding,
    userId,
    documentId
  );

  if (relevantChunks.length === 0) {
    return {
      answer: FALLBACK_NO_CONTEXT_ANSWER,
      sources: [],
    };
  }

  const combinedContext = relevantChunks
    .map((chunk) => `[Page ${chunk.metadata.pageNumber}]\n${chunk.text}`)
    .join("\n\n---\n\n");

  const answer = await generateAnswer(trimmedQuestion, combinedContext);

  const seenSourceKeys = new Set();
  const sources = [];

  for (const chunk of relevantChunks) {
    const docId = String(chunk.metadata?.documentId || documentId);
    const pageNumber = Number(chunk.metadata?.pageNumber);
    const chunkIndex = Number(chunk.metadata?.chunkIndex);
    const uniqueKey = `${docId}_${pageNumber}_${chunkIndex}`;

    if (!seenSourceKeys.has(uniqueKey)) {
      seenSourceKeys.add(uniqueKey);
      sources.push({
        documentId: docId,
        pageNumber,
        chunkIndex,
      });
    }
  }

  sources.sort((a, b) =>
    a.pageNumber !== b.pageNumber
      ? a.pageNumber - b.pageNumber
      : a.chunkIndex - b.chunkIndex
  );

  return {
    answer,
    sources,
  };
};
