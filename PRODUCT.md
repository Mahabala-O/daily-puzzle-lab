# Squint

<!-- impeccable:product-schema 1 -->

## Platform
web

## Product Purpose
Small daily browser games, collected in a shared hub. In Detail asks car enthusiasts to identify models from five cropped car photographs. Its catalogue spans everyday cars old and new, performance cars and special cars, with several different parts photographed for some models.

Pub Argument is the second car game: higher or lower on sourced specifications. Two exact variants, one question, ten rounds a day, plus a winner-stays-on "Keep arguing" mode. Voice: dry, confident, a little pub-humoured, never cheesy.

## Capabilities and Constraints
- New games require the model. Players may type a unique model name or the make and model; suggestions show the full car name and help with close spellings. A make alone cannot score.
- Each round lasts 30 seconds. Correct and incorrect answers have playful animations. Keep player statistics.
- Reveal the model and source photograph after the answer.
- The library target is every model family ever sold in the U.S., including discontinued makes; overseas-market coverage follows. Trims and individual model years are grouped. Track sourced history, certification records, uncertain cases and photo-ready clues separately; do not claim exhaustive coverage while gaps remain.
- The answer catalogue can recognize real models before their photographs are ready. Daily/practice selection uses only locally present, visually reviewed photographs with licensed source credits.
- Existing games, routes, and progress must continue working.
- Pub Argument only asks fair questions: comparable figures (same acceleration unit, same stated weight basis, no magazine test weights against factory ones, gross-era power only against gross-era power, piston engines only for engine size and cylinders) with a gap wider than source noise and method differences. Every figure links to a pinned Wikipedia revision. Price is out of v1.
- Today's set has four games; counts in copy derive from `TODAY_GAMES` in `src/today.ts`.
- Vite and TypeScript; GitHub repository Mahabala-O/daily-puzzle-lab, deployed on Vercel.
- Existing daily games use local calendar dates and browser-local progress.
- New sets vary part categories, editorial difficulty, vehicle types and eras; preserve the
  already-playable daily sets and previously saved car selections.
- Weak generic details get authored second looks using the existing licensed
  photographs. Keep the crop and timer visible on phone round starts while
  preserving keyboard-first desktop entry.

## Evidence on Hand
Existing game code and shared styles. Car photography and source attribution are recorded in src/detail/cars.json.

## Open Decisions
The name In Detail remains an implementation choice. Five rounds, forgiving completion, statistics, feedback animations and the 30-second timer are confirmed. Previously saved make-only games keep their original answer rules; new games use model identification.
