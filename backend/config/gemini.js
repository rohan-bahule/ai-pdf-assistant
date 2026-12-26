import { ApiError, GoogleGenAI } from "@google/genai";

let cachedClient = null;
let cachedApiKey = null;

export class GeminiServiceError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = "GeminiServiceError";
    this.statusCode = statusCode;
  }
}

export const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || apiKey === "your_gemini_api_key") {
    throw new GeminiServiceError(
      "Gemini API key is missing or not configured. Set GEMINI_API_KEY in backend/.env.",
      500
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
};

export const getEmbeddingModel = () =>
  process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";

export const getChatModel = () =>
  process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.5-flash-lite";

const extractApiErrorMessage = (error) => {
  const raw = String(error?.message || "");
  try {
    const parsed = JSON.parse(raw);
    return String(parsed?.error?.message || raw);
  } catch {
    return raw;
  }
};

export const normalizeGeminiError = (error) => {
  if (error instanceof GeminiServiceError) {
    return error;
  }

  const rawMessage = extractApiErrorMessage(error);
  const lowerMessage = rawMessage.toLowerCase();
  const status = error instanceof ApiError ? error.status : error?.status;

  if (
    lowerMessage.includes("api key not valid") ||
    lowerMessage.includes("api_key_invalid") ||
    status === 401
  ) {
    return new GeminiServiceError(
      "Gemini authentication failed. Check that GEMINI_API_KEY is valid.",
      401
    );
  }

  if (status === 403) {
    return new GeminiServiceError(
      "Gemini API permission denied. Check that GEMINI_API_KEY has access to this model.",
      403
    );
  }

  if (status === 404) {
    return new GeminiServiceError(
      "Configured Gemini model was not found or is not available to this account.",
      404
    );
  }

  if (status === 429 || lowerMessage.includes("quota") || lowerMessage.includes("rate limit")) {
    return new GeminiServiceError(
      "Gemini API rate limit or quota exceeded. Please try again later.",
      429
    );
  }

  if (status === 400) {
    return new GeminiServiceError(
      "Invalid request sent to Gemini API (for example, input exceeds model limits).",
      400
    );
  }

  if (
    status === 500 ||
    status === 503 ||
    status === 504 ||
    lowerMessage.includes("fetch failed") ||
    lowerMessage.includes("econnrefused") ||
    lowerMessage.includes("enotfound") ||
    lowerMessage.includes("etimedout")
  ) {
    return new GeminiServiceError(
      "Gemini API service is temporarily unavailable or unreachable. Please try again.",
      503
    );
  }

  return new GeminiServiceError("Unexpected error communicating with Gemini API.", 502);
};
