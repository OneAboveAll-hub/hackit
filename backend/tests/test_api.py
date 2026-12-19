import io
import os
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image
import pytest

os.environ["API_MODE"] = "demo"
from app import store
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_demo(tmp_path, monkeypatch):
    store.reset_demo()
    monkeypatch.setenv("API_MODE", "demo")
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))


def _auth_header(email="farmer@example.com", password="password123", name="Test Farmer"):
    resp = client.post(
        "/api/auth/signup",
        json={"email": email, "password": password, "full_name": name},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == email.lower()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def test_auth_signup_login_me_and_errors():
    headers, user = _auth_header("Ravi@Example.com", "strongpass1", "Ravi")

    dup = client.post(
        "/api/auth/signup",
        json={"email": "ravi@example.com", "password": "strongpass1"},
    )
    assert dup.status_code == 409

    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "ravi@example.com", "password": "wrongpassword"},
    )
    assert bad_pw.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "ravi@example.com", "password": "strongpass1"},
    )
    assert login.status_code == 200, login.text
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["id"] == user["id"]
    assert me.json()["full_name"] == "Ravi"

    assert client.get("/api/farms").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer bad"}).status_code == 401


def test_farm_activity_flow_and_user_isolation():
    headers_a, _ = _auth_header("a@example.com")
    headers_b, _ = _auth_header("b@example.com")

    payload = {
        "name": "East Field",
        "location": "Guntur, Andhra Pradesh",
        "crop": "Rice",
        "soil": "Clay loam",
        "area": 4.5,
        "sown": "2026-11-01",
        "water_source": "Canal",
    }
    response = client.post("/api/farms", json=payload, headers=headers_a)
    assert response.status_code == 201, response.text
    fid = response.json()["id"]

    assert any(f["id"] == fid for f in client.get("/api/farms", headers=headers_a).json())
    assert client.get("/api/farms", headers=headers_b).json() == []
    assert client.get(f"/api/farms/{fid}/activities", headers=headers_b).status_code == 404

    modified = client.patch(
        f"/api/farms/{fid}",
        json={**payload, "area": 5},
        headers=headers_a,
    )
    assert modified.status_code == 200
    assert float(modified.json()["area"]) == 5

    item = client.post(
        f"/api/farms/{fid}/activities",
        json={
            "type": "Task",
            "category": "Irrigation",
            "text": "Check drains",
            "day": "2026-12-19",
            "time": "14:00",
        },
        headers=headers_a,
    )
    assert item.status_code == 201, item.text
    assert item.json()["done"] is False
    activity_id = item.json()["id"]

    assert client.get(f"/api/farms/{fid}/activities", headers=headers_a).json()[0]["text"] == "Check drains"
    toggled = client.patch(
        f"/api/farms/{fid}/activities/{activity_id}",
        json={"done": True},
        headers=headers_a,
    )
    assert toggled.status_code == 200
    assert toggled.json()["done"] is True
    assert toggled.json()["completed_at"] is not None


def test_health_and_image_upload_owner_only():
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["mode"] == "demo"
    assert health.json()["storage"] == "in_memory_demo"
    assert client.get("/api/health").status_code == 200

    headers_a, _ = _auth_header("img-a@example.com")
    headers_b, _ = _auth_header("img-b@example.com")

    invalid = client.post(
        "/api/disease-analysis",
        data={"crop_type": "Rice"},
        files={"image": ("bad.jpg", b"not-a-photo", "image/jpeg")},
        headers=headers_a,
    )
    assert invalid.status_code == 422

    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(34, 139, 34)).save(buf, format="PNG")
    valid = client.post(
        "/api/disease-analysis",
        data={"crop_type": "Rice"},
        files={"image": ("leaf.png", buf.getvalue(), "image/png")},
        headers=headers_a,
    )
    assert valid.status_code == 200, valid.text
    data = valid.json()
    assert data["analysis_status"] == "model_not_configured"
    assert data["image_url"].startswith("/api/uploads/")

    own_img = client.get(data["image_url"], headers=headers_a)
    assert own_img.status_code == 200
    assert own_img.headers["content-type"] == "image/jpeg"

    other_img = client.get(data["image_url"], headers=headers_b)
    assert other_img.status_code == 404


def test_assistant_contract():
    result = client.post(
        "/api/chat",
        json={"message": "Hello", "language": "te", "farm": {"crop": "Rice"}, "history": []},
    )
    assert result.status_code == 200
    assert isinstance(result.json()["reply"], str)
    assert result.json()["reply"].strip()
    assert result.json()["ai_enabled"] is False


def test_postgres_config_guards(monkeypatch):
    monkeypatch.setenv("API_MODE", "postgres")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("JWT_SECRET", raising=False)
    resp = client.post("/api/auth/login", json={"email": "x@example.com", "password": "password123"})
    assert resp.status_code == 503
    assert Path(store.SCHEMA_PATH).is_file()


def test_weather_query_validation(monkeypatch):
    from app import main as app_main

    resp = client.get("/api/weather")
    assert resp.status_code == 422

    async def fake_coords(lat, lon, label=None):
        return {
            "location": label or f"{lat},{lon}",
            "latitude": lat,
            "longitude": lon,
            "current": {"temperature_2m": 30},
            "daily": {"time": []},
            "source": "Open-Meteo",
            "sample": False,
        }

    monkeypatch.setattr(app_main, "forecast_by_coords", fake_coords)
    ok = client.get("/api/weather?lat=16.3&lon=80.4&label=Guntur")
    assert ok.status_code == 200
    assert ok.headers.get("cache-control") == "no-store"
    assert ok.json()["location"] == "Guntur"
