# AgriShield Frontend

React + Vite frontend connected to the AgriShield FastAPI backend (PostgreSQL or in-memory `demo` mode).

## Run locally

1. Start the backend from `../backend`:

```cmd
uvicorn app.main:app --reload
```

2. Start the frontend from `frontend/`:

```cmd
npm ci
npm run dev
```

Vite proxies `/api` and `/health` requests to `http://127.0.0.1:8000` (configured in `vite.config.js`).

## Environment variables

Copy `.env.example` to `.env.local` if you need to point at a remote API:

```env
VITE_API_URL=https://api.example.com
VITE_CHAT_URL=https://api.example.com/api/chat
```

Leave both unset in local development to use the Vite dev proxy.

## Features wired to the API

- **Authentication** (`Portal.jsx`): real email/password registration & sign-in via `POST /api/auth/signup`, `POST /api/auth/login`, and `GET /api/auth/me` with JWT Bearer sessions.
- **Farms & Activities** (`main.jsx`, `FarmFields.jsx`, `Tasks.jsx`): full CRUD against `/api/farms` and `/api/farms/{id}/activities` using backend UUIDs.
- **Weather** (`main.jsx`): live Open-Meteo forecasts via `GET /api/weather?location=...`.
- **Crop Care** (`main.jsx`): weather-aware assessment via `POST /api/crop-care`.
- **Crop Scan** (`Camera.jsx`, `main.jsx`): retains the real `File`/`Blob` and uploads multipart form data to `POST /api/disease-analysis`. Automated disease classification is not configured yet.
- **Assistant** (`Assistant.jsx`): calls `POST /api/chat` (honest placeholder reply until an approved LLM is connected).
