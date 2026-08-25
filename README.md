# Clinivolve AI Microservice

Clinivolve is a Fastify/TypeScript retrieval-augmented generation (RAG) service for clinic questions. It retrieves tenant-filtered knowledge from Qdrant and uses Google Gemini for embeddings and response generation. Every answer request requires a `clinic_id`, and every vector search applies that clinic as a Qdrant payload filter.

## Prerequisites

- Node.js 22 or newer and npm
- Docker Desktop, including Docker Compose, for local Qdrant
- A Google AI Studio API key with access to the configured Gemini models

## Quick start with Docker

This is the easiest way to run the complete demo. From the repository root:

```bash
npm install
copy .env.example .env
```

Open `.env` and set `GEMINI_API_KEY`. For the Docker Compose workflow, set the Qdrant URL to the Compose service name:

```dotenv
QDRANT_URL=http://qdrant:6333
GEMINI_API_KEY=your-google-ai-studio-key
```

Start the API and Qdrant, then load the sample clinic documents:

```bash
docker compose up --build -d qdrant api
docker compose exec -T api node scripts/seed-demo.mjs
```

### Run `start.bat` on Windows

1. Install and start Docker Desktop. Make sure Docker Compose is available.
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. In `.env`, use the Docker service name for Qdrant:

	```dotenv
	QDRANT_URL=http://qdrant:6333
	```

4. Open PowerShell or Command Prompt in the repository folder, then run:

	```powershell
	.\start.bat
	```

	In Command Prompt, the equivalent command is:

	```bat
	start.bat
	```

	You can also double-click `start.bat` in File Explorer. The script starts the `qdrant` and `api` containers, waits for Qdrant, and loads the demo clinic documents.

`start.bat` requires Git for Windows (Git Bash) or WSL because it delegates to `start.sh`. If it reports that Bash was not found, install Git for Windows or enable WSL, restart the terminal, and run `.\start.bat` again. If it exits with code 1 after Bash is found, confirm Docker Desktop is running and that `.env` exists with a valid `GEMINI_API_KEY`.

The API is available at <http://localhost:3000> and Qdrant at <http://localhost:6333>.

## Run with Node.js during development

Use this workflow when you want `tsx watch` to reload the TypeScript server. Keep Qdrant in Docker, but use the host URL in `.env`:

```dotenv
QDRANT_URL=http://localhost:6333
GEMINI_API_KEY=your-google-ai-studio-key
```

Then run the services in separate terminals:

```bash
docker compose up -d qdrant
npm install
npm run dev
```

The development server listens on `http://localhost:3000`. To seed demo data from the host, run `node scripts/seed-demo.mjs` with `QDRANT_URL=http://localhost:6333` in the environment. The seed script creates or recreates the configured collection when its vector size does not match the selected Gemini embedding model.

In PowerShell, load the two values explicitly before seeding:

```powershell
$env:QDRANT_URL = "http://localhost:6333"
$env:GEMINI_API_KEY = "your-google-ai-studio-key"
node scripts/seed-demo.mjs
```

In Bash, use:

```bash
QDRANT_URL=http://localhost:6333 GEMINI_API_KEY=your-google-ai-studio-key node scripts/seed-demo.mjs
```

## Try the API

Check that the server is running:

```bash
curl http://localhost:3000/health
```

Ask a clinic question:

```bash
curl -X POST http://localhost:3000/v1/answer \
	-H "content-type: application/json" \
	-d '{"clinic_id":"clinic-a","patient_query":"What are your hours?"}'
```

The response contains the clinic ID, generated response, matching sources, and `latency_ms`. The seeded data includes `clinic-a` and `clinic-b`; use the corresponding `clinic_id` to keep retrieval tenant-isolated.

## Configuration

The available settings are defined in `.env.example`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | API port |
| `QDRANT_URL` | `http://localhost:6333` | Qdrant URL; use `http://qdrant:6333` inside Compose |
| `QDRANT_API_KEY` | empty | Optional Qdrant API key |
| `QDRANT_COLLECTION` | `clinic-knowledge` | Collection used for clinic documents |
| `GEMINI_API_KEY` | required | Google AI Studio API key |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Generation model |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding model |
| `GEMINI_BASE_URL` | Google Gemini API URL | Optional Gemini API base URL |

## Verify the project

```bash
npm test
npm run build
```

## Stop the project

`start.bat` starts Docker containers in detached mode, so the script finishes while the API and Qdrant continue running in the background. Pressing `Ctrl+C` after `start.bat` has finished does not stop those containers.

To stop the Docker-based project, open PowerShell or Command Prompt in the repository folder and run:

```bash
docker compose down
```

This stops and removes the `api` and `qdrant` containers while keeping the local Qdrant data volume. Use `docker compose down -v` only when you also want to delete that data.

When running the development server with `npm run dev`, return to the terminal where it is running and press `Ctrl+C`. If the terminal is unavailable, stop the process from the VS Code terminal trash icon or close that terminal. Qdrant is still a Docker container in this workflow, so stop it separately with:

```bash
docker compose stop qdrant
```

To check whether anything is still running:

```bash
docker compose ps
```

## Production notes

- Use managed or private Qdrant storage and a cloud secret manager for API keys.
- Add request authentication and clinic authorization before the answer handler.
- Emit structured logs without raw patient text.
- Replace the regex-based sanitization with a reviewed healthcare PII detector and human-approved policy before production use.
