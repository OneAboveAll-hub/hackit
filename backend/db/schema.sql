-- Applied to agri-sense-ai Supabase project on 2026-12-19.
-- New tables used by React farm and activity screens.
create table if not exists public.farms (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 60),
 location text not null check(length(btrim(location)) between 1 and 120),
 crop text not null check(length(btrim(crop)) between 1 and 60),
 soil text not null check(length(btrim(soil)) between 1 and 60),
 area numeric(12,3) not null check(area > 0),
 sown date not null, water_source text,
 created_at timestamptz not null default now()
);
create index if not exists farms_owner_idx on public.farms(owner_id,created_at desc);
alter table public.farms enable row level security;
revoke all on public.farms from public,anon,authenticated;
grant select,insert,update on public.farms to authenticated;
create policy farm_read_own on public.farms for select to authenticated using(owner_id=(select auth.uid()));
create policy farm_insert_own on public.farms for insert to authenticated with check(owner_id=(select auth.uid()));
create policy farm_update_own on public.farms for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create table if not exists public.farm_items (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 farm_id uuid not null references public.farms(id) on delete cascade,
 type text not null check(type in ('Task','Observation')),
 category text not null default 'General',
 text text not null check(length(btrim(text)) between 1 and 240),
 day date not null, time text not null default '09:00',
 done boolean not null default false, completed_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists items_farm_idx on public.farm_items(owner_id,farm_id,day desc);
alter table public.farm_items enable row level security;
revoke all on public.farm_items from public,anon,authenticated;
grant select,insert,update on public.farm_items to authenticated;
create policy item_read_own on public.farm_items for select to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.farms f where f.id=farm_id and f.owner_id=(select auth.uid())));
create policy item_insert_own on public.farm_items for insert to authenticated with check(owner_id=(select auth.uid()) and exists(select 1 from public.farms f where f.id=farm_id and f.owner_id=(select auth.uid())));
create policy item_update_own on public.farm_items for update to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.farms f where f.id=farm_id and f.owner_id=(select auth.uid()))) with check(owner_id=(select auth.uid()) and exists(select 1 from public.farms f where f.id=farm_id and f.owner_id=(select auth.uid())));
