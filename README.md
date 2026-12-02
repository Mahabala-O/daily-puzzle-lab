# Daily Puzzle Lab

A sandbox for experimenting with small daily browser puzzles — words, language,
logic, or light math. The aim is puzzles where unusual guesses and near misses
are part of the fun, not just right-or-wrong.

Built with [Vite](https://vite.dev) and TypeScript.

Deployed on [Vercel](https://vercel.com) from `main`.

## Puzzle 1: How Early?

Five clues describe a hidden category, from cryptic to plain. Name anything
that belongs to it. You get three picks, and each scores the current clue
value (5 down to 1) times its rarity: common ×1, uncommon ×2, rare ×3. Anyone
can find the obvious answer; the points are in the unusual ones. A wrong guess
opens the next clue, and you can bank your points at any time.

- **Answer lists.** Every round has a hand-written list of accepted answers
  with a rarity tier, aliases and the odd reply (`src/rounds.ts`). Rounds with
  a checkable rule (palindromes, primes, words containing CAT…) don't penalise
  correct answers that aren't listed yet.
- **"Did you mean…?"** A guess that's a typo away from a listed answer gets a
  suggestion to accept or turn down, instead of being marked wrong.
- **How others answered.** When a daily round ends, the game shows every
  answer on the list and what share of today's players picked each one. The
  counts come from `api/picks.ts` (see Deployment). Without storage the game
  simply leaves the numbers out.
- **Daily habit.** One round per day by local date, a streak counter, and a
  spoiler-free share text. Progress is saved in the browser.
- The look is op-art, kept to a small lens of stripes around the points dot
  that straightens as clues open.

URLs for authoring and testing:

- `?all` shows every round with all clues and answers (spoilers).
- `?r=3` plays round 3 as practice; it's not saved or counted.

## Requirements

- Node.js 20.19+ or 22.12+ (required by Vite 8)
- npm

## Setup

```bash
npm install
```

## Run

Start the dev server (http://localhost:5173):

```bash
npm run dev
```

Type-check and build for production into `dist/`:

```bash
npm run build
```

`npm run dev` also serves `/api/picks` with an in-memory store, so the answer
counts work locally (they reset when the server restarts).

Run the tests (answer matching, scoring, round bank, counts API):

```bash
npm test
```

Preview the production build locally:

```bash
npm run preview
```

## Layout

- `index.html` — page shell
- `src/main.ts` — entry point: picks the game or the `?all` page
- `src/play.ts` — game screen, result panel and answer list
- `src/review.ts` — the `?all` page
- `src/rounds.ts` — the round bank: clues, answers, tiers, rules
- `src/match.ts` — normalising guesses, plurals, near misses, spelling suggestions
- `src/game.ts` — game state, scoring and share text
- `src/daily.ts` — daily round selection, saved progress and streaks
- `src/stats.ts` — client for the answer counts
- `src/lens.ts` — the op-art lens
- `api/picks.ts` — Vercel function that stores anonymous answer counts
- `vite.config.ts` — serves the counts API during `npm run dev`

## Deployment

Vercel builds and deploys `main` on every push, and builds a preview for
each pull request. `api/picks.ts` is deployed as a Vercel function.

To turn on the shared answer counts, open the project in Vercel, go to
**Storage**, and connect **Upstash for Redis** (the free tier is plenty). That
adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` to the project; redeploy and the
counts start filling in. Only answer ids and a player total are stored, per
day and round, and keys expire after 400 days. `.github/workflows/ci.yml` runs the tests and the build
on every push to `main` and every pull request.
