import { ChromaClient, ChromaConnectionError } from "chromadb";

const COLLECTION_NAME = "pdf_document_chunks_gemini";
const DEFAULT_CHROMA_URL = "http://localhost:8000";
const DEFAULT_BATCH_SIZE = 100;
const DEFAULT_TOP_K = 4;
const DEFAULT_MAX_DISTANCE = 0.42;

let cachedClient = null;
let cachedChromaUrl = null;
let cachedCollection = null;

export class VectorServiceError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = "VectorServiceError";
    this.statusCode = statusCode;
  }
}

const getChromaConfig = () => {
  const rawUrl = process.env.CHROMA_URL?.trim() || DEFAULT_CHROMA_URL;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new VectorServiceError(
      `Invalid CHROMA_URL configuration: "${rawUrl}".`,
      500
    );
  }

  const ssl = parsed.protocol === "https:";
  const port = parsed.port ? Number(parsed.port) : ssl ? 443 : 8000;

  return {
    rawUrl,
    host: parsed.hostname,
    port,
    ssl,
  };
};

const resetChromaCache = () => {
  cachedClient = null;
  cachedChromaUrl = null;
  cachedCollection = null;
};

const normalizeChromaError = (error, fallbackMessage) => {
  if (error instanceof VectorServiceError) {
    return error;
  }

  const message = String(error?.message || "");
  if (
    error instanceof ChromaConnectionError ||
    message.includes("Failed to connect") ||
    message.includes("ECONNREFUSED") ||
    message.includes("fetch failed")
  ) {
    resetChromaCache();
    return new VectorServiceError(
      "Vector database (ChromaDB) is unavailable. Make sure the ChromaDB server is running.",
      503
    );
  }

  return new VectorServiceError(
    fallbackMessage || "Vector database operation failed.",
    502
  );
};

const getChromaClient = () => {
  const { rawUrl, host, port, ssl } = getChromaConfig();

  if (!cachedClient || cachedChromaUrl !== rawUrl) {
    cachedClient = new ChromaClient({ host, port, ssl });
    cachedChromaUrl = rawUrl;
    cachedCollection = null;
  }

  return cachedClient;
};

export const getPdfChunksCollection = async () => {
  const { rawUrl } = getChromaConfig();
  if (cachedCollection && cachedChromaUrl === rawUrl) {
    return cachedCollection;
  }

  try {
    const client = getChromaClient();
    cachedCollection = await client.getOrCreateCollection({
      name: COLLECTION_NAME,
      configuration: {
        hnsw: {
          space: "cosine",
        },
      },
      embeddingFunction: null,
    });
    return cachedCollection;
  } catch (error) {
    throw normalizeChromaError(
      error,
      "Failed to initialize ChromaDB collection."
    );
  }
};

const validateChunkRecord = (chunk, index) => {
  if (!chunk || typeof chunk !== "object") {
    throw new VectorServiceError(`Chunk at index ${index} is invalid.`, 400);
  }
  if (!chunk.documentId || !chunk.userId) {
    throw new VectorServiceError(
      `Chunk at index ${index} is missing documentId or userId.`,
      400
    );
  }
  if (typeof chunk.pageNumber !== "number" || !Number.isFinite(chunk.pageNumber)) {
    throw new VectorServiceError(
      `Chunk at index ${index} has an invalid pageNumber.`,
      400
    );
  }
  if (typeof chunk.chunkIndex !== "number" || !Number.isFinite(chunk.chunkIndex)) {
    throw new VectorServiceError(
      `Chunk at index ${index} has an invalid chunkIndex.`,
      400
    );
  }
  if (typeof chunk.text !== "string" || chunk.text.trim().length === 0) {
    throw new VectorServiceError(
      `Chunk at index ${index} must contain non-empty text.`,
      400
    );
  }
  if (
    !Array.isArray(chunk.embedding) ||
    chunk.embedding.length === 0 ||
    !chunk.embedding.every((val) => typeof val === "number" && Number.isFinite(val))
  ) {
    throw new VectorServiceError(
      `Chunk at index ${index} has an invalid embedding vector.`,
      400
    );
  }
};

export const storeDocumentChunks = async (chunksWithEmbeddings) => {
  if (!Array.isArray(chunksWithEmbeddings) || chunksWithEmbeddings.length === 0) {
    throw new VectorServiceError(
      "Cannot store empty chunks array in ChromaDB.",
      400
    );
  }

  const seenIds = new Set();
  const records = chunksWithEmbeddings.map((chunk, idx) => {
    validateChunkRecord(chunk, idx);

    const documentId = String(chunk.documentId);
    const userId = String(chunk.userId);
    const id = `${documentId}_chunk${chunk.chunkIndex}`;

    if (seenIds.has(id)) {
      throw new VectorServiceError(`Duplicate chunk ID generated: ${id}`, 400);
    }
    seenIds.add(id);

    return {
      id,
      embedding: chunk.embedding,
      document: chunk.text,
      metadata: {
        userId,
        documentId,
        pageNumber: Number(chunk.pageNumber),
        chunkIndex: Number(chunk.chunkIndex),
      },
    };
  });

  const collection = await getPdfChunksCollection();
  const insertedIds = [];

  try {
    for (let i = 0; i < records.length; i += DEFAULT_BATCH_SIZE) {
      const batch = records.slice(i, i + DEFAULT_BATCH_SIZE);
      await collection.upsert({
        ids: batch.map((item) => item.id),
        embeddings: batch.map((item) => item.embedding),
        documents: batch.map((item) => item.document),
        metadatas: batch.map((item) => item.metadata),
      });
      insertedIds.push(...batch.map((item) => item.id));
    }

    return {
      storedCount: insertedIds.length,
      collectionName: collection.name,
    };
  } catch (error) {
    if (insertedIds.length > 0) {
      try {
        await collection.delete({ ids: insertedIds });
      } catch (cleanupError) {
        console.error(
          `Failed to clean up partial ChromaDB vectors: ${cleanupError.message}`
        );
      }
    }

    throw normalizeChromaError(
      error,
      "Failed to store document vectors in ChromaDB."
    );
  }
};

export const searchSimilarChunks = async (
  queryEmbedding,
  userId,
  documentId,
  { topK = DEFAULT_TOP_K, maxDistance } = {}
) => {
  if (
    !Array.isArray(queryEmbedding) ||
    queryEmbedding.length === 0 ||
    !queryEmbedding.every((val) => typeof val === "number" && Number.isFinite(val))
  ) {
    throw new VectorServiceError(
      "Query embedding must be a non-empty array of finite numbers.",
      400
    );
  }
  if (!userId || !documentId) {
    throw new VectorServiceError(
      "userId and documentId are required for similarity search.",
      400
    );
  }

  const safeTopK = Math.max(1, Math.min(Number(topK) || DEFAULT_TOP_K, 10));
  const distanceThreshold =
    typeof maxDistance === "number" && Number.isFinite(maxDistance)
      ? maxDistance
      : DEFAULT_MAX_DISTANCE;

  try {
    const collection = await getPdfChunksCollection();
    const results = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: safeTopK,
      where: {
        $and: [
          { userId: String(userId) },
          { documentId: String(documentId) },
        ],
      },
      include: ["documents", "metadatas", "distances"],
    });

    const rows = results.rows()?.[0] || [];
    return rows
      .filter(
        (row) =>
          typeof row.distance === "number" &&
          Number.isFinite(row.distance) &&
          row.distance <= distanceThreshold &&
          typeof row.document === "string" &&
          row.document.trim().length > 0
      )
      .sort((a, b) => a.distance - b.distance)
      .map((row) => ({
        id: row.id,
        text: row.document,
        metadata: row.metadata,
        distance: row.distance,
        similarity: Number((1 - row.distance).toFixed(4)),
      }));
  } catch (error) {
    throw normalizeChromaError(
      error,
      "Failed to search similar document chunks in ChromaDB."
    );
  }
};

export const deleteDocumentVectors = async (userId, documentId) => {
  if (!userId || !documentId) {
    throw new VectorServiceError(
      "userId and documentId are required to delete vectors.",
      400
    );
  }

  try {
    const collection = await getPdfChunksCollection();
    await collection.delete({
      where: {
        $and: [
          { userId: String(userId) },
          { documentId: String(documentId) },
        ],
      },
    });
  } catch (error) {
    throw normalizeChromaError(
      error,
      "Failed to delete document vectors from ChromaDB."
    );
  }
};
