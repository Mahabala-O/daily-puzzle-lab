import { frameFooter, frameHeader, frameNav, frameTotal } from '../lab.ts';
import './style.css';

import { h, type Child } from '../dom.ts';
import { puzzleNumber } from '../how-early/daily.ts';
import { ROUNDS as CLOSE_ROUNDS } from '../close/puzzles.ts';
import { dayNumber } from '../close/store.ts';
import { barList, calendar, columnChart, segmented } from './chart.ts';
import { calendarWeeks, CLOSE_MAX, dateKey, EARLY_MAX, DETAIL_MAX, loadHistory, mean, streaks, summarize, type CloseDay, type EarlyDay, type DetailDay, type Summary } from './data.ts';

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

function tiles(sum: Summary, max: number): HTMLElement {
  return h('div', { class: 'tiles' },
    tile('Average', String(Math.round(sum.average)), `out of ${max}`),
    tile('Best', sum.best ? String(sum.best.score) : '–', sum.best ? long(sum.best.date) : 'nothing yet'),
    tile('Last 7', sum.recent === null ? '–' : String(Math.round(sum.recent)), trend(sum, String(max))),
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
  for (const d of [...history.close, ...history.early, ...history.detail]) done.set(dateKey(d.date), (done.get(dateKey(d.date)) ?? 0) + 1);
  const index = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
  const days = [...done.keys()].map((k) => {
    const [y, m, d] = k.split('-').map(Number);
    return index(new Date(y, m - 1, d));
  });
  const lab = streaks(days, index(todayStart));
  const allThree = [...done.values()].filter((n) => n === 3).length;
  const narrow = matchMedia('(max-width: 600px)').matches;
  // Start just before the first saved day rather than months of empty weeks (F27).
  const firstDay = [...history.close, ...history.early, ...history.detail].reduce<Date | null>((a, d) => (a && +a <= +d.date ? a : d.date), null);
  const weeks = calendarWeeks(firstDay, todayStart, narrow ? 16 : 26);

  return section('overview', 'Every game', 'Your days in the lab', null,
    h('div', { class: 'tiles' },
      tile('Days played', String(done.size), 'at least one game'),
      tile('All three games', String(allThree), done.size ? `${pct(allThree / done.size)} of your days` : 'nothing yet'),
      tile('Squint streak', String(lab.current), `best ${lab.best}`, lab.current > 0 ? 'hot' : ''),
      tile('Games finished', String(history.close.length + history.early.length + history.detail.length), 'all time')),
    h('div', { class: 'cal-wrap' },
      calendar(done, todayStart, weeks, dateKey, 3),
      h('ul', { class: 'legend cal-legend' },
        h('li', {}, h('i', { class: 'cal-cell l0', 'aria-hidden': 'true' }), 'Nothing'),
        h('li', {}, h('i', { class: 'cal-cell l1', 'aria-hidden': 'true' }), 'One game'),
        h('li', {}, h('i', { class: 'cal-cell l2', 'aria-hidden': 'true' }), 'Two games'),
        h('li', {}, h('i', { class: 'cal-cell l3', 'aria-hidden': 'true' }), 'All three'))));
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
  const rows = new Map<string, { date: Date; close?: CloseDay; early?: EarlyDay; detail?: DetailDay }>();
  for (const d of history.close) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), close: d });
  for (const d of history.early) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), early: d });
  for (const d of history.detail) rows.set(dateKey(d.date), { ...(rows.get(dateKey(d.date)) ?? { date: d.date }), detail: d });
  const list = [...rows.values()].sort((a, b) => +b.date - +a.date);
  if (!list.length) return section('history', 'Every day', 'Previous days', null, h('p', { class: 'empty' }, 'Your finished days will show up here.'));

  const ol = h('ol', { class: 'days' });
  const PAGE = 10;
  let shown = 0;
  const more = h('button', { type: 'button', class: 'secondary more' }, 'Show older days');

  function row(r: (typeof list)[number]): HTMLElement {
    const c = r.close, e = r.early, detail = r.detail;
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

const PREFIXES = ['how-early:', 'close-enough:', 'in-detail:'];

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
  body.replaceChildren(earlySection(), closeSection(), detailSection());
}

const totalGames = history.close.length + history.early.length + history.detail.length;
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
