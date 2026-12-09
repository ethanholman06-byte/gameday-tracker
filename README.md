# GameDay Tracker

Live NFL scores, box scores and a personal **My Players** dashboard with live fantasy points
(Standard, Half-PPR or PPR), with no fantasy league required. MIS325 final project.

Built with Next.js, Supabase (logins, followed players, settings) and ESPN's public NFL data,
hosted on Vercel.

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase Project URL and publishable key.
3. Run `supabase/schema.sql` in the Supabase SQL Editor (once, and again after it changes).
4. `npm run dev` and open http://localhost:3000

See `PLAN.md` for the full plan.
