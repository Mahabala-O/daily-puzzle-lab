import '../lab.ts';
import './style.css';

import { h } from '../dom.ts';
import { s } from '../close/ui.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';
import { loadGame, loadRecord as loadHowEarlyRecord, puzzleNumber } from '../how-early/daily.ts';
import { picks, totalScore } from '../how-early/game.ts';
import { dayNumber, loadProgress, loadRecord as loadCloseRecord } from '../close/store.ts';
import { dailyProgress, dayNumber as detailDayNumber, loadStats as loadDetailStats } from '../detail/store.ts';

interface Status {
  /** Short state for the chip: not started, in progress, done. */
  state: 'new' | 'playing' | 'done';
  text: string;
  streak: number;
}

/** Today's progress in How Early?, read from the game's own saved state. */
function howEarlyStatus(): Status {
  const n = puzzleNumber();
  const game = loadGame(`day-${n}`);
  const record = loadHowEarlyRecord();
  const streak = record.last >= n - 1 ? record.streak : 0;
  if (!game || (game.status === 'playing' && game.log.length === 0 && game.revealed === 1)) return { state: 'new', text: `Play Nº ${n}`, streak };
  if (game.status === 'playing') return { state: 'playing', text: `In progress · ${picks(game).length} of 3 picks`, streak };
  return { state: 'done', text: `Done · ${totalScore(game)} points`, streak };
}

function closeEnoughStatus(): Status {
  const n = dayNumber();
  const p = loadProgress(n);
  const record = loadCloseRecord();
  const streak = record.lastDay >= n - 1 ? record.streak : 0;
  const done = p.results.filter(Boolean).length;
  if (done === 0 && p.bagDraws === 0) return { state: 'new', text: `Play Nº ${n}`, streak };
  if (done < 5) return { state: 'playing', text: `In progress · ${done} of 5 rounds`, streak };
  const total = p.results.reduce((a, r) => a + (r?.score ?? 0), 0);
  return { state: 'done', text: `Done · ${total}/500`, streak };
}

function inDetailStatus(): Status {
  const day = detailDayNumber();
  const progress = dailyProgress(day);
  const stats = loadDetailStats();
  const streak = stats.lastDay >= day - 1 ? stats.streak : 0;
  const done = progress?.rounds.filter(r => r.outcome).length ?? 0;
  if (done === 5) return { state: 'done', text: `Done · ${progress!.rounds.reduce((sum, r) => sum + r.score, 0)}/500`, streak };
  if (done || progress?.rounds.some(r => r.deadline !== null)) return { state: 'playing', text: `In progress · ${done} of 5 details`, streak };
  return { state: 'new', text: `Play Nº ${day}`, streak };
}

function inDetailArt(): SVGSVGElement {
  return s('svg', { class: 'art', viewBox: '0 0 280 150', 'aria-hidden': 'true' },
    s('defs', {}, s('clipPath', { id: 'detail-preview-clip' }, s('rect', { x: 64, y: 13, width: 152, height: 124, rx: 6 }))),
    s('image', { href: '/cars/001.webp', x: -460, y: -210, width: 900, height: 600, 'clip-path': 'url(#detail-preview-clip)' }),
    s('path', { class: 'a-guess', d: 'M54 38V10h28 M198 10h28v28 M226 112v28h-28 M82 140H54v-28' }));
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

interface Game {
  href: string;
  name: string;
  kind: string;
  blurb: string;
  length: string;
  art: () => SVGSVGElement;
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
    blurb: 'A headlight, a stitch, a familiar shape. Identify the make and model from five tiny details, with 30 seconds for each.',
    length: '3 min',
    art: inDetailArt,
    status: inDetailStatus,
  },
];

const root = document.querySelector<HTMLDivElement>('#app')!;
const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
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

const done = GAMES.filter((g) => g.status().state === 'done').length;

root.append(
  h('header', { class: 'top hub-top' },
    h('div', { class: 'brand' },
      h('h1', {}, h('span', { class: 'dot', 'aria-hidden': 'true' }), 'Puzzle Lab'),
      h('span', { class: 'no' }, today)),
    h('div', { class: 'total', 'aria-label': 'Puzzles done today' }, `${done}/${GAMES.length}`, h('small', {}, 'done today'))),
  h('p', { class: 'intro' }, 'Small daily puzzles about words, logic and judging by eye. Everyone gets the same puzzles each day, and near misses still count.'),
  h('main', { class: 'games' }, ...cards),
  h('a', { class: 'stats-link', href: 'stats/' },
    h('span', { class: 'kicker' }, 'Your stats'),
    h('span', { class: 'sl-text' }, 'Scores, streaks, averages and every day you’ve played'),
    h('span', { class: 'go', 'aria-hidden': 'true' }, '→')),
  h('footer', { class: 'foot' }, h('span', {}, 'New puzzles in ', countdown), h('a', { href: 'stats/' }, 'Your stats')),
);
