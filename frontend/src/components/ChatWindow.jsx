import { useEffect, useRef, useState } from "react";
import { askDocumentQuestion, getApiErrorMessage } from "../services/api.js";
import ChatMessage from "./ChatMessage.jsx";

function ChatWindow({ selectedDocument }) {
  const [question, setQuestion] = useState("");
  const [messagesByDoc, setMessagesByDoc] = useState({});
  const [sending, setSending] = useState(false);
  const [inputError, setInputError] = useState("");
  const messagesEndRef = useRef(null);

  const currentDocId = selectedDocument?.id || null;
  const messages = currentDocId ? messagesByDoc[currentDocId] || [] : [];
  const isDocProcessed = selectedDocument?.status === "processed";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending, currentDocId]);

  useEffect(() => {
    setInputError("");
  }, [currentDocId]);

  const appendMessage = (docId, newMessage) => {
    setMessagesByDoc((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] || []), newMessage],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setInputError("");

    if (!selectedDocument) {
      setInputError("Please select a PDF document first.");
      return;
    }

    if (!isDocProcessed) {
      setInputError(
        `This document cannot be queried yet (status: ${selectedDocument.status}).`
      );
      return;
    }

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      setInputError("Please enter a question.");
      return;
    }

    if (sending) return;

    const targetDocId = selectedDocument.id;
    appendMessage(targetDocId, {
      id: `${Date.now()}-user`,
      role: "user",
      content: trimmedQuestion,
    });

    setQuestion("");
    setSending(true);

    try {
      const data = await askDocumentQuestion({
        documentId: targetDocId,
        question: trimmedQuestion,
      });

      appendMessage(targetDocId, {
        id: `${Date.now()}-assistant`,
        role: "assistant",
        content: data.answer,
        sources: data.sources || [],
      });
    } catch (err) {
      const errorMessage = getApiErrorMessage(
        err,
        "Failed to get an answer from the AI assistant."
      );
      appendMessage(targetDocId, {
        id: `${Date.now()}-error`,
        role: "assistant",
        isError: true,
        content: errorMessage,
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(event);
    }
  };

  return (
    <section className="chat-window">
      <div className="chat-header">
        {selectedDocument ? (
          <>
            <div>
              <h2 className="chat-doc-title">{selectedDocument.filename}</h2>
              <span className="chat-doc-subtitle">
                {isDocProcessed
                  ? `${selectedDocument.totalPages} pages · Ready for questions`
                  : `Status: ${selectedDocument.status}`}
              </span>
            </div>
            <span className={`status-pill status-${selectedDocument.status}`}>
              {selectedDocument.status}
            </span>
          </>
        ) : (
          <div>
            <h2 className="chat-doc-title">No Document Selected</h2>
            <span className="chat-doc-subtitle">
              Upload or select a processed PDF from the sidebar to start chatting.
            </span>
          </div>
        )}
      </div>

      <div className="chat-messages">
        {!selectedDocument && (
          <div className="chat-placeholder">
            <p>Select a PDF document on the left to ask natural-language questions.</p>
          </div>
        )}

        {selectedDocument && !isDocProcessed && (
          <div className="alert alert-error">
            {selectedDocument.status === "failed"
              ? selectedDocument.errorMessage ||
                "Processing failed for this PDF. Please upload a valid text-based PDF."
              : "This document is still processing. Please wait until status is processed."}
          </div>
        )}

        {selectedDocument && isDocProcessed && messages.length === 0 && (
          <div className="chat-placeholder">
            <p>
              Ask a question about <strong>{selectedDocument.filename}</strong>. Answers
              include page citations from the document.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {sending && (
          <div className="chat-message-row chat-message-row-assistant">
            <div className="chat-bubble chat-bubble-assistant chat-loading">
              <div className="chat-role-label">AI Assistant</div>
              <p className="chat-text">Searching document &amp; generating answer...</p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form className="chat-input-form" onSubmit={handleSubmit}>
        {inputError && (
          <div className="alert alert-error alert-compact" role="alert">
            {inputError}
          </div>
        )}

        <div className="chat-input-row">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              !selectedDocument
                ? "Select a document first..."
                : !isDocProcessed
                  ? "Document is not ready..."
                  : "Ask a question about this PDF... (Press Enter to send)"
            }
            rows={2}
            disabled={!selectedDocument || !isDocProcessed || sending}
          />
          <button
            type="submit"
            className="btn btn-primary chat-send-btn"
            disabled={
              !selectedDocument ||
              !isDocProcessed ||
              !question.trim() ||
              sending
            }
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default ChatWindow;
