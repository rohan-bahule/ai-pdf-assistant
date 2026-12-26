import { useRef, useState } from "react";
import { getApiErrorMessage, uploadDocument } from "../services/api.js";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // Matches backend 10 MB Multer limit

function FileUpload({ onUploadSuccess }) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const validateAndSelectFile = (file) => {
    setError("");
    setSuccess("");

    if (!file) return;

    const isPdfExtension = file.name.toLowerCase().endsWith(".pdf");
    const isPdfMime = file.type === "application/pdf";

    if (!isPdfExtension || (file.type && !isPdfMime)) {
      setSelectedFile(null);
      setError("Only PDF (.pdf) files are allowed.");
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setError("The selected PDF file is empty.");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setError("File size exceeds the 10 MB limit.");
      return;
    }

    setSelectedFile(file);
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    validateAndSelectFile(file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!uploading) setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const file = event.dataTransfer.files?.[0];
    validateAndSelectFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;

    setError("");
    setSuccess("");
    setUploading(true);
    setUploadProgress(0);

    try {
      const data = await uploadDocument(selectedFile, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total
          );
          setUploadProgress(percent);
        }
      });

      setSuccess(data.message || "PDF uploaded and processed successfully.");
      setSelectedFile(null);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      if (onUploadSuccess) {
        await onUploadSuccess(data.document);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to upload and process PDF."));
      if (onUploadSuccess && err?.response?.data?.document) {
        await onUploadSuccess(err.response.data.document);
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="upload-section">
      <h2 className="panel-title">Upload PDF</h2>

      <div
        className={`dropzone ${isDragging ? "dropzone-active" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !uploading && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !uploading) {
            fileInputRef.current?.click();
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          disabled={uploading}
          hidden
        />
        <p className="dropzone-text">
          Drag &amp; drop a PDF here, or <span>browse</span>
        </p>
        <p className="dropzone-hint">PDF only, max 10 MB</p>
      </div>

      {selectedFile && (
        <div className="selected-file-info">
          <span className="selected-file-name" title={selectedFile.name}>
            {selectedFile.name}
          </span>
          <span className="selected-file-size">
            {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
          </span>
        </div>
      )}

      {uploading && (
        <div className="upload-progress">
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <span className="progress-label">
            {uploadProgress < 100
              ? `Uploading (${uploadProgress}%)...`
              : "Extracting text & indexing chunks..."}
          </span>
        </div>
      )}

      {error && (
        <div className="alert alert-error alert-compact" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success alert-compact" role="status">
          {success}
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={handleUpload}
        disabled={!selectedFile || uploading}
      >
        {uploading ? "Processing PDF..." : "Upload & Process PDF"}
      </button>
    </section>
  );
}

export default FileUpload;
