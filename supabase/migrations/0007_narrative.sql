-- =========================================================
-- AI-értékelés cache (att_eng_narratives)
--
-- Ugyanaz a minta, mint az attitud-terkep att_test_results.narrative
-- mezőjénél: a Claude API hívás drága és a szöveg ne változzon minden
-- megnyitáskor — ezért csoportonként/hullámonként EGYSZER generáljuk, és
-- eltároljuk. Külön táblában van (nem az att_eng_responses-en), mert ez egy
-- CSOPORT-szintű aggregátumra vonatkozik, nem egyetlen válaszsorra — az
-- engagement-válaszok névtelenek, nincs is "az a sor, amihez ez tartozna".
--
-- Futtatás: Supabase → SQL Editor, a kompetenciaterkep projektben (ugyanaz,
-- mint amit az attitud-terkep és ez az app is használ).
-- =========================================================

create table if not exists public.att_eng_narratives (
  id           uuid primary key default gen_random_uuid(),
  wave_id      uuid not null references public.att_eng_waves(id) on delete cascade,
  group_id     uuid not null references public.att_groups(id) on delete cascade,
  narrative    text not null,
  generated_at timestamptz not null default now()
);

-- Egy hullám+csoport páronként csak egy (a legutóbbi) verzió él — újragenerálás
-- felülírja, nem új sort hoz létre, hogy a lekérdezés mindig egyértelmű legyen.
create unique index if not exists att_eng_narratives_wave_group_key
  on public.att_eng_narratives (wave_id, group_id);

-- RLS: ugyanaz az elv, mint a többi táblán — csak a service role (API route)
-- ír/olvas. Szándékosan nincs select policy: a szöveg az aggregált
-- eredményből származik, aminek a saját anonimitási küszöbét (MIN_GROUP_N)
-- az admin API már egyszer kikényszerítette a generáláskor — de nem indokolt,
-- hogy a kliens bármilyen úton közvetlenül elérje ezt a táblát.
alter table public.att_eng_narratives enable row level security;
