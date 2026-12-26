import { useState } from "react";

function DocumentList({
  documents,
  loading,
  error,
  selectedDocumentId,
  onSelectDocument,
  onDeleteDocument,
  onRetry,
}) {
  const [deletingId, setDeletingId] = useState(null);

  const handleDeleteClick = async (event, docId) => {
    event.stopPropagation();
    if (!onDeleteDocument || deletingId) return;

    setDeletingId(docId);
    try {
      await onDeleteDocument(docId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="document-list-section">
      <div className="section-header">
        <h2 className="panel-title">Your Documents</h2>
        {!loading && <span className="doc-count">{documents.length}</span>}
      </div>

      {loading && <p className="muted-text">Loading documents...</p>}

      {!loading && error && (
        <div className="alert alert-error alert-compact" role="alert">
          <p>{error}</p>
          {onRetry && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRetry}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {!loading && !error && documents.length === 0 && (
        <p className="empty-state-text">
          No PDFs uploaded yet. Upload a PDF above to get started.
        </p>
      )}

      {!loading && !error && documents.length > 0 && (
        <ul className="document-list">
          {documents.map((doc) => {
            const isSelected = doc.id === selectedDocumentId;
            const formattedDate = doc.createdAt
              ? new Date(doc.createdAt).toLocaleDateString()
              : "";

            return (
              <li
                key={doc.id}
                className={`document-item ${isSelected ? "document-item-selected" : ""}`}
                onClick={() => onSelectDocument(doc)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    onSelectDocument(doc);
                  }
                }}
              >
                <div className="document-item-top">
                  <span className="document-name" title={doc.filename}>
                    {doc.filename}
                  </span>
                  <span className={`status-pill status-${doc.status || "uploaded"}`}>
                    {doc.status || "uploaded"}
                  </span>
                </div>

                <div className="document-item-meta">
                  <span>{formattedDate}</span>
                  {doc.status === "processed" && (
                    <span>
                      {doc.totalPages} {doc.totalPages === 1 ? "page" : "pages"} ·{" "}
                      {doc.totalChunks}{" "}
                      {doc.totalChunks === 1 ? "chunk" : "chunks"}
                    </span>
                  )}
                </div>

                {onDeleteDocument && (
                  <div className="document-item-actions">
                    <button
                      type="button"
                      className="btn-link-danger"
                      onClick={(e) => handleDeleteClick(e, doc.id)}
                      disabled={deletingId === doc.id}
                    >
                      {deletingId === doc.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default DocumentList;
