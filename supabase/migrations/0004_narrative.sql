-- =========================================================
-- AI-generált beszélgetési támpont tárolása
--
-- A szöveg a kitöltés pontszámaiból készül (Claude Sonnet). Elmentjük az
-- eredmény mellé, hogy egy profilra csak EGYSZER kelljen legenerálni — a
-- riport újranyitása a tárolt szöveget mutatja, nem hív újra API-t (költség).
--
-- Fontos: a generáláshoz SOHA nem küldjük el a nevet vagy a régiót az API-nak,
-- csak a 8 dimenzió százalékát. A név helyben, a riporton kerül a szöveg mellé.
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben.
-- =========================================================

alter table public.att_test_results
  add column if not exists narrative text,
  add column if not exists narrative_at timestamptz;

comment on column public.att_test_results.narrative is
  'AI-generált beszélgetési támpont (Claude). A pontszámokból készül, név nélkül.';

-- Ellenőrzés:
-- select id, (narrative is not null) as van_szoveg, narrative_at from public.att_test_results;
