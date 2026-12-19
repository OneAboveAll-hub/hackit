"""Open-Meteo Indian city weather lookup."""
import httpx
from fastapi import HTTPException

async def forecast(location: str) -> dict:
    city = location.split(",")[0].strip()
    state = location.split(",")[1].strip().lower() if "," in location else ""
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            geo = await client.get("https://geocoding-api.open-meteo.com/v1/search", params={"name": city, "count": 10, "language": "en", "format": "json", "countryCode": "IN"})
            geo.raise_for_status()
            candidates = geo.json().get("results") or []
            if not candidates:
                raise HTTPException(422, "Location not found")
            match = next((x for x in candidates if state and state in (x.get("admin1") or "").lower()), candidates[0])
            response = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": match["latitude"], "longitude": match["longitude"], "current": "temperature_2m,relative_humidity_2m,wind_speed_10m", "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max", "timezone": "Asia/Kolkata", "forecast_days": 5})
            response.raise_for_status()
            data = response.json()
        return {"location": match["name"] + ", " + match.get("admin1", ""), "latitude": match["latitude"], "longitude": match["longitude"], "current": data.get("current", {}), "daily": data.get("daily", {}), "source": "Open-Meteo", "sample": False}
    except httpx.HTTPError:
        raise HTTPException(503, "Weather service unavailable")
