-- =========================================================
-- A kérdéssor verziószáma az eredmények mellé
--
-- A v2-ben 6 dimenzióról 8-ra bővült a kérdéssor, és a pontozás osztója 20-ról
-- 21-re változott. A régi és az új kitöltés ezért NEM összehasonlítható.
--
-- Verziószám nélkül ez csendben keveredne össze a hőtérképen: a számok akkor is
-- kirajzolódnának, csak mást jelentenének. Egy ilyen hiba nem dob hibaüzenetet,
-- csak rossz döntésekhez vezet — ezért kerül be még azelőtt, hogy éles adat lenne.
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben.
-- =========================================================

alter table public.att_test_results
  add column if not exists version smallint not null default 1;

comment on column public.att_test_results.version is
  'A kérdéssor verziója. 1 = 6 dimenzió / 60 kérdés (elavult), 2 = 8 dimenzió / 84 kérdés.';

-- A meglévő sorok mind v1-esek (a default gondoskodik róla). Az alkalmazás
-- mostantól explicit módon írja a verziót minden új kitöltésnél.

create index if not exists att_test_results_version_idx
  on public.att_test_results (version);

-- Ellenőrzés:
-- select version, count(*) from public.att_test_results group by version;
