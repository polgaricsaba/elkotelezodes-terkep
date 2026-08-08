-- =========================================================
-- Teljesítmény-jegyzet törlése
--
-- A 0001 csak olvasást és beszúrást engedett. Egy elgépelt jegyzet így örökre
-- bennragadna, ezért a szerzőnek és az adminnak adunk törlési jogot.
--
-- Módosítást szándékosan NEM engedünk: a jegyzet egy adott időpontban tett
-- megfigyelés, ami később validálási adat lesz. Utólag átírható megfigyelés
-- értéktelen — ha rossz, törölni kell és újat írni.
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben.
-- =========================================================

drop policy if exists att_performance_notes_delete on public.att_performance_notes;
create policy att_performance_notes_delete on public.att_performance_notes
  for delete to authenticated
  using (
    author_id = auth.uid()
    or public.att_current_role() = 'admin'
  );

-- Ellenőrzés:
-- select policyname, cmd from pg_policies where tablename = 'att_performance_notes';
