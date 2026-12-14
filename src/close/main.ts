import { frameDate, frameFooter, frameHeader, frameNav, frameRounds, frameTotal } from '../lab.ts';
import './style.css';

import { h } from '../dom.ts';
import { nextPuzzleLink } from '../today.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';
import { dayPuzzles, ROUNDS, shareText, type Day } from './puzzles.ts';
import { dateOf, dayNumber, loadProgress, recordFinish, saveProgress, loadRecord, type Progress } from './store.ts';
import { s, tween } from './ui.ts';
import type { RoundView } from './view.ts';
import { angleView } from './views/angle.ts';
import { stringView } from './views/string.ts';
import { glassView } from './views/glass.ts';
import { bagView } from './views/bag.ts';
import { routeView } from './views/route.ts';

const root = document.querySelector<HTMLDivElement>('#app')!;
const today = dayNumber();
const asked = Number(new URLSearchParams(location.search).get('day'));
const n = Number.isInteger(asked) && asked >= 1 && asked < today ? asked : today;
const practice = n !== today;
const day = dayPuzzles(n);
const progress: Progress = loadProgress(n);

const views = (d: Day): RoundView[] => [angleView(d.angle), stringView(d.string), glassView(d.glass), bagView(d.bag), routeView(d.route)];
const roundViews = views(day);

const icon = (id: string) => s('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('use', { href: `#i-${id}` }));
const scores = () => progress.results.map((r) => r?.score ?? 0);
const total = () => scores().reduce((a, b) => a + b, 0);
const dateLabel = frameDate(dateOf(n));

/* ---------- header ---------- */

const strip = frameRounds('Five rounds');
strip.classList.add('close-rounds');
const totalEl = h('span', {}, '0');
const announcer = h('div', { class: 'sr-only', 'aria-live': 'polite' });

function renderStrip(current: number) {
  strip.replaceChildren(...ROUNDS.map((r, i) => {
    const res = progress.results[i];
    const state = res ? 'finished' : i === current ? 'current' : '';
    return h('li', { class: state, 'aria-current': i === current ? 'step' : false, 'aria-label': `${r.name}${res ? `, ${res.score} points` : i === current ? ', current' : ', to come'}` },
      icon(r.id), h('span', { class: 'nm' }, r.short), h('span', { class: 'sc' }, res ? res.score : '–'));
  }));
  totalEl.textContent = String(total());
}

root.append(
  frameNav({ home: '../', stats: '../stats/#close' }),
  frameHeader('Close Enough', `${practice ? 'Practice · ' : ''}Nº ${n} · ${dateLabel}`, frameTotal(totalEl, 'of 500 points', 'Total score')),
  strip,
);
const main = h('main', { class: 'card' });
root.append(main, announcer, frameFooter('Five rounds by eye, every day.'));

/* ---------- a round ---------- */

function showRound(i: number) {
  renderStrip(i);
  const r = ROUNDS[i], view = roundViews[i];
  const stage = h('div', { class: `stage stage-${r.id}` });
  const panel = h('aside', { class: 'panel' });
  main.className = 'card';
  main.replaceChildren(
    h('header', { class: 'round-head' },
      h('div', { class: 'kicker' }, `Round ${i + 1} of 5`, h('span', { class: 'rule' }, view.scoring)),
      h('h2', { tabindex: '-1' }, r.name),
      h('p', { class: 'ask' }, view.ask)),
    stage, panel,
  );
  (main.querySelector('h2') as HTMLElement).focus({ preventScroll: true });

  view.mount({
    stage,
    controls: panel,
    bagDraws: progress.bagDraws,
    saveBagDraws(d) {
      progress.bagDraws = d;
      saveProgress(n, progress);
    },
    routeSoFar: progress.routeSoFar,
    saveRouteSoFar(order) {
      progress.routeSoFar = [...order];
      saveProgress(n, progress);
    },
    finish(answer, score, detail) {
      progress.results[i] = { answer, score };
      saveProgress(n, progress);
      renderStrip(i);
      announcer.textContent = `${score} points. ${detail}`;

      const value = h('span', {}, '0');
      const last = i === ROUNDS.length - 1;
      const next = h('button', { type: 'button', class: 'primary' }, last ? 'See your day →' : 'Next round →');
      next.addEventListener('click', () => (last ? showSummary() : showRound(i + 1)));
      panel.replaceChildren(h('div', { class: 'result' },
        h('div', { class: 'score' }, value, h('small', {}, 'pts')),
        h('p', { class: 'detail' }, detail),
        next));
      panel.classList.add('done');
      void tween(700, (t) => (value.textContent = String(Math.round(score * t))));
      next.focus({ preventScroll: true });
    },
  });
}

/* ---------- the day's summary ---------- */

function showSummary() {
  renderStrip(-1);
  const sum = total();
  const record = practice ? loadRecord() : recordFinish(n, sum);
  const text = shareText(n, scores(), location.origin + location.pathname);
  const copy = h('button', { type: 'button', class: 'primary' }, 'Copy result');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Select the text to copy';
    }
  });

  const countdown = h('span', { class: 'mono' }, formatCountdown(msUntilTomorrow()));
  const timer = setInterval(() => {
    if (!countdown.isConnected) return clearInterval(timer);
    countdown.textContent = formatCountdown(msUntilTomorrow());
  }, 1000);

  // Hand off to the next unplayed game today, or to stats once all three are done (F20).
  const handoff = nextPuzzleLink('close');
  main.className = 'card summary';
  main.replaceChildren(
    h('header', { class: 'round-head' },
      h('div', { class: 'kicker' }, practice ? `Practice · Nº ${n}` : `Nº ${n} · done`),
      h('h2', { tabindex: '-1' }, 'Your day')),
    h('div', { class: 'stage' },
      h('ol', { class: 'breakdown' }, ...ROUNDS.map((r, i) => {
        const sc = progress.results[i]?.score ?? 0;
        return h('li', {}, icon(r.id), h('span', { class: 'nm' }, r.name),
          h('span', { class: 'meter' }, h('i', { style: `width:${sc}%` })), h('span', { class: 'sc' }, sc));
      })),
      h('pre', { class: 'share' }, text)),
    h('aside', { class: 'panel done' },
      h('div', { class: 'result' },
        h('div', { class: 'score' }, String(sum), h('small', {}, '/500')),
        h('p', { class: 'detail' }, practice
          ? 'Practice rounds don’t count towards your streak.'
          : `Streak ${record.streak} · best ${record.bestStreak} · ${record.played} played · best day ${record.bestScore}`),
        copy,
        handoff,
        h('p', { class: 'detail' }, 'Next set in ', countdown),
        n > 1 ? h('a', { class: 'secondary link', href: `?day=${n - 1}` }, 'Play yesterday’s set') : null,
        handoff.classList.contains('all-done') ? null : h('a', { class: 'secondary link', href: '../stats/' }, 'Your stats →'))),
  );
  (main.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
}

const first = progress.results.findIndex((r) => r === null);
if (first === -1) showSummary();
else showRound(first);
