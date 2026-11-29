# Daily Puzzle Lab

A sandbox for experimenting with small daily browser puzzles — words, language,
logic, or light math. The aim is puzzles where unusual guesses and near misses
are part of the fun, not just right-or-wrong.

Built with [Vite](https://vite.dev) and TypeScript.

**Play it:** https://mahabala-o.github.io/daily-puzzle-lab/

## Puzzle 1: How Early?

Name a familiar thing from five clues that go from cryptic to obvious. Guessing
on the first clue is worth 5 points, and every extra clue costs one. A wrong
guess also opens the next clue, so guessing early is a gamble. Near misses get a
hand-written reply ("Redo? Right family, wrong direction.").

The look is op-art: black stripes that warp around the red points dot and
straighten out ("resolve") as clues open.

- One round per day, picked by local date. Progress is saved in the browser.
- `?all` shows every round with all clues open, for checking clue order.
- `?r=3` plays round 3 as practice (not saved).
- Rounds live in `src/rounds.ts`. Each needs exactly five clues, accepted
  answers, and optional near misses. `npm test` checks the bank is well formed.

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

Run the tests (answer matching, scoring, round bank):

```bash
npm test
```

Preview the production build locally:

```bash
npm run preview
```

## Layout

- `index.html` — page shell
- `src/main.ts` — game screen, result panel and `?all` review page
- `src/rounds.ts` — the round bank
- `src/match.ts` — answer normalising, typo tolerance, near misses
- `src/game.ts` — game state, scoring and share text
- `src/daily.ts` — daily round selection and saved progress
- `src/opart.ts` — the warped-stripe background
- `src/style.css` — styles

## Deployment

`.github/workflows/pages.yml` runs the tests and the build on every pull
request. On each push to `main` it also deploys `dist/` to GitHub Pages.
`vite.config.ts` uses relative asset paths so the build works under
`/daily-puzzle-lab/`.

One-time setup: in the repo's **Settings → Pages**, set **Source** to
**GitHub Actions**.
