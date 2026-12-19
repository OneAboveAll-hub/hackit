"""AgriShield REST endpoints matching frontend/src V1.5."""
import io
import os
from datetime import datetime, timezone
from uuid import uuid4
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Query, UploadFile, Depends
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from .schemas import FarmIn, ActivityIn, ActivityUpdate, CropCareIn, ChatIn, Credentials
from .store import authenticate, auth_request, table, config, mode
from .weather import forecast

load_dotenv()
app = FastAPI(title="AgriShield API", version="0.2.0")
origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in origins], allow_credentials=True, allow_methods=["GET","POST","PATCH","PUT","DELETE","OPTIONS"], allow_headers=["Authorization","Content-Type"])

async def actor(authorization: str | None = Header(default=None)):
    return await authenticate(authorization)

async def own_farm(farm_id: str, token: str):
    rows = await table("GET", "farms", token, params={"id": "eq." + farm_id, "select": "*", "limit": 1})
    if not rows:
        raise HTTPException(404, "Farm not found or not owned by user")
    return rows[0]

@app.get("/health")
def health():
    return {"status": "ok", "mode": mode(), "disease_model": "not_configured"}

@app.post("/api/auth/signup")
async def signup(body: Credentials):
    return await auth_request("signup", body.model_dump())

@app.post("/api/auth/login")
async def login(body: Credentials):
    return await auth_request("login", body.model_dump())

@app.get("/api/farms")
async def get_farms(user=Depends(actor)):
    return await table("GET", "farms", user[1], params={"select": "*", "order": "created_at.desc"})

@app.post("/api/farms", status_code=201)
async def create_farm(body: FarmIn, user=Depends(actor)):
    data = body.model_dump(mode="json")
    data["owner_id"] = user[0]
    return (await table("POST", "farms", user[1], body=data))[0]

@app.patch("/api/farms/{farm_id}")
async def edit_farm(farm_id: str, body: FarmIn, user=Depends(actor)):
    await own_farm(farm_id, user[1])
    rows = await table("PATCH", "farms", user[1], params={"id": "eq." + farm_id}, body=body.model_dump(mode="json"))
    return rows[0]

@app.get("/api/farms/{farm_id}/activities")
async def get_farm_activities(farm_id: str, user=Depends(actor)):
    await own_farm(farm_id, user[1])
    return await table("GET", "farm_items", user[1], params={"farm_id": "eq." + farm_id, "select": "*", "order": "created_at.desc"})

@app.post("/api/farms/{farm_id}/activities", status_code=201)
async def create_activity(farm_id: str, body: ActivityIn, user=Depends(actor)):
    await own_farm(farm_id, user[1])
    data = body.model_dump(mode="json")
    data.update({"farm_id": farm_id, "owner_id": user[0], "done": body.done if body.done is not None else body.type == "Observation"})
    return (await table("POST", "farm_items", user[1], body=data))[0]

@app.patch("/api/farms/{farm_id}/activities/{activity_id}")
async def update_activity(farm_id: str, activity_id: str, body: ActivityUpdate, user=Depends(actor)):
    await own_farm(farm_id, user[1])
    rows = await table("PATCH", "farm_items", user[1], params={"id": "eq." + activity_id, "farm_id": "eq." + farm_id}, body={"done": body.done, "completed_at": datetime.now(timezone.utc).isoformat() if body.done else None})
    if not rows:
        raise HTTPException(404, "Activity not found")
    return rows[0]

@app.get("/api/activities")
async def timeline(user=Depends(actor)):
    return await table("GET", "farm_activities", user[1], params={"select": "*", "order": "created_at.desc", "limit": 100})

async def log_event(user, kind, summary, data, image_key=None, event_id=None):
    row = {"owner_id": user[0], "kind": kind, "summary": summary[:1000], "data": data}
    if event_id:
        row["id"] = event_id
    if image_key:
        row["image_key"] = image_key
    return (await table("POST", "farm_activities", user[1], body=row))[0]

@app.post("/api/activities", status_code=201)
async def record_observation(body: ActivityIn, user=Depends(actor)):
    return await log_event(user, "farmer_action", body.text, body.model_dump(mode="json"))

@app.get("/api/weather")
async def get_weather(location: str = Query(min_length=2, max_length=120)):
    return await forecast(location)

@app.post("/api/crop-care")
async def crop_care(body: CropCareIn, user=Depends(actor)):
    if body.farm_id:
        await own_farm(body.farm_id, user[1])
    weather, weather_error = None, None
    try:
        weather = await forecast(body.location)
    except HTTPException as exc:
        weather_error = exc.detail
    suggestions = ["Inspect root-zone soil moisture before irrigation.", "Check trusted local crop advisories for crop-specific irrigation needs."]
    rain = None
    if weather:
        values = weather.get("daily", {}).get("precipitation_sum") or []
        rain = sum(v or 0 for v in values[:2])
        if rain > 0:
            suggestions.insert(0, "Rain is forecast: reassess field drainage and irrigation before watering.")
    result = {"crop_type": body.crop_type, "soil_type": body.soil_type, "water_source": body.water_source, "location": body.location, "weather": weather, "weather_error": weather_error, "rain_next_2_days_mm": rain, "recommendations": suggestions, "advisory": "General guidance, not a crop-specific water quantity. Soil moisture and growth stage are needed."}
    event = await log_event(user, "crop_care", "Crop-care assessment for " + body.crop_type, result)
    return {**result, "activity_id": event["id"]}

@app.post("/api/disease-analysis")
async def disease_analysis(image: UploadFile = File(...), crop_type: str = Form(...), farm_id: str | None = Form(default=None), user=Depends(actor)):
    if farm_id:
        await own_farm(farm_id, user[1])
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
    event_id, image_key = str(uuid4()), None
    if mode() == "supabase":
        image_key = user[0] + "/" + event_id + ".jpg"
        url, key = config()
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                result = await client.post(url + "/storage/v1/object/crop-images/" + image_key, content=jpeg, headers={"apikey": key, "Authorization": "Bearer " + user[1], "Content-Type": "image/jpeg", "x-upsert": "false"})
            if result.status_code >= 400:
                raise HTTPException(502, "Private storage rejected image")
        except httpx.HTTPError:
            raise HTTPException(503, "Image storage unavailable")
    response = {"crop_type": crop_type, "analysis_status": "model_not_configured", "disease": None, "confidence": None, "message": "Photo received. Disease classification is not configured; no diagnosis has been made.", "image_key": image_key}
    event = await log_event(user, "disease_analysis", "Crop photo uploaded for " + crop_type, response, image_key=image_key, event_id=event_id)
    return {**response, "activity_id": event["id"]}

@app.post("/api/chat")
async def chat(body: ChatIn):
    crop = body.farm.get("crop") or "your crop"
    return {"reply": "I can help review " + str(crop) + " and your farm records. The approved AI model is not connected yet. Use Crop care for weather-based guidance or Crop scan for photo upload.", "ai_enabled": False, "provider": "placeholder"}
