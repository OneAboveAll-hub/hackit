"""PostgreSQL storage layer (via psycopg) with in-memory demo fallback."""
import base64
import hashlib
import hmac
import os
import secrets
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import jwt
from fastapi import HTTPException

DEMO: dict[str, dict[str, dict]] = defaultdict(dict)
_DEMO_JWT_SECRET = secrets.token_urlsafe(32)
SCHEMA_PATH = Path(__file__).resolve().parent.parent / "db" / "schema.sql"


def mode() -> str:
    raw = os.getenv("API_MODE", "demo").strip().lower()
    if raw not in ("demo", "postgres"):
        raise HTTPException(500, f"Invalid API_MODE '{raw}'. Use 'demo' or 'postgres'.")
    return raw


def database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url or "YOUR_PASSWORD" in url:
        raise HTTPException(503, "Configure DATABASE_URL in backend/.env for postgres mode")
    return url


def jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    if mode() == "postgres":
        if not secret or secret.startswith("CHANGE_ME"):
            raise HTTPException(503, "Configure JWT_SECRET in backend/.env for postgres mode")
        return secret
    return secret or _DEMO_JWT_SECRET


def jwt_expires_minutes() -> int:
    try:
        minutes = int(os.getenv("JWT_EXPIRES_MINUTES", "10080"))
        return max(5, minutes)
    except ValueError:
        return 10080


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    n, r, p = 2**14, 8, 1
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=32)
    return "scrypt$%d$%d$%d$%s$%s" % (
        n,
        r,
        p,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, n_s, r_s, p_s, salt_b64, hash_b64 = stored_hash.split("$")
        if algo != "scrypt":
            return False
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(hash_b64.encode("ascii"))
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=jwt_expires_minutes())).timestamp()),
    }
    return jwt.encode(payload, jwt_secret(), algorithm="HS256")


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, jwt_secret(), algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired session")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize(value):
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _normalize(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_normalize(v) for v in value]
    return value


def _public_user(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "email": row["email"],
        "full_name": row.get("full_name") or "",
        "created_at": _normalize(row.get("created_at")),
    }


def _parse_uuid(value: str) -> str | None:
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError):
        return None


def _connect():
    try:
        import psycopg
        from psycopg.rows import dict_row
    except ImportError:
        raise HTTPException(503, "psycopg is not installed. Run pip install -r requirements.txt")
    try:
        return psycopg.connect(database_url(), row_factory=dict_row, connect_timeout=10)
    except Exception:
        raise HTTPException(503, "Database unavailable")


def init_db() -> None:
    if mode() != "postgres":
        return
    sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()


def reset_demo() -> None:
    DEMO.clear()


# --- Auth ---

def signup_user(email: str, password: str, full_name: str = "") -> dict:
    normalized_email = email.strip().lower()
    display_name = full_name.strip() or normalized_email.split("@")[0]
    pw_hash = hash_password(password)

    if mode() == "demo":
        for existing in DEMO["users"].values():
            if existing["email"] == normalized_email:
                raise HTTPException(409, "An account with this email already exists")
        user_row = {
            "id": str(uuid4()),
            "email": normalized_email,
            "full_name": display_name,
            "password_hash": pw_hash,
            "created_at": _now_iso(),
        }
        DEMO["users"][user_row["id"]] = user_row
    else:
        import psycopg

        try:
            with _connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO public.users (email, full_name, password_hash)
                        VALUES (%s, %s, %s)
                        RETURNING id, email, full_name, created_at
                        """,
                        (normalized_email, display_name, pw_hash),
                    )
                    user_row = cur.fetchone()
                conn.commit()
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, "An account with this email already exists")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(503, "Database unavailable")

    user = _public_user(user_row)
    token = create_access_token(user["id"], user["email"])
    return {"user": user, "access_token": token, "token_type": "bearer"}


def login_user(email: str, password: str) -> dict:
    normalized_email = email.strip().lower()
    if mode() == "demo":
        user_row = next(
            (u for u in DEMO["users"].values() if u["email"] == normalized_email),
            None,
        )
    else:
        try:
            with _connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, email, full_name, password_hash, created_at
                        FROM public.users
                        WHERE email = %s
                        LIMIT 1
                        """,
                        (normalized_email,),
                    )
                    user_row = cur.fetchone()
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(503, "Database unavailable")

    if not user_row or not verify_password(password, user_row["password_hash"]):
        raise HTTPException(401, "Invalid email or password")

    user = _public_user(user_row)
    token = create_access_token(user["id"], user["email"])
    return {"user": user, "access_token": token, "token_type": "bearer"}


def get_user_by_id(user_id: str) -> dict | None:
    if mode() == "demo":
        row = DEMO["users"].get(user_id)
        return _public_user(row) if row else None
    parsed = _parse_uuid(user_id)
    if not parsed:
        return None
    try:
        with _connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, email, full_name, created_at
                    FROM public.users
                    WHERE id = %s
                    LIMIT 1
                    """,
                    (parsed,),
                )
                row = cur.fetchone()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Database unavailable")
    return _public_user(row) if row else None


def authenticate(authorization: str | None) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Authorization Bearer access token required")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(401, "Authorization Bearer access token required")
    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(401, "Invalid or expired session")
    user = get_user_by_id(str(user_id))
    if not user:
        raise HTTPException(401, "Invalid or expired session")
    return user


# --- Farms ---

def list_farms(owner_id: str) -> list[dict]:
    if mode() == "demo":
        rows = [r for r in DEMO["farms"].values() if r["owner_id"] == owner_id]
        rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
        return [_normalize(r) for r in rows]
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, name, location, crop, soil, area, sown, water_source, created_at
                FROM public.farms
                WHERE owner_id = %s
                ORDER BY created_at DESC
                """,
                (owner_id,),
            )
            return [_normalize(r) for r in cur.fetchall()]


def get_farm(owner_id: str, farm_id: str) -> dict | None:
    if mode() == "demo":
        row = DEMO["farms"].get(farm_id)
        if not row or row["owner_id"] != owner_id:
            return None
        return _normalize(row)
    parsed = _parse_uuid(farm_id)
    if not parsed:
        return None
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, name, location, crop, soil, area, sown, water_source, created_at
                FROM public.farms
                WHERE id = %s AND owner_id = %s
                LIMIT 1
                """,
                (parsed, owner_id),
            )
            row = cur.fetchone()
    return _normalize(row) if row else None


def create_farm(owner_id: str, data: dict) -> dict:
    if mode() == "demo":
        row = {
            "id": str(uuid4()),
            "owner_id": owner_id,
            "name": data["name"],
            "location": data["location"],
            "crop": data["crop"],
            "soil": data["soil"],
            "area": float(data["area"]),
            "sown": data["sown"],
            "water_source": data.get("water_source"),
            "created_at": _now_iso(),
        }
        DEMO["farms"][row["id"]] = row
        return _normalize(row)
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.farms (owner_id, name, location, crop, soil, area, sown, water_source)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, owner_id, name, location, crop, soil, area, sown, water_source, created_at
                """,
                (
                    owner_id,
                    data["name"],
                    data["location"],
                    data["crop"],
                    data["soil"],
                    data["area"],
                    data["sown"],
                    data.get("water_source"),
                ),
            )
            row = cur.fetchone()
        conn.commit()
    return _normalize(row)


def update_farm(owner_id: str, farm_id: str, data: dict) -> dict | None:
    if mode() == "demo":
        row = DEMO["farms"].get(farm_id)
        if not row or row["owner_id"] != owner_id:
            return None
        row.update(
            {
                "name": data["name"],
                "location": data["location"],
                "crop": data["crop"],
                "soil": data["soil"],
                "area": float(data["area"]),
                "sown": data["sown"],
                "water_source": data.get("water_source"),
            }
        )
        return _normalize(row)
    parsed = _parse_uuid(farm_id)
    if not parsed:
        return None
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE public.farms
                SET name = %s, location = %s, crop = %s, soil = %s, area = %s, sown = %s, water_source = %s
                WHERE id = %s AND owner_id = %s
                RETURNING id, owner_id, name, location, crop, soil, area, sown, water_source, created_at
                """,
                (
                    data["name"],
                    data["location"],
                    data["crop"],
                    data["soil"],
                    data["area"],
                    data["sown"],
                    data.get("water_source"),
                    parsed,
                    owner_id,
                ),
            )
            row = cur.fetchone()
        conn.commit()
    return _normalize(row) if row else None


# --- Farm Items (Tasks & Observations) ---

def list_farm_items(owner_id: str, farm_id: str) -> list[dict]:
    if mode() == "demo":
        rows = [
            r
            for r in DEMO["farm_items"].values()
            if r["owner_id"] == owner_id and r["farm_id"] == farm_id
        ]
        rows.sort(key=lambda r: (r.get("day", ""), r.get("time", ""), r.get("created_at", "")), reverse=True)
        return [_normalize(r) for r in rows]
    parsed = _parse_uuid(farm_id)
    if not parsed:
        return []
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, farm_id, type, category, text, day, time, done, completed_at, created_at
                FROM public.farm_items
                WHERE owner_id = %s AND farm_id = %s
                ORDER BY day DESC, created_at DESC
                """,
                (owner_id, parsed),
            )
            return [_normalize(r) for r in cur.fetchall()]


def create_farm_item(owner_id: str, farm_id: str, data: dict) -> dict:
    done = data["done"] if data.get("done") is not None else data["type"] == "Observation"
    completed_at = _now_iso() if done else None
    if mode() == "demo":
        row = {
            "id": str(uuid4()),
            "owner_id": owner_id,
            "farm_id": farm_id,
            "type": data["type"],
            "category": data["category"],
            "text": data["text"],
            "day": data["day"],
            "time": data["time"],
            "done": bool(done),
            "completed_at": completed_at,
            "created_at": _now_iso(),
        }
        DEMO["farm_items"][row["id"]] = row
        return _normalize(row)
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.farm_items (owner_id, farm_id, type, category, text, day, time, done, completed_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, owner_id, farm_id, type, category, text, day, time, done, completed_at, created_at
                """,
                (
                    owner_id,
                    farm_id,
                    data["type"],
                    data["category"],
                    data["text"],
                    data["day"],
                    data["time"],
                    bool(done),
                    completed_at,
                ),
            )
            row = cur.fetchone()
        conn.commit()
    return _normalize(row)


def update_farm_item(owner_id: str, farm_id: str, item_id: str, done: bool) -> dict | None:
    completed_at = _now_iso() if done else None
    if mode() == "demo":
        row = DEMO["farm_items"].get(item_id)
        if not row or row["owner_id"] != owner_id or row["farm_id"] != farm_id:
            return None
        row["done"] = bool(done)
        row["completed_at"] = completed_at
        return _normalize(row)
    parsed_farm = _parse_uuid(farm_id)
    parsed_item = _parse_uuid(item_id)
    if not parsed_farm or not parsed_item:
        return None
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE public.farm_items
                SET done = %s, completed_at = %s
                WHERE id = %s AND farm_id = %s AND owner_id = %s
                RETURNING id, owner_id, farm_id, type, category, text, day, time, done, completed_at, created_at
                """,
                (bool(done), completed_at, parsed_item, parsed_farm, owner_id),
            )
            row = cur.fetchone()
        conn.commit()
    return _normalize(row) if row else None


# --- Farm Activities (Event timeline) ---

def list_activities(owner_id: str, limit: int = 100) -> list[dict]:
    if mode() == "demo":
        rows = [r for r in DEMO["farm_activities"].values() if r["owner_id"] == owner_id]
        rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
        return [_normalize(r) for r in rows[:limit]]
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, kind, summary, data, image_key, created_at
                FROM public.farm_activities
                WHERE owner_id = %s
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (owner_id, limit),
            )
            return [_normalize(r) for r in cur.fetchall()]


def get_activity(owner_id: str, event_id: str) -> dict | None:
    if mode() == "demo":
        row = DEMO["farm_activities"].get(event_id)
        if not row or row["owner_id"] != owner_id:
            return None
        return _normalize(row)
    parsed = _parse_uuid(event_id)
    if not parsed:
        return None
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, owner_id, kind, summary, data, image_key, created_at
                FROM public.farm_activities
                WHERE id = %s AND owner_id = %s
                LIMIT 1
                """,
                (parsed, owner_id),
            )
            row = cur.fetchone()
    return _normalize(row) if row else None


def log_activity(
    owner_id: str,
    kind: str,
    summary: str,
    data: dict,
    image_key: str | None = None,
    event_id: str | None = None,
) -> dict:
    row_id = event_id or str(uuid4())
    clean_summary = summary[:1000]
    if mode() == "demo":
        row = {
            "id": row_id,
            "owner_id": owner_id,
            "kind": kind,
            "summary": clean_summary,
            "data": data,
            "image_key": image_key,
            "created_at": _now_iso(),
        }
        DEMO["farm_activities"][row_id] = row
        return _normalize(row)
    from psycopg.types.json import Jsonb

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.farm_activities (id, owner_id, kind, summary, data, image_key)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, owner_id, kind, summary, data, image_key, created_at
                """,
                (row_id, owner_id, kind, clean_summary, Jsonb(data), image_key),
            )
            row = cur.fetchone()
        conn.commit()
    return _normalize(row)
