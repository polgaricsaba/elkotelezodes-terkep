# Elköteleződés-térkép

Önálló Next.js app, anonim, csoportszintű elköteleződés-méréshez (fél-éves
alapmérés + negyedéves eNPS-pulzus). Kiemelve az [Attitűd-térkép](https://github.com/polgaricsaba/attitud-terkep)
projektből 2026-08-08-án.

## Megosztott háttér

Ez az app **ugyanazt a Supabase-projektet** használja, mint az Attitűd-térkép
(`kompetenciaterkep`, `swzbicptlatdeskfwqqc`):

- `att_groups`, `att_app_users` — a csoportokat és a belépő fiókokat az
  **Attitűd-térkép** admin felülete (`/admin/csoportok`) kezeli. Itt csak
  olvassuk őket.
- `att_eng_waves`, `att_eng_codes`, `att_eng_responses` — ennek az appnak a
  saját táblái (`supabase/migrations/0006_engagement.sql`).

Ugyanazzal az e-mail/jelszó párral lép be egy admin/manager mindkét appba —
az Auth közös, csak az `att_app_users` sor dönti el a szerepkört.

## Anonimitás

A kitöltési kód **csoporthoz** tartozik, nem személyhez, és a mentett válasz
sem a kódot, sem a személyt nem tárolja. Az eredmény csak akkor jelenik meg,
ha egy csoportra legalább `MIN_GROUP_N` (4) válasz érkezett — ezt a
szerveroldali admin API (`/api/admin/engagement`) kényszeríti ki, a nyers
válaszsorok a kliens felé sosem érhetők el (nincs rajtuk `select` RLS-policy).

Részletek: `src/lib/engagement.ts`, `supabase/migrations/0006_engagement.sql`.

## Fejlesztés

```
npm install
npm run dev
```

`.env.local` az `.env.example` mintájára, ugyanazokkal az értékekkel, mint az
Attitűd-térkép `.env.local`-jában.
