# Squint

A sandbox for experimenting with small daily browser puzzles — words, language,
logic, or light math. The aim is puzzles where unusual guesses and near misses
are part of the fun, not just right-or-wrong.

Built with [Vite](https://vite.dev) and TypeScript.

Deployed on [Vercel](https://vercel.com) from `main`.

## The hub

`/` is the Squint hub page: one card per game, showing whether you've played
today and your streak. Every game shares the same "lab instrument" look
(`src/lab.css`) and links back to the hub.

## Puzzle 1: How Early?

At `/how-early/`. Old links to the site root with `?r=` or `?all` are sent there.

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
- **A schedule that runs itself.** `src/how-early/schedule.ts` picks each day's
  round from the bank, seeded by the puzzle number, so nothing needs to be
  deployed or chosen by hand. Unplayed rounds go first; after that each day is
  drawn from the half of the bank that has rested longest, so a round never
  returns within half a bank of days and the order never loops. To add a round,
  append it to `ROUNDS` with `since` set to a future puzzle number: past days
  never change. The bank has 24 rounds.
- A meter in the side panel shows what the next pick is worth.

URLs for authoring and testing:

- `?all` shows every round with all clues and answers (spoilers).
- `?r=3` plays round 3 as practice; it's not saved or counted.

## Puzzle 2: Close Enough

At `/close-enough/`. Five quick rounds of judging by eye, each scored 0–100 by
how close you get:

1. **Angle eye**: how many degrees is the marked angle? (4 points off per degree)
2. **Unroll the string**: stretch a bar to the length of a curved string. (3 points off per percent)
3. **Same drink, new glass**: where will the drink come up to in a different glass? (4 points off per percent of the glass)
4. **Push your luck**: pull stones from a bag; gems add to your haul, and the second crack loses it. The rules and the odds of the next pull are on screen. (Your haul out of the best possible)
5. **Courier run**: pick up five parcels and drop each at its house, with a van that holds two at a time. Every move is final (no undo, and a reload keeps your moves). The best route is found exactly by dynamic programming, and days where the obvious nearest-stop route is close to the best are skipped. (3 points off per percent longer than the best)

Every puzzle is generated from the date, so everyone gets the same set. Nº 1 is
4 December 2026. `?day=3` replays an earlier day as practice; it doesn't count
towards the streak.

## Puzzle 3: In Detail

At `/in-detail/`. Five real car-detail photographs per daily set, aimed at car
enthusiasts. **Name the model**, or type the make and model. A unique model name
such as `MX-5` is enough; a maker by itself cannot score. Suggestions complete
partial names and close spellings. Shared model names need the make to resolve
them. The library contains **316 models across 72 makes and 400 photographed
details**. Multiple photographs of one car appear as one answer in the catalogue.

Each round starts when you press Start, after its photograph has loaded. You
have **30 seconds and three guesses**. Start at 100 points; a wrong car costs
30 and the optional wider crop costs 20. A correct answer is worth at least
20 points; skips and timeouts score zero. Naming the maker but choosing the
wrong model is a wrong guess. The full photograph, maker and model appear on
reveal. Refreshing or leaving the tab keeps the deadline and attempts.

Everything works from the keyboard: **Space or Enter** starts a round and moves
on to the next detail, typing anywhere mid-round goes into the answer field,
and arrow keys plus Enter pick a suggestion. Touch screens don't show the key
hints.

Daily progress, average/best score, cars identified, streaks and the result
distribution are saved in this browser. Practice sets (`?practice=123`) use the
same rules but don't affect statistics. Result sharing contains no answers.
Previously saved make-only games keep their original answer rules and chosen
cars; newly started games require the model. Today's selected daily cars also
remain fixed when the catalogue grows.

New sets vary exterior lighting, bodywork, wheels, trim, gear controls,
dashboards and upholstery. They mix everyday, performance and special cars,
and older and modern generations, with two easy, two medium and one hard
editorial rating where feasible. Selection is deterministic and does not put
two parts of the same model in a set. `src/detail/clues.json` records part groups,
era/type ratings and authored wider hints, separately from the licensed source
photographs in `src/detail/cars.json`.

The U.S. expansion target is every model family ever sold there, including
discontinued makes, before expanding overseas coverage. This target is **not
complete**. `scripts/us-market-coverage.json` tracks 2,178 researched nameplate
groups, with retail evidence, EPA certification, uncertainty and photo status
kept explicit. The official [EPA vehicle data](https://www.fueleconomy.gov/feg/ws/index.shtml)
provides a 1984–2027 certification backbone; certification alone does not prove
retail delivery. Early makes, coachbuilt cars and gray imports need further
individual evidence. Sources and rejected/uncertain cases remain in the research
manifests. Current-generation or U.S.-spec photo coverage is not implied by a
family match.

The separate answer catalogue (`src/detail/vehicles.json`) lets players try real
models before their photo clues are ready. EPA importer/conversion applicants remain
in the research register; they do not become duplicate makes in autocomplete. Only reviewed local photo rows enter
daily/practice sets. Body/tonnage variants of Silverado, Sierra and Hummer EV
are accepted within their named families; Silverado EV and Sierra EV remain
distinct. Regional and body-style aliases map to the photographed answer, so
an EPA name such as Yukon XL cannot become a false wrong answer against Yukon.
The 4–5 December dailies are frozen; the U.S. photo bank enters dailies from Nº 3
(6 December). Practice uses the expanded bank immediately.

The menu uses a custom theme-aware headlight and crop-mark illustration in
`public/art/in-detail.svg`, drawn to match the other puzzle cards.

Regenerate the coverage, answer catalogue, reviewed photos and alternate clues:

```bash
python3 scripts/us-market-build.py --publish-clues
python3 scripts/us-market-build.py --publish-clues --check
# Optional refresh from the official source CSV (raw download is not committed):
python3 scripts/us-market-build.py --epa-csv /path/to/vehicles.csv --publish-clues
```

`us-market-epa-source.json` records the imported snapshot checksum and year range.
The domestic/import photo manifests retain credits and review outcomes; their
asset scripts require Pillow. Held-back trial images stay outside the public
bank. Older asset rebuilds preserve the U.S. additions.

On narrow screens, tapping Start keeps the crop and timer in view without
opening the keyboard. Keyboard-activated starts still focus the answer field.
After a player taps the field, the clue becomes smaller to leave room for the
keyboard and stays that size until the round ends, so blur cannot move Guess
between pointer-down and click. The layout responds to the visual viewport.

WebP photographs are served locally; no image API or external image request is
needed during play. Credits and licenses appear on each reveal and in
`public/cars/CREDITS.md`. Source manifests and rebuild scripts live in
`scripts/car-assets*`; see their headers for regeneration instructions.

Impeccable is installed as a local Codex skill at
`~/.codex/skills/impeccable`. `PRODUCT.md` and `.impeccable/surfaces/` record the
confirmed game brief and design direction. Its engine is not a runtime
dependency of the game.

## Puzzle 4: Pub Argument

At `/pub-argument/`. Higher or lower for car people: two exact variants side
by side and one question (more power, more torque, quicker 0–60 mph or
0–100 km/h, higher top speed, lighter, bigger engine, more cylinders, more
built). Pick a card (click, tap, `1`/`2` or `←`/`→`). The reveal shows both
figures in their source's own units, the other unit when they differ, a
Source link to the pinned Wikipedia revision and any note on the figure.

- **Daily**: ten rounds, the same for everyone, seeded from the day number
  (Nº 1 is 14 December 2026). Easy gaps first, close calls last, each stat at
  most twice, no car twice. A wrong answer doesn't end the day; score out of 10.
- **Keep arguing** (`?keep-arguing`): winner stays on against a new challenger
  and a new stat; the first wrong answer ends the run. Best run is kept.
- **Fair questions only**: acceleration only within one unit, weight only on
  the same stated basis (kerb or dry; weights of unknown basis and magazine
  test weights are never asked), engine size and cylinders only for piston
  engines, pre-1972 (gross) power and torque only against each other, and
  minimum gaps (6% for most stats, 20% for pre-1972 power and torque, 15% for
  production, 0.5 s and 5% for acceleration, which covers a magazine rollout)
  so source noise can't decide it. A few figures the source itself
  contradicts are never asked (`EXCLUDE` in `questions.ts`).
- **Data**: `data/car-specs/cars.json` (148 sourced variants, checked by
  `scripts/check_car_specs.py`) is trimmed for the browser into
  `src/pub/cars.json` by `node scripts/build_pub_data.ts`. A test fails if the
  two drift apart. Price is left out (mixed currencies and years). The data
  set's own notes are curators' audit notes and are not shipped: players see
  only the short notes, weight bases and card labels kept in
  `src/pub/curation.ts`.

## Your stats

At `/stats/`. Worked out from what each game already saves per day, so it goes
back to the first game played in that browser:

- a calendar of every day played (one, some or all of today's games), days played, lab streak
- per game: average, best day, last 7 against the 7 before, games played and streaks
- a chart of daily scores with a 7-day average, filtered to 30 days, 90 days or all time
- Close Enough: average per round, perfect rounds, bag busts, how close your courier routes get
- How Early?: how rare your picks are, which clue you pick on, your best single pick
- In Detail: daily scores, cars identified, perfect sets, wider crops used and timeouts
- Pub Argument: daily scores, score distribution, how often each question goes your way, best Keep arguing run
- every previous day, with the category, your picks and each round's score
- a backup file to download and restore, since everything lives in the browser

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

Run the tests (answer matching, scoring, round bank, counts API, Close Enough puzzles):

```bash
npm test
```

Preview the production build locally:

```bash
npm run preview
```

## Layout

- `index.html`, `src/hub/` — the Squint hub
- `src/lab.ts`, `src/lab.css` — fonts and the shared look: tokens, header, card, panel, buttons
- `src/dom.ts`, `src/time.ts` — element builder and countdown helpers
- `vite.config.ts` — one build entry per page; serves the counts API during `npm run dev`
- `how-early/index.html` — How Early? page shell
- `src/how-early/play.ts` — game screen, result panel and answer list
- `src/how-early/review.ts` — the `?all` page
- `src/how-early/rounds.ts` — the round bank: clues, answers, tiers, rules
- `src/how-early/match.ts` — normalising guesses, plurals, near misses, spelling suggestions
- `src/how-early/game.ts` — game state, scoring and share text
- `src/how-early/daily.ts` — day numbering, saved progress and streaks
- `src/how-early/stats.ts` — client for the answer counts
- `api/picks.ts` — Vercel function that stores anonymous answer counts
- `close-enough/index.html` — Close Enough page shell and icons
- `src/close/puzzles.ts` — Close Enough: generating and scoring all five rounds
- `src/close/store.ts` — day numbering, saved progress and streaks
- `src/close/main.ts` — the game shell: header, rounds, result panel, summary
- `src/close/views/` — one view per round, with its reveal animation
- `stats/index.html`, `src/stats/` — the stats page: reading saved days (`data.ts`), charts (`chart.ts`)
- `src/how-early/schedule.ts` — which round is the daily on each day
- `pub-argument/index.html`, `src/pub/` — Pub Argument: page (`main.ts`), pairing engine (`pairs.ts`), fairness rules (`questions.ts`), units (`units.ts`), saves (`store.ts`)
- `src/today.ts` — today's set (`TODAY_GAMES`): hub chips, "Next puzzle" handoffs and every games-per-day count

## Deployment

Vercel builds and deploys `main` on every push, and builds a preview for
each pull request. `api/picks.ts` is deployed as a Vercel function.

To turn on the shared answer counts, open the project in Vercel, go to
**Storage**, and connect **Upstash for Redis** (the free tier is plenty). That
adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` to the project; redeploy and the
counts start filling in. Only answer ids and a player total are stored, per
day and round, and keys expire after 400 days. `.github/workflows/ci.yml` runs the tests and the build
on every push to `main` and every pull request.
