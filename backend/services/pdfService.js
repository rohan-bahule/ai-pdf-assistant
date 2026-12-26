import fs from "fs/promises";
import {
  FormatError,
  InvalidPDFException,
  PasswordException,
  PDFParse,
  VerbosityLevel,
} from "pdf-parse";

export class PdfProcessingError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "PdfProcessingError";
    this.statusCode = statusCode;
  }
}

export const cleanText = (rawText) => {
  if (typeof rawText !== "string") {
    return "";
  }

  return rawText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\u00A0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export const extractTextFromPdf = async (filePath) => {
  if (!filePath || typeof filePath !== "string") {
    throw new PdfProcessingError("A valid PDF file path is required.", 400);
  }

  try {
    await fs.access(filePath);
  } catch {
    throw new PdfProcessingError("PDF file not found on the server.", 404);
  }

  let fileBuffer;
  try {
    fileBuffer = await fs.readFile(filePath);
  } catch {
    throw new PdfProcessingError("Unable to read the PDF file.", 500);
  }

  if (!fileBuffer || fileBuffer.length === 0) {
    throw new PdfProcessingError("Uploaded PDF file is empty.", 400);
  }

  const parser = new PDFParse({
    data: fileBuffer,
    verbosity: VerbosityLevel.ERRORS,
  });

  try {
    const result = await parser.getText({ pageJoiner: "" });
    const rawPages = Array.isArray(result?.pages) ? result.pages : [];

    if (rawPages.length === 0) {
      throw new PdfProcessingError("PDF contains no readable pages.", 422);
    }

    const pages = rawPages.map((page, index) => ({
      pageNumber: typeof page?.num === "number" ? page.num : index + 1,
      text: cleanText(page?.text || ""),
    }));

    const hasExtractableText = pages.some((page) => page.text.length > 0);
    if (!hasExtractableText) {
      throw new PdfProcessingError(
        "No extractable text found in this PDF. Scanned or image-only PDFs are not supported without OCR.",
        422
      );
    }

    return pages;
  } catch (error) {
    if (error instanceof PdfProcessingError) {
      throw error;
    }
    if (error instanceof PasswordException) {
      throw new PdfProcessingError(
        "This PDF is password-protected and cannot be processed.",
        400
      );
    }
    if (
      error instanceof InvalidPDFException ||
      error instanceof FormatError
    ) {
      throw new PdfProcessingError(
        "The uploaded file is not a valid or readable PDF.",
        400
      );
    }

    throw new PdfProcessingError(
      "Failed to extract text from the PDF file.",
      422
    );
  } finally {
    await parser.destroy();
  }
};
