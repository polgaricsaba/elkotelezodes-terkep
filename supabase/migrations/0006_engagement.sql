-- =========================================================
-- Elköteleződés-mérés (engagement) — séma
--
-- Külön modul az attitűd-teszt mellett, `att_eng_` prefixszel. A meglévő
-- att_groups hierarchiára és att_app_users szerepkörökre épül, de a válaszok
-- és a kiértékelés teljesen különállók — más a mérési logika:
--
--   attitűd-teszt      engagement
--   ─────────────      ──────────
--   ipsatív (páros)    Likert 1–5 / eNPS 0–10
--   +1 pont / választás átlagolt skálapontszám
--   személyhez kötött  ANONIM, csak csoportszinten
--   eseti kitöltés     ismétlődő hullámok, idősor
--
-- ── MIÉRT ANONIM ───────────────────────────────────────────────────────────
-- Az engagement-kérdések (elismerés hiánya, vezetői bizalom, továbbállási
-- szándék) őszinte megválaszolása feltételezi, hogy a válasz nem köthető
-- vissza a válaszadóhoz. Ezért a kód NEM egy személyhez (att_reps), hanem
-- kizárólag egy CSOPORTHOZ tartozik, és a válasz sem tárolja, melyik kóddal
-- érkezett — a felhasználás tényét a kódon egy külön mező jelzi.
--
-- Következmény, amivel számolni kell: az engagement-eredmény NEM korrelálható
-- egyéni szinten az att_performance_notes-szal vagy az attitűd-profillal,
-- csak csoport-aggregátum szintjén. Ez tudatos csere: a torzítatlan választ
-- fontosabbnak tartjuk az egyéni összevethetőségnél.
--
-- ── ANONIMITÁSI KÜSZÖB ─────────────────────────────────────────────────────
-- Kis csoportnál az "anonim" adat visszafejthető (3 fős csapatban a vezető
-- kitalálja, ki írta a megjegyzést). Ezért az aggregátum csak MIN_GROUP_N
-- (lásd src/lib/engagement.ts) beérkezett válasz felett jelenik meg. Ezt az
-- alkalmazás kényszeríti ki, nem az adatbázis: az admin API aggregálva ad
-- vissza adatot, és a küszöb alatt megtagadja.
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben.
-- =========================================================

-- ── HULLÁMOK ───────────────────────────────────────────────────────────────
-- Egy hullám = egy mérési kör. Kétféle:
--   'alap'   — 12 kérdéses Likert-kérdőív, félévente (diagnosztika)
--   'pulzus' — eNPS + egy nyitott kérdés, negyedévente (trendkövetés)
--
-- A `group_id` null = a hullám minden csoportra szól. Ha ki van töltve, csak
-- az adott csoportra (és annak leszármazottaira) generálható hozzá kód.
create table if not exists public.att_eng_waves (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  kind       text not null check (kind in ('alap', 'pulzus')),
  group_id   uuid references public.att_groups(id) on delete restrict,
  opened_at  timestamptz not null default now(),
  -- null = még nyitva. Lezárás után nem érkezhet be válasz.
  closed_at  timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists att_eng_waves_open_idx
  on public.att_eng_waves (opened_at desc);

-- ── KITÖLTÉSI KÓDOK ────────────────────────────────────────────────────────
-- Szándékosan NINCS rep_id: a kód csak azt hordozza, melyik hullámhoz és
-- melyik csoporthoz tartozik. Az admin annyi kódot generál, ahány fő a
-- csoportban van, és kiosztja őket — hogy melyiket ki kapta, azt az app nem
-- tudja és nem is tárolja.
create table if not exists public.att_eng_codes (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  wave_id    uuid not null references public.att_eng_waves(id) on delete cascade,
  group_id   uuid not null references public.att_groups(id) on delete restrict,
  used_at    timestamptz,               -- null = még nem használt
  created_at timestamptz not null default now()
);

create index if not exists att_eng_codes_wave_idx on public.att_eng_codes (wave_id);

-- ── VÁLASZOK ───────────────────────────────────────────────────────────────
-- Nincs rep_id és nincs code_id sem — a kódra hivatkozás önmagában
-- visszafejtési lehetőség lenne, ha az admin feljegyezte, kinek melyik kódot
-- adta. A dupla kitöltést ezért nem idegen kulcs zárja ki, hanem a kód
-- atomikus lefoglalása (lásd az /api/engagement/submit route-ot):
--   update att_eng_codes set used_at = now() where id = ? and used_at is null
-- Ez egyetlen utasítás, tehát két egyidejű kérésből csak az egyik talál sort.
--
-- `answers`  — 'alap' hullámnál { "<kérdés id>": 1..5 }, pulzusnál {}
-- `scores`   — 'alap' hullámnál dimenziónkénti átlag, pulzusnál {}
-- `enps`     — csak 'pulzus' hullámnál (0–10), egyébként null
-- `comment`  — szabad szöveges válasz; pulzusnál a követő kérdés
create table if not exists public.att_eng_responses (
  id           uuid primary key default gen_random_uuid(),
  wave_id      uuid not null references public.att_eng_waves(id) on delete cascade,
  group_id     uuid not null references public.att_groups(id) on delete restrict,
  answers      jsonb not null default '{}'::jsonb,
  scores       jsonb not null default '{}'::jsonb,
  enps         smallint check (enps between 0 and 10),
  comment      text,
  completed_at timestamptz not null default now()
);

create index if not exists att_eng_responses_wave_idx
  on public.att_eng_responses (wave_id, group_id);

-- A trendnézet hullámok időrendjében olvas, csoportra szűrve.
create index if not exists att_eng_responses_group_idx
  on public.att_eng_responses (group_id, completed_at);

-- =========================================================
-- RLS
--
-- Ugyanaz az alapelv, mint a modul többi részén: minden ÍRÁS a service role
-- kulcsot használó /api route-okon megy át. Itt viszont az OLVASÁS is
-- szigorúbb: a nyers válaszsorokat SENKI nem olvashatja az anon/authenticated
-- kulccsal — sem manager, sem admin. Az aggregátumot a szerveroldali admin
-- API állítja elő, mert csak ott érvényesíthető az anonimitási küszöb.
-- (Ha a kliens közvetlenül olvashatná a sorokat, egy 2 fős csoport válaszai
-- egyenként látszanának, és a küszöb megkerülhető lenne.)
-- =========================================================

alter table public.att_eng_waves     enable row level security;
alter table public.att_eng_codes     enable row level security;
alter table public.att_eng_responses enable row level security;

-- Hullámok: a lista nem érzékeny adat (címke + időpont), minden bejelentkezett
-- felhasználó olvashatja — ez kell az admin/manager hullámválasztóhoz.
drop policy if exists att_eng_waves_select on public.att_eng_waves;
create policy att_eng_waves_select on public.att_eng_waves
  for select to authenticated
  using (true);

-- att_eng_codes és att_eng_responses: szándékosan NINCS select policy.
-- RLS bekapcsolva + policy nélkül = az anon és authenticated kulcs semmit nem
-- lát. A service role (API route) megkerüli az RLS-t, és csak aggregálva ad
-- vissza adatot.

-- =========================================================
-- Ellenőrzés:
-- select label, kind, closed_at from att_eng_waves order by opened_at desc;
-- select w.label, count(r.*) from att_eng_waves w
--   left join att_eng_responses r on r.wave_id = w.id group by 1;
-- =========================================================
