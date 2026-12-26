import Chat from "../models/Chat.js";
import { answerDocumentQuestion, RagError } from "../services/ragService.js";
import { GeminiServiceError } from "../config/gemini.js";
import { VectorServiceError } from "../services/vectorService.js";

export const askQuestion = async (req, res) => {
  try {
    const { documentId, question } = req.body || {};

    if (!documentId || typeof question !== "string" || question.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Both documentId and a non-empty question are required.",
      });
    }

    const { answer, sources } = await answerDocumentQuestion(
      question,
      req.user.id,
      documentId
    );

    await Chat.create({
      userId: req.user.id,
      documentId,
      question: question.trim(),
      answer,
      sources,
    });

    return res.status(200).json({
      success: true,
      answer,
      sources,
    });
  } catch (error) {
    if (
      error instanceof RagError ||
      error instanceof GeminiServiceError ||
      error instanceof VectorServiceError
    ) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while generating answer.",
    });
  }
};
