import {
  GeminiServiceError,
  getChatModel,
  getGeminiClient,
  normalizeGeminiError,
} from "../config/gemini.js";

const MAX_QUESTION_CHARS = 4000;
const MAX_CONTEXT_CHARS = 100000;

const DOCUMENT_QA_INSTRUCTIONS =
  "You are a document question-answering assistant. Answer the user's question using only the supplied document context. Do not use outside knowledge to fill missing information. If the context does not contain enough information to answer, clearly state that the answer cannot be found in the provided document context. Do not invent facts or page references.";

export const generateAnswer = async (question, context) => {
  if (typeof question !== "string" || question.trim().length === 0) {
    throw new GeminiServiceError("Question must be a non-empty string.", 400);
  }

  if (typeof context !== "string" || context.trim().length === 0) {
    throw new GeminiServiceError(
      "Document context must be a non-empty string.",
      400
    );
  }

  const trimmedQuestion = question.trim();
  const trimmedContext = context.trim();

  if (trimmedQuestion.length > MAX_QUESTION_CHARS) {
    throw new GeminiServiceError(
      `Question exceeds the maximum allowed length of ${MAX_QUESTION_CHARS} characters.`,
      400
    );
  }

  if (trimmedContext.length > MAX_CONTEXT_CHARS) {
    throw new GeminiServiceError(
      `Context exceeds the maximum allowed length of ${MAX_CONTEXT_CHARS} characters.`,
      400
    );
  }

  const promptInput = `Document Context:\n${trimmedContext}\n\nQuestion:\n${trimmedQuestion}`;

  try {
    const ai = getGeminiClient();
    const model = getChatModel();

    const response = await ai.models.generateContent({
      model,
      contents: promptInput,
      config: {
        systemInstruction: DOCUMENT_QA_INSTRUCTIONS,
        temperature: 0.2,
      },
    });

    const answerText = response?.text?.trim();
    if (!answerText) {
      throw new GeminiServiceError("Gemini returned an empty answer.", 502);
    }

    return answerText;
  } catch (error) {
    throw normalizeGeminiError(error);
  }
};
