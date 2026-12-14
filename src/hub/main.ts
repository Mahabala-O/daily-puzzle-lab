import { frameDate, frameFooter, frameHeader, frameNav, frameTotal } from '../lab.ts';
import './style.css';

import { h } from '../dom.ts';
import { s } from '../close/ui.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';
import { loadGame, loadRecord as loadHowEarlyRecord, puzzleNumber } from '../how-early/daily.ts';
import { picks, totalScore } from '../how-early/game.ts';
import { dayNumber, loadProgress, loadRecord as loadCloseRecord } from '../close/store.ts';
import { dailyProgress, dayNumber as detailDayNumber, loadStats as loadDetailStats } from '../detail/store.ts';
import { dailyProgress as pubProgress, dayNumber as pubDayNumber, dayScore as pubDayScore, formatScore as formatPubScore, loadStats as loadPubStats, ROUNDS as PUB_ROUNDS } from '../pub/store.ts';
import { closeEnoughState, countWord, howEarlyState, inDetailState, pubArgumentState, TODAY_GAMES } from '../today.ts';

interface Status {
  /** Short state for the chip: not started, in progress, done. */
  state: 'new' | 'playing' | 'done';
  text: string;
  streak: number;
}

/* The state (new, playing, done) comes from the shared reader in today.ts, so the
   chips and every game's "Next puzzle" handoff agree; the hub adds the detail. */

function howEarlyStatus(): Status {
  const n = puzzleNumber();
  const record = loadHowEarlyRecord();
  const streak = record.last >= n - 1 ? record.streak : 0;
  const state = howEarlyState();
  const game = loadGame(`day-${n}`);
  if (state === 'new' || !game) return { state: 'new', text: 'Play today', streak };
  if (state === 'playing') return { state, text: `In progress · ${picks(game).length} of 3 picks`, streak };
  return { state, text: `Done · ${totalScore(game)} points`, streak };
}

function closeEnoughStatus(): Status {
  const n = dayNumber();
  const p = loadProgress(n);
  const record = loadCloseRecord();
  const streak = record.lastDay >= n - 1 ? record.streak : 0;
  const state = closeEnoughState();
  if (state === 'new') return { state, text: 'Play today', streak };
  if (state === 'playing') return { state, text: `In progress · ${p.results.filter(Boolean).length} of 5 rounds`, streak };
  return { state, text: `Done · ${p.results.reduce((a, r) => a + (r?.score ?? 0), 0)}/500`, streak };
}

function inDetailStatus(): Status {
  const day = detailDayNumber();
  const progress = dailyProgress(day);
  const stats = loadDetailStats();
  const streak = stats.lastDay >= day - 1 ? stats.streak : 0;
  const state = inDetailState();
  if (state === 'new') return { state, text: 'Play today', streak };
  if (state === 'playing') return { state, text: `In progress · ${progress?.rounds.filter(r => r.outcome).length ?? 0} of 5 details`, streak };
  return { state, text: `Done · ${progress!.rounds.reduce((sum, r) => sum + r.score, 0)}/500`, streak };
}

function pubArgumentStatus(): Status {
  const day = pubDayNumber();
  const answers = pubProgress(day)?.answers ?? [];
  const stats = loadPubStats();
  const streak = stats.lastDay >= day - 1 ? stats.streak : 0;
  const state = pubArgumentState();
  if (state === 'new') return { state, text: 'Play today', streak };
  if (state === 'playing') return { state, text: `In progress · ${answers.length} of ${PUB_ROUNDS} rounds`, streak };
  return { state, text: `Done · ${formatPubScore(pubDayScore({ answers }))}/${PUB_ROUNDS}`, streak };
}

function inDetailArt(): HTMLImageElement {
  return h('img', { class: 'art', src: '/art/in-detail.svg', alt: '', width: '280', height: '150', 'aria-hidden': 'true', decoding: 'async' }) as HTMLImageElement;
}

/* Small drawings for each card, in the same ink-and-orange style. */

function howEarlyArt(): SVGSVGElement {
  const rows = [5, 4, 3, 2, 1];
  return s('svg', { class: 'art', viewBox: '0 0 280 150', 'aria-hidden': 'true' },
    ...rows.flatMap((v, i) => {
      const y = 14 + i * 26;
      const open = i < 2;
      return [
        s('rect', { class: open ? 'a-ink' : 'a-line', x: 16, y, width: 20, height: 20, rx: 5 }),
        s('text', { class: open ? 'a-num-on' : 'a-num', x: 26, y: y + 14.5, 'text-anchor': 'middle' }, v),
        s('rect', { class: open ? 'a-bar' : 'a-bar-off', x: 46, y: y + 6, width: open ? 190 - i * 50 : 150 - i * 18, height: 8, rx: 4 }),
      ];
    }),
    s('circle', { class: 'a-accent', cx: 250, cy: 50, r: 12 }));
}

function closeEnoughArt(): SVGSVGElement {
  const c = [70, 118];
  return s('svg', { class: 'art', viewBox: '0 0 280 150', 'aria-hidden': 'true' },
    s('path', { class: 'a-wedge', d: `M${c[0]} ${c[1]} L${c[0] + 58} ${c[1]} A58 58 0 0 0 ${c[0] + 29} ${c[1] - 50} Z` }),
    s('line', { class: 'a-stroke', x1: c[0], y1: c[1], x2: c[0] + 110, y2: c[1] }),
    s('line', { class: 'a-stroke', x1: c[0], y1: c[1], x2: c[0] + 55, y2: c[1] - 95 }),
    s('line', { class: 'a-guess', x1: c[0], y1: c[1], x2: c[0] + 80, y2: c[1] - 80 }),
    s('circle', { class: 'a-ink-fill', cx: c[0], cy: c[1], r: 5 }),
    s('path', { class: 'a-string', d: 'M190 40 C 210 10, 240 20, 232 52 S 200 90, 228 108 S 262 120, 262 96' }),
    s('rect', { class: 'a-accent', x: 186, y: 128, width: 76, height: 8, rx: 2 }));
}

/* Two pints side by side, one a little fuller: the argument, in glassware.
   Ink line and soft fills; the only solid orange is the winning pint's head. */
function pubArgumentArt(): SVGSVGElement {
  // A tapered pint: wide at the rim, narrower at the base, with a thick base line.
  const pint = (x: number) => `M${x} 22 L${x + 56} 22 L${x + 49} 128 Q${x + 48.5} 134 ${x + 43} 134 L${x + 13} 134 Q${x + 7.5} 134 ${x + 7} 128 Z`;
  // Inset of the glass wall at height y (follows the taper).
  const inset = (y: number) => 3 + ((y - 22) / 112) * 7;
  // Liquid inside the glass from height y down to the base.
  const beer = (x: number, y: number) => `M${x + inset(y)} ${y} L${x + 56 - inset(y)} ${y} L${x + 46.5} 130 L${x + 9.5} 130 Z`;
  return s('svg', { class: 'art', viewBox: '0 0 280 150', 'aria-hidden': 'true' },
    s('path', { class: 'a-pour-off', d: beer(56, 58) }),
    s('path', { class: 'a-pour', d: beer(168, 44) }),
    s('path', { class: 'a-glass', d: pint(56) }),
    s('path', { class: 'a-glass', d: pint(168) }),
    s('line', { class: 'a-level', x1: 56 + inset(58), y1: 58, x2: 112 - inset(58), y2: 58 }),
    s('line', { class: 'a-head', x1: 168 + inset(44) + 1, y1: 44, x2: 224 - inset(44) - 1, y2: 44 }),
    s('text', { class: 'a-vs', x: 140, y: 86, 'text-anchor': 'middle' }, 'vs'),
    s('path', { class: 'a-tick', d: 'M28 44 H44 M28 58 H40 M236 44 H252 M240 58 H252' }));
}

interface Game {
  href: string;
  name: string;
  kind: string;
  blurb: string;
  length: string;
  art: () => SVGSVGElement | HTMLImageElement;
  status: () => Status;
}

const GAMES: Game[] = [
  {
    href: 'how-early/',
    name: 'How Early?',
    kind: 'Words',
    blurb: 'Five clues describe a hidden category, from cryptic to plain. Name things that fit as early as you dare. Rare answers score triple.',
    length: '3–5 min',
    art: howEarlyArt,
    status: howEarlyStatus,
  },
  {
    href: 'close-enough/',
    name: 'Close Enough',
    kind: 'By eye',
    blurb: 'Five quick rounds: guess an angle, a string’s length, a drink’s level, when to stop pushing your luck, and a courier route.',
    length: '5–8 min',
    art: closeEnoughArt,
    status: closeEnoughStatus,
  },
  {
    href: 'in-detail/',
    name: 'In Detail',
    kind: 'Cars',
    blurb: 'A headlight, a stitch, a familiar shape. Name the model from five tiny details, with 30 seconds for each. The make is optional.',
    length: '3 min',
    art: inDetailArt,
    status: inDetailStatus,
  },
  {
    href: 'pub-argument/',
    name: 'Pub Argument',
    kind: 'Car specs',
    blurb: 'Settle it with sourced specs. Higher or lower, pub claims, mystery spec sheets, a line-up to order and a figure to guess: ten rounds a day.',
    length: '3–4 min',
    art: pubArgumentArt,
    status: pubArgumentStatus,
  },
];
// Hub order and today's set must agree: the "Next puzzle" handoff walks TODAY_GAMES.
if (GAMES.length !== TODAY_GAMES.length) throw new Error('Hub cards and TODAY_GAMES disagree');

const root = document.querySelector<HTMLDivElement>('#app')!;
const countdown = h('span', { class: 'mono' }, formatCountdown(msUntilTomorrow()));
setInterval(() => (countdown.textContent = formatCountdown(msUntilTomorrow())), 1000);

const cards = GAMES.map((g) => {
  const st = g.status();
  return h('a', { class: `game state-${st.state}`, href: g.href },
    h('div', { class: 'art-well' }, g.art()),
    h('div', { class: 'game-body' },
      h('div', { class: 'kicker' }, g.kind, h('span', { class: 'rule' }, g.length)),
      h('h2', {}, g.name),
      h('p', { class: 'blurb' }, g.blurb),
      h('div', { class: 'game-foot' },
        h('span', { class: `status ${st.state}` }, st.text),
        st.streak > 1 ? h('span', { class: 'streak' }, `Streak ${st.streak}`) : null,
        h('span', { class: 'go', 'aria-hidden': 'true' }, '→'))));
});

const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const done = GAMES.filter((g) => g.status().state === 'done').length;

root.append(
  frameNav({ stats: 'stats/' }),
  frameHeader('Squint', frameDate(new Date(), true), frameTotal(h('span', {}, `${done}/${GAMES.length}`), 'done today', 'Puzzles done today')),
  h('p', { class: 'intro' }, `${capital(countWord(GAMES.length))} small puzzles a day: one about words, one about judging by eye, two about cars. Everyone gets the same set, and in Close Enough, close counts.`),
  h('main', { class: 'games' }, ...cards),
  h('a', { class: 'stats-link', href: 'stats/' },
    h('span', { class: 'kicker' }, 'Your stats'),
    h('span', { class: 'sl-text' }, 'Scores, streaks, averages and every day you’ve played'),
    h('span', { class: 'go', 'aria-hidden': 'true' }, '→')),
  frameFooter(h('span', {}, 'New puzzles in ', countdown), null),
);
