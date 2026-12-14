import { frameFooter, frameHeader, frameNav, frameTotal } from '../lab.ts';
import './style.css';

import { h, type Child } from '../dom.ts';
import { puzzleNumber } from '../how-early/daily.ts';
import { ROUNDS as CLOSE_ROUNDS } from '../close/puzzles.ts';
import { dayNumber } from '../close/store.ts';
import { barList, calendar, columnChart, segmented } from './chart.ts';
import { calendarWeeks, CLOSE_MAX, dateKey, EARLY_MAX, DETAIL_MAX, loadHistory, mean, PUB_MAX, streaks, summarize, type CloseDay, type EarlyDay, type DetailDay, type PubDay, type Summary } from './data.ts';
import { countWord, GAMES_WORD, TODAY_GAMES } from '../today.ts';
import { dayNumber as pubDayNumber, formatScore as formatPubScore, loadStats as loadPubStats, mergeStats as mergePubStats } from '../pub/store.ts';
import { STATS as PUB_STATS } from '../pub/questions.ts';
import { ROUND_LABELS as PUB_ROUND_LABELS, ROUND_TYPES as PUB_ROUND_TYPES, STAT_KEYS } from '../pub/types.ts';

const root = document.querySelector<HTMLDivElement>('#app')!;
const DAY_MS = 86_400_000;
const today = new Date();
const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
const long = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const pct = (x: number) => `${Math.round(x * 100)}%`;
const one = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

type Range = 30 | 90 | 0;
const RANGES: { value: Range; label: string }[] = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 0, label: 'All time' },
];

let range: Range = 30;
try {
  const raw = localStorage.getItem('puzzle-lab:stats-range');
  const saved = raw === null ? NaN : Number(raw);
  if (saved === 30 || saved === 90 || saved === 0) range = saved;
} catch {
  /* fine: default range */
}

const history = loadHistory();
const allDays: { date: Date }[] = [...history.close, ...history.early, ...history.detail, ...history.pub];

/* ---------------------------------------------------------------- pieces */

function tile(label: string, value: Child, sub?: Child, cls = ''): HTMLElement {
  return h('div', { class: `tile ${cls}` }, h('span', { class: 'tile-label' }, label), h('span', { class: 'tile-value' }, value), sub ? h('span', { class: 'tile-sub' }, sub) : null);
}

function trend(sum: Summary, unit: string): Child {
  if (sum.recent === null) return 'Play a few more days to see a trend';
  if (sum.before === null) return `Last 7 games, out of ${unit}`;
  const d = Math.round(sum.recent - sum.before);
  if (d === 0) return 'Same as the 7 before';
  return h('span', { class: d > 0 ? 'up' : 'down' }, `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} on the 7 before`);
}

/** Averages to the nearest point, or to a tenth on a ten-point game (Pub Argument scores in halves). */
const avg = (x: number, max: number): string => max <= 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x));

function tiles(sum: Summary, max: number): HTMLElement {
  return h('div', { class: 'tiles' },
    tile('Average', avg(sum.average, max), `out of ${max}`),
    tile('Best', sum.best ? String(sum.best.score) : '–', sum.best ? long(sum.best.date) : 'nothing yet'),
    tile('Last 7', sum.recent === null ? '–' : avg(sum.recent, max), trend(sum, String(max))),
    tile('Played', String(sum.played), sum.played === 1 ? 'day' : 'days'),
    tile('Streak', String(sum.streaks.current), `best ${sum.streaks.best}`, sum.streaks.current > 0 ? 'hot' : ''));
}

function inRange<T extends { date: Date }>(days: T[]): T[] {
  if (!range) return days;
  const from = +todayStart - (range - 1) * DAY_MS;
  return days.filter((d) => +d.date >= from);
}

function chartFor(days: { date: Date }[], value: (d: never) => number, max: number, ticks: number[], unit: string): HTMLElement {
  const first = days[0]?.date ?? todayStart;
  const from = range ? new Date(+todayStart - (range - 1) * DAY_MS) : new Date(Math.min(+first, +todayStart - 6 * DAY_MS));
  return columnChart({ points: days.map((d) => ({ date: d.date, value: value(d as never) })), from, to: todayStart, max, ticks, unit });
}

function section(id: string, kicker: string, title: string, href: string | null, ...body: Child[]): HTMLElement {
  return h('section', { class: 'card stats-card', id },
    h('header', { class: 'sec-head' },
      h('div', {}, kicker ? h('div', { class: 'kicker' }, kicker) : null, h('h2', {}, title)),
      href ? h('a', { class: 'play-link', href }, 'Play today →') : null),
    ...body);
}

/* The card's header already carries the one play link, so the empty note is just words (F27). */
function empty(text: string): HTMLElement {
  return h('p', { class: 'empty' }, text);
}

/* ---------------------------------------------------------------- sections */

function overview(): HTMLElement {
  const done = new Map<string, number>();
  for (const d of allDays) done.set(dateKey(d.date), (done.get(dateKey(d.date)) ?? 0) + 1);
  const index = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
  const days = [...done.keys()].map((k) => {
    const [y, m, d] = k.split('-').map(Number);
    return index(new Date(y, m - 1, d));
  });
  const lab = streaks(days, index(todayStart));
  const games = TODAY_GAMES.length;
  const allGames = [...done.values()].filter((n) => n >= games).length;
  const narrow = matchMedia('(max-width: 600px)').matches;
  // Start just before the first saved day rather than months of empty weeks (F27).
  const firstDay = allDays.reduce<Date | null>((a, d) => (a && +a <= +d.date ? a : d.date), null);
  const weeks = calendarWeeks(firstDay, todayStart, narrow ? 16 : 26);

  return section('overview', 'Every game', 'Your days in the lab', null,
    h('div', { class: 'tiles' },
      tile('Days played', String(done.size), 'at least one game'),
      tile(`All ${GAMES_WORD} games`, String(allGames), done.size ? `${pct(allGames / done.size)} of your days` : 'nothing yet'),
      tile('Squint streak', String(lab.current), `best ${lab.best}`, lab.current > 0 ? 'hot' : ''),
      tile('Games finished', String(allDays.length), 'all time')),
    h('div', { class: 'cal-wrap' },
      calendar(done, todayStart, weeks, dateKey, games),
      h('ul', { class: 'legend cal-legend' },
        h('li', {}, h('i', { class: 'cal-cell l0', 'aria-hidden': 'true' }), 'Nothing'),
        h('li', {}, h('i', { class: 'cal-cell l1', 'aria-hidden': 'true' }), 'One game'),
        h('li', {}, h('i', { class: 'cal-cell l2', 'aria-hidden': 'true' }), games > 3 ? `Two to ${countWord(games - 1)}` : 'Two games'),
        h('li', {}, h('i', { class: 'cal-cell l3', 'aria-hidden': 'true' }), `All ${GAMES_WORD}`))));
}

/** Times a question must have been asked before it can be called your best or toughest. */
const PUB_LABEL_MIN = 5;

function pubSection(): HTMLElement {
  const all = history.pub;
  const days = inRange(all);
  const record = loadPubStats();
  const runNote = record.runs ? h('p', { class: 'empty' }, `Keep arguing: best run ${record.bestRun} in a row, over ${record.runs} ${record.runs === 1 ? 'run' : 'runs'}.`) : null;
  if (!all.length) return section('pub', 'Car specs', 'Pub Argument', '../pub-argument/', empty('No finished days yet.'), runNote);
  if (!days.length) return section('pub', 'Car specs', 'Pub Argument', '../pub-argument/', h('p', { class: 'empty' }, 'Nothing in this range. Try “All time”.'), runNote);
  const sum = summarize(days, (d: PubDay) => d.score, pubDayNumber());
  sum.streaks = streaks(all.map((d) => d.n), pubDayNumber());
  const rounds = days.flatMap((d) => d.rounds);
  const right = rounds.filter((r) => r.correct).length;
  const points = rounds.reduce((n, r) => n + r.score, 0);
  // Share of the points available, so half points count as halves.
  const share = (rs: typeof rounds) => (rs.length ? (rs.reduce((n, r) => n + r.score, 0) / rs.length) * 100 : 0);
  const byType = PUB_ROUND_TYPES.map((t) => {
    const asked = rounds.filter((r) => r.type === t);
    return { label: PUB_ROUND_LABELS[t], asked: asked.length, value: share(asked) };
  }).filter((b) => b.asked);
  const byStat = STAT_KEYS.map((k) => {
    // A two-part claim counts towards both of its stats.
    const asked = rounds.filter((r) => r.stats.includes(k));
    return { label: PUB_STATS[k].label, asked: asked.length, value: share(asked) };
  }).filter((b) => b.asked);
  // Best and toughest only when there is enough to go on: asked at least
  // PUB_LABEL_MIN times, and a clear leader (no tie) at either end.
  const ends = (list: typeof byStat) => {
    const eligible = list.filter((b) => b.asked >= PUB_LABEL_MIN).sort((a, b) => b.value - a.value);
    const top = eligible.length > 1 && eligible[0].value > eligible[1].value ? eligible[0] : null;
    const bottom = eligible.length > 1 && eligible[eligible.length - 1].value < eligible[eligible.length - 2].value ? eligible[eligible.length - 1] : null;
    return (b: (typeof list)[number]) => (b === top ? 'your best' : b === bottom ? 'your toughest' : undefined);
  };
  const typeNote = ends(byType), statNote = ends(byStat);
  // Half-point buckets: index k holds days that scored k / 2.
  const dist = Array.from({ length: PUB_MAX * 2 + 1 }, (_, k) => days.filter((d) => Math.round(d.score * 2) === k).length);
  const lo = Math.round(Math.min(...days.map((d) => d.score)) * 2), hi = Math.round(Math.max(...days.map((d) => d.score)) * 2);
  return section('pub', 'Car specs', 'Pub Argument', '../pub-argument/', tiles(sum, PUB_MAX),
    h('div', { class: 'block' },
      h('h3', {}, 'Daily scores', h('span', { class: 'key' }, h('i', { class: 'k-bar' }), 'points', h('i', { class: 'k-line' }), '7-day average')),
      chartFor(days, (d: PubDay) => d.score, PUB_MAX, [0, 5, 10], '/ 10')),
    h('div', { class: 'split' },
      h('div', { class: 'block' },
        h('h3', {}, 'Score distribution', h('span', { class: 'key' }, 'days')),
        // From your best score down to your worst, so the bars stay few and in order. A half-point score gets a bar only when you have one.
        barList(dist.map((n, k) => ({ label: `${formatPubScore(k / 2)} points`, value: n })).slice(lo, hi + 1).filter((b, i) => b.value > 0 || (lo + i) % 2 === 0).reverse(), Math.max(1, ...dist))),
      h('div', { class: 'block' },
        h('h3', {}, 'Points by round type', h('span', { class: 'key' }, '% of points')),
        barList(byType.map((b) => ({ label: b.label, value: b.value, note: typeNote(b) })), 100),
        h('dl', { class: 'facts gap' },
          h('dt', {}, 'Points'), h('dd', {}, formatPubScore(points), h('small', {}, ` of ${rounds.length} · ${pct(points / rounds.length)}`)),
          h('dt', {}, 'Rounds fully right'), h('dd', {}, String(right), h('small', {}, ` of ${rounds.length}`)),
          h('dt', {}, 'Perfect days'), h('dd', {}, String(days.filter((d) => d.score === PUB_MAX).length)),
          h('dt', {}, 'Best Keep arguing run'), h('dd', {}, String(record.bestRun), h('small', {}, record.runs ? ` in a row · ${record.runs} ${record.runs === 1 ? 'run' : 'runs'}` : ' · not played yet'))))),
    h('div', { class: 'block' },
      h('h3', {}, 'Points by stat', h('span', { class: 'key' }, '% of points')),
      barList(byStat.map((b) => ({ label: b.label, value: b.value, note: statNote(b) })), 100)));
}

function detailSection(): HTMLElement {
  const all = history.detail;
  const days = inRange(all);
  if (!all.length) return section('detail', 'Cars', 'In Detail', '../in-detail/', empty('No finished sets yet.'));
  if (!days.length) return section('detail', 'Cars', 'In Detail', '../in-detail/', h('p', { class: 'empty' }, 'Nothing in this range. Try “All time”.'));
  const sum = summarize(days, (d: DetailDay) => d.total, dayNumber());
  sum.streaks = streaks(all.map(d => d.n), dayNumber());
  const found = days.reduce((n, d) => n + d.correct, 0);
  return section('detail', 'Cars', 'In Detail', '../in-detail/', tiles(sum, DETAIL_MAX),
    h('div', { class: 'block' }, h('h3', {}, 'Daily totals'), chartFor(days, (d: DetailDay) => d.total, DETAIL_MAX, [0, 250, 500], '/ 500')),
    h('div', { class: 'block' }, h('h3', {}, 'An eye for detail'), h('dl', { class: 'facts' },
      h('dt', {}, 'Cars identified'), h('dd', {}, String(found), h('small', {}, ` of ${days.length * 5} · ${pct(found / (days.length * 5))}`)),
      h('dt', {}, 'Perfect sets'), h('dd', {}, String(days.filter(d => d.correct === 5).length)),
      h('dt', {}, 'Wider crops used'), h('dd', {}, String(days.reduce((n, d) => n + d.hints, 0))),
      h('dt', {}, 'Time ran out'), h('dd', {}, String(days.reduce((n, d) => n + d.timeouts, 0))))));
}

function closeSection(): HTMLElement {
  const all = history.close;
  const days = inRange(all);
  if (!all.length) return section('close', 'By eye', 'Close Enough', '../close-enough/', empty('No finished days yet.'));
  if (!days.length) return section('close', 'By eye', 'Close Enough', '../close-enough/', h('p', { class: 'empty' }, 'Nothing in this range. Try “All time”.'));

  const sum = summarize(days, (d: CloseDay) => d.total, dayNumber());
  sum.streaks = streaks(all.map((d) => d.n), dayNumber());
  const rounds = CLOSE_ROUNDS.map((r, i) => ({ label: r.name, value: mean(days.map((d) => d.scores[i])) }));
  const order = [...rounds].sort((a, b) => b.value - a.value);
  const perfect = days.reduce((a, d) => a + d.scores.filter((x) => x === 100).length, 0);
  const busts = days.filter((d) => d.busted).length;
  const routes = days.flatMap((d) => (d.routeExtra === null ? [] : [d.routeExtra]));
  const shortest = routes.filter((x) => x < 0.001).length;

  return section('close', 'By eye', 'Close Enough', '../close-enough/',
    tiles(sum, CLOSE_MAX),
    h('div', { class: 'block' },
      h('h3', {}, 'Daily totals', h('span', { class: 'key' }, h('i', { class: 'k-bar' }), 'score', h('i', { class: 'k-line' }), '7-day average')),
      chartFor(days, (d: CloseDay) => d.total, CLOSE_MAX, [0, 250, 500], '/ 500')),
    h('div', { class: 'split' },
      h('div', { class: 'block' },
        h('h3', {}, 'Average by round', h('span', { class: 'key' }, 'out of 100')),
        barList(rounds.map((r) => ({ ...r, note: r === order[0] ? 'your best' : r === order[order.length - 1] ? 'your toughest' : undefined })), 100)),
      h('div', { class: 'block' },
        h('h3', {}, 'Little facts'),
        h('dl', { class: 'facts' },
          h('dt', {}, 'Perfect rounds'), h('dd', {}, String(perfect), h('small', {}, ` of ${days.length * 5}`)),
          h('dt', {}, 'Push your luck busts'), h('dd', {}, String(busts), h('small', {}, ` · ${pct(busts / days.length)} of days`)),
          h('dt', {}, 'Shortest possible route'), h('dd', {}, String(shortest), h('small', {}, ` of ${routes.length} runs`)),
          h('dt', {}, 'Courier routes, on average'), h('dd', {}, routes.length ? `${one(mean(routes) * 100)}%` : '–', h('small', {}, ' longer than the best')),
          h('dt', {}, 'Best single round'), h('dd', {}, order[0].label)))));
}

function earlySection(): HTMLElement {
  const all = history.early;
  const days = inRange(all);
  if (!all.length) return section('early', 'Words', 'How Early?', '../how-early/', empty('No finished rounds yet.'));
  if (!days.length) return section('early', 'Words', 'How Early?', '../how-early/', h('p', { class: 'empty' }, 'Nothing in this range. Try “All time”.'));

  const sum = summarize(days, (d: EarlyDay) => d.score, puzzleNumber());
  sum.streaks = streaks(all.map((d) => d.n), puzzleNumber());
  const picks = days.flatMap((d) => d.picks);
  const count = (t: string) => picks.filter((p) => p.tier === t).length;
  const top = [...picks].sort((a, b) => b.points - a.points)[0];
  const full = days.filter((d) => d.picks.length === 3).length;
  const byClue = [1, 2, 3, 4, 5].map((c) => ({ label: `Clue ${c}`, value: picks.filter((p) => p.clue === c).length }));

  return section('early', 'Words', 'How Early?', '../how-early/',
    tiles(sum, EARLY_MAX),
    h('div', { class: 'block' },
      h('h3', {}, 'Daily scores', h('span', { class: 'key' }, h('i', { class: 'k-bar' }), 'score', h('i', { class: 'k-line' }), '7-day average')),
      chartFor(days, (d: EarlyDay) => d.score, EARLY_MAX, [0, 15, 30, 45], 'pts')),
    h('div', { class: 'split' },
      h('div', { class: 'block' },
        h('h3', {}, 'How rare your picks are', h('span', { class: 'key' }, `${picks.length} picks`)),
        picks.length
          ? segmented([
            { label: 'Rare ×3', value: count('rare'), cls: 't-rare' },
            { label: 'Uncommon ×2', value: count('uncommon'), cls: 't-uncommon' },
            { label: 'Common ×1', value: count('common'), cls: 't-common' },
          ])
          : h('p', { class: 'empty' }, 'No picks yet.'),
        h('h3', { class: 'gap' }, 'When you pick', h('span', { class: 'key' }, 'earlier scores more')),
        barList(byClue, Math.max(1, ...byClue.map((b) => b.value)))),
      h('div', { class: 'block' },
        h('h3', {}, 'Little facts'),
        h('dl', { class: 'facts' },
          h('dt', {}, 'Average clue per pick'), h('dd', {}, picks.length ? one(mean(picks.map((p) => p.clue))) : '–', h('small', {}, ' of 5')),
          h('dt', {}, 'Picks per round'), h('dd', {}, one(picks.length / days.length), h('small', {}, ' of 3')),
          h('dt', {}, 'All three picks found'), h('dd', {}, String(full), h('small', {}, ` · ${pct(full / days.length)} of rounds`)),
          h('dt', {}, 'Best single pick'), h('dd', {}, top ? `${top.label}` : '–', top ? h('small', {}, ` · ${top.points} pts on clue ${top.clue}`) : null),
          h('dt', {}, 'Rare finds'), h('dd', {}, String(count('rare')), h('small', {}, picks.length ? ` · ${pct(count('rare') / picks.length)} of picks` : ''))))));
}

function historySection(): HTMLElement {
  const rows = new Map<string, { date: Date; close?: CloseDay; early?: EarlyDay; detail?: DetailDay; pub?: PubDay }>();
  for (const d of history.close) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), close: d });
  for (const d of history.early) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), early: d });
  for (const d of history.detail) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), detail: d });
  for (const d of history.pub) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), pub: d });
  const list = [...rows.values()].sort((a, b) => +b.date - +a.date);
  if (!list.length) return section('history', 'Every day', 'Previous days', null, h('p', { class: 'empty' }, 'Your finished days will show up here.'));

  const ol = h('ol', { class: 'days' });
  const PAGE = 10;
  let shown = 0;
  const more = h('button', { type: 'button', class: 'secondary more' }, 'Show older days');

  function row(r: (typeof list)[number]): HTMLElement {
    const c = r.close, e = r.early, detail = r.detail, pub = r.pub;
    const head = (name: string, score: Child) => h('div', { class: 'dg-head' }, h('span', { class: 'dg-name' }, name), score);
    // Played games get their own cell; the rest fold into one quiet line (F27).
    const games: { name: string; cell: HTMLElement | null }[] = [
      { name: 'How Early?', cell: e ? h('div', { class: 'day-game' },
        head('How Early?', h('span', { class: 'dg-score mono' }, `${e.score}`, h('small', {}, ' pts'))),
        h('p', { class: 'dg-detail' }, h('span', { class: 'cat' }, e.category), ' ',
          ...(e.picks.length ? e.picks.map((p) => h('span', { class: `pick t-${p.tier}` }, p.label, h('small', {}, ` ${p.points}`))) : [h('span', { class: 'dg-none' }, 'no picks')]))) : null },
      { name: 'Close Enough', cell: c ? h('div', { class: 'day-game' },
        head('Close Enough', h('span', { class: 'dg-score mono' }, `${c.total}`, h('small', {}, ' / 500'))),
        h('ol', { class: 'mini', 'aria-label': 'Round scores' }, ...CLOSE_ROUNDS.map((rd, i) =>
          h('li', { title: `${rd.name}: ${c.scores[i]}` }, h('span', { class: 'mini-nm' }, rd.short), h('span', { class: 'mini-bar' }, h('i', { style: `width:${c.scores[i]}%` })), h('span', { class: 'mono' }, String(c.scores[i])))))) : null },
      { name: 'In Detail', cell: detail ? h('div', { class: 'day-game' },
        head('In Detail', h('span', { class: 'dg-score mono' }, String(detail.total), h('small', {}, ' / 500'))),
        h('p', { class: 'dg-detail' }, `${detail.correct} of 5 cars named · ${detail.scores.join(' / ')}`)) : null },
      { name: 'Pub Argument', cell: pub ? h('div', { class: 'day-game' },
        head('Pub Argument', h('span', { class: 'dg-score mono' }, formatPubScore(pub.score), h('small', {}, ` / ${PUB_MAX}`))),
        h('p', { class: 'dg-squares', role: 'img', 'aria-label': `${formatPubScore(pub.score)} of ${PUB_MAX} points` }, ...pub.rounds.map((x) => h('i', { class: x.score >= 1 ? 'on' : x.score > 0 ? 'half' : '' })))) : null },
    ];
    const missed = games.filter((g) => !g.cell).map((g) => g.name);
    return h('li', { class: 'day' },
      h('div', { class: 'day-date' }, h('b', {}, r.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })),
        h('span', {}, r.date.toLocaleDateString('en-GB', { weekday: 'long' }))),
      ...games.flatMap((g) => (g.cell ? [g.cell] : [])),
      missed.length ? h('p', { class: 'dg-missed', style: `--span:${missed.length}` }, `Not played: ${missed.join(', ')}`) : null);
  }

  function page() {
    ol.append(...list.slice(shown, shown + PAGE).map(row));
    shown += PAGE;
    more.hidden = shown >= list.length;
  }
  more.addEventListener('click', page);
  page();
  return section('history', 'Every day', 'Previous days', null, ol, more);
}

/* ---------------------------------------------------------------- backup */

const PREFIXES = ['how-early:', 'close-enough:', 'in-detail:', 'pub-argument:'];
const PUB_STATS_KEY = 'pub-argument:v1:stats';

function playedCount(raw: string): number {
  try {
    return Number((JSON.parse(raw) as { played?: number }).played) || 0;
  } catch {
    return 0;
  }
}

function backupSection(): HTMLElement {
  const note = h('p', { class: 'note', role: 'status' }, 'Your stats are saved in this browser only. Download a backup to move them to another device, or to keep them safe if you clear your browsing data.');
  const save = h('button', { type: 'button', class: 'secondary' }, 'Download backup');
  const load = h('button', { type: 'button', class: 'secondary' }, 'Restore from backup');
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true }) as HTMLInputElement;

  save.addEventListener('click', () => {
    const data: Record<string, string> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        if (PREFIXES.some((p) => k.startsWith(p))) data[k] = localStorage.getItem(k)!;
      }
    } catch {
      note.textContent = 'This browser is blocking saved data, so there is nothing to back up.';
      return;
    }
    const blob = new Blob([JSON.stringify({ app: 'puzzle-lab', version: 1, saved: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `squint-stats-${dateKey(today)}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.getAttribute('href')!), 1000);
    note.textContent = `Backup downloaded: ${Object.keys(data).length} saved items.`;
  });

  load.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as { app?: string; data?: Record<string, unknown> };
      if (parsed.app !== 'puzzle-lab' || !parsed.data || typeof parsed.data !== 'object') throw new Error('not ours');
      const entries = Object.entries(parsed.data).filter(([k, v]) => PREFIXES.some((p) => k.startsWith(p)) && typeof v === 'string');
      // Keep whichever copy of a day is further along, so restoring never wipes newer play.
      let added = 0;
      for (const [k, v] of entries) {
        const current = localStorage.getItem(k);
        if (k === PUB_STATS_KEY) {
          // Pub Argument's record holds the dailies and the Keep arguing best: merge, don't replace.
          const merged = mergePubStats(current, v as string);
          if (merged) { localStorage.setItem(k, JSON.stringify(merged)); added++; }
          continue;
        }
        if (current === null || (k.endsWith('record') || k.endsWith('stats') ? playedCount(v as string) > playedCount(current) : (v as string).length > current.length)) {
          localStorage.setItem(k, v as string);
          added++;
        }
      }
      note.textContent = `Restored ${added} saved items. Reloading…`;
      setTimeout(() => location.reload(), 700);
    } catch {
      note.textContent = 'That file isn’t a Squint backup.';
    }
    file.value = '';
  });

  return section('backup', 'Keep them safe', 'Backup', null, note, h('div', { class: 'two backup-btns' }, save, load), file);
}

/* ---------------------------------------------------------------- page */

const body = h('div', { class: 'stats-body' });
const filter = h('div', { class: 'range', role: 'group', 'aria-label': 'Time range' });

function render() {
  filter.replaceChildren(...RANGES.map((r) => {
    const b = h('button', { type: 'button', class: r.value === range ? 'on' : '', 'aria-pressed': String(r.value === range) }, r.label);
    b.addEventListener('click', () => {
      range = r.value;
      try {
        localStorage.setItem('puzzle-lab:stats-range', String(range));
      } catch {
        /* fine */
      }
      render();
    });
    return b;
  }));
  body.replaceChildren(earlySection(), closeSection(), detailSection(), pubSection());
}

const totalGames = allDays.length;
root.append(
  frameNav({ home: '../' }),
  frameHeader('Your stats', 'Every game you’ve finished in this browser',
    frameTotal(h('span', {}, String(totalGames)), totalGames === 1 ? 'game finished' : 'games finished', 'Games finished')),
  h('main', { class: 'stats-main' },
    overview(),
    h('div', { class: 'range-row' }, h('span', { class: 'kicker' }, 'Showing'), filter),
    body,
    historySection(),
    backupSection()),
  frameFooter('Stats update as soon as you finish a puzzle.'),
);
render();
