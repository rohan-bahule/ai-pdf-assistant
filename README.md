# AI-Powered PDF Assistant

A full-stack application that enables users to upload PDF documents and ask natural-language questions using **Retrieval-Augmented Generation (RAG)** with Google Gemini and ChromaDB. Answers are grounded in retrieved document chunks with page-level citations and user-specific data isolation.

## Features

- **PDF Processing:** Validates PDF uploads (10 MB limit), extracts text page-wise, and creates overlapping chunks.
- **Semantic Search:** Generates embeddings using Gemini and retrieves relevant chunks from ChromaDB.
- **AI-Powered Q&A:** Uses Gemini to generate context-aware answers grounded in uploaded documents.
- **Page Citations:** Provides source references with page and chunk numbers.
- **Data Isolation:** Keeps documents, embeddings, and chat records isolated by user.
- **Document Management:** Supports uploading, listing, reprocessing, and deleting documents with complete data cleanup.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Axios |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| PDF Processing | Multer, pdf-parse |
| AI & Embeddings | Google Gemini, `@google/genai` |
| Vector Database | ChromaDB |

## Architecture

### PDF Upload & Indexing

1. Validate and upload the PDF using Multer.
2. Extract text page-wise and split it into overlapping chunks.
3. Generate 3,072-dimensional embeddings using `gemini-embedding-001`.
4. Store embeddings, text, and metadata in ChromaDB.

### Question Answering (RAG)

1. Convert the user's question into an embedding.
2. Retrieve the top relevant chunks from ChromaDB using cosine distance, filtered by `userId` and `documentId`.
3. Pass relevant context to Gemini (`gemini-3.5-flash-lite`) to generate an answer.
4. Return the answer with source citations and save the conversation in MongoDB.

A fallback response is returned when no chunks meet the configured cosine distance threshold (0.42).

## Project Structure

```text
AI-PDF-Assistant/
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── uploads/
│   ├── .env.example
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── services/
│   └── .env.example
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB
- ChromaDB
- Google Gemini API key

### 1. Install Dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure Environment Variables

Create `backend/.env` using `backend/.env.example`:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/ai-pdf-assistant
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
CHROMA_URL=http://localhost:8000
CLIENT_URL=http://localhost:5173
```

Create `frontend/.env` using `frontend/.env.example`:

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Start Services

Start MongoDB, then run ChromaDB, backend, and frontend in separate terminals.

**ChromaDB:**

```bash
docker run -p 8000:8000 -v ./chroma_data:/data chromadb/chroma
```

**Backend:**

```bash
cd backend
npm run dev
```

**Frontend:**

```bash
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Author

**Rohan Bahule**  
Computer Engineering | Pune Institute of Computer Technology

---

⭐ If you find this project useful, consider giving the repository a star.