-- =========================================================
-- Csoportok (att_groups): admin által elnevezhető, opcionálisan
-- hierarchikus csoportosítás a fix Keleti/Nyugati régió helyett.
--
-- Miért kellett: a "régió" eddig egy kötött enum volt (csak Keleti/Nyugati),
-- ami csak a sales csapatra volt értelmezhető. Egy második, teljesen más
-- felépítésű csapatnál (fejlesztők, marketing, termék, back office) ez nem
-- működik. A csoport egy szabadon elnevezhető entitás, opcionális szülővel,
-- így pl. létrejöhet egy "Sales" csoport, alatta "Keleti" és "Nyugati", és
-- egy azzal párhuzamos "Diverz csapat" csoport, teljesen más struktúrával.
--
-- A kérdéssor-variáns (sales / altalanos) csoportonként van beállítva: ez
-- dönti el, milyen szövegezésű állításokat lát a kitöltő. A pontozás és a
-- dimenziók a két variánsban AZONOSAK (csak a szöveg más), ezért a
-- hőtérképen, radaron mindenki összevethető, variánstól függetlenül.
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben.
-- =========================================================

create table if not exists public.att_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  parent_id  uuid references public.att_groups(id) on delete restrict,
  instrument text not null default 'sales' check (instrument in ('sales', 'altalanos')),
  created_at timestamptz not null default now(),
  -- Egy csoport nem lehet a saját szülője. Mélyebb ciklusok (A→B→A) elleni
  -- védelem nincs itt — az admin felület csak nem-leszármazott csoportot
  -- kínál fel szülőnek, és a tábla mérete (kézzel kezelt, néhány tíz sor)
  -- nem indokolja a rekurzív trigger komplexitását.
  constraint att_groups_not_own_parent check (id <> parent_id)
);

create index if not exists att_groups_parent_idx on public.att_groups (parent_id);

-- ── Kezdő csoportok: a meglévő sales struktúra átemelve ────────────────────
insert into public.att_groups (name, parent_id, instrument)
values ('Sales', null, 'sales')
on conflict (name) do nothing;

insert into public.att_groups (name, parent_id, instrument)
select 'Keleti', g.id, 'sales' from public.att_groups g where g.name = 'Sales'
on conflict (name) do nothing;

insert into public.att_groups (name, parent_id, instrument)
select 'Nyugati', g.id, 'sales' from public.att_groups g where g.name = 'Sales'
on conflict (name) do nothing;

-- ── att_reps: region szöveg → group_id ──────────────────────────────────────
alter table public.att_reps add column if not exists group_id uuid references public.att_groups(id) on delete restrict;

update public.att_reps r
set group_id = g.id
from public.att_groups g
where r.group_id is null and g.name = r.region;

alter table public.att_reps alter column group_id set not null;

create index if not exists att_reps_group_idx on public.att_reps (group_id);

-- ── att_app_users: region szöveg → group_id (manager scope) ────────────────
alter table public.att_app_users add column if not exists group_id uuid references public.att_groups(id) on delete restrict;

update public.att_app_users u
set group_id = g.id
from public.att_groups g
where u.group_id is null and u.role = 'manager' and g.name = u.region;

alter table public.att_app_users
  add constraint att_app_users_group_by_role check (
    (role = 'manager' and group_id is not null) or
    (role = 'admin' and group_id is null)
  );

create index if not exists att_app_users_group_idx on public.att_app_users (group_id);

-- ── Régi, region-re épülő policy-k eldobása ─────────────────────────────────
-- Ezeknek a droppolása azért kell IDE, a region oszlop törlése elé: a policy
-- definíciók a region oszlopra hivatkoznak, Postgres addig nem engedi
-- dropolni az oszlopot, amíg függ tőle egy policy.
drop policy if exists att_reps_select on public.att_reps;
drop policy if exists att_test_results_select on public.att_test_results;
drop policy if exists att_performance_notes_select on public.att_performance_notes;
drop policy if exists att_performance_notes_insert on public.att_performance_notes;

-- A column dropolása magával viszi a rajta lévő CHECK-et is (region enum,
-- region_by_role), nincs külön teendő.
alter table public.att_reps drop column region;
alter table public.att_app_users drop column region;

-- ── RLS segédfüggvény: régió → csoport ──────────────────────────────────────
-- Az att_current_region() helyébe lép. A manager scope-ja most közvetlen
-- group_id-egyezés, NEM hierarchikus: ha egy manager a "Sales" szülő-
-- csoporthoz van rendelve, egyelőre nem látja automatikusan a "Keleti" és
-- "Nyugati" alá tartozó repeket. A régióvezetői nézet még nincs megépítve,
-- ezért ez most nem okoz gyakorlati problémát — ha majd megépül, a
-- hierarchikus scope-hoz ezt a függvényt egy rekurzív CTE-vel kell bővíteni.
drop function if exists public.att_current_region();

create or replace function public.att_current_group_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select group_id from public.att_app_users where id = auth.uid()
$$;

revoke execute on function public.att_current_group_id() from public, anon;
grant  execute on function public.att_current_group_id() to authenticated;

-- ── RLS policy-k frissítése (region → group_id) ─────────────────────────────
drop policy if exists att_reps_select on public.att_reps;
create policy att_reps_select on public.att_reps
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or (public.att_current_role() = 'manager' and group_id = public.att_current_group_id())
  );

drop policy if exists att_test_results_select on public.att_test_results;
create policy att_test_results_select on public.att_test_results
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or exists (
      select 1 from public.att_reps r
      where r.id = att_test_results.rep_id
        and public.att_current_role() = 'manager'
        and r.group_id = public.att_current_group_id()
    )
  );

drop policy if exists att_performance_notes_select on public.att_performance_notes;
create policy att_performance_notes_select on public.att_performance_notes
  for select to authenticated
  using (
    public.att_current_role() = 'admin'
    or exists (
      select 1 from public.att_reps r
      where r.id = att_performance_notes.rep_id
        and public.att_current_role() = 'manager'
        and r.group_id = public.att_current_group_id()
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
          and r.group_id = public.att_current_group_id()
      )
    )
  );

-- ── att_groups saját RLS-e ──────────────────────────────────────────────────
-- A csoportnevek és a hierarchia nem érzékeny adat (nincs benne személy),
-- ezért minden bejelentkezett felhasználó olvashatja — ez kell a
-- kódgenerálás csoport-választójához és a jövőbeni régióvezetői nézethez is.
alter table public.att_groups enable row level security;

drop policy if exists att_groups_select on public.att_groups;
create policy att_groups_select on public.att_groups
  for select to authenticated
  using (true);

-- Írás (létrehozás/átnevezés/törlés/újra-szülőzés) kizárólag a service role-t
-- használó /api/admin/groups route-on át történik — szándékosan nincs
-- insert/update/delete policy, tehát az anon/authenticated kulccsal senki
-- nem írhat.

-- Ellenőrzés:
-- select g.name, p.name as szulo, g.instrument
--   from att_groups g left join att_groups p on p.id = g.parent_id order by 1;
-- select count(*) from att_reps where group_id is null;  -- várható 0
