import { h } from '../dom.ts';
import { s } from '../close/ui.ts';

const DAY_MS = 86_400_000;
const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const long = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const dayIndex = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);

export interface Point {
  date: Date;
  value: number;
}

/**
 * Daily scores as columns, one slot per calendar day so missed days show as
 * gaps, with a line for the average of the games played in the last 7 days.
 * Redraws at the real width so text never stretches.
 */
export function columnChart(opts: { points: Point[]; from: Date; to: Date; max: number; ticks: number[]; unit: string }): HTMLElement {
  const wrap = h('div', { class: 'chart' });
  const tip = h('div', { class: 'tip', role: 'status' });
  tip.hidden = true;
  const first = dayIndex(opts.from), slots = dayIndex(opts.to) - first + 1;
  const byDay = new Map(opts.points.map((p) => [dayIndex(p.date), p]));
  const avg = new Map<number, number>();
  for (const p of opts.points) {
    const i = dayIndex(p.date);
    const near = opts.points.filter((q) => dayIndex(q.date) <= i && dayIndex(q.date) > i - 7);
    avg.set(i, near.reduce((a, q) => a + q.value, 0) / near.length);
  }

  function draw() {
    const W = Math.max(280, wrap.clientWidth), H = 200;
    const L = 34, R = 8, T = 10, B = 26;
    const pw = W - L - R, ph = H - T - B;
    const slot = pw / slots;
    const bw = Math.max(2, Math.min(24, slot - 2));
    const y = (v: number) => T + ph - (v / opts.max) * ph;
    const x = (i: number) => L + (i - first + 0.5) * slot;

    const grid = opts.ticks.map((t) => s('g', { class: 'grid' },
      s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t) }),
      s('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, t)));

    const bars = opts.points.map((p) => {
      const cx = x(dayIndex(p.date)), top = y(p.value), base = y(0);
      const r = Math.min(4, bw / 2, base - top);
      const d = base - top < 0.5
        ? `M${cx - bw / 2} ${base} h${bw} v-1 h${-bw} Z`
        : `M${cx - bw / 2} ${base} V${top + r} Q${cx - bw / 2} ${top} ${cx - bw / 2 + r} ${top} H${cx + bw / 2 - r} Q${cx + bw / 2} ${top} ${cx + bw / 2} ${top + r} V${base} Z`;
      return s('path', { class: 'bar', d, 'data-day': dayIndex(p.date) });
    });

    // The average line, broken where there was a week without games.
    const segs: string[] = [];
    let prev: number | null = null;
    for (const p of opts.points) {
      const i = dayIndex(p.date);
      const cmd = prev !== null && i - prev < 7 ? 'L' : 'M';
      segs.push(`${cmd}${x(i).toFixed(1)} ${y(avg.get(i)!).toFixed(1)}`);
      prev = i;
    }
    const line = s('path', { class: 'avg-line', d: segs.join(' ') });

    // Date labels: first, last and a few between that don't collide.
    const labels: SVGElement[] = [];
    const every = Math.max(1, Math.ceil(slots / Math.max(2, Math.floor(pw / 70))));
    for (let k = 0; k < slots; k += every) {
      // Leave room for the last date, which is always shown.
      if (k !== 0 && x(first + slots - 1) - x(first + k) < 76) continue; // half a centred label plus the whole end-anchored one
      labels.push(s('text', { class: 'xlab', x: x(first + k), y: H - 6, 'text-anchor': k === 0 ? 'start' : 'middle' }, short(new Date((first + k) * DAY_MS))));
    }
    labels.push(s('text', { class: 'xlab', x: x(first + slots - 1), y: H - 6, 'text-anchor': 'end' }, short(opts.to)));

    const hits = Array.from({ length: slots }, (_, k) => {
      const i = first + k, p = byDay.get(i);
      const r = s('rect', { class: 'hit', x: L + k * slot, y: T, width: slot, height: ph + 2 });
      if (p) {
        r.setAttribute('tabindex', '0');
        r.setAttribute('aria-label', `${long(p.date)}: ${p.value} ${opts.unit}`);
      }
      const show = () => {
        bars.forEach((b) => b.classList.toggle('on', Number(b.getAttribute('data-day')) === i));
        tip.replaceChildren(
          h('b', {}, p ? `${p.value}` : '–', h('small', {}, p ? ` ${opts.unit}` : ' not played')),
          h('span', {}, long(new Date(i * DAY_MS))),
        );
        if (p) tip.append(h('span', { class: 'tip-avg' }, h('i', { 'aria-hidden': 'true' }), `7-day average ${Math.round(avg.get(i)!)}`));
        tip.hidden = false;
        const left = Math.min(Math.max(x(i), 70), W - 70);
        tip.style.left = `${left}px`;
      };
      const hide = () => {
        tip.hidden = true;
        bars.forEach((b) => b.classList.remove('on'));
      };
      r.addEventListener('pointerenter', show);
      r.addEventListener('focus', show);
      r.addEventListener('pointerleave', hide);
      r.addEventListener('blur', hide);
      return r;
    });

    const svg = s('svg', { class: 'chart-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': `Daily scores from ${long(opts.from)} to ${long(opts.to)}` },
      ...grid, ...bars, line, ...labels, ...hits);
    wrap.replaceChildren(svg, tip);
  }

  let last = 0;
  new ResizeObserver(() => {
    if (wrap.clientWidth !== last) {
      last = wrap.clientWidth;
      draw();
    }
  }).observe(wrap);
  return wrap;
}

/** A labelled horizontal bar per item, value at the tip. */
export function barList(items: { label: string; value: number; note?: string }[], max: number): HTMLElement {
  return h('ol', { class: 'bar-list' }, ...items.map((it) =>
    h('li', {},
      h('span', { class: 'bl-label' }, it.label, it.note ? h('small', {}, it.note) : null),
      h('span', { class: 'bl-track' }, h('i', { style: `width:${Math.max(1, (it.value / max) * 100)}%` })),
      h('span', { class: 'bl-value mono' }, String(Math.round(it.value))))));
}

/** One whole split into parts, with each share printed inside when it fits. */
export function segmented(parts: { label: string; value: number; cls: string }[]): HTMLElement {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const bar = h('div', { class: 'seg', role: 'img', 'aria-label': parts.map((p) => `${p.label} ${p.value}`).join(', ') },
    ...parts.filter((p) => p.value > 0).map((p) => {
      const pct = (p.value / total) * 100;
      return h('span', { class: `seg-part ${p.cls}`, style: `flex:${p.value}`, title: `${p.label}: ${p.value} (${Math.round(pct)}%)` },
        pct >= 12 ? `${Math.round(pct)}%` : '');
    }));
  const legend = h('ul', { class: 'legend' }, ...parts.map((p) =>
    h('li', {}, h('i', { class: `sw ${p.cls}`, 'aria-hidden': 'true' }), p.label, h('b', { class: 'mono' }, String(p.value)))));
  return h('div', { class: 'seg-wrap' }, bar, legend);
}

/** Weeks as columns, Monday at the top; each cell is shaded by how many games were done. */
export function calendar(done: Map<string, number>, to: Date, weeks: number, key: (d: Date) => string, games: number): HTMLElement {
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  const offset = (end.getDay() + 6) % 7;
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - offset - (weeks - 1) * 7);
  const cols: HTMLElement[] = [];
  for (let w = 0; w < weeks; w++) {
    const cells: HTMLElement[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      const future = date > end;
      const n = done.get(key(date)) ?? 0;
      const label = `${long(date)}: ${n === 0 ? 'nothing played' : n === games ? 'every game done' : `${n} of ${games} games done`}`;
      // Three shades whatever the number of games: one, some, all of them.
      const level = n === 0 ? 0 : n >= games ? 3 : n === 1 ? 1 : 2;
      cells.push(h('i', { class: `cal-cell ${future ? 'future' : `l${level}`}${+date === +end ? ' today' : ''}`, title: future ? false : label, 'aria-label': future ? false : label, role: future ? false : 'img' }));
    }
    const month = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7);
    // Name the month where it starts, and on the first column unless the next one starts a month.
    const startsMonth = (k: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k * 7).getDate() <= 7;
    const showMonth = w === 0 ? !(weeks > 1 && startsMonth(1)) : startsMonth(w);
    cols.push(h('div', { class: 'cal-col' }, h('span', { class: 'cal-month' }, showMonth ? month.toLocaleDateString('en-GB', { month: 'short' }) : ''), ...cells));
  }
  return h('div', { class: 'cal' },
    h('div', { class: 'cal-days', 'aria-hidden': 'true' }, h('span', {}), ...['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((t) => h('span', {}, t))),
    h('div', { class: 'cal-grid' }, ...cols));
}
