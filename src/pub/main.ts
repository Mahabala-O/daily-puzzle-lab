import { frameDate, frameFooter, frameHeader, frameNav, frameRounds, frameTotal } from '../lab.ts';
import './style.css';
import { h } from '../dom.ts';
import { s } from '../close/ui.ts';
import { nextPuzzleLink, pubArgumentState } from '../today.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';
import data from './cars.json';
import type { Answer, EndlessRun, HlAnswer, HlRound, Pairing, PubCar, Round } from './types.ts';
import { dailySet } from './pairs.ts';
import { answerEndless, newSeed, rightAnswer, startEndless, withoutPrev } from './endless.ts';
import { answerable, gap, questionText, STATS } from './questions.ts';
import { formatConverted, formatFigure, marginText, sameScale } from './units.ts';
import { clearRun, dailyProgress, dayNumber, firstVisit, loadDay, loadRun, loadStats, recordFinish, recordRun, ROUNDS, saveDay, saveRun, seenCount } from './store.ts';
import { runShareText, shareText } from './share.ts';

const cars = data as PubCar[];
const byId = new Map(cars.map((c) => [c.id, c]));
const car = (id: string) => byId.get(id)!;
/** A saved round can still be drawn and scored: both cars exist and both still have the stat. */
const okRound = (r: Pairing) => answerable(r.stat, byId.get(r.a), byId.get(r.b));
/*
 * Bridge until this page draws the v2 round kinds: it still deals the v1
 * higher-or-lower ten (as typed 'hl' rounds) and only resumes saves made of
 * them. The mixed day is dailyRounds() in daily.ts.
 */
const okDayRound = (r: Round) => r.type === 'hl' && okRound(r);
const v1Deal = (day: number): HlRound[] => dailySet(cars, day).map((p) => ({ type: 'hl', ...p }));
type HlProgress = { rounds: HlRound[]; answers: HlAnswer[]; seen?: number };

const today = dayNumber();
const endless = new URLSearchParams(location.search).has('keep-arguing');
const ENDLESS_HREF = '?keep-arguing';
const DAILY_HREF = './';
const pageUrl = `${location.origin}/pub-argument/`;

const root = document.querySelector<HTMLDivElement>('#app')!;
root.classList.add('pub-app');
const announcer = h('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
const announce = (text: string) => { announcer.textContent = ''; requestAnimationFrame(() => { announcer.textContent = text; }); };
const strip = frameRounds('Ten rounds');
strip.classList.add('pub-rounds');
const total = h('span', {}, '0');
const main = h('main', { class: 'pub-game' });
const storageNote = h('p', { class: 'storage-note', hidden: true }, 'Browser storage is unavailable. You can play, but progress and stats won’t be saved.');
const narrow = () => matchMedia('(max-width: 600px)').matches;

const icon = (kind: 'check' | 'cross') => s('svg', { viewBox: '0 0 24 24', class: 'pub-icon', 'aria-hidden': 'true' },
  s('path', { d: kind === 'check' ? 'm5 12 4 4 10-10' : 'm6 6 12 12M18 6 6 18' }));

/** "Ferrari F40"; when both cars share a make and model, the generation tells them apart. */
function shortName(c: PubCar, other: PubCar): string {
  if (c.make === other.make && c.model === other.model) return `${c.model} ${c.generation ?? c.variant}`;
  return `${c.make} ${c.model}`;
}

/** "2,463 cc" as a big number and a smaller unit; words like "Electric" stay whole. */
function figureParts(text: string): Node[] {
  const m = /^([\d.,]+)[ \u00a0](.+)$/.exec(text);
  return m ? [document.createTextNode(m[1]), h('span', { class: 'pc-unit' }, ` ${m[2]}`)] : [document.createTextNode(text)];
}

/** A figure as written, and in the other car's unit when that differs: "146 mph (235 km/h)". */
function figureWith(stat: Pairing['stat'], c: PubCar, other: PubCar): string {
  const own = c.stats[stat]!, theirs = other.stats[stat]!;
  const text = formatFigure(stat, own);
  return sameScale(own.unit, theirs.unit) ? text : `${text} (${formatConverted(stat, own, theirs.unit)})`;
}

/* ---------------------------------------------------------------- one round */

interface RoundView {
  round: Pairing;
  answer: Answer | null;
  /** Small line above the question. */
  kicker: string;
  /** In Keep arguing, the side of the car that stayed on. */
  champion: 0 | 1 | null;
  /** Where the verdict line's mark text comes from (varies the wording a little). */
  index: number;
  next: { label: string; hint: string; run: () => void } | null;
  /** Shown under the verdict instead of a Next button (the end of a run). */
  after?: HTMLElement;
}

const RIGHT = ['Called it.', 'Right.', 'Spot on.'];
const WRONG = ['Not this time.', 'Wrong one.', 'Bad call.'];

let current: RoundView | null = null;
let onPick: ((side: 0 | 1) => void) | null = null;

function drawRound(view: RoundView, revealing = false) {
  current = view;
  const { round, answer } = view;
  const pair = [car(round.a), car(round.b)] as const;
  const stat = round.stat;
  const right = rightAnswer(cars, round);
  const notes: { mark: string; text: string }[] = [];

  main.className = `pub-game ${answer ? 'is-revealed' : ''} ${revealing ? 'just-revealed' : ''}`;
  const question = h('h2', { id: 'pub-question', tabindex: '-1' }, questionText(stat, pair[0].stats[stat]));

  const cards = pair.map((c, i) => {
    const side = i as 0 | 1;
    const other = pair[1 - side];
    const fig = c.stats[stat]!;
    const gen = c.generation && !c.variant.toLowerCase().includes(c.generation.toLowerCase()) ? c.generation : null;
    const meta = [c.years, gen, c.market].filter(Boolean).join(' · ');
    const tags: HTMLElement[] = [];
    if (answer) {
      if (side === right) tags.push(h('span', { class: 'pc-tag win' }, icon('check'), 'Wins'));
      if (side === answer.pick) tags.push(h('span', { class: `pc-tag pick ${answer.correct ? '' : 'wrong'}` }, answer.correct ? null : icon('cross'), 'Your pick'));
    } else if (view.champion === side) tags.push(h('span', { class: 'pc-tag champ' }, 'Winner stays on'));

    const ident = h('span', { class: 'pc-id' },
      tags.length ? h('span', { class: 'pc-tags' }, ...tags) : null,
      h('span', { class: 'pc-make' }, c.make),
      h('span', { class: 'pc-model' }, c.model),
      h('span', { class: 'pc-variant' }, c.variant),
      meta ? h('span', { class: 'pc-meta' }, meta) : null);

    let readout: HTMLElement;
    if (answer) {
      let mark = '';
      if (fig.note) { mark = String(notes.length + 1); notes.push({ mark, text: `${shortName(c, other)}: ${fig.note}` }); }
      const otherFig = other.stats[stat]!;
      const conv = sameScale(fig.unit, otherFig.unit) ? null : formatConverted(stat, fig, otherFig.unit);
      readout = h('span', { class: 'pc-readout' },
        h('span', { class: 'pc-label' }, fig.basis === 'dry' ? 'Dry weight' : STATS[stat].label),
        h('span', { class: 'pc-figure' },
          h('span', { class: 'pc-value' }, ...figureParts(formatFigure(stat, fig)), mark ? h('sup', { class: 'pc-mark', 'aria-hidden': 'true' }, mark) : null),
          conv ? h('span', { class: 'pc-conv' }, `≈ ${conv}`) : null),
        h('a', { class: 'pc-source', href: fig.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Source for the ${c.make} ${c.model} figure (Wikipedia, opens in a new tab)` }, 'Source'));
    } else {
      readout = h('span', { class: 'pc-readout' },
        h('span', { class: 'pc-label' }, STATS[stat].label),
        h('span', { class: 'pc-figure' }, h('span', { class: 'pc-value is-hidden', 'aria-hidden': 'true' }, '?')));
    }

    const cls = `pc ${answer ? (side === right ? 'is-winner' : 'is-loser') : ''} ${answer?.pick === side ? 'is-picked' : ''}`;
    if (answer) return h('article', { class: cls, 'aria-label': `${c.make} ${c.model}` }, ident, readout);
    const button = h('button', { type: 'button', class: `${cls} pc-pick`, 'aria-keyshortcuts': side ? '2 ArrowRight' : '1 ArrowLeft', 'aria-describedby': 'pub-question' },
      h('kbd', { class: 'pc-key', 'aria-hidden': 'true' }, String(side + 1)), ident, readout);
    button.addEventListener('click', () => onPick?.(side));
    return button;
  });

  const head = h('header', { class: 'pub-head' }, h('p', { class: 'pub-kicker' }, view.kicker), question);
  const pairEl = h('div', { class: 'pub-pair' }, cards[0], h('span', { class: 'pub-vs', 'aria-hidden': 'true' }, 'vs'), cards[1]);
  main.replaceChildren(head, pairEl);

  if (!answer) {
    main.append(h('p', { class: 'pub-hint' }, h('span', { class: 'touch-only' }, 'Tap the one that wins.'),
      h('span', { class: 'key-only' }, 'Click the one that wins, or press ', h('kbd', {}, '1'), ' or ', h('kbd', {}, '2'), '.')));
    return;
  }

  // The verdict: who won and by how much, in the winner's own unit.
  const win = pair[right], lose = pair[1 - right];
  const margin = marginText(stat, win.stats[stat]!, lose.stats[stat]!);
  const rel = gap(stat, pair[0], pair[1]).rel;
  const flavour = rel >= 0.5 ? 'Not even close: ' : rel < 0.12 ? 'Tight one: ' : '';
  const markText = (answer.correct ? RIGHT : WRONG)[view.index % 3];
  const line = `${flavour}${shortName(win, lose)} by ${margin}.`;
  const verdict = h('div', { class: `pub-verdict ${answer.correct ? 'is-right' : 'is-wrong'}` },
    h('div', { class: 'verdict-text' },
      h('p', { class: 'verdict-mark' }, icon(answer.correct ? 'check' : 'cross'), markText),
      h('p', { class: 'verdict-line' }, line)));
  main.append(verdict);
  if (view.next) {
    const next = h('button', { type: 'button', class: 'primary pub-next' }, view.next.label);
    next.addEventListener('click', view.next.run);
    verdict.append(h('div', { class: 'verdict-go' }, next, h('p', { class: 'key-hint', 'aria-hidden': 'true' }, 'or press ', h('kbd', {}, 'Enter'), ` ${view.next.hint}`)));
    if (revealing) next.focus({ preventScroll: true });
  }
  if (view.after) main.append(view.after);
  if (notes.length) {
    main.append(h('ol', { class: 'pub-notes', 'aria-label': 'Notes on these figures' },
      ...notes.map((n) => h('li', {}, h('span', { class: 'pc-mark', 'aria-hidden': 'true' }, n.mark), h('span', {}, n.text)))));
  }
  if (revealing) {
    const figs = pair.map((c, i) => `${shortName(c, pair[1 - i])}: ${formatFigure(stat, c.stats[stat]!)}`).join('. ');
    announce(`${markText} ${line} ${figs}.`);
  }
}

/** Focus the new question so screen readers hear it; keyboard players can press 1 or 2 straight away. */
function focusQuestion() {
  const q = main.querySelector<HTMLElement>('#pub-question');
  q?.focus({ preventScroll: true });
  if (narrow()) main.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/* ---------------------------------------------------------------- daily */

function daily() {
  const progress = loadDay(today, v1Deal(today), okDayRound) as HlProgress;
  // A reload while a reveal was showing shows it again, rather than skipping to the next question.
  let revealing: number | null = seenCount(progress) < progress.answers.length ? progress.answers.length - 1 : null;
  const save = () => {
    if (!saveDay(today, progress)) storageNote.hidden = false;
    recordFinish(today, progress.answers);
  };

  function renderStrip(focus: number) {
    const score = progress.answers.filter((a) => a.correct).length;
    total.textContent = String(score);
    strip.replaceChildren(...progress.rounds.map((_, i) => {
      const a = progress.answers[i];
      const state = a ? (a.correct ? 'finished solved' : 'finished missed') : '';
      return h('li', {
        class: `${i === focus ? 'current' : ''} ${state}`,
        'aria-current': i === focus ? 'step' : false,
        'aria-label': `Round ${i + 1}${a ? (a.correct ? ', right' : ', wrong') : i === focus ? ', current' : ', to come'}`,
      }, h('span', { class: 'round-number' }, String(i + 1)), a ? icon(a.correct ? 'check' : 'cross') : null);
    }));
  }

  function show(animate = false) {
    const i = revealing ?? progress.answers.length;
    if (i >= ROUNDS) return summary();
    renderStrip(i);
    const last = i === ROUNDS - 1;
    onPick = revealing === null ? pick : null;
    drawRound({
      round: progress.rounds[i],
      answer: revealing === null ? null : progress.answers[i],
      kicker: `Round ${i + 1} of ${ROUNDS}`,
      champion: null,
      index: i,
      next: { label: last ? 'See your results' : 'Next round', hint: last ? 'for your results' : 'for the next round', run: next },
    }, animate);
  }
  function pick(side: 0 | 1) {
    const i = progress.answers.length;
    if (i >= ROUNDS || revealing !== null) return;
    const correct = rightAnswer(cars, progress.rounds[i]) === side;
    progress.answers.push({ pick: side, correct, score: correct ? 1 : 0 });
    progress.seen = i;
    revealing = i;
    save();
    show(true);
  }
  function next() {
    revealing = null;
    delete progress.seen;
    save();
    show();
    if (progress.answers.length < ROUNDS) focusQuestion();
  }

  function summary() {
    onPick = null; current = null;
    renderStrip(-1);
    const score = progress.answers.filter((a) => a.correct).length;
    const text = shareText(today, progress.answers, pageUrl);
    const stats = loadStats();
    const streak = stats.lastDay >= today - 1 ? stats.streak : 0;
    const copy = h('button', { type: 'button', class: 'primary' }, 'Copy result');
    const shared = h('pre', { class: 'share', tabindex: '0', 'aria-label': 'Result to share' }, text);
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
      catch {
        copy.textContent = 'Select the result below to copy';
        const range = document.createRange(); range.selectNodeContents(shared);
        const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(range);
      }
    });
    const countdown = h('span', { class: 'mono' }, formatCountdown(msUntilTomorrow()));
    const timer = setInterval(() => { if (!countdown.isConnected) return clearInterval(timer); countdown.textContent = formatCountdown(msUntilTomorrow()); }, 1000);
    const keep = h('a', { class: 'secondary link', href: ENDLESS_HREF }, 'Keep arguing');
    keep.addEventListener('click', freshRunIfOver);

    alt.hidden = true;
    main.className = 'pub-game pub-summary';
    main.replaceChildren(
      h('header', { class: 'summary-head' },
        h('h2', { tabindex: '-1' }, headline(score)),
        h('p', { class: 'summary-line' }, `${score} of ${ROUNDS} right · today’s ten settled`)),
      h('aside', { class: 'summary-actions' },
        h('p', { class: 'summary-score' }, String(score), h('span', {}, `/${ROUNDS}`)),
        h('p', { class: 'summary-squares', role: 'img', 'aria-label': `${score} of ${ROUNDS} right` },
          ...progress.answers.map((a) => h('i', { class: a.correct ? 'on' : '' }))),
        copy,
        nextPuzzleLink('pub'),
        shared,
        h('div', { class: 'keep-box' }, keep, h('p', {}, 'Winner stays on. One wrong answer ends the run.')),
        h('p', { class: 'next-set' }, dayNumber() !== today ? h('a', { class: 'daily-link', href: './' }, 'A new set is ready') : h('span', {}, 'Next ten in ', countdown)),
        h('p', { class: 'next-set' }, `Streak ${streak} · best ${stats.bestStreak}${stats.bestRun ? ` · best run ${stats.bestRun}` : ''}`)),
      h('ol', { class: 'pub-breakdown', 'aria-label': 'Your ten rounds' }, ...progress.rounds.map((r, i) => {
        const a = progress.answers[i];
        const w = rightAnswer(cars, r);
        const pair = [car(r.a), car(r.b)];
        return h('li', { class: a.correct ? 'is-right' : 'is-wrong' },
          h('span', { class: 'bd-n' }, String(i + 1)),
          h('div', { class: 'bd-text' },
            h('span', { class: 'bd-q' }, questionText(r.stat, pair[0].stats[r.stat])),
            h('span', { class: 'bd-cars' },
              h('b', {}, shortName(pair[w], pair[1 - w])), ` ${formatFigure(r.stat, pair[w].stats[r.stat]!)}`,
              h('span', { class: 'bd-vs' }, ' over '),
              `${shortName(pair[1 - w], pair[w])} ${figureWith(r.stat, pair[1 - w], pair[w])}`)),
          h('span', { class: 'bd-mark', 'aria-label': a.correct ? 'Right' : 'Wrong' }, icon(a.correct ? 'check' : 'cross')));
      })),
    );
    (main.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
  }

  return show;
}

function headline(score: number): string {
  if (score === ROUNDS) return 'Undisputed. Drinks are on them.';
  if (score >= 8) return 'You’d win that argument.';
  if (score >= 6) return 'Mostly right, and loudly.';
  if (score >= 4) return 'Honours even, more or less.';
  if (score >= 2) return 'Bold claims, few facts.';
  return 'Maybe let someone else talk.';
}

/* ---------------------------------------------------------------- keep arguing */

/** Following a Keep arguing link after a finished run starts a fresh one. */
function freshRunIfOver() {
  const run = loadRun(okRound);
  if (run?.over) clearRun();
}

function keepArguing() {
  const fresh = (): EndlessRun => startEndless(cars, newSeed());
  let run = loadRun(okRound) ?? fresh();
  // The reveal of the round just won, until the player moves on. Kept in the save, so it survives a reload.
  let shown: { round: Pairing; answer: Answer; step: number } | null = run.prev && run.last && !run.over ? { round: run.prev, answer: run.last, step: run.step - 1 } : null;
  let newBest = false;
  const save = () => { if (!saveRun(run)) storageNote.hidden = false; };
  save();
  const championSide = (r: EndlessRun): 0 | 1 | null => (r.champion === r.round.a ? 0 : r.champion === r.round.b ? 1 : null);

  function show(animate = false) {
    total.textContent = String(run.streak);
    const best = loadStats().bestRun;
    alt.hidden = run.over;
    if (run.over) {
      onPick = null;
      drawRound({
        round: run.round, answer: run.last!, kicker: `Round ${run.step + 1} · winner stays on`, champion: null, index: run.step, next: null,
        after: runEnd(best),
      }, animate);
      if (animate) main.querySelector<HTMLButtonElement>('.pub-again')?.focus({ preventScroll: true });
      return;
    }
    if (shown) {
      onPick = null;
      drawRound({
        round: shown.round, answer: shown.answer, kicker: `Round ${shown.step + 1} · winner stays on`, champion: null, index: shown.step,
        next: { label: 'Next challenger', hint: 'for the next challenger', run: () => { shown = null; run = withoutPrev(run); save(); show(); focusQuestion(); } },
      }, animate);
      return;
    }
    onPick = pick;
    drawRound({
      round: run.round, answer: null, kicker: best ? `Round ${run.step + 1} · best run ${best}` : `Round ${run.step + 1} · winner stays on`, champion: championSide(run), index: run.step, next: null,
    });
  }

  function pick(side: 0 | 1) {
    if (run.over || shown) return;
    const before = { round: run.round, step: run.step };
    run = answerEndless(cars, run, side);
    save();
    if (run.over) newBest = recordRun(run.streak);
    else shown = { ...before, answer: run.last! };
    show(true);
  }

  function runEnd(best: number): HTMLElement {
    const again = h('button', { type: 'button', class: 'primary pub-again' }, 'Go again');
    again.addEventListener('click', () => { run = fresh(); save(); shown = null; newBest = false; show(); focusQuestion(); });
    const text = runShareText(run.streak, pageUrl);
    const copy = h('button', { type: 'button', class: 'secondary' }, 'Copy run');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { copy.textContent = 'Couldn’t copy'; }
    });
    const n = run.streak;
    const dailyState = pubArgumentState();
    return h('section', { class: 'run-end', 'aria-label': 'Run over' },
      h('div', { class: 'run-score' },
        h('p', { class: 'summary-score' }, String(n), h('span', {}, ' in a row')),
        h('p', { class: 'summary-line' }, newBest && n > 0 ? 'A new best. Tell everyone.' : n === 0 ? 'Out at the first. It happens.' : `Best run: ${best}.`)),
      h('div', { class: 'run-actions' }, again, copy,
        h('a', { class: 'daily-link', href: DAILY_HREF }, dailyState === 'done' ? 'Today’s ten: see your result' : dailyState === 'playing' ? 'Back to today’s ten' : 'Play today’s ten')));
  }

  return show;
}

/* ---------------------------------------------------------------- keys */

document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  const target = e.target as HTMLElement;
  if (target.closest('input, textarea, select, [contenteditable]')) return;
  if (onPick && current && !current.answer) {
    const side = e.key === '1' || e.key === 'ArrowLeft' ? 0 : e.key === '2' || e.key === 'ArrowRight' ? 1 : null;
    if (side === null) return;
    e.preventDefault();
    onPick(side);
    return;
  }
  // With nothing focused (after a click elsewhere), Enter or Space still moves on.
  if ((e.key === 'Enter' || e.key === ' ') && !e.shiftKey && !target.closest('button, a, summary')) {
    const go = main.querySelector<HTMLButtonElement>('.pub-next, .pub-again');
    if (go) { e.preventDefault(); go.click(); }
  }
});

/* ---------------------------------------------------------------- page */

// Read through loadDay so a save the data can no longer show counts as not played, as in the daily itself.
const dailyDone = endless && dailyProgress(today) !== null && loadDay(today, v1Deal(today), okDayRound).answers.length === ROUNDS;
const alt = endless
  ? h('p', { class: 'pub-alt' }, h('a', { class: 'daily-link', href: DAILY_HREF }, dailyDone ? 'Today’s ten: see your result' : 'Back to today’s ten'), ' · same ten for everyone, every day.')
  : h('p', { class: 'pub-alt' }, 'Want more? ', h('a', { class: 'daily-link', href: ENDLESS_HREF }, 'Keep arguing'), ': winner stays on, first wrong answer ends it.');
alt.querySelector('a[href="?keep-arguing"]')?.addEventListener('click', freshRunIfOver);

if (endless) strip.hidden = true;
root.append(
  frameNav({ home: '../', stats: '../stats/#pub' }),
  frameHeader('Pub Argument',
    endless ? 'Keep arguing · winner stays on' : `Nº ${today} · ${frameDate()}`,
    endless ? frameTotal(total, 'in a row', 'Current run') : frameTotal(total, `of ${ROUNDS} right`, 'Score')),
  strip, main, storageNote, alt,
  h('details', { class: 'pub-help', open: firstVisit() }, h('summary', {}, 'How to play'),
    h('p', {}, 'Two cars, one question: more power, quicker to 60, lighter, built in bigger numbers. Pick the one that wins. Click or tap a card, or press 1 or 2 (← or →).'),
    h('p', {}, `Ten rounds a day, the same for everyone. They start obvious and end as proper arguments. A wrong answer doesn’t end the day: you play all ten, and score out of ${ROUNDS}.`),
    h('p', {}, 'Every figure is quoted in its source’s own units, from a pinned Wikipedia revision; tap Source to check it. Where the units differ we convert, so you can compare. Near-ties are never asked: if the gap is inside the noise, it isn’t a fair question.'),
    h('p', {}, h('a', { class: 'daily-link', href: ENDLESS_HREF }, 'Keep arguing'), ' is winner-stays-on: keep picking right and the winner faces a new challenger. One wrong answer ends the run.')),
  frameFooter('Every figure sourced. Every argument settled.'),
  announcer,
);
root.querySelectorAll<HTMLAnchorElement>('.pub-help a[href="?keep-arguing"]').forEach((a) => a.addEventListener('click', freshRunIfOver));

(endless ? keepArguing() : daily())();
