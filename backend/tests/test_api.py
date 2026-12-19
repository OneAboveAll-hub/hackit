import os
os.environ["API_MODE"] = "demo"
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_farm_activity_flow():
    payload = {"name":"East Field","location":"Guntur, Andhra Pradesh","crop":"Rice","soil":"Clay loam","area":4.5,"sown":"2026-11-01"}
    response = client.post("/api/farms", json=payload)
    assert response.status_code == 201, response.text
    fid = response.json()["id"]
    assert any(f["id"] == fid for f in client.get("/api/farms").json())
    modified = client.patch("/api/farms/" + fid, json={**payload,"area":5})
    assert float(modified.json()["area"]) == 5
    item = client.post("/api/farms/"+fid+"/activities", json={"type":"Task","category":"Irrigation","text":"Check drains","day":"2026-12-19","time":"14:00"})
    assert item.status_code == 201, item.text
    assert item.json()["done"] is False
    activity_id = item.json()["id"]
    assert client.get("/api/farms/"+fid+"/activities").json()[0]["text"] == "Check drains"
    assert client.patch("/api/farms/"+fid+"/activities/"+activity_id, json={"done":True}).json()["done"] is True

def test_bad_image_and_health():
    assert client.get("/health").json()["mode"] == "demo"
    invalid = client.post("/api/disease-analysis", data={"crop_type":"Rice"}, files={"image":("bad.jpg",b"not-a-photo","image/jpeg")})
    assert invalid.status_code == 422

def test_assistant_contract():
    result = client.post("/api/chat", json={"message":"Hello","language":"te","farm":{"crop":"Rice"},"history":[]})
    assert result.status_code == 200
    assert isinstance(result.json()["reply"],str)
    assert result.json()["ai_enabled"] is False
