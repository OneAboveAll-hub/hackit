"""Open-Meteo live weather lookup by city/location or GPS coordinates."""
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException

GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


async def _fetch_forecast(
    client: httpx.AsyncClient,
    latitude: float,
    longitude: float,
    label: str,
) -> dict:
    response = await client.get(
        FORECAST_URL,
        params={
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code",
            "timezone": "auto",
            "forecast_days": 5,
        },
    )
    response.raise_for_status()
    data = response.json()
    return {
        "location": label,
        "latitude": latitude,
        "longitude": longitude,
        "timezone": data.get("timezone", "auto"),
        "current": data.get("current", {}),
        "daily": data.get("daily", {}),
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "source": "Open-Meteo",
        "sample": False,
    }


async def forecast(location: str) -> dict:
    parts = [p.strip() for p in location.split(",")]
    city = parts[0]
    state = parts[1].lower() if len(parts) > 1 else ""
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            # Prefer Indian locations first (matching farm presets), then fall back globally.
            geo = await client.get(
                GEOCODE_URL,
                params={
                    "name": city,
                    "count": 10,
                    "language": "en",
                    "format": "json",
                    "countryCode": "IN",
                },
            )
            geo.raise_for_status()
            candidates = geo.json().get("results") or []

            if not candidates:
                geo = await client.get(
                    GEOCODE_URL,
                    params={
                        "name": city,
                        "count": 10,
                        "language": "en",
                        "format": "json",
                    },
                )
                geo.raise_for_status()
                candidates = geo.json().get("results") or []

            if not candidates:
                raise HTTPException(422, "Location not found")

            match = next(
                (x for x in candidates if state and state in (x.get("admin1") or "").lower()),
                candidates[0],
            )
            region = match.get("admin1") or match.get("country") or ""
            label = f"{match['name']}, {region}" if region else match["name"]
            return await _fetch_forecast(
                client,
                float(match["latitude"]),
                float(match["longitude"]),
                label,
            )
    except HTTPException:
        raise
    except httpx.HTTPError:
        raise HTTPException(503, "Weather service unavailable")


async def forecast_by_coords(
    latitude: float,
    longitude: float,
    label: str | None = None,
) -> dict:
    display_label = (label or "").strip() or f"Current location ({latitude:.2f}, {longitude:.2f})"
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            return await _fetch_forecast(client, latitude, longitude, display_label)
    except httpx.HTTPError:
        raise HTTPException(503, "Weather service unavailable")
