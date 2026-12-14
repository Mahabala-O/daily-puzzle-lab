---
name: Squint
description: Shared visual system for small daily browser games.
colors:
  case: "#fafafa"
  panel: "#ffffff"
  well: "#f4f4f4"
  well-line: "#e5e5e5"
  line: "#dedede"
  ink: "#161616"
  ink-2: "#525252"
  muted: "#636363"
  faint: "#a3a3a3"
  accent: "#ff5a1f"
  accent-text: "#a8340a"
  primary: "#ff5a1f"
  primary-hover: "#ef4d12"
  primary-ink: "#ffffff"
  accent-soft: "rgba(255, 90, 31, 0.16)"
  display: "#161616"
  display-ink: "#fafafa"
  display-muted: "#b5b5b5"
  drink: "rgba(255, 90, 31, 0.78)"
  drink-top: "#ff8a5c"
  strip: "#eeeeee"
  chip: "#ffffff"
  case-dark: "#121212"
  panel-dark: "#1c1c1c"
  well-dark: "#232323"
  well-line-dark: "#2f2f2f"
  line-dark: "#333333"
  ink-dark: "#ededed"
  ink-2-dark: "#c2c2c2"
  muted-dark: "#a0a0a0"
  faint-dark: "#6b6b6b"
  accent-dark: "#ff6a33"
  accent-soft-dark: "rgba(255, 106, 51, 0.2)"
  accent-text-dark: "#ff8b5f"
  primary-dark: "#ff6a33"
  primary-hover-dark: "#f25a22"
  display-dark: "#0b0b0b"
  display-ink-dark: "#ededed"
  display-muted-dark: "#9b9b9b"
  drink-dark: "rgba(255, 106, 51, 0.75)"
  drink-top-dark: "#ff8d63"
  strip-dark: "#252525"
  chip-dark: "#333333"
typography:
  body:
    fontFamily: "Inter Tight, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.45
  brand:
    fontFamily: "Inter Tight, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Inter Tight, system-ui, sans-serif"
    fontSize: "38px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  card-title:
    fontFamily: "Inter Tight, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  readout:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "44px"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.05em"
  score:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "92px"
    fontWeight: 500
    lineHeight: 0.9
    letterSpacing: "-0.06em"
  metadata:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
rounded:
  4: "4px"
  8: "8px"
  9: "9px"
  10: "10px"
  12: "12px"
  14: "14px"
  16: "16px"
  18: "18px"
  pill: "999px"
spacing:
  4: "4px"
  8: "8px"
  12: "12px"
  14: "14px"
  16: "16px"
  18: "18px"
  20: "20px"
  24: "24px"
  28: "28px"
  30: "30px"
  32: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.10}"
    padding: "14px 16px"
  button-detail-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.10}"
    padding: "14px 16px"
  button-detail-primary-hover:
    backgroundColor: "{colors.accent-text}"
    textColor: "{colors.panel}"
  button-secondary:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.9}"
    padding: "12px 8px"
  make-input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.8}"
    padding: "12px 14px"
  hub-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.18}"
  status-new:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.8}"
    padding: "7px 12px"
  game-card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.18}"
    padding: "26px 30px 30px"
  answer-chip:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
---

# Design System: Squint

## Overview

**Creative North Star: "Lab instrument"** (incumbent source comment; no new qualitative choice).

The existing implementation calls this a “lab instrument”: a grey case, dark ink and one orange accent. Inter Tight carries instructions and headings; DM Mono carries measurements, scores and progress. This is a code-derived record of the established system, not a newly approved visual direction.

The hub, every game and the stats page share one page frame (taken from In Detail, built by the `frame*` helpers in `src/lab.ts`), panels, controls and ambient-light theme. Each game adds its own subject matter within that case. In Detail adds photography and a make combobox; its darker orange text accent and ink-filled primary button are local variants.

**Key Characteristics:**
- Grey case, lighter panels and inset wells.
- Inter Tight for language; DM Mono for quantities.
- Orange for identity, interaction and game state.
- System light/dark themes and responsive game layouts.

## Colors

### Primary

`accent` is the bright orange identity used for decoration only: drawings, bars, rings, dots and the focus outline. It never colours small text. `primary` is the same bright orange used for every orange surface that carries text (primary buttons, the hub's new-game chip, How Early's own picks and active value, Close Enough's visited stops and top stone), with `primary-ink` white text; `primary-hover` darkens it slightly on hover. White on this orange is about 3.1:1, below WCAG AA for normal text; this is a deliberate brand choice, kept because white reads better here than near-black. `accent-text` is orange used as words (warnings, point gains, error notes, labels in diagrams) and passes 4.5:1 on case, panel, well and strip. In Detail's `--detail-accent` is an alias of `accent-text`. `accent-soft` supports selected pips and diagram fills.

### Neutral

The neutrals are true greys with no warm or green tint: `case` is a near-white `#fafafa` page; `panel` is the main card in pure white, separated from the page by a 1px `line`; `well` is an inset area. `line` and `well-line` separate surfaces. `ink`, `ink-2` and `muted` form the text hierarchy, and all pass 4.5:1 on case, panel and well. `faint` is for borders, dashes and drawings only, never text. Text on the `strip` uses `ink-2`, since `muted` is below 4.5:1 there. `display`, `display-ink` and `display-muted` form the dark result panel. `strip` and `chip` form round navigation. `drink` and `drink-top` are established illustration colors rather than general interface accents.

Unsuffixed frontmatter colors are the light values; `-dark` records the exact dark overrides. Dark mode follows `prefers-color-scheme: dark` unless the root has `data-theme='light'`. Unchanged tokens, including `primary-ink`, retain their light declaration.

**The Shared Case Rule.** Use the shared semantic surface and text variables across the hub and games; game-specific variants stay local.

## Typography

Inter Tight (500 and 700) is loaded locally for body and headings. DM Mono (400 and 500) is loaded locally for numerical and compact metadata roles. The frontmatter records the shared desktop hierarchy; these are observed roles, not a uniform mathematical scale.

The shared brand reduces from 30px to 24px at the shell breakpoint; the round headline from 38px to 28px; readout from 44px to 34px; result score from 92px to 72px. Hub titles reduce from 32px to 26px. In Detail has a 38px brand and 34px control heading; at 600px those become 30px and 26px. Its reveal make uses `clamp(32px, 4vw, 48px)` and 34px on mobile. Its timer uses 32px DM Mono and 28px on mobile; tabular numerals keep the timer stable.

**The Measurement Rule.** Use DM Mono for scores, timers and measured quantities; use Inter Tight for headings, instructions and controls.

## Layout

The shared shell is centered with a maximum width of 1080px, padding `28px 24px 40px` and a 20px grid gap. At 820px it uses `16px 16px 28px` and 14px gaps. Shared game cards place the stage alongside a 270px control panel, with 32px column gaps, then stack at 820px. The hub uses an auto-filling grid with a 420px minimum that contracts to available width and 18px gaps; from 900px the four cards sit two by two.

In Detail uses a local `1.2fr / .85fr` photo/control grid with 34px gaps and 24px padding. At 820px it becomes equal columns with 22px gaps and 18px padding; at 600px it stacks with 16px gaps and 14px padding. Its square photo is locally capped at 300px and 32vh on narrow screens, expanding to 36vh on reveal. In-game statistics change from six columns to three at 820px. These are local adaptations, not replacements for the shared shell.

The central statistics page inherits the same shell, card, well and control tokens. Its history has five desktop columns (date plus four games), stacking at 820px; its tiles become two columns at that breakpoint. Calendar legends wrap. Statistics-specific rarity, calendar and trend colors remain local to `src/stats/style.css`; the shared palette is unchanged. Central statistics also use Inter Tight for tile values and history scores, a local exception to the game readout pairing.

## Elevation & Depth

Surface color and thin inset strokes establish most depth. Shared cards use `inset 0 0 0 1px var(--line)`; the current round chip uses the theme’s small shadow. Hub cards add an ambient shadow and move up 2px on hover. In Detail’s floating options use a larger shadow to separate the list from the game. Exact shadow and motion values are in the sidecar.

## Shapes

Large cards have rounded corners (18px shared, 16px for In Detail and narrow shared cards). Wells and result containers commonly use 14px; primary buttons and photo frames use 10px; secondary buttons use 9px; the make field and status chip use 8px. Small markers use 4px. Answer chips use pill corners; identity dots and several game tokens are circular. Preserve these distinct roles rather than applying one radius everywhere.

## Components

### Buttons

Shared primary buttons use `primary` with `primary-ink` text, bold body type, the frontmatter padding and a `primary-hover` hover. Secondary buttons use the well surface with an inset line, stronger border on hover and bold body type. Enabled buttons move down 1px on activation; disabled buttons use 0.4 opacity. In Detail’s primary uses ink with panel text, changes to its local text accent on hover, has a 48px minimum height and uses 0.48 disabled opacity. These variants coexist.

### Inputs / Fields

In Detail’s make field uses panel fill, a faint 1px border, 8px corners, inherited body type and a 50px minimum height. Its dropdown has the same surface and corners, a 240px maximum height, 4px padding and options at least 44px high. Hover and selected options use well fill. The shared `:focus-visible` treatment is a 2px accent outline with a 2px offset. How Early’s established text field instead uses chip fill, 10px corners and an accent border/soft ring on focus.

### Cards / Containers

The hub card combines an illustration well and a text region, clipped to its rounded silhouette. Its inner regions use 18px vertical and 22px horizontal padding, with a 20px bottom on the body. Shared game cards use the frontmatter padding and thin inset outline. In Detail’s bordered game container and square photograph are local extensions.

### Chips

Hub status chips use compact DM Mono. New games use primary fill, in-progress games ink fill and completed games well fill with an inset line. How Early’s answer chips use pill corners, a well background and inset border; the player’s own entries use primary fill.

### Navigation

Every page wears the same frame, from In Detail: a top nav with underlined text links (“All puzzles” left, “Your stats” right, linking to the game's section of /stats/), the title with its orange dot, a date line in body type indented under the title (“Nº 16 · 14 December”; the hub shows the weekday instead of a number), the running total on the right, and a footer with a one-line tagline and a “Squint” link home. The hub drops “All puzzles”; the stats page drops “Your stats”.

Round progress is an underlined strip of equal columns under the header: a 2px bottom rule in `line`, orange for current and solved, `ink-2` for finished. Each game keeps its own items in it (In Detail's numbers and captions, How Early's three picks, Close Enough's round icons and scores). At 600px the items centre and shorten. Breadcrumbs in compact DM Mono remain only on How Early's internal `?all` review page.

### Pub Argument

Two typographic car cards (no photos) on the shared panel, side by side with a round `vs` marker between them, stacked on phones with the figure moved to the right of each card. Cards use the `well` surface with an inset `well-line`, 14px corners, Inter Tight for make, model and variant and DM Mono for years and figures. Before the reveal the whole card is the button and its figure is a muted `?`; after it the winner turns `panel` with a 2px `accent` ring and a primary "Wins" chip (white on orange, the same approved 3.1:1 as primary buttons), the player's pick an ink "Your pick" chip. Units in a figure are set smaller than the number. The verdict, primary Next button and note footnotes sit under a 1px `line` rule. The end of a Keep arguing run uses the dark `display` panel. Its primary button is the shared orange one, not In Detail's ink variant. Numbers and units are joined by a no-break space so a line never ends between them. Footnotes carry only short player-facing notes (test figures, limiters, estimates), never the data set's audit notes. On the end screen a miss is a muted `faint` square and only a hit carries the accent. The other round kinds keep the same language. A pub claim is the claim set large on a `well` quote block with `accent-text` quote marks, then two well buttons (Rubbish, True); its reveal shows each part's two figures as small well cells, the winner's ringed. A spec sheet is a `panel` card with a 4px ink top rule and dashed rows (label in DM Mono, figure large), next to three compact car cards; on reveal each decoy lists the figures that give it away. In order shows four slots (dashed until filled, the next one ink-outlined; one per row on phones, so each placed name reads in full) over four compact cards whose position badge fills with ink when placed; the reveal lists the true order, rows the player placed right ringed in `accent`. Guess the figure pairs the car card with a large DM Mono input on an ink underline and a slider with a 28px `primary` thumb and labelled ticks; until the player slides or types, the input is empty, the thumb is hollow and Lock in is disabled, so the starting position is never a guess; the reveal redraws the scale with the point and half-point bands in `accent` and `accent-soft` and two markers (actual in accent, the guess in ink). The round strip labels each round's kind under its number (a short word; one letter on phones). Half a point is a dashed accent rule in the round strip, a half-filled circle icon, and a diagonally half-orange square on the end screen. Hub art: two pint glasses in ink line with soft fills (`line`, `accent-soft`); the single solid orange accent is the winning pint's head.

### Game feedback

In Detail animates the crop into the full photograph, shakes the field and photograph once on an incorrect guess, and briefly pops the score with a bounded particle burst on success. Reduced motion removes those animations and transitions and hides the particles. These effects belong to the game’s answer lifecycle.

## Do's and Don'ts

### Do:
- Do reuse the shared CSS variables so surfaces follow the active ambient-light theme.
- Do use Inter Tight for headings and prose, and DM Mono for measurements, scores and progress.
- Do retain the shared focus-visible outline and clear disabled states.
- Do keep game-specific art, photography and layout variants local to their game.
- Do remove In Detail’s animation and transitions under reduced motion.

### Don't:
- Don't replace the shared shell palette or font pairing when adding an ordinary game.
- Don't infer a global ink-filled primary button from In Detail’s local override.
- Don't treat the 600px photo sizing rule as a constraint on every game.
- Don't inherit the existing decorative kickers or glyph arrow as reusable system components.

Pre-existing drift not canonized or repaired: decorative uppercase kickers in hub/game markup and the hub’s glyph arrow remain in the implementation. They are omitted from the reusable component record because the current Impeccable craft floor excludes them; this documentation pass does not change app code.

Source boundary: `src/lab.css`, `src/lab.ts`, `src/hub/style.css`, `src/stats/style.css`, sampled hub markup and the game styles in `src/detail`, `src/close` and `src/how-early`. The parent review verified desktop, mobile, reveal and mobile summary renders. This record describes the current code; it does not claim every inherited contrast or theme state was re-audited.
