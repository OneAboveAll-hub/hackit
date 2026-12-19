-- Standalone PostgreSQL schema for AgriShield.
-- Safe to run repeatedly on startup (idempotent).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.farms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
    location TEXT NOT NULL CHECK (length(btrim(location)) BETWEEN 1 AND 120),
    crop TEXT NOT NULL CHECK (length(btrim(crop)) BETWEEN 1 AND 60),
    soil TEXT NOT NULL CHECK (length(btrim(soil)) BETWEEN 1 AND 60),
    area NUMERIC(12, 3) NOT NULL CHECK (area > 0),
    sown DATE NOT NULL,
    water_source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS farms_owner_idx
    ON public.farms (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.farm_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('Task', 'Observation')),
    category TEXT NOT NULL DEFAULT 'General',
    text TEXT NOT NULL CHECK (length(btrim(text)) BETWEEN 1 AND 240),
    day DATE NOT NULL,
    time TEXT NOT NULL DEFAULT '09:00',
    done BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS items_farm_idx
    ON public.farm_items (owner_id, farm_id, day DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.farm_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    summary TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    image_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activities_owner_idx
    ON public.farm_activities (owner_id, created_at DESC);
