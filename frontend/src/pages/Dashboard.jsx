import { useCallback, useEffect, useState } from "react";
import Navbar from "../components/Navbar.jsx";
import FileUpload from "../components/FileUpload.jsx";
import DocumentList from "../components/DocumentList.jsx";
import ChatWindow from "../components/ChatWindow.jsx";
import {
  deleteDocument,
  getApiErrorMessage,
  getDocuments,
} from "../services/api.js";

function Dashboard() {
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState("");
  const [selectedDocumentId, setSelectedDocumentId] = useState(null);

  const fetchDocuments = useCallback(async (preferredDocId = null) => {
    setLoadingDocs(true);
    setDocsError("");

    try {
      const data = await getDocuments();
      const fetchedDocs = data.documents || [];
      setDocuments(fetchedDocs);

      setSelectedDocumentId((currentSelectedId) => {
        if (
          preferredDocId &&
          fetchedDocs.some((doc) => doc.id === preferredDocId)
        ) {
          return preferredDocId;
        }
        if (
          currentSelectedId &&
          fetchedDocs.some((doc) => doc.id === currentSelectedId)
        ) {
          return currentSelectedId;
        }
        const firstProcessed = fetchedDocs.find(
          (doc) => doc.status === "processed"
        );
        return firstProcessed?.id || fetchedDocs[0]?.id || null;
      });
    } catch (err) {
      setDocsError(getApiErrorMessage(err, "Failed to load documents."));
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleUploadSuccess = async (uploadedDoc) => {
    await fetchDocuments(uploadedDoc?.id || null);
  };

  const handleDeleteDocument = async (docId) => {
    setDocsError("");
    try {
      await deleteDocument(docId);
      setDocuments((prev) => {
        const updated = prev.filter((doc) => doc.id !== docId);
        if (selectedDocumentId === docId) {
          setSelectedDocumentId(updated[0]?.id || null);
        }
        return updated;
      });
    } catch (err) {
      setDocsError(getApiErrorMessage(err, "Failed to delete document."));
    }
  };

  const selectedDocument =
    documents.find((doc) => doc.id === selectedDocumentId) || null;

  return (
    <div className="dashboard-layout">
      <Navbar />
      <main className="dashboard-main">
        <aside className="sidebar">
          <FileUpload onUploadSuccess={handleUploadSuccess} />
          <DocumentList
            documents={documents}
            loading={loadingDocs}
            error={docsError}
            selectedDocumentId={selectedDocumentId}
            onSelectDocument={(doc) => setSelectedDocumentId(doc.id)}
            onDeleteDocument={handleDeleteDocument}
            onRetry={() => fetchDocuments()}
          />
        </aside>
        <ChatWindow selectedDocument={selectedDocument} />
      </main>
    </div>
  );
}

export default Dashboard;
