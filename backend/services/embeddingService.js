import {
  GeminiServiceError,
  getEmbeddingModel,
  getGeminiClient,
  normalizeGeminiError,
} from "../config/gemini.js";

const DEFAULT_BATCH_SIZE = 50;
const MAX_INPUT_CHARS = 30000;

const validateEmbeddingText = (text, label = "Text") => {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new GeminiServiceError(`${label} must be a non-empty string.`, 400);
  }

  const trimmed = text.trim();
  if (trimmed.length > MAX_INPUT_CHARS) {
    throw new GeminiServiceError(
      `${label} exceeds the maximum allowed length of ${MAX_INPUT_CHARS} characters for embedding.`,
      400
    );
  }

  return trimmed;
};

const extractValidVector = (item) => {
  const vector = item?.values;
  if (
    !Array.isArray(vector) ||
    vector.length === 0 ||
    !vector.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    throw new GeminiServiceError(
      "Gemini returned an invalid embedding vector.",
      502
    );
  }
  return vector;
};

export const generateEmbedding = async (
  text,
  { taskType = "RETRIEVAL_QUERY" } = {}
) => {
  const normalizedText = validateEmbeddingText(text, "Input text");

  try {
    const ai = getGeminiClient();
    const model = getEmbeddingModel();

    const response = await ai.models.embedContent({
      model,
      contents: normalizedText,
      config: { taskType },
    });

    if (!Array.isArray(response?.embeddings) || response.embeddings.length === 0) {
      throw new GeminiServiceError("Gemini returned no embedding data.", 502);
    }

    return extractValidVector(response.embeddings[0]);
  } catch (error) {
    throw normalizeGeminiError(error);
  }
};

export const generateEmbeddings = async (
  textArray,
  { batchSize = DEFAULT_BATCH_SIZE, taskType = "RETRIEVAL_DOCUMENT" } = {}
) => {
  if (!Array.isArray(textArray) || textArray.length === 0) {
    throw new GeminiServiceError(
      "Input must be a non-empty array of text strings.",
      400
    );
  }

  const safeBatchSize = Math.max(1, Math.min(batchSize, 100));
  const normalizedTexts = textArray.map((item, idx) =>
    validateEmbeddingText(item, `Text at index ${idx}`)
  );

  try {
    const ai = getGeminiClient();
    const model = getEmbeddingModel();
    const embeddings = [];

    for (let i = 0; i < normalizedTexts.length; i += safeBatchSize) {
      const batch = normalizedTexts.slice(i, i + safeBatchSize);
      const response = await ai.models.embedContent({
        model,
        contents: batch,
        config: { taskType },
      });

      if (
        !Array.isArray(response?.embeddings) ||
        response.embeddings.length !== batch.length
      ) {
        throw new GeminiServiceError(
          "Gemini returned an unexpected number of embeddings for the batch.",
          502
        );
      }

      for (const item of response.embeddings) {
        embeddings.push(extractValidVector(item));
      }
    }

    return embeddings;
  } catch (error) {
    throw normalizeGeminiError(error);
  }
};

export const generateChunkEmbeddings = async (chunks) => {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    throw new GeminiServiceError("Chunks must be a non-empty array.", 400);
  }

  const texts = chunks.map((chunk) => chunk?.text);
  const vectors = await generateEmbeddings(texts, {
    taskType: "RETRIEVAL_DOCUMENT",
  });

  return chunks.map((chunk, index) => ({
    ...chunk,
    embedding: vectors[index],
  }));
};
