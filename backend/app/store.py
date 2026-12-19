"""Supabase user-JWT REST layer. In-memory demo has no persistent data."""
import os
from collections import defaultdict
from uuid import uuid4
import httpx
from fastapi import HTTPException

DEMO = defaultdict(dict)

def mode():
    return os.getenv("API_MODE", "demo").lower()

def config():
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if not url or not key or key.startswith("YOUR_"):
        raise HTTPException(503, "Configure Supabase environment variables")
    return url, key

async def authenticate(authorization):
    if mode() == "demo":
        return "demo-user", ""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Authorization Bearer access token required")
    token = authorization[7:].strip()
    url, key = config()
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(url + "/auth/v1/user", headers={"apikey": key, "Authorization": "Bearer " + token})
        if response.status_code != 200 or not response.json().get("id"):
            raise HTTPException(401, "Invalid or expired session")
        return response.json()["id"], token
    except httpx.HTTPError:
        raise HTTPException(503, "Authentication service unavailable")

async def auth_request(action, body):
    if mode() == "demo":
        raise HTTPException(409, "Demo authentication is frontend-only; switch to supabase mode")
    url, key = config()
    endpoint = "signup" if action == "signup" else "token?grant_type=password"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url + "/auth/v1/" + endpoint, json=body, headers={"apikey": key, "Content-Type": "application/json"})
        data = response.json()
        if response.status_code >= 400:
            raise HTTPException(response.status_code if response.status_code < 500 else 502, data.get("msg") or data.get("error_description") or data.get("message", "Auth failed"))
        return {"user": data.get("user", data if action == "signup" else None), "access_token": data.get("access_token"), "refresh_token": data.get("refresh_token"), "requires_email_confirmation": action == "signup" and not bool(data.get("access_token"))}
    except httpx.HTTPError:
        raise HTTPException(503, "Authentication service unavailable")

async def table(method, name, token, *, params=None, body=None):
    if mode() == "demo":
        rows = list(DEMO[name].values())
        for k, v in (params or {}).items():
            if k not in ("select", "order", "limit") and isinstance(v, str) and v.startswith("eq."):
                rows = [r for r in rows if str(r.get(k)) == v[3:]]
        if method == "GET":
            return rows[:int((params or {}).get("limit", 100))]
        if method == "POST":
            item = {"id": str(uuid4()), **body}
            DEMO[name][item["id"]] = item
            return [item]
        if method == "PATCH":
            for row in rows:
                row.update(body)
            return rows
    url, key = config()
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.request(method, url + "/rest/v1/" + name, headers={"apikey": key, "Authorization": "Bearer " + token, "Content-Type": "application/json", "Prefer": "return=representation"}, params=params, json=body)
        if response.status_code >= 400:
            raise HTTPException(502, "Database request rejected (" + str(response.status_code) + ")")
        return response.json() if response.content else []
    except httpx.HTTPError:
        raise HTTPException(503, "Database unavailable")
