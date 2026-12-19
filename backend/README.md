# AgriShield FastAPI Backend

Backend designed against the frontend V1.5 on `develop`. This PR adds backend files only; frontend components remain unchanged.

## Run locally (Windows)

```cmd
cd backend
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000/docs and test in `API_MODE=demo` without cloud configuration. Demo records are lost on restart. Run tests from `backend/`: `python -m pytest -q`.

## Connect Supabase for shared data

The existing Supabase project is `agri-sense-ai` (`yumxdhmppsaqxkinhxcq`). Its PostgreSQL database contains `farm_activities`, `farms` and `farm_items`; cloud Storage contains a **private** `crop-images` bucket. Enable in `backend/.env`:

```env
API_MODE=supabase
SUPABASE_URL=https://yumxdhmppsaqxkinhxcq.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY_FROM_SUPABASE
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Do not commit `.env`. Only the **publishable** key is used, plus each user's Supabase Auth access token. Do **not** expose Supabase service-role/secret keys. Login in cloud mode uses `POST /api/auth/signup` and `POST /api/auth/login` with `email` and `password`. Confirm email if required. All farm/record/image endpoints require header `Authorization: Bearer <access_token>` in Supabase mode. User-owned access is enforced by RLS.

The existing frontend login is **fake on-screen OTP demo**, NOT a real session, and frontend saves records to `localStorage`. It must be updated separately by the frontend teammate to use real login and call these endpoints.

## Existing frontend fields mapped directly

| Feature | Endpoint | Request |
|---|---|---|
| Add farm | POST /api/farms | JSON `{name,location,crop,soil,area,sown,water_source?}` |
| List farms | GET /api/farms | |
| Edit farm | PATCH /api/farms/{id} | Same JSON |
| Add Task/Observation | POST /api/farms/{id}/activities | JSON `{type,category,text,day,time}` |
| Activity log | GET /api/farms/{id}/activities | Array with `type,category,text,day,time,done` |
| Complete Task | PATCH /api/farms/{id}/activities/{item_id} | JSON `{done:true}` |
| Crop weather | GET /api/weather?location=Guntur,%20Andhra%20Pradesh | Real Open-Meteo forecast |
| Crop care | POST /api/crop-care | JSON `{crop_type,location,soil_type,water_source,farm_id?}` |
| Crop scan | POST /api/disease-analysis | multipart `image`, `crop_type`, optional `farm_id` |
| Generated activity timeline | GET /api/activities | |
| Chat | POST /api/chat | existing Assistant.jsx payload, responds `{reply}` |

Set `VITE_CHAT_URL=http://127.0.0.1:8000/api/chat` in `frontend/.env.local` to activate the existing assistant request flow. The response is deliberately an honest placeholder because no approved LLM is configured.

Frontend wiring needed to make features fully live:
- Replace localStorage-only farm/task management with API calls and stable record IDs.
- Replace fake on-screen OTP login with real Supabase Auth session; use access token in authenticated API requests.
- Change Camera.jsx to retain original file/Blob and send multipart form data; current object URL is only a preview.
- Replace hardcoded demo weather with `/api/weather`.
- Add water-source input to the frontend farm form if needed; frontend currently asks crop, soil, location, area, and sowing date.
- Connect actual vision model and organizer-approved LLM separately; no fabricated disease predictions.

For teammates on separate laptops, `localhost` refers to their own machine; each teammate can run the backend locally or use a deployed API.
