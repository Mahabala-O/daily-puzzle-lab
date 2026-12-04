# Puzzle Lab

<!-- impeccable:product-schema 1 -->

## Platform
web

## Product Purpose
Small daily browser games, collected in a shared hub. In Detail adds five cropped car photographs per game, drawn from a bank of about 100 different cars.

## Capabilities and Constraints
- Players type the car make only. Suggestions complete partial names and close spellings, without penalising spelling mistakes.
- Each round lasts 30 seconds. Correct and incorrect answers have playful animations. Keep player statistics.
- Reveal the model and source photograph after the answer.
- Existing games, routes, and progress must continue working.
- Vite and TypeScript; GitHub repository Mahabala-O/daily-puzzle-lab, deployed on Vercel.
- Existing daily games use local calendar dates and browser-local progress.
- New sets balance five clue categories and editorial difficulty; preserve the
  already-playable 4 December daily and previously saved car selections.
- Weak generic details get authored second looks using the existing licensed
  photographs. Keep the crop and timer visible on phone round starts while
  preserving keyboard-first desktop entry.

## Evidence on Hand
Existing game code and shared styles. Car photography and source attribution are recorded in src/detail/cars.json.

## Open Decisions
The name In Detail, three guesses, and an optional wider crop costing 20 points are implementation choices; the user has confirmed the make-only entry, spelling completion, statistics, animation, and timer.
