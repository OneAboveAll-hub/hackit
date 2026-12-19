# AgriShield FastAPI Backend

FastAPI backend connected directly to **PostgreSQL** (`psycopg`) with an optional in-memory `demo` mode for local testing without a database. Supabase has been replaced with standalone PostgreSQL storage, salted `scrypt` password hashing, signed JWT authentication, and local crop-image uploads.

## Run locally (Windows)

```cmd
cd backend
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

- Open http://127.0.0.1:8000/docs for interactive API docs.
- Default `.env.example` uses `API_MODE=demo` (in-memory, data resets on restart).
- Run backend tests from `backend/`: `python -m pytest -q`.

## Connect PostgreSQL

1. Create a PostgreSQL database (for example `agrishield`).
2. Update `backend/.env`:

```env
API_MODE=postgres
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/agrishield
JWT_SECRET=YOUR_LONG_RANDOM_SECRET
JWT_EXPIRES_MINUTES=10080
UPLOAD_DIR=uploads
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

3. On startup, the backend automatically runs `backend/db/schema.sql` (idempotent `CREATE TABLE IF NOT EXISTS` statements) to create `users`, `farms`, `farm_items`, and `farm_activities`. You can also run `psql "$DATABASE_URL" -f db/schema.sql` manually.

Do **not** commit `.env` or `uploads/`.

## API Endpoints

| Feature | Endpoint | Auth | Request |
|---|---|---|---|
| Health | `GET /health` or `GET /api/health` | Public | — |
| Register | `POST /api/auth/signup` | Public | `{email, password, full_name?}` |
| Login | `POST /api/auth/login` | Public | `{email, password}` |
| Current user | `GET /api/auth/me` | Bearer | — |
| List farms | `GET /api/farms` | Bearer | — |
| Add farm | `POST /api/farms` | Bearer | `{name, location, crop, soil, area, sown, water_source?}` |
| Edit farm | `PATCH /api/farms/{id}` | Bearer | Same JSON as `POST /api/farms` |
| List tasks/observations | `GET /api/farms/{id}/activities` | Bearer | — |
| Add task/observation | `POST /api/farms/{id}/activities` | Bearer | `{type, category, text, day, time}` |
| Toggle task done | `PATCH /api/farms/{id}/activities/{item_id}` | Bearer | `{done: true}` |
| Timeline | `GET /api/activities` | Bearer | — |
| Log observation | `POST /api/activities` | Bearer | `{type, category, text, day, time}` |
| Weather forecast | `GET /api/weather?location=...` | Public | Real Open-Meteo forecast |
| Crop care | `POST /api/crop-care` | Bearer | `{crop_type, location, soil_type, water_source, farm_id?}` |
| Crop scan upload | `POST /api/disease-analysis` | Bearer | Multipart `image`, `crop_type`, optional `farm_id` |
| Fetch saved scan | `GET /api/uploads/{event_id}` | Bearer | Owner-only JPEG stream |
| Chat assistant | `POST /api/chat` | Public | `{message, language, farm, history}` → `{reply}` |

## Current limitations

- Disease classification (`disease_model: "not_configured"`) and LLM chat (`provider: "placeholder"`) are honest placeholders until approved models are connected.
- Crop photos are validated, resized, and saved under `UPLOAD_DIR` (`backend/uploads/` by default).
