// Approximate average characters per English token (~4 chars/token).
// This is an approximation for chunk sizing, not an exact BPE token count.
const CHARS_PER_TOKEN_APPROX = 4;
const DEFAULT_TARGET_TOKENS = 800;
const DEFAULT_OVERLAP_TOKENS = 100;

const findSplitEnd = (text, start, maxEnd) => {
  if (maxEnd >= text.length) {
    return text.length;
  }

  const minAcceptableEnd = start + Math.floor((maxEnd - start) * 0.5);
  const searchWindow = text.slice(start, maxEnd);

  const paragraphBreak = searchWindow.lastIndexOf("\n\n");
  if (paragraphBreak !== -1 && start + paragraphBreak >= minAcceptableEnd) {
    return start + paragraphBreak;
  }

  const lineBreak = searchWindow.lastIndexOf("\n");
  if (lineBreak !== -1 && start + lineBreak >= minAcceptableEnd) {
    return start + lineBreak;
  }

  const sentenceBreak = searchWindow.lastIndexOf(". ");
  if (sentenceBreak !== -1 && start + sentenceBreak + 1 >= minAcceptableEnd) {
    return start + sentenceBreak + 1;
  }

  const wordBreak = searchWindow.lastIndexOf(" ");
  if (wordBreak !== -1 && start + wordBreak >= minAcceptableEnd) {
    return start + wordBreak;
  }

  return maxEnd;
};

const findNextOverlapStart = (text, prevStart, prevEnd, overlapChars) => {
  let candidate = prevEnd - overlapChars;
  if (candidate <= prevStart) {
    candidate = prevStart + 1;
  }

  if (candidate >= prevEnd) {
    return prevEnd;
  }

  // Align to the start of a word when possible so overlap does not start mid-word.
  if (candidate > 0 && !/\s/.test(text[candidate - 1]) && !/\s/.test(text[candidate])) {
    const nextWhitespace = text.slice(candidate, prevEnd).search(/\s/);
    if (nextWhitespace !== -1) {
      const aligned = candidate + nextWhitespace + 1;
      if (aligned < prevEnd) {
        candidate = aligned;
      }
    }
  }

  while (candidate < prevEnd && /\s/.test(text[candidate])) {
    candidate += 1;
  }

  return candidate > prevStart ? candidate : prevStart + 1;
};

export const chunkPages = (
  pages,
  {
    documentId,
    userId,
    targetTokens = DEFAULT_TARGET_TOKENS,
    overlapTokens = DEFAULT_OVERLAP_TOKENS,
  } = {}
) => {
  if (!Array.isArray(pages)) {
    throw new Error("Pages must be an array.");
  }
  if (!documentId || !userId) {
    throw new Error("documentId and userId are required to create chunks.");
  }

  const maxChunkChars = Math.max(100, targetTokens * CHARS_PER_TOKEN_APPROX);
  const requestedOverlapChars = Math.max(0, overlapTokens * CHARS_PER_TOKEN_APPROX);
  const overlapChars = Math.min(requestedOverlapChars, Math.floor(maxChunkChars * 0.5));

  const chunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pageText = typeof page?.text === "string" ? page.text.trim() : "";
    if (!pageText) {
      continue;
    }

    const pageNumber = page.pageNumber;

    if (pageText.length <= maxChunkChars) {
      chunks.push({
        documentId: String(documentId),
        userId: String(userId),
        pageNumber,
        chunkIndex,
        text: pageText,
      });
      chunkIndex += 1;
      continue;
    }

    let start = 0;
    while (start < pageText.length) {
      while (start < pageText.length && /\s/.test(pageText[start])) {
        start += 1;
      }
      if (start >= pageText.length) break;

      const maxEnd = Math.min(start + maxChunkChars, pageText.length);
      const end = findSplitEnd(pageText, start, maxEnd);
      const chunkText = pageText.slice(start, end).trim();

      if (chunkText.length > 0) {
        chunks.push({
          documentId: String(documentId),
          userId: String(userId),
          pageNumber,
          chunkIndex,
          text: chunkText,
        });
        chunkIndex += 1;
      }

      if (end >= pageText.length) {
        break;
      }

      start = findNextOverlapStart(pageText, start, end, overlapChars);
    }
  }

  return chunks;
};
