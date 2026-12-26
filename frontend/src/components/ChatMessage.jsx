function ChatMessage({ message }) {
  const isUser = message.role === "user";
  const isError = message.isError;
  const sources = Array.isArray(message.sources) ? message.sources : [];

  return (
    <div
      className={`chat-message-row ${
        isUser ? "chat-message-row-user" : "chat-message-row-assistant"
      }`}
    >
      <div
        className={`chat-bubble ${
          isUser
            ? "chat-bubble-user"
            : isError
              ? "chat-bubble-error"
              : "chat-bubble-assistant"
        }`}
      >
        <div className="chat-role-label">
          {isUser ? "You" : isError ? "Error" : "AI Assistant"}
        </div>

        <p className="chat-text">{message.content}</p>

        {!isUser && !isError && sources.length > 0 && (
          <div className="citations-container">
            <span className="citations-label">Sources:</span>
            <div className="citations-list">
              {sources.map((source) => (
                <span
                  key={`${source.documentId}_${source.pageNumber}_${source.chunkIndex}`}
                  className="citation-badge"
                  title="Page reference from retrieved PDF chunk (PDF preview not yet enabled)"
                >
                  Page {source.pageNumber} · Chunk {source.chunkIndex + 1}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ChatMessage;
