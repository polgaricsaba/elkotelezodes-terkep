-- =========================================================
-- Attitűd-térkép — séma
--
-- Futtasd a kompetenciaterkep Supabase-projektjének (swzbicptlatdeskfwqqc)
-- SQL Editorában. A táblák 'att_' prefixet kapnak, hogy ne ütközzenek a
-- kompetencia-térkép meglévő 'users' / 'evaluations' / 'people' tábláival.
--
-- Az Auth közös: ugyanaz az auth.users, ezért egy manager ugyanazzal az
-- e-mail/jelszó párral lép be mindkét appba. A szerepköreit viszont külön
-- att_app_users tábla tartja, így a két app jogosultsága függetlenül alakítható.
--
-- Eltérés a specifikációtól: a régió nem külön 'regions' tábla, hanem szöveges
-- oszlop CHECK megszorítással. Két fix érték ('Keleti' | 'Nyugati') mellett a
-- lookup tábla csak fölösleges join-okat hozna, és a kompetencia-térkép is így
-- tárolja. Ha valaha bővül a régiók köre, egy migrációval kiemelhető.
-- =========================================================

-- ── SZEREPKÖRÖK ────────────────────────────────────────────────────────────
create table if not exists public.att_app_users (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null,
  role       text not null check (role in ('admin', 'manager')),
  region     text check (region in ('Keleti', 'Nyugati')),
  created_at timestamptz not null default now(),
  -- managernek kötelező a régió, adminnak nincs (mindent lát)
  constraint att_app_users_region_by_role check (
    (role = 'manager' and region is not null) or
    (role = 'admin'   and region is null)
  )
);

-- ── SALES REPEK ────────────────────────────────────────────────────────────
create table if not exists public.att_reps (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null,
  region     text not null check (region in ('Keleti', 'Nyugati')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists att_reps_region_idx on public.att_reps (region);

-- ── BELÉPÉSI KÓDOK ─────────────────────────────────────────────────────────
-- Egy kód egy személyhez tartozik és egyszer használható. Ha elveszett, az
-- admin generál újat ugyanahhoz a rephez — ezért tartozhat több kód is egy
-- rephez, de kitöltés csak a felhasznált kódhoz.
create table if not exists public.att_access_codes (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  rep_id     uuid not null references public.att_reps(id) on delete cascade,
  used_at    timestamptz,               -- null = még nem használt
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists att_access_codes_rep_idx on public.att_access_codes (rep_id);

-- ── EREDMÉNYEK ─────────────────────────────────────────────────────────────
-- Egy rephez több sor is kerülhet (ismételt kitöltés 6-12 hónap múlva),
-- completed_at szerint sorrendezve.
create table if not exists public.att_test_results (
  id             uuid primary key default gen_random_uuid(),
  rep_id         uuid not null references public.att_reps(id) on delete cascade,
  access_code_id uuid references public.att_access_codes(id) on delete set null,
  scores         jsonb not null,   -- {"ON":14,"KI":9,"KA":..,"ME":..,"ST":..,"EGY":..}
  completed_at   timestamptz not null default now()
);

create index if not exists att_test_results_rep_idx on public.att_test_results (rep_id);

-- Egy kódhoz csak EGY kitöltés tartozhat. Az API feltételes UPDATE-tel foglalja
-- le a kódot, de a garanciát az adatbázis adja, ne az alkalmazás: két egyszerre
-- beérkező kérés különben mindkettő átmehetne az ellenőrzésen.
create unique index if not exists att_test_results_code_key
  on public.att_test_results (access_code_id)
  where access_code_id is not null;

-- ── TELJESÍTMÉNY-JEGYZETEK ─────────────────────────────────────────────────
-- Ez épít idővel saját validálási adatot: korrelál-e egy dimenzió a tényleges
-- teljesítménnyel. Enélkül a kérdéssor validálatlan marad.
create table if not exists public.att_performance_notes (
  id           uuid primary key default gen_random_uuid(),
  rep_id       uuid not null references public.att_reps(id) on delete cascade,
  author_id    uuid not null references auth.users(id) on delete cascade,
  note         text,
  metric_label text,            -- pl. "Q3 sell-out %"
  metric_value numeric,
  logged_at    timestamptz not null default now(),
  -- üres jegyzetnek nincs értelme: legalább szöveg vagy mérőszám kell
  constraint att_performance_notes_not_empty check (
    coalesce(nullif(trim(note), ''), '') <> '' or metric_value is not null
  )
);

create index if not exists att_performance_notes_rep_idx
  on public.att_performance_notes (rep_id, logged_at desc);

-- ── LÁTOGATOTTSÁGI NAPLÓ ───────────────────────────────────────────────────
create table if not exists public.att_visit_log (
  id          bigint generated always as identity primary key,
  actor_type  text not null check (actor_type in ('rep', 'manager', 'admin')),
  actor_ref   text,             -- rep esetén a kód, egyébként az e-mail
  path        text not null,
  occurred_at timestamptz not null default now()
);

create index if not exists att_visit_log_time_idx on public.att_visit_log (occurred_at desc);

-- =========================================================
-- RLS
--
-- Alapelv: minden ÍRÁS a service_role kulcsot használó /api route-okon megy át
-- (azok bypasselik az RLS-t), ezért itt csak OLVASÁSI policy-k vannak.
-- Az anon kulccsal senki nem írhat, és csak azt olvashatja, amit alább
-- kifejezetten engedünk.
-- =========================================================

-- Segédfüggvények. SECURITY DEFINER, hogy az att_app_users olvasása ne
-- hivatkozzon vissza az att_app_users saját policy-jára (végtelen rekurzió).
-- A rögzített search_path véd az ellen, hogy egy azonos nevű tábla más sémában
-- eltérítse a függvényt.
create or replace function public.att_current_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from public.att_app_users where id = auth.uid()
$$;

create or replace function public.att_current_region()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select region from public.att_app_users where id = auth.uid()
$$;

revoke execute on function public.att_current_role()   from public, anon;
revoke execute on function public.att_current_region() from public, anon;
grant  execute on function public.att_current_role()   to authenticated;
grant  execute on function public.att_current_region() to authenticated;

alter table public.att_app_users          enable row level security;
alter table public.att_reps               enable row level security;
alter table public.att_access_codes       enable row level security;
alter table public.att_test_results       enable row level security;
alter table public.att_performance_notes  enable row level security;
alter table public.att_visit_log          enable row level security;

-- att_app_users: mindenki a saját sorát látja; az admin mindet.
drop policy if exists att_app_users_select on public.att_app_users;
create policy att_app_users_select on public.att_app_users
  for select to authenticated
  using (id = auth.uid() or public.att_current_role() = 'admin');

-- att_reps: admin mindent, manager csak a saját régióját.
drop policy if exists att_reps_select on public.att_reps;
create policy att_reps_select on public.att_reps
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or (public.att_current_role() = 'manager' and region = public.att_current_region())
  );

-- att_test_results: a hozzá tartozó rep régiója dönt.
drop policy if exists att_test_results_select on public.att_test_results;
create policy att_test_results_select on public.att_test_results
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or exists (
      select 1 from public.att_reps r
      where r.id = att_test_results.rep_id
        and public.att_current_role() = 'manager'
        and r.region = public.att_current_region()
    )
  );

-- att_performance_notes: olvasás a régió szerint; írás a manager saját
-- régiójában, a saját nevében (author_id nem hamisítható).
drop policy if exists att_performance_notes_select on public.att_performance_notes;
create policy att_performance_notes_select on public.att_performance_notes
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or exists (
      select 1 from public.att_reps r
      where r.id = att_performance_notes.rep_id
        and public.att_current_role() = 'manager'
        and r.region = public.att_current_region()
    )
  );

drop policy if exists att_performance_notes_insert on public.att_performance_notes;
create policy att_performance_notes_insert on public.att_performance_notes
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (
      public.att_current_role() = 'admin'
      or exists (
        select 1 from public.att_reps r
        where r.id = att_performance_notes.rep_id
          and public.att_current_role() = 'manager'
          and r.region = public.att_current_region()
      )
    )
  );

-- att_access_codes és att_visit_log: kizárólag admin olvashatja.
-- (A kód birtokában bárki kitölthetne más nevében, ezért a manager sem látja.)
drop policy if exists att_access_codes_select on public.att_access_codes;
create policy att_access_codes_select on public.att_access_codes
  for select to authenticated
  using (public.att_current_role() = 'admin');

drop policy if exists att_visit_log_select on public.att_visit_log;
create policy att_visit_log_select on public.att_visit_log
  for select to authenticated
  using (public.att_current_role() = 'admin');

-- =========================================================
-- Az első admin felvétele
--
-- 1) Supabase → Authentication → Users → "Add user": e-mail + jelszó
--    (pipáld az "Auto Confirm User"-t, különben nem tud belépni).
-- 2) Másold ki a létrejött user UUID-jét, és futtasd:
--
-- insert into public.att_app_users (id, email, full_name, role, region)
-- values ('<AUTH_USER_UUID>', 'polgari.csaba@gmail.com', 'Polgári Csaba', 'admin', null);
--
-- Managerhez ugyanez, role = 'manager' és region = 'Keleti' vagy 'Nyugati'.
-- =========================================================
