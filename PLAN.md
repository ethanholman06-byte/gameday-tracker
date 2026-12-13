# GameDay Tracker — Plan

Live NFL scores, box scores and a personal **My Players** dashboard with live fantasy points.
Source of truth for the idea: `MIS325_Stage1 submission EthanHolman.docx` (Stage 1, Nov 20 2026).

## Deadlines and deliverables (from the Project Guide, Stage 2 form and Project Checklist)
- **Stage 2 due Tuesday, Dec 15, 2026.** Submit:
  - Stage 2 form (Word, up to 4 pages): app link (Vercel URL), GitHub repo link, repo public?,
    footer has "Made for MIS325"?, test account, video submitted?, then sections 1–5:
    Final Project Idea · Target Users and Usefulness · Benchmarking and Improvements ·
    Implemented Use Cases and Data Flow · Reflection.
  - Demo video, up to 5 minutes, walking through each use case.
- App must be hosted on **Vercel** (a Claude Artifact link does not count), code in a
  **public** GitHub repo, stack **Next.js + GitHub + Vercel (+ Supabase)**.
- Test account (email + password) so the grader can try every feature.
- **Keep Supabase active until Dec 22**: free projects pause after 7 days with no activity
  (this already happened once, Dec 9). Plan: a small daily keep-alive job on Vercel.
- Supabase has scheduled maintenance **Dec 15, 06:15–07:15** — don't record the demo then.
- Grading: originality, usefulness, differentiation, use cases & data flow, functionality,
  completeness, UI/UX quality, reflection. A smaller app whose core features fully work beats
  a bigger unfinished one.
- Reflection notes to collect while building: what changed from Stage 1 and why, where AI fell
  short and how it was fixed, how the AI was directed, what to improve with more time.
- Example finished app from the instructor: https://mis325.vercel.app/

## Goal
One screen that answers "How are my players doing right now?" — follow any NFL players and see
their live stat lines and fantasy points across every game, with no fantasy league required.

## Tech spec
- **Next.js** (App Router, TypeScript), mobile-first, dark card-based look.
- **Data:** ESPN's free public feeds (no key). Displayed, never stored.
  All ESPN code lives in one file (`src/lib/espn.ts`) so it is easy to fix or replace.
  - Scoreboard: `site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` (`?seasontype=2&week=N`)
  - Game box score: `.../nfl/summary?event=<gameId>` (passing, rushing, receiving, fumbles…)
  - Team roster: `.../nfl/teams/<teamId>/roster` (names, positions, headshots)
  - Checked working on Dec 9, 2026 (2026 season, week 14 upcoming).
- **Supabase:** login (email + password, no email confirmation) and two tables:
  - `profiles` — user_id, display_name, scoring_format (`standard` | `half_ppr` | `ppr`)
  - `follows` — user_id, player_id, name, team, position
  - Row Level Security: each user only reads and changes their own rows.
- **Hosting:** Vercel, deployed from a **public** GitHub repo (required for submission).
- Footer on every page: "Made for MIS325."
- Keep a working **test account** for grading.

## Fantasy scoring
| Stat | Points |
|---|---|
| Passing yards | 1 per 25 (0.04 each) |
| Passing TD | 4 |
| Interception thrown | −2 |
| Rushing / receiving yards | 1 per 10 (0.1 each) |
| Rushing / receiving TD | 6 |
| Reception | 0 Standard · 0.5 Half-PPR · 1 PPR |
| Fumble lost | −2 |
| Field goal made / extra point (kickers) | 3 / 1 |

2-point conversions aren't in ESPN's box score, so they aren't counted.

## Build in small loops (Explore → Plan → Code → Commit → Push each time)
- [x] **Loop 0 — Setup:** Next.js app in this folder, public GitHub repo
      (github.com/ethanholman06-byte/gameday-tracker), Supabase connected (reusing the existing
      project; tables from `supabase/schema.sql` created Dec 9), Vercel project with both
      environment variables, daily keep-alive cron so Supabase never pauses.
      Live at https://gameday-tracker-tau.vercel.app (Next.js upgraded to 15.5.29 after Vercel
      blocked 15.5.4 for CVE-2025-66478).
- [x] **Loop 1 — Scoreboard (Use Case 2):** this week's games as cards (teams, logos, score,
      quarter, clock / final / kickoff time), week picker, auto-refresh every 30 s while live.
      Done Dec 9. Also shows records, TV network, who has the ball, down & distance, red zone,
      bye teams, kickoff in the viewer's time zone. Live view still to be watched on Thu Dec 10.
- [x] **Loop 2 — Box score (Use Case 2):** tap a game → passing, rushing, receiving tables.
      Done Dec 9. Also: quarter-by-quarter line score, team toggle, defense/kicking/returns
      (collapsed), scoring plays, team stats side by side, live auto-refresh, 404 for bad links.
- [x] **Loop 3 — Accounts (Use Case 1):** sign up / log in, `profiles` table, Settings page to
      change display name and scoring format.
      Done Dec 9. Test account created (grader@gamedaytracker.test; password in the gitignored
      `test-account.local.txt`). Verified: users can only read/edit their own profile.
- [x] **Loop 4 — Follow players (Use Case 3):** search by name or team, Follow / Unfollow
      (`follows` table).
      Done Dec 9. New "Players" page: search as you type (ignores accents/apostrophes), team
      dropdown, position chips (QB/RB/WR/TE/K), injury tags, instant Follow/Unfollow. Verified:
      duplicates blocked, can't follow for another user, logged-out visitors sent to log in.
      Test account follows Keenan Allen, Ja'Marr Chase, Patrick Mahomes.
- [x] **Loop 5 — My Players (Use Case 4):** one card per followed player with live stat line,
      fantasy points in the user's format, game status (live / final / upcoming / bye), running
      total, sort by points or status.
      Done Dec 9. Also: week picker (show any past week's points), one-tap format switch that
      recalculates instantly and saves to the profile, "How it adds up" breakdown per player,
      links to the game page, Unfollow, empty state. Checked by hand vs Week 13 box scores.
- [x] **Extra (Dec 10, my request): betting line on every game.** Spread and over/under
      (DraftKings, from ESPN) on the Scores cards, the game page and each My Players game line.
      ESPN only has lines for upcoming/current games, so finished weeks show none.
- [x] **Extra (Dec 10, my request): My Players sort by position.** Grouped by QB/RB/WR/TE/K with
      group totals; "Most points" and "Game status" still available; choice remembered per device.
- [x] **Extra (Dec 10, my request): live feed + win probability chart.**
      - My Players "Live feed": newest plays by the players I follow (catches, runs, passes, FGs),
        each with the fantasy points it earned; TDs and 20+ yard plays highlighted; new plays flash.
        Matched from ESPN's play text ("J.Jefferson"), so per-play points are an estimate; the
        box-score total on each card stays the official number.
      - Game page "Win probability": line chart of each team's chance to win after every play,
        team-colored, tap/hover a point to see that play.
- [ ] **Stretch — Use Case 5:** player page with season game log and two-player comparison.
      Only if Loops 0–5 are done and polished before Dec 13.
- [ ] **Wrap-up (Dec 13–15):** final deploy, finish the Stage 2 form, record the demo video.
      Stage 2 form drafted Dec 9: `../MIS325_Stage2 submission EthanHolman DRAFT.docx`
      (4 pages incl. references; two yellow placeholders left; rewrite Reflection in my own words).

## Where we left off (Dec 9) — next session
Everything above is committed, pushed and live at https://gameday-tracker-tau.vercel.app.
To run locally: the "gameday" dev server (port 3001) in `../.claude/launch.json`.

**Thu Dec 10 — live game test: Vikings @ Patriots, 5:15 PM PT (Prime Video).**
First chance to see the live features for real (everything so far was tested on finished or
upcoming games). Check, and fix anything that breaks:
- [x] Scores page: game card turns LIVE (red) with quarter + clock, score changes on its own
      within ~30 s, possession dot, down & distance, red-zone tag.
- [x] Game page: box score tables, line score and scoring plays fill in and update live.
- [x] My Players: follow a player in this game (e.g. a Vikings/Patriots QB or WR) and watch
      their stat line and fantasy points rise without refreshing; total updates.
- [x] Phone check during the game (narrow width).
- Result (Dec 10): found and fixed two live-only bugs during the game: auto-refresh didn't
      start if the page was opened >10 min before kickoff (ca5a118), and stacked caching made
      stats lag ~1 min / blank at kickoff (7811a31). After the fixes the site matched ESPN's clock.
- [ ] Write 1–2 sentences for the Stage 2 Reflection placeholder about how it went.

**Still to do after that**
- [ ] Test account follows Keenan Allen, Ja'Marr Chase, Patrick Mahomes — Josh Allen was swapped
      for Keenan Allen in the browser on Dec 9; confirm that was intended.
- [ ] Demo video script (≤ 5 min, the 4 use cases in the form's order; use Week 13 for real
      points). Don't record Dec 15 06:15–07:15 (Supabase maintenance).
- [ ] Optional stretch: player page + compare (Use Case 5).
- [ ] Before submitting: answer "video submitted?" in the form, final check of the live site.

## Where we left off (Dec 10, after the live game) — next session Sun Dec 13
Everything is committed, pushed and live. App meets all requirements (Vercel, public repo,
footer, test account, keep-alive, all 4 Stage 1 use cases). Dec 10 extras: spread, position
sort, live feed, win probability chart. My own login: ethan.holman@wsu.edu.

**Sunday Dec 13 plan**
- [ ] Check the Project Guide on Canvas: minimum number of use cases? (Stage 1 planned 4, all done.)
      If more are needed → build Use Case 5 (player compare).
- [x] Recorded Dec 13 (`~/Desktop/Screen Recording 2026-12-13 at 11.44.31 AM.mov`, 4:57; trim the
      last 3 s where the Mac capture toolbar shows). Was: Record the demo video during the 10 AM PT games (live data on screen). Outline agreed:
      intro → UC1 sign up/settings → UC2 scores + game page + win probability → UC3 search/follow
      → UC4 My Players (position groups, live feed, format switch) → wrap-up/reflection. ≤ 5 min.
      Cmd+Shift+5 with mic, live site, zoom ~125%, Do Not Disturb, fresh demo account.
      Optional: Claude writes a word-for-word script first.
- [x] (Dec 13) Form updated → `../MIS325_Stage2 submission EthanHolman.docx` (4 pages + references on p.5,
      no placeholders). Before submitting: upload video, reread Reflection in my own words. Was: Update the Stage 2 form: add the Dec 10 extras, fill the live-game Reflection sentence
      (two live bugs found and fixed), answer "video submitted?". Check how Canvas wants the video.
- [ ] Test account: confirm Keenan vs Josh Allen; maybe follow a QB/RB/WR mix.
- Don't record Dec 15 06:15–07:15 (Supabase maintenance). Due Tue Dec 15.

## Out of scope
Real's social feed, polls, collectible cards and currency; true streaming (we refresh instead);
storing ESPN data.

## Edge cases to handle
- Player on a bye week or not playing → card says so, 0 points.
- Game not started → "Kickoff Sun 1:00 PM", no stats yet.
- ESPN feed down or changed → friendly error, rest of the app still works.
- Player traded mid-season → follow by ESPN player ID, not team.
- A follow for a player already followed → no duplicate rows.
