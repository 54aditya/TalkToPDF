# Talk to PDF

A voice-enabled, RAG (Retrieval-Augmented Generation) powered academic research assistant. This application allows users to upload PDF research papers, index their contents into a vector database, and perform semantic Q&A using both text and voice. The assistant streams back rigorous academic answers with precise page citations and speaks the response back to the user.

---

## Features

1. **Document Ingestion Pipeline (Asynchronous)**:
   - Multi-page PDF text extraction using `pdf-parse`.
   - Semantic text chunking with overlapping windows.
   - High-quality dense vector representations using Gemini `text-embedding-004`.
   - Multi-collection indexing in Qdrant (one collection per document).
   - Automatic document summarization via Gemini `gemini-2.5-flash` on ingestion.
2. **Retrieval-Augmented Generation (RAG) Q&A**:
   - Semantic search across single or multiple documents concurrently.
   - Streamed token-by-token answer generation using Server-Sent Events (SSE).
   - Grounded context prompting with strict citation instructions (document name and page number).
3. **Voice Capability**:
   - **Speech-to-Text (STT)**: Gemini 2.5 Flash multimodal audio transcription.
   - **Text-to-Speech (TTS)**: High-fidelity cloud speech synthesis using ElevenLabs API with local audio synthesis fallback.
4. **Modern UI Dashboard**:
   - Clean, modern dashboard built with React and Tailwind CSS.
   - Document upload status tracker and document library.
   - Voice/Text interactive chat room with live streamed responses and interactive citation nodes.

---

## Tech Stack

### Backend
* **Web Framework**: Express.js (Node.js)
* **Metadata Database**: MongoDB (using native `mongodb` driver)
* **Vector Database**: Qdrant (`@qdrant/js-client-rest`)
* **Task Queue**: BullMQ (with Redis as broker)
* **AI Embeddings & Generation**: Google Gemini API (`@google/generative-ai`)
* **STT & TTS**: Gemini Multimodal STT, ElevenLabs API

### Frontend
* **UI Framework**: React (Vite)
* **Styling**: Tailwind CSS
* **State Management**: Zustand
* **Data Fetching**: TanStack Query (React Query)

---

## Directory Structure

```text
├── backend/
│   ├── app/
│   │   ├── api/            # API endpoints & subrouters (health, auth, documents, chat, voice, sessions)
│   │   ├── core/           # Configuration, exceptions, and logging
│   │   ├── database/       # DB clients (MongoDB, Qdrant) and repository classes
│   │   ├── middleware/     # Custom HTTP middleware (exception handlers)
│   │   ├── services/       # Core service modules (LLM, Embedding, STT, TTS, PDF)
│   │   └── workers/        # Task queue worker definition (BullMQ / tasks.js)
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── layouts/        # Dashboard layout components
│   │   ├── pages/          # App pages (Dashboard, Chat, Login, Register)
│   │   ├── services/       # Fetch client & HTTP wrapper
│   │   ├── store/          # Zustand global stores (auth, chat, documents)
│   │   └── styles/         # CSS design tokens
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
└── docker-compose.yml      # Orchestration for MongoDB, Qdrant, Redis, Backend, Worker, and Frontend
```

---

## Configuration & Environment Variables

Create a `.env` file inside the `backend/` directory based on the following configurations:

```env
PROJECT_NAME="AI Voice Research Assistant"
API_V1_STR="/api/v1"

# Secret Keys
SECRET_KEY="change_this_to_a_secure_random_key_for_production_jwt_generation"

# Databases
MONGODB_URL="mongodb://localhost:27017"
MONGODB_DB_NAME="voice_rag_db"
QDRANT_URL="http://localhost:6333"

# Task Broker
REDIS_URL="redis://localhost:6379/0"

# Storage
UPLOAD_DIR="./uploads"

# AI Credentials
GEMINI_API_KEY="your-gemini-api-key"

# Speech Services
STT_MODEL_NAME="base"
TTS_PROVIDER="elevenlabs" # Use "elevenlabs" for high-fidelity API or local fallback
ELEVENLABS_API_KEY="your-elevenlabs-api-key"
ELEVENLABS_VOICE_ID="zT03pEAEi0VHKciJODfn"
```

---

## Getting Started

### Method 1: Docker Compose (Recommended)

To run the entire ecosystem with a single command:

1. Configure your `backend/.env` file with your `GEMINI_API_KEY`.
2. Run Docker Compose:
   ```bash
   docker compose up --build -d
   ```
   *(or `docker-compose up --build -d` depending on your Docker version)*

3. Access the applications:
   - **Frontend**: `http://localhost`
   - **Backend API Health Check**: `http://localhost:8000/api/v1/health`

---

### Method 2: Local Development Setup

#### 1. Start Services
Ensure local instances of **MongoDB**, **Qdrant**, and **Redis** are running.

#### 2. Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Start the Express backend server:
   ```bash
   npm run dev
   ```
4. Start the background worker (in a separate terminal window inside `backend/`):
   ```bash
   npm run worker
   ```

#### 3. Frontend Setup
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm modules:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to `http://localhost:5173`.
