"""AgriShield REST API backed by PostgreSQL (or in-memory demo mode)."""
import io
import os
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError

from . import store
from .schemas import ActivityIn, ActivityUpdate, ChatIn, CropCareIn, FarmIn, LoginIn, SignupIn
from .weather import forecast, forecast_by_coords

load_dotenv()


@asynccontextmanager
async def lifespan(_: FastAPI):
    store.init_db()
    yield


app = FastAPI(title="AgriShield API", version="0.3.0", lifespan=lifespan)

origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in origins if x.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def upload_root() -> Path:
    configured = os.getenv("UPLOAD_DIR", "uploads").strip() or "uploads"
    root = Path(configured)
    if not root.is_absolute():
        root = Path(__file__).resolve().parent.parent / root
    return root.resolve()


def actor(authorization: str | None = Header(default=None)) -> dict:
    return store.authenticate(authorization)


def own_farm(farm_id: str, user: dict) -> dict:
    farm = store.get_farm(user["id"], farm_id)
    if not farm:
        raise HTTPException(404, "Farm not found or not owned by user")
    return farm


@app.get("/health")
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "mode": store.mode(),
        "storage": "postgresql" if store.mode() == "postgres" else "in_memory_demo",
        "disease_model": "not_configured",
        "chat_model": "placeholder",
    }


@app.post("/api/auth/signup", status_code=201)
def signup(body: SignupIn):
    return store.signup_user(body.email, body.password, body.full_name)


@app.post("/api/auth/login")
def login(body: LoginIn):
    return store.login_user(body.email, body.password)


@app.get("/api/auth/me")
def me(user: dict = Depends(actor)):
    return user


@app.get("/api/farms")
def get_farms(user: dict = Depends(actor)):
    return store.list_farms(user["id"])


@app.post("/api/farms", status_code=201)
def create_farm(body: FarmIn, user: dict = Depends(actor)):
    return store.create_farm(user["id"], body.model_dump(mode="json"))


@app.patch("/api/farms/{farm_id}")
def edit_farm(farm_id: str, body: FarmIn, user: dict = Depends(actor)):
    updated = store.update_farm(user["id"], farm_id, body.model_dump(mode="json"))
    if not updated:
        raise HTTPException(404, "Farm not found or not owned by user")
    return updated


@app.get("/api/farms/{farm_id}/activities")
def get_farm_activities(farm_id: str, user: dict = Depends(actor)):
    own_farm(farm_id, user)
    return store.list_farm_items(user["id"], farm_id)


@app.post("/api/farms/{farm_id}/activities", status_code=201)
def create_activity(farm_id: str, body: ActivityIn, user: dict = Depends(actor)):
    own_farm(farm_id, user)
    return store.create_farm_item(user["id"], farm_id, body.model_dump(mode="json"))


@app.patch("/api/farms/{farm_id}/activities/{activity_id}")
def update_activity(
    farm_id: str,
    activity_id: str,
    body: ActivityUpdate,
    user: dict = Depends(actor),
):
    own_farm(farm_id, user)
    updated = store.update_farm_item(user["id"], farm_id, activity_id, body.done)
    if not updated:
        raise HTTPException(404, "Activity not found")
    return updated


@app.get("/api/activities")
def timeline(user: dict = Depends(actor)):
    return store.list_activities(user["id"], limit=100)


@app.post("/api/activities", status_code=201)
def record_observation(body: ActivityIn, user: dict = Depends(actor)):
    return store.log_activity(user["id"], "farmer_action", body.text, body.model_dump(mode="json"))


@app.get("/api/weather")
async def get_weather(
    response: Response,
    location: str | None = Query(default=None, min_length=2, max_length=120),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    label: str | None = Query(default=None, max_length=120),
):
    response.headers["Cache-Control"] = "no-store"
    if lat is not None and lon is not None:
        return await forecast_by_coords(lat, lon, label)
    if location and location.strip():
        return await forecast(location.strip())
    raise HTTPException(422, "Provide either a location name or both lat and lon coordinates")


@app.post("/api/crop-care")
async def crop_care(body: CropCareIn, user: dict = Depends(actor)):
    if body.farm_id:
        own_farm(body.farm_id, user)
    weather, weather_error = None, None
    try:
        weather = await forecast(body.location)
    except HTTPException as exc:
        weather_error = exc.detail
    suggestions = [
        "Inspect root-zone soil moisture before irrigation.",
        "Check trusted local crop advisories for crop-specific irrigation needs.",
    ]
    rain = None
    if weather:
        values = weather.get("daily", {}).get("precipitation_sum") or []
        rain = round(sum(v or 0 for v in values[:2]), 2)
        if rain > 0:
            suggestions.insert(
                0,
                "Rain is forecast: reassess field drainage and irrigation before watering.",
            )
    result = {
        "crop_type": body.crop_type,
        "soil_type": body.soil_type,
        "water_source": body.water_source,
        "location": body.location,
        "weather": weather,
        "weather_error": weather_error,
        "rain_next_2_days_mm": rain,
        "recommendations": suggestions,
        "advisory": "General guidance, not a crop-specific water quantity. Soil moisture and growth stage are needed.",
    }
    event = store.log_activity(
        user["id"],
        "crop_care",
        "Crop-care assessment for " + body.crop_type,
        result,
    )
    return {**result, "activity_id": event["id"]}


@app.post("/api/disease-analysis")
async def disease_analysis(
    image: UploadFile = File(...),
    crop_type: str = Form(...),
    farm_id: str | None = Form(default=None),
    user: dict = Depends(actor),
):
    if farm_id:
        own_farm(farm_id, user)
    if image.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(415, "JPEG, PNG or WebP required")
    raw = await image.read(10_000_001)
    if len(raw) > 10_000_000:
        raise HTTPException(413, "Maximum upload 10 MB")
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            if img.width * img.height > 30_000_000:
                raise HTTPException(413, "Image dimensions too large")
            img.thumbnail((2048, 2048))
            buf = io.BytesIO()
            img.convert("RGB").save(buf, format="JPEG", quality=80, optimize=True)
            jpeg = buf.getvalue()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(422, "Unreadable crop image")
    if len(jpeg) > 5_000_000:
        raise HTTPException(413, "Image too large after compression")

    event_id = str(uuid4())
    image_key = f"{user['id']}/{event_id}.jpg"
    root = upload_root()
    target = (root / image_key).resolve()
    if root not in target.parents:
        raise HTTPException(400, "Invalid upload path")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(jpeg)

    response = {
        "crop_type": crop_type,
        "analysis_status": "model_not_configured",
        "disease": None,
        "confidence": None,
        "message": "Photo received and saved. Disease classification model is not configured yet; no diagnosis has been made.",
        "image_key": image_key,
        "image_url": f"/api/uploads/{event_id}",
    }
    event = store.log_activity(
        user["id"],
        "disease_analysis",
        "Crop photo uploaded for " + crop_type,
        response,
        image_key=image_key,
        event_id=event_id,
    )
    return {**response, "activity_id": event["id"]}


@app.get("/api/uploads/{event_id}")
def get_upload(event_id: str, user: dict = Depends(actor)):
    event = store.get_activity(user["id"], event_id)
    if not event or not event.get("image_key"):
        raise HTTPException(404, "Image not found")
    root = upload_root()
    target = (root / event["image_key"]).resolve()
    if root not in target.parents or not target.is_file():
        raise HTTPException(404, "Image file not found")
    return FileResponse(target, media_type="image/jpeg")


@app.post("/api/chat")
async def chat(body: ChatIn):
    crop = body.farm.get("crop") or "your crop"
    return {
        "reply": (
            f"I can help review {crop} and your farm records. "
            "The approved AI model is not connected yet. "
            "Use Crop care for weather-based guidance or Crop scan for photo upload."
        ),
        "ai_enabled": False,
        "provider": "placeholder",
    }
