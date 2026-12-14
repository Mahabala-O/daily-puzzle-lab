import { frameDate, frameFooter, frameHeader, frameNav, frameRounds, frameTotal } from '../lab.ts';
import './style.css';
import { h, type Child } from '../dom.ts';
import { s } from '../close/ui.ts';
import { nextPuzzleLink, pubArgumentState } from '../today.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';
import data from './cars.json';
import type {
  Answer, ClaimAnswer, ClaimRound, EndlessRun, GuessAnswer, GuessRound, HlAnswer, OrderAnswer, OrderRound, Pairing, PubCar,
  Round, RoundAnswer, RoundType, SheetAnswer, SheetRound, StatKey, StatValue,
} from './types.ts';
import { dailyRounds, gradeClaim, gradeGuess, gradeHl, gradeOrder, gradeSheet, ROUND_LABELS } from './daily.ts';
import { answerEndless, newSeed, rightAnswer, startEndless, withoutPrev } from './endless.ts';
import { answerable, gap, questionText, STATS, winner } from './questions.ts';
import {
  claimText, claimTruth, fromSlider, guessBand, guessOff, guessScale, guessStart, orderPrompt, partTrue, playable, pubName, snap, tellsApart, toSlider, trueOrder,
  type GuessScale,
} from './rounds.ts';
import { formatConverted, formatFigure, marginText, NBSP, sameScale } from './units.ts';
import {
  answerScore, clearRun, dailyProgress, dayNumber, dayScore, firstVisit, formatScore, loadDay, loadRun, loadStats, recordFinish, recordRun, ROUNDS,
  saveDay, saveRun, seenCount, type DayProgress,
} from './store.ts';
import { runShareText, shareText } from './share.ts';

const cars = data as PubCar[];
const byId = new Map(cars.map((c) => [c.id, c]));
const car = (id: string) => byId.get(id)!;
/** A Keep arguing round can still be drawn and scored: both cars exist and both still have the stat. */
const okRound = (r: Pairing) => answerable(r.stat, byId.get(r.a), byId.get(r.b));
/** A saved daily round of any kind can still be drawn and scored. */
const okDayRound = (r: Round) => playable(cars, r);
/** A short name the pub would use: "Ferrari F40", "BMW M3 E30". */
const pname = (c: PubCar) => pubName(c, cars);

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

type IconKind = 'check' | 'cross' | 'half';
const icon = (kind: IconKind) => kind === 'half'
  ? s('svg', { viewBox: '0 0 24 24', class: 'pub-icon', 'aria-hidden': 'true' },
    s('circle', { cx: 12, cy: 12, r: 7.5 }), s('path', { d: 'M12 4.5a7.5 7.5 0 0 1 0 15z', class: 'fill' }))
  : s('svg', { viewBox: '0 0 24 24', class: 'pub-icon', 'aria-hidden': 'true' },
    s('path', { d: kind === 'check' ? 'm5 12 4 4 10-10' : 'm6 6 12 12M18 6 6 18' }));
const scoreIcon = (score: number) => icon(score >= 1 ? 'check' : score > 0 ? 'half' : 'cross');
const scoreWord = (score: number) => (score >= 1 ? 'right' : score > 0 ? 'half a point' : 'wrong');
const ORD = ['1st', '2nd', '3rd', '4th'];

/** Short labels for the round strip, where the full ones don't fit. */
const STRIP_LABELS: Readonly<Record<RoundType, string>> = { hl: 'Hi-lo', claim: 'Claim', sheet: 'Sheet', order: 'Order', guess: 'Guess' };
/** One letter each, for the strip on a phone (the full label is in each round's aria-label). */
const STRIP_MARKS: Readonly<Record<RoundType, string>> = { hl: 'H', claim: 'C', sheet: 'S', order: 'O', guess: 'G' };

/** "Ferrari F40"; when both cars share a make and model, the generation tells them apart. */
function shortName(c: PubCar, other: PubCar): string {
  if (c.make === other.make && c.model === other.model) return `${c.model} ${c.generation ?? c.variant}`;
  return `${c.make} ${c.model}`;
}

/** "2,463 cc" as a big number and a smaller unit; words like "Electric" stay whole. */
function figureParts(text: string): Node[] {
  const m = /^([\d.,]+)[  ](.+)$/.exec(text);
  return m ? [document.createTextNode(m[1]), h('span', { class: 'pc-unit' }, ` ${m[2]}`)] : [document.createTextNode(text)];
}

/** A figure as written, and in the other car's unit when that differs: "146 mph (235 km/h)". */
function figureWith(stat: StatKey, c: PubCar, other: PubCar): string {
  const own = c.stats[stat]!, theirs = other.stats[stat]!;
  const text = formatFigure(stat, own);
  return sameScale(own.unit, theirs.unit) ? text : `${text} (${formatConverted(stat, own, theirs.unit)})`;
}

/** A stat's name on a sheet or a row: "Power", "0–100 km/h", "Kerb weight". */
function statLabel(stat: StatKey, fig?: StatValue): string {
  if (stat === 'curbWeight') return fig?.basis === 'dry' ? 'Dry weight' : 'Kerb weight';
  if (stat === 'accel') return fig?.unit === '0-60 mph' ? '0–60 mph' : '0–100 km/h';
  return STATS[stat].label;
}

function source(fig: StatValue, who: string): HTMLElement {
  return h('a', { class: 'pc-source', href: fig.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Source for the ${who} figure (Wikipedia, opens in a new tab)` }, 'Source');
}

function carMeta(c: PubCar): string {
  const gen = c.generation && !c.variant.toLowerCase().includes(c.generation.toLowerCase()) ? c.generation : null;
  return [c.years, gen, c.market].filter(Boolean).join(' · ');
}

/** Make, model, variant and years, with optional tags on top. */
function ident(c: PubCar, tags: HTMLElement[] = []): HTMLElement {
  const meta = carMeta(c);
  return h('span', { class: 'pc-id' },
    tags.length ? h('span', { class: 'pc-tags' }, ...tags) : null,
    h('span', { class: 'pc-make' }, c.make),
    h('span', { class: 'pc-model' }, c.model),
    h('span', { class: 'pc-variant' }, c.variant),
    meta ? h('span', { class: 'pc-meta' }, meta) : null);
}

const tag = (cls: string, text: string, ic?: IconKind) => h('span', { class: `pc-tag ${cls}` }, ic ? icon(ic) : null, text);

/** Footnotes for a reveal: each noted figure gets a number, listed under the verdict. */
class Notes {
  list: { mark: string; text: string }[] = [];
  mark(who: string, fig: StatValue): HTMLElement | null {
    if (!fig.note) return null;
    const text = `${who}: ${fig.note}`;
    let n = this.list.find((x) => x.text === text);
    if (!n) { n = { mark: String(this.list.length + 1), text }; this.list.push(n); }
    return h('sup', { class: 'pc-mark', 'aria-hidden': 'true' }, n.mark);
  }
  el(): HTMLElement | null {
    if (!this.list.length) return null;
    return h('ol', { class: 'pub-notes', 'aria-label': 'Notes on these figures' },
      ...this.list.map((n) => h('li', {}, h('span', { class: 'pc-mark', 'aria-hidden': 'true' }, n.mark), h('span', {}, n.text))));
  }
}

/** A figure as a big number with a small unit, and its footnote mark. */
function valueEl(stat: StatKey, fig: StatValue, notes: Notes | null, who: string, cls = 'pc-value'): HTMLElement {
  return h('span', { class: cls }, ...figureParts(formatFigure(stat, fig)), notes?.mark(who, fig) ?? null);
}

const fmt = (n: number, decimals = 0) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: decimals }).format(n);

/* ---------------------------------------------------------------- shared round frame */

interface Next { label: string; hint: string; run: () => void }

interface RoundCtx {
  /** Small line above the question. */
  kicker: string;
  /** Varies the verdict's wording a little. */
  index: number;
  next: Next | null;
  /** The answer just came in: animate and announce it. */
  revealing: boolean;
  /** Shown under the verdict instead of a Next button (the end of a run). */
  after?: HTMLElement;
}

const RIGHT = ['Called it.', 'Right.', 'Spot on.'];
const HALF = ['Half a point.', 'Close: half a point.', 'Nearly. Half a point.'];
const WRONG = ['Not this time.', 'Wrong one.', 'Bad call.'];
const markFor = (score: number, i: number) => (score >= 1 ? RIGHT : score > 0 ? HALF : WRONG)[i % 3];

/** Keys for the round on screen (1, 2, arrows …); returns true when it used the key. */
let roundKeys: ((e: KeyboardEvent) => boolean) | null = null;

function head(ctx: RoundCtx, question: string, ask?: Child, spoken?: string): HTMLElement {
  return h('header', { class: 'pub-head' },
    h('p', { class: 'pub-kicker' }, ctx.kicker),
    // `spoken` is read with the question (the claim, the car) when the heading takes focus.
    h('h2', { id: 'pub-question', tabindex: '-1' }, question, spoken ? h('span', { class: 'sr-only' }, ` ${spoken}`) : null),
    ask ? h('p', { class: 'pub-ask' }, ask) : null);
}

function setStage(type: RoundType, answered: boolean, ctx: RoundCtx) {
  main.className = `pub-game type-${type} ${answered ? 'is-revealed' : ''} ${ctx.revealing ? 'just-revealed' : ''}`;
}

/** The verdict line, the Next button (or the run's end) and the footnotes. */
function finish(ctx: RoundCtx, score: number, line: Child[], said: string, notes: Notes) {
  const markText = markFor(score, ctx.index);
  const verdict = h('div', { class: `pub-verdict ${score >= 1 ? 'is-right' : score > 0 ? 'is-half' : 'is-wrong'}` },
    h('div', { class: 'verdict-text' },
      h('p', { class: 'verdict-mark' }, scoreIcon(score), markText),
      h('p', { class: 'verdict-line' }, ...line)));
  main.append(verdict);
  if (ctx.next) {
    const next = h('button', { type: 'button', class: 'primary pub-next' }, ctx.next.label);
    next.addEventListener('click', ctx.next.run);
    verdict.append(h('div', { class: 'verdict-go' }, next, h('p', { class: 'key-hint', 'aria-hidden': 'true' }, 'or press ', h('kbd', {}, 'Enter'), ` ${ctx.next.hint}`)));
    if (ctx.revealing) next.focus({ preventScroll: true });
  }
  if (ctx.after) main.append(ctx.after);
  const n = notes.el();
  if (n) main.append(n);
  if (ctx.revealing) announce(`${markText} ${said}`);
}

/** A key hint under the controls, for keyboards only. */
function keyHint(touch: string, ...keys: Child[]): HTMLElement {
  return h('p', { class: 'pub-hint' }, h('span', { class: 'touch-only' }, touch), h('span', { class: 'key-only' }, ...keys));
}
const kbd = (k: string) => h('kbd', {}, k);

/* ---------------------------------------------------------------- higher or lower */

/** Two cards, one stat. Used by the daily's hl rounds and by Keep arguing. */
function drawHl(round: Pairing, answer: Answer | null, ctx: RoundCtx & { champion?: 0 | 1 | null }, onPick: ((side: 0 | 1) => void) | null) {
  const pair = [car(round.a), car(round.b)] as const;
  const stat = round.stat;
  const right = rightAnswer(cars, round);
  const notes = new Notes();
  setStage('hl', !!answer, ctx);
  roundKeys = null;

  const cards = pair.map((c, i) => {
    const side = i as 0 | 1;
    const other = pair[1 - side];
    const fig = c.stats[stat]!;
    const tags: HTMLElement[] = [];
    if (answer) {
      if (side === right) tags.push(tag('win', 'Wins', 'check'));
      if (side === answer.pick) tags.push(tag(`pick ${answer.correct ? '' : 'wrong'}`, 'Your pick', answer.correct ? undefined : 'cross'));
    } else if (ctx.champion === side) tags.push(tag('champ', 'Winner stays on'));

    let readout: HTMLElement;
    if (answer) {
      const otherFig = other.stats[stat]!;
      const conv = sameScale(fig.unit, otherFig.unit) ? null : formatConverted(stat, fig, otherFig.unit);
      readout = h('span', { class: 'pc-readout' },
        h('span', { class: 'pc-label' }, fig.basis === 'dry' ? 'Dry weight' : STATS[stat].label),
        h('span', { class: 'pc-figure' }, valueEl(stat, fig, notes, shortName(c, other)), conv ? h('span', { class: 'pc-conv' }, `≈ ${conv}`) : null),
        source(fig, `${c.make} ${c.model}`));
    } else {
      readout = h('span', { class: 'pc-readout' },
        h('span', { class: 'pc-label' }, STATS[stat].label),
        h('span', { class: 'pc-figure' }, h('span', { class: 'pc-value is-hidden', 'aria-hidden': 'true' }, '?')));
    }

    const cls = `pc ${answer ? (side === right ? 'is-winner' : 'is-loser') : ''} ${answer?.pick === side ? 'is-picked' : ''}`;
    if (answer) return h('article', { class: cls, 'aria-label': `${c.make} ${c.model}` }, ident(c, tags), readout);
    const button = h('button', { type: 'button', class: `${cls} pc-pick`, 'aria-keyshortcuts': side ? '2 ArrowRight' : '1 ArrowLeft', 'aria-describedby': 'pub-question' },
      h('kbd', { class: 'pc-key', 'aria-hidden': 'true' }, String(side + 1)), ident(c, tags), readout);
    button.addEventListener('click', () => onPick?.(side));
    return button;
  });

  main.replaceChildren(head(ctx, questionText(stat, pair[0].stats[stat])),
    h('div', { class: 'pub-pair' }, cards[0], h('span', { class: 'pub-vs', 'aria-hidden': 'true' }, 'vs'), cards[1]));

  if (!answer) {
    if (onPick) {
      roundKeys = (e) => {
        const side = e.key === '1' || e.key === 'ArrowLeft' ? 0 : e.key === '2' || e.key === 'ArrowRight' ? 1 : null;
        if (side === null) return false;
        onPick(side);
        return true;
      };
    }
    main.append(keyHint('Tap the one that wins.', 'Click the one that wins, or press ', kbd('1'), ' or ', kbd('2'), '.'));
    return;
  }

  // The verdict: who won and by how much, in the winner's own unit.
  const win = pair[right], lose = pair[1 - right];
  const margin = marginText(stat, win.stats[stat]!, lose.stats[stat]!);
  const rel = gap(stat, pair[0], pair[1]).rel;
  const flavour = rel >= 0.5 ? 'Not even close: ' : rel < 0.12 ? 'Tight one: ' : '';
  const line = `${flavour}${shortName(win, lose)} by ${margin}.`;
  const figs = pair.map((c, i) => `${shortName(c, pair[1 - i])}: ${formatFigure(stat, c.stats[stat]!)}`).join('. ');
  finish(ctx, answer.correct ? 1 : 0, [line], `${line} ${figs}.`, notes);
}

/* ---------------------------------------------------------------- pub claim */

/** Which way a stat's comparison goes, as the winner's verb phrase: "has more power", "is quicker". */
const BETTER: Readonly<Record<StatKey, string>> = {
  power: 'has more power', torque: 'has more torque', accel: 'is quicker', topSpeed: 'is faster flat out', curbWeight: 'is lighter',
  displacement: 'has the bigger engine', cylinders: 'has more cylinders', produced: 'was built in bigger numbers',
};

function drawClaim(r: ClaimRound, answer: ClaimAnswer | null, ctx: RoundCtx, onPick: ((pick: 0 | 1) => void) | null) {
  const a = car(r.a), b = car(r.b);
  const truth = claimTruth(cars, r);
  const text = claimText(cars, r);
  const notes = new Notes();
  setStage('claim', !!answer, ctx);
  roundKeys = null;

  const quote = h('figure', { class: 'pub-claim' },
    h('blockquote', {}, h('p', {}, text)),
    h('figcaption', {}, 'Overheard at the bar'));

  const choices = (['Rubbish', 'True'] as const).map((label, i) => {
    const pick = i as 0 | 1;
    if (!answer) {
      const btn = h('button', { type: 'button', class: 'choice', 'aria-keyshortcuts': String(i + 1), 'aria-describedby': 'pub-question' },
        h('kbd', { class: 'pc-key', 'aria-hidden': 'true' }, String(i + 1)), h('span', { class: 'choice-label' }, label));
      btn.addEventListener('click', () => onPick?.(pick));
      return btn;
    }
    const isRight = (pick === 1) === truth;
    const tags = [isRight ? tag('win', 'Right call', 'check') : null, answer.pick === pick ? tag(`pick ${answer.correct ? '' : 'wrong'}`, 'Your call', answer.correct ? undefined : 'cross') : null]
      .filter((x): x is HTMLElement => !!x);
    return h('div', { class: `choice ${isRight ? 'is-winner' : 'is-loser'}` }, h('span', { class: 'choice-label' }, label), tags.length ? h('span', { class: 'pc-tags' }, ...tags) : null);
  });

  main.replaceChildren(head(ctx, 'True, or rubbish?', undefined, answer ? undefined : text), quote, h('div', { class: 'pub-choices' }, ...choices));

  if (!answer) {
    if (onPick) {
      roundKeys = (e) => {
        const pick = e.key === '1' || e.key === 'ArrowLeft' ? 0 : e.key === '2' || e.key === 'ArrowRight' ? 1 : null;
        if (pick === null) return false;
        onPick(pick);
        return true;
      };
    }
    main.append(keyHint('Tap Rubbish or True.', 'Press ', kbd('1'), ' for Rubbish or ', kbd('2'), ' for True.'));
    return;
  }

  // Every part, both figures: which side each one lands on.
  const facts = r.parts.map((part) => {
    const holds = partTrue(cars, r, part);
    const w = winner(part.stat, a, b);
    const cell = (c: PubCar, other: PubCar, isWin: boolean) => {
      const fig = c.stats[part.stat]!;
      const conv = sameScale(fig.unit, other.stats[part.stat]!.unit) ? null : formatConverted(part.stat, fig, other.stats[part.stat]!.unit);
      return h('div', { class: `cf-cell ${isWin ? 'is-winner' : ''}` },
        h('span', { class: 'cf-name' }, pname(c)),
        h('span', { class: 'cf-fig' }, valueEl(part.stat, fig, notes, pname(c)), conv ? h('span', { class: 'pc-conv' }, `≈ ${conv}`) : null),
        source(fig, pname(c)));
    };
    return h('div', { class: 'cf' },
      h('p', { class: 'cf-head' }, h('span', { class: 'pub-label' }, statLabel(part.stat, a.stats[part.stat])),
        h('span', { class: `cf-holds ${holds ? 'yes' : 'no'}` }, icon(holds ? 'check' : 'cross'), holds ? 'Holds' : 'Doesn’t hold')),
      h('div', { class: 'cf-cells' }, cell(a, b, w === 0), cell(b, a, w === 1)));
  });
  main.append(h('div', { class: 'claim-facts' }, ...facts));

  let prev: PubCar | null = null;
  const says = r.parts.map((part) => {
    const w = winner(part.stat, a, b) === 0 ? a : b, l = w === a ? b : a;
    const who = w === prev ? 'it' : `the ${pname(w)}`;
    prev = w;
    // "19,564 to 7,145 built", not "19,564 built to 7,145 built".
    const wf = formatFigure(part.stat, w.stats[part.stat]!), lf = figureWith(part.stat, l, w);
    return part.stat === 'produced' ? `${who} ${BETTER[part.stat]}, ${wf.replace(/\s+built$/, '')} to ${lf}` : `${who} ${BETTER[part.stat]}, ${wf} to ${lf}`;
  });
  const lead = truth ? 'True' : 'Rubbish';
  const line = r.parts.length === 1 ? `${lead}: ${says[0]}.` : `${lead}: ${says.join('; ')}.`;
  const figs = r.parts.map((p) => `${statLabel(p.stat, a.stats[p.stat])}: ${pname(a)} ${formatFigure(p.stat, a.stats[p.stat]!)}, ${pname(b)} ${formatFigure(p.stat, b.stats[p.stat]!)}`).join('. ');
  finish(ctx, answer.score, [line], `${line} ${figs}.`, notes);
}

/* ---------------------------------------------------------------- whose spec sheet */

function drawSheet(r: SheetRound, answer: SheetAnswer | null, ctx: RoundCtx, onPick: ((pick: 0 | 1 | 2) => void) | null) {
  const ans = car(r.answer);
  const opts = r.options.map(car);
  const notes = new Notes();
  setStage('sheet', !!answer, ctx);
  roundKeys = null;

  const sheet = h('section', { class: 'spec-sheet', 'aria-label': 'The spec sheet' },
    h('p', { class: 'ss-head' }, h('span', {}, 'Spec sheet'), h('span', { class: 'ss-era' }, r.era)),
    h('dl', { class: 'ss-rows' }, ...r.stats.map((k) => {
      const fig = ans.stats[k]!;
      return h('div', { class: 'ss-row' },
        h('dt', {}, statLabel(k, fig)),
        h('dd', {}, valueEl(k, fig, answer ? notes : null, pname(ans), 'ss-value'), answer ? source(fig, pname(ans)) : null));
    })));

  const cards = opts.map((c, i) => {
    const isAns = c.id === r.answer;
    if (!answer) {
      const btn = h('button', { type: 'button', class: 'pc pc-pick opt', 'aria-keyshortcuts': String(i + 1), 'aria-describedby': 'pub-question' },
        h('kbd', { class: 'pc-key', 'aria-hidden': 'true' }, String(i + 1)), ident(c));
      btn.addEventListener('click', () => onPick?.(i as 0 | 1 | 2));
      return btn;
    }
    const tags = [isAns ? tag('win', 'Their sheet', 'check') : null, answer.pick === i ? tag(`pick ${answer.correct ? '' : 'wrong'}`, 'Your pick', answer.correct ? undefined : 'cross') : null]
      .filter((x): x is HTMLElement => !!x);
    let detail: HTMLElement;
    if (isAns) {
      detail = h('p', { class: 'opt-note' }, 'Every figure on the sheet is this car’s.');
    } else {
      // What gives the decoy away: its own figures where they differ from the sheet by a fair gap.
      const apart = tellsApart(r.stats, ans, c);
      detail = h('ul', { class: 'opt-diffs', 'aria-label': `Where the ${pname(c)} differs` }, ...apart.map((k) => {
        const fig = c.stats[k]!, sheetFig = ans.stats[k]!;
        const conv = sameScale(fig.unit, sheetFig.unit) ? null : formatConverted(k, fig, sheetFig.unit);
        return h('li', {},
          h('span', { class: 'pub-label' }, statLabel(k, fig)),
          h('span', { class: 'od-fig' }, valueEl(k, fig, notes, pname(c), 'od-value'), conv ? h('span', { class: 'pc-conv' }, ` ≈ ${conv}`) : null),
          h('span', { class: 'od-vs' }, `sheet: ${formatFigure(k, sheetFig)}`),
          source(fig, pname(c)));
      }));
    }
    return h('article', { class: `pc opt ${isAns ? 'is-winner' : 'is-loser'} ${answer.pick === i ? 'is-picked' : ''}`, 'aria-label': `${c.make} ${c.model}` }, ident(c, tags), detail);
  });

  main.replaceChildren(head(ctx, 'Whose spec sheet is this?', 'One of these three cars. The figures are in its source’s own units.'),
    h('div', { class: 'sheet-layout' }, sheet, h('div', { class: 'sheet-options' }, ...cards)));

  if (!answer) {
    if (onPick) {
      roundKeys = (e) => {
        const n = ['1', '2', '3'].indexOf(e.key);
        if (n < 0) return false;
        onPick(n as 0 | 1 | 2);
        return true;
      };
    }
    main.append(keyHint('Tap the car it belongs to.', 'Click the car it belongs to, or press ', kbd('1'), ', ', kbd('2'), ' or ', kbd('3'), '.'));
    return;
  }

  const decoys = opts.filter((c) => c.id !== r.answer).map(pname);
  const line = `It was the ${pname(ans)}, not the ${decoys[0]} or the ${decoys[1]}.`;
  const figs = r.stats.map((k) => `${statLabel(k, ans.stats[k])} ${formatFigure(k, ans.stats[k]!)}`).join(', ');
  finish(ctx, answer.score, [line], `${line} Its sheet: ${figs}.`, notes);
}

/* ---------------------------------------------------------------- put them in order */

function drawOrder(r: OrderRound, answer: OrderAnswer | null, ctx: RoundCtx, draft: string[], onChange: ((order: string[]) => void) | null, onSubmit: ((order: string[]) => void) | null) {
  const cs = r.cars.map(car);
  const unit = cs[0].stats[r.stat]!.unit;
  const prompt = orderPrompt(r.stat, unit);
  const notes = new Notes();
  setStage('order', !!answer, ctx);
  roundKeys = null;

  if (answer) {
    const truth = trueOrder(cars, r).map(car);
    const ref = truth[0].stats[r.stat]!.unit;
    const rows = truth.map((c, i) => {
      const fig = c.stats[r.stat]!;
      const yours = answer.order.indexOf(c.id);
      const same = yours === i;
      const conv = sameScale(fig.unit, ref) ? null : formatConverted(r.stat, fig, ref);
      return h('li', { class: `ot-row ${same ? 'is-same' : ''}` },
        h('span', { class: 'ot-pos' }, ORD[i]),
        h('span', { class: 'ot-car' }, h('b', {}, pname(c)), h('span', { class: 'ot-meta' }, carMeta(c))),
        h('span', { class: 'ot-fig' }, valueEl(r.stat, fig, notes, pname(c), 'ot-value'), conv ? h('span', { class: 'pc-conv' }, `≈ ${conv}`) : null),
        h('span', { class: 'ot-you' }, icon(same ? 'check' : 'cross'), `You: ${ORD[yours]}`),
        source(fig, pname(c)));
    });
    main.replaceChildren(head(ctx, `${prompt}.`), h('p', { class: 'ot-title pub-label' }, 'The right order'), h('ol', { class: 'order-truth', 'aria-label': 'The right order' }, ...rows));
    let line: string;
    if (answer.score === 1) line = 'All four in the right order.';
    else if (answer.score > 0) {
      const i = truth.findIndex((c, k) => answer.order[k] !== c.id);
      line = `One swap off: the ${pname(truth[i])} goes above the ${pname(truth[i + 1])}.`;
    } else line = `${answer.order.filter((id, i) => truth[i].id === id).length} of 4 in the right place.`;
    const said = truth.map((c, i) => `${ORD[i]}: ${pname(c)}, ${formatFigure(r.stat, c.stats[r.stat]!)}`).join('. ');
    finish(ctx, answer.score, [line], `${line} ${said}.`, notes);
    return;
  }

  let order = draft.filter((id) => r.cars.includes(id));
  const slots = h('ol', { class: 'order-slots', 'aria-label': 'Your order so far' });
  const lockIn = h('button', { type: 'button', class: 'primary order-go' }, 'Lock in order') as HTMLButtonElement;
  const undo = h('button', { type: 'button', class: 'secondary' }, 'Undo') as HTMLButtonElement;
  const reset = h('button', { type: 'button', class: 'secondary' }, 'Start again') as HTMLButtonElement;

  const buttons = cs.map((c, i) => {
    const pos = h('span', { class: 'oc-pos', 'aria-hidden': 'true' });
    const btn = h('button', { type: 'button', class: 'pc pc-pick oc', 'aria-keyshortcuts': String(i + 1) },
      h('kbd', { class: 'pc-key', 'aria-hidden': 'true' }, String(i + 1)), ident(c), pos) as HTMLButtonElement;
    btn.addEventListener('click', () => toggle(c.id));
    return { c, btn, pos };
  });

  function update(spoken?: string) {
    for (const { c, btn, pos } of buttons) {
      const k = order.indexOf(c.id);
      btn.classList.toggle('is-placed', k >= 0);
      pos.textContent = k >= 0 ? ORD[k] : '';
      btn.setAttribute('aria-label', `${c.make} ${c.model}, ${c.variant}: ${k >= 0 ? `placed ${ORD[k]}` : 'not placed yet'}`);
    }
    slots.replaceChildren(...ORD.map((o, k) => {
      const id = order[k];
      return h('li', { class: id ? 'is-filled' : k === order.length ? 'is-next' : '' }, h('span', { class: 'os-n' }, o), h('span', { class: 'os-car' }, id ? pname(car(id)) : '—'));
    }));
    lockIn.disabled = order.length < 4;
    undo.disabled = reset.disabled = order.length === 0;
    onChange?.(order);
    if (spoken) announce(spoken);
  }
  function toggle(id: string) {
    const k = order.indexOf(id);
    if (k >= 0) {
      order = order.filter((x) => x !== id);
      update(`${pname(car(id))} taken out. ${order.length} of 4 placed.`);
    } else if (order.length < 4) {
      order = [...order, id];
      update(order.length === 4 ? `${pname(car(id))} ${ORD[order.length - 1]}. All four placed: lock in, or tap a car to take it out.` : `${pname(car(id))} ${ORD[order.length - 1]}.`);
      if (order.length === 4) lockIn.focus({ preventScroll: true });
    }
  }
  undo.addEventListener('click', () => { const id = order[order.length - 1]; if (!id) return; order = order.slice(0, -1); update(`${pname(car(id))} taken out. ${order.length} of 4 placed.`); });
  reset.addEventListener('click', () => { order = []; update('Order cleared.'); buttons[0].btn.focus({ preventScroll: true }); });
  lockIn.addEventListener('click', () => { if (order.length === 4) onSubmit?.(order); });

  main.replaceChildren(head(ctx, `${prompt}.`, 'Put the four in order: tap them first to last. Tap a placed car to take it out.'),
    slots,
    h('div', { class: 'order-cars' }, ...buttons.map((b) => b.btn)),
    h('div', { class: 'order-actions' }, undo, reset, lockIn),
    keyHint('', 'Press ', kbd('1'), '–', kbd('4'), ' to place a car, ', kbd('Backspace'), ' to undo, ', kbd('Enter'), ' to lock in.'));
  update();

  if (onSubmit) {
    roundKeys = (e) => {
      const n = ['1', '2', '3', '4'].indexOf(e.key);
      if (n >= 0) { toggle(buttons[n].c.id); return true; }
      if (e.key === 'Backspace') { undo.click(); return true; }
      if (e.key === 'Enter' && order.length === 4) { lockIn.click(); return true; }
      return false;
    };
  }
}

/* ---------------------------------------------------------------- guess the figure */

const GUESS_Q: Readonly<Record<StatKey, string>> = {
  power: 'How much power does it make?',
  torque: 'How much torque does it make?',
  accel: 'How quick is it?',
  topSpeed: 'What’s its top speed?',
  curbWeight: 'How much does it weigh?',
  displacement: 'How big is the engine?',
  cylinders: 'How many cylinders?',
  produced: 'How many were built?',
};

/** The guess's unit as written after the number: "hp", "s", "built". */
function guessUnit(stat: StatKey, unit: string): string {
  if (stat === 'accel') return 's';
  if (stat === 'produced') return 'built';
  return unit;
}
function decimalsFor(sc: GuessScale): number {
  return sc.step < 1 ? Math.ceil(-Math.log10(sc.step)) : 0;
}
/** "1,250", "4.3", "0.9" in the scale's precision. */
function guessText(sc: GuessScale, v: number): string {
  return fmt(v, decimalsFor(sc));
}
function tickText(stat: StatKey, v: number): string {
  if (stat === 'produced') return v >= 1e6 ? `${v / 1e6}m` : v >= 1e3 ? `${v / 1e3}k` : String(v);
  return fmt(v, 1);
}

/** "19% under" as a big number and a small rest. */
function offParts(text: string): Child[] {
  const m = /^([\d.,]+%?)[ \u00a0](.+)$/.exec(text);
  return m ? [m[1], h('span', { class: 'pc-unit' }, ` ${m[2]}`)] : [text];
}

/** The scale under the slider: labelled ticks at their positions. */
function ticksEl(stat: StatKey, sc: GuessScale): HTMLElement {
  return h('div', { class: 'gs-ticks', 'aria-hidden': 'true' }, ...sc.ticks.map((t) => {
    const el = h('span', { class: 'gs-tick' }, tickText(stat, t));
    el.style.left = `${toSlider(sc, t) * 100}%`;
    return el;
  }));
}

function drawGuess(r: GuessRound, answer: GuessAnswer | null, ctx: RoundCtx, draft: number | null, onChange: ((v: number) => void) | null, onSubmit: ((v: number) => void) | null) {
  const c = car(r.car);
  const fig = c.stats[r.stat]!;
  const sc = guessScale(r.stat, fig.unit);
  const u = guessUnit(r.stat, fig.unit);
  const notes = new Notes();
  setStage('guess', !!answer, ctx);
  roundKeys = null;
  const ask = r.stat === 'accel'
    ? `${statLabel('accel', fig)}, in seconds. Within 0.2${NBSP}s scores a point; within 0.5${NBSP}s, half.`
    : r.stat === 'produced'
      ? 'In cars built. Within 15% either way scores a point; within 35%, half.'
      : `In ${u}. Within 5% scores a point; within 12%, half.`;
  const card = h('article', { class: 'pc guess-car', 'aria-label': `${c.make} ${c.model}` }, ident(c));

  if (answer) {
    const off = guessOff(fig.value, answer.guess);
    const unitWord = r.stat === 'produced' ? ' built' : r.stat === 'accel' ? `${NBSP}s` : `${NBSP}${fig.unit}`;
    const actualText = formatFigure(r.stat, fig);
    const youText = `${guessText(sc, answer.guess)}${unitWord}`;
    const pctOff = Math.abs(off.rel) * 100;
    const offText = off.diff === 0 ? 'bang on' : r.stat === 'accel'
      ? `${fmt(Math.abs(off.diff), 2)}${NBSP}s ${off.diff > 0 ? 'over' : 'under'}`
      : `${fmt(pctOff, pctOff < 10 ? 1 : 0)}% ${off.diff > 0 ? 'over' : 'under'}`;
    // The scale again, with bands for a point and half a point around the true figure.
    const band = (lo: number, hi: number, cls: string) => {
      const a = toSlider(sc, lo), b = toSlider(sc, hi);
      const el = h('span', { class: `gs-band ${cls}` });
      el.style.left = `${a * 100}%`; el.style.width = `${Math.max(0.4, (b - a) * 100)}%`;
      return el;
    };
    const full = guessBand(r.stat, fig.value, 'full'), halfW = guessBand(r.stat, fig.value, 'half');
    const marker = (v: number, cls: string, label: string, value: string) => {
      const p = toSlider(sc, v);
      const el = h('span', { class: `gs-marker ${cls} ${p < 0.12 ? 'at-start' : p > 0.88 ? 'at-end' : ''}` }, h('span', { class: 'gs-mlabel' }, h('span', { class: 'gs-mname' }, label), value));
      el.style.left = `${p * 100}%`;
      return el;
    };
    const scale = h('div', { class: 'guess-scale', role: 'img', 'aria-label': `Actual ${actualText}; your guess ${youText}` },
      h('div', { class: 'gs-track' }, band(halfW[0], halfW[1], 'half'), band(full[0], full[1], 'full'),
        marker(fig.value, 'actual', 'Actual', actualText), marker(answer.guess, 'you', 'You', youText)),
      ticksEl(r.stat, sc));
    const readout = h('div', { class: 'guess-result' },
      h('div', { class: 'gr-item' }, h('span', { class: 'pub-label' }, 'Actual'), h('span', { class: 'gr-fig' }, valueEl(r.stat, fig, notes, pname(c), 'gr-value')), source(fig, pname(c))),
      h('div', { class: 'gr-item' }, h('span', { class: 'pub-label' }, 'Your guess'), h('span', { class: 'gr-fig' }, h('span', { class: 'gr-value' }, ...figureParts(youText)))),
      h('div', { class: 'gr-item' }, h('span', { class: 'pub-label' }, 'Off by'), h('span', { class: 'gr-fig' }, h('span', { class: 'gr-value' }, ...(off.diff === 0 ? ['Nothing'] : offParts(offText))))));
    main.replaceChildren(head(ctx, GUESS_Q[r.stat], ask), h('div', { class: 'guess-layout' }, card, h('div', { class: 'guess-box is-done' }, readout, scale)));
    const line = `It’s ${actualText}. You said ${youText}: ${offText}.`;
    finish(ctx, answer.score, [line], line, notes);
    return;
  }

  // No guess until the player moves the slider or types: the starting position is not an answer.
  let value: number | null = draft !== null && Number.isFinite(draft) ? snap(sc, draft) : null;
  const RES = 1000;
  const slider = h('input', { type: 'range', min: '0', max: String(RES), step: '1', class: 'gs-range', 'aria-label': `Your guess, ${u === 's' ? 'seconds' : u}`, 'aria-describedby': 'pub-question' }) as HTMLInputElement;
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', class: 'gb-input', id: 'pub-guess', placeholder: 'Your figure', 'aria-label': `Your guess, exact, in ${u === 's' ? 'seconds' : u}` }) as HTMLInputElement;
  const lockIn = h('button', { type: 'button', class: 'primary guess-go' }, 'Lock in guess') as HTMLButtonElement;
  const unitSpoken = u === 's' ? 'seconds' : u;
  let box: HTMLElement | null = null;

  function set(v: number, from: 'slider' | 'input' | 'other') {
    const x = snap(sc, v);
    value = x;
    if (from !== 'slider') slider.value = String(Math.round(toSlider(sc, x) * RES));
    if (from !== 'input') input.value = guessText(sc, x);
    input.removeAttribute('aria-invalid');
    slider.setAttribute('aria-valuetext', `${guessText(sc, x)} ${unitSpoken}`);
    lockIn.disabled = false;
    box?.classList.remove('is-untouched');
    onChange?.(x);
  }
  /** A typed figure as a number, or null when it isn't one ("abc", "", "1.2.3"). */
  const parse = (t: string): number | null => {
    const clean = t.replace(/[,\s ]/g, '');
    const v = Number(clean);
    return clean && Number.isFinite(v) ? v : null;
  };
  /** Puts back the last good figure (or nothing) after a typed figure that isn't a number. */
  function rejectTyped() {
    input.value = value === null ? '' : guessText(sc, value);
    input.setAttribute('aria-invalid', 'true');
    announce(value === null ? 'Type a number.' : `Type a number. Your guess is still ${guessText(sc, value)} ${unitSpoken}.`);
  }
  slider.addEventListener('input', () => set(fromSlider(sc, Number(slider.value) / RES), 'slider'));
  input.addEventListener('input', () => { const v = parse(input.value); if (v !== null) set(v, 'input'); });
  input.addEventListener('change', () => {
    const v = parse(input.value);
    if (v !== null) set(v, 'other');
    else if (input.value.trim()) rejectTyped();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      // Arrows nudge by the scale's step; with Shift, by ten. From nothing, they start mid-scale.
      const by = sc.step * (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
      set(value === null ? guessStart(sc) : value + by, 'other');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const v = parse(input.value);
      // Only a number locks in: "abc" never quietly locks in the slider's figure.
      if (v === null) { rejectTyped(); return; }
      set(v, 'other');
      lockIn.click();
    }
  });
  slider.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lockIn.click(); } });
  lockIn.addEventListener('click', () => { if (value !== null) onSubmit?.(value); });
  if (onSubmit) roundKeys = (e) => { if (e.key !== 'Enter') return false; lockIn.click(); return true; };

  box = h('div', { class: 'guess-box' },
    h('label', { class: 'gb-read', for: 'pub-guess' }, h('span', { class: 'pub-label' }, 'Your guess'),
      h('span', { class: 'gb-line' }, input, h('span', { class: 'gb-unit' }, u))),
    h('div', { class: 'gs-wrap' }, slider, ticksEl(r.stat, sc)),
    lockIn);
  if (value === null) {
    // Untouched: the thumb sits mid-scale but means nothing yet, and there is nothing to lock in.
    slider.value = String(Math.round(RES / 2));
    slider.setAttribute('aria-valuetext', 'No guess yet');
    lockIn.disabled = true;
    box.classList.add('is-untouched');
  } else set(value, 'other');
  main.replaceChildren(head(ctx, GUESS_Q[r.stat], ask, `The ${pname(c)}, ${c.variant}, ${c.years}.`), h('div', { class: 'guess-layout' }, card, box),
    keyHint('Slide, or type an exact figure.', 'Drag or use ', kbd('←'), kbd('→'), ' on the slider, or type an exact figure (', kbd('↑'), kbd('↓'), ' to nudge). ', kbd('Enter'), ' locks it in.'));
}

/** Focus the new question so screen readers hear it; keyboard players can press a number straight away. */
function focusQuestion() {
  const q = main.querySelector<HTMLElement>('#pub-question');
  q?.focus({ preventScroll: true });
  if (narrow()) main.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/* ---------------------------------------------------------------- daily */

/**
 * A round's half-made answer (order taps so far, the slider's value), kept
 * for this tab only so a reload mid-round picks up where it was.
 */
interface Draft { day: number; i: number; order?: string[]; guess?: number }
const DRAFT_KEY = 'pub-argument:v1:draft';
function readDraft(i: number): Draft | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null;
    if (!v || v.day !== today || v.i !== i) return null;
    if (v.order !== undefined && !(Array.isArray(v.order) && v.order.length <= 4 && v.order.every((x) => typeof x === 'string'))) return null;
    if (v.guess !== undefined && !(typeof v.guess === 'number' && Number.isFinite(v.guess))) return null;
    return v;
  } catch { return null; }
}
function writeDraft(d: Draft | null) {
  try { if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT_KEY); } catch { /* no storage: drafts just don't survive a reload */ }
}

/** Today's saved day when the data can still show every round; otherwise today's fresh deal (or the save, re-dealt). */
function loadToday(): DayProgress {
  const saved = dailyProgress(today);
  if (saved && saved.rounds.every(okDayRound)) return saved;
  return loadDay(today, dailyRounds(cars, today), okDayRound);
}

function daily() {
  const progress = loadToday();
  // A reload while a reveal was showing shows it again, rather than skipping to the next question.
  let revealing: number | null = seenCount(progress) < progress.answers.length ? progress.answers.length - 1 : null;
  const save = () => {
    if (!saveDay(today, progress)) storageNote.hidden = false;
    recordFinish(today, progress.answers);
  };

  function renderStrip(focus: number) {
    total.textContent = formatScore(dayScore(progress));
    strip.replaceChildren(...progress.rounds.map((r, i) => {
      const a = progress.answers[i];
      const sc = a ? answerScore(a) : 0;
      const state = a ? (sc >= 1 ? 'finished solved' : sc > 0 ? 'finished partial' : 'finished missed') : '';
      return h('li', {
        class: `${i === focus ? 'current' : ''} ${state}`,
        'aria-current': i === focus ? 'step' : false,
        title: ROUND_LABELS[r.type],
        'aria-label': `Round ${i + 1}, ${ROUND_LABELS[r.type]}${a ? `, ${scoreWord(sc)}` : i === focus ? ', current' : ', to come'}`,
      }, h('span', { class: 'round-number' }, String(i + 1)), a ? scoreIcon(sc) : null, h('span', { class: 'round-type', 'aria-hidden': 'true' }, STRIP_LABELS[r.type]),
        h('span', { class: 'round-mark', 'aria-hidden': 'true' }, STRIP_MARKS[r.type]));
    }));
  }

  function show(animate = false) {
    const i = revealing ?? progress.answers.length;
    if (i >= ROUNDS) return summary();
    renderStrip(i);
    const last = i === ROUNDS - 1;
    const r = progress.rounds[i];
    const shown = revealing === null ? null : progress.answers[i];
    const ctx: RoundCtx = {
      kicker: `Round ${i + 1} of ${ROUNDS} · ${ROUND_LABELS[r.type]}`,
      index: i,
      revealing: animate,
      next: { label: last ? 'See your results' : 'Next round', hint: last ? 'for your results' : 'for the next round', run: next },
    };
    const live = revealing === null;
    const draft = live ? readDraft(i) : null;
    switch (r.type) {
      case 'hl': return drawHl(r, shown as HlAnswer | null, ctx, live ? (side) => answer(gradeHl(cars, r, side)) : null);
      case 'claim': return drawClaim(r, shown as ClaimAnswer | null, ctx, live ? (pick) => answer(gradeClaim(cars, r, pick)) : null);
      case 'sheet': return drawSheet(r, shown as SheetAnswer | null, ctx, live ? (pick) => answer(gradeSheet(r, pick)) : null);
      case 'order': return drawOrder(r, shown as OrderAnswer | null, ctx, draft?.order ?? [],
        live ? (order) => writeDraft({ day: today, i, order }) : null,
        live ? (order) => answer(gradeOrder(cars, r, order)) : null);
      case 'guess': return drawGuess(r, shown as GuessAnswer | null, ctx, draft?.guess ?? null,
        live ? (guess) => writeDraft({ day: today, i, guess }) : null,
        live ? (guess) => answer(gradeGuess(cars, r, guess)) : null);
    }
  }
  function answer(a: RoundAnswer) {
    const i = progress.answers.length;
    if (i >= ROUNDS || revealing !== null) return;
    progress.answers.push(a);
    progress.seen = i;
    revealing = i;
    writeDraft(null);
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
    roundKeys = null;
    renderStrip(-1);
    const score = dayScore(progress);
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
    const full = progress.answers.filter((a) => answerScore(a) >= 1).length;
    const halves = progress.answers.filter((a) => answerScore(a) === 0.5).length;
    const shown = formatScore(score);

    alt.hidden = true;
    main.className = 'pub-game pub-summary';
    main.replaceChildren(
      h('header', { class: 'summary-head' },
        h('h2', { tabindex: '-1' }, headline(score)),
        h('p', { class: 'summary-line' }, `${full} right${halves ? `, ${halves} half` : ''} · ${shown} of ${ROUNDS} points`)),
      h('aside', { class: 'summary-actions' },
        h('p', { class: 'summary-score' }, shown, h('span', {}, `/${ROUNDS}`)),
        h('p', { class: 'summary-squares', role: 'img', 'aria-label': `${shown} of ${ROUNDS} points: ${full} right${halves ? `, ${halves} half` : ''}` },
          ...progress.answers.map((a) => { const x = answerScore(a); return h('i', { class: x >= 1 ? 'on' : x > 0 ? 'half' : '' }); })),
        copy,
        nextPuzzleLink('pub'),
        shared,
        h('div', { class: 'keep-box' }, keep, h('p', {}, 'Winner stays on. One wrong answer ends the run.')),
        h('p', { class: 'next-set' }, dayNumber() !== today ? h('a', { class: 'daily-link', href: './' }, 'A new set is ready') : h('span', {}, 'Next ten in ', countdown)),
        h('p', { class: 'next-set' }, `Streak ${streak} · best ${stats.bestStreak}${stats.bestRun ? ` · best run ${stats.bestRun}` : ''}`)),
      h('ol', { class: 'pub-breakdown', 'aria-label': 'Your ten rounds' }, ...progress.rounds.map((r, i) => {
        const a = progress.answers[i];
        const x = answerScore(a);
        const [q, line] = breakdown(r, a);
        return h('li', { class: x >= 1 ? 'is-right' : x > 0 ? 'is-half' : 'is-wrong' },
          h('span', { class: 'bd-n' }, String(i + 1)),
          h('div', { class: 'bd-text' },
            h('span', { class: 'bd-type' }, ROUND_LABELS[r.type]),
            h('span', { class: 'bd-q' }, q),
            h('span', { class: 'bd-cars' }, ...line)),
          h('span', { class: 'bd-mark', 'aria-label': x >= 1 ? 'Right' : x > 0 ? 'Half a point' : 'Wrong' }, scoreIcon(x)));
      })),
    );
    (main.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
  }

  return show;
}

/** One end-screen line per round: what was asked, and how it came out. */
function breakdown(r: Round, a: RoundAnswer): [string, Child[]] {
  const join = (xs: Child[][], sep: string): Child[] => xs.flatMap((x, i) => (i ? [h('span', { class: 'bd-vs' }, sep), ...x] : x));
  switch (r.type) {
    case 'hl': {
      const pair = [car(r.a), car(r.b)];
      const w = rightAnswer(cars, r);
      return [questionText(r.stat, pair[0].stats[r.stat]), [
        h('b', {}, shortName(pair[w], pair[1 - w])), ` ${formatFigure(r.stat, pair[w].stats[r.stat]!)}`,
        h('span', { class: 'bd-vs' }, ' over '),
        `${shortName(pair[1 - w], pair[w])} ${figureWith(r.stat, pair[1 - w], pair[w])}`]];
    }
    case 'claim': {
      const ca = car(r.a), cb = car(r.b);
      const truth = claimTruth(cars, r);
      return [`“${claimText(cars, r)}”`, [h('b', {}, truth ? 'True' : 'Rubbish'), ': ',
        ...join(r.parts.map((p) => [`${pname(ca)} ${formatFigure(p.stat, ca.stats[p.stat]!)}, ${pname(cb)} ${figureWith(p.stat, cb, ca)}`]), '; ')]];
    }
    case 'sheet': {
      const decoys = r.options.filter((id) => id !== r.answer).map((id) => pname(car(id)));
      const picked = car(r.options[(a as SheetAnswer).pick]);
      const ans = car(r.answer);
      return [`${r.era} · ${r.stats.map((k) => statLabel(k, ans.stats[k]).toLowerCase()).join(', ')}`, ['It was the ', h('b', {}, pname(car(r.answer))), h('span', { class: 'bd-vs' }, `, not the ${decoys.join(' or the ')}`),
        a.correct ? '' : ` · you said ${pname(picked)}`]];
    }
    case 'order': {
      const truth = trueOrder(cars, r).map(car);
      return [`${orderPrompt(r.stat, truth[0].stats[r.stat]!.unit)}`, join(truth.map((c, i) => [i === 0 ? h('b', {}, pname(c)) : pname(c), ` ${i === 0 ? formatFigure(r.stat, c.stats[r.stat]!) : figureWith(r.stat, c, truth[0])}`]), ' › ')];
    }
    case 'guess': {
      const c = car(r.car);
      const fig = c.stats[r.stat]!;
      const sc = guessScale(r.stat, fig.unit);
      const g = (a as GuessAnswer).guess;
      const off = guessOff(fig.value, g);
      const u = r.stat === 'produced' ? ' built' : r.stat === 'accel' ? `${NBSP}s` : `${NBSP}${fig.unit}`;
      const offText = r.stat === 'accel' ? `${fmt(Math.abs(off.diff), 2)}${NBSP}s off` : `${fmt(Math.abs(off.rel) * 100, 0)}% off`;
      return [`${pname(c)}: ${statLabel(r.stat, fig).toLowerCase()}`, [h('b', {}, formatFigure(r.stat, fig)), h('span', { class: 'bd-vs' }, ' · you said '), `${guessText(sc, g)}${u} (${offText})`]];
    }
  }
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
      drawHl(run.round, run.last!, { kicker: `Round ${run.step + 1} · winner stays on`, index: run.step, next: null, revealing: animate, after: runEnd(best) }, null);
      if (animate) main.querySelector<HTMLButtonElement>('.pub-again')?.focus({ preventScroll: true });
      return;
    }
    if (shown) {
      drawHl(shown.round, shown.answer, {
        kicker: `Round ${shown.step + 1} · winner stays on`, index: shown.step, revealing: animate,
        next: { label: 'Next challenger', hint: 'for the next challenger', run: () => { shown = null; run = withoutPrev(run); save(); show(); focusQuestion(); } },
      }, null);
      return;
    }
    drawHl(run.round, null, {
      kicker: best ? `Round ${run.step + 1} · best run ${best}` : `Round ${run.step + 1} · winner stays on`, champion: championSide(run), index: run.step, next: null, revealing: false,
    }, pick);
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
  // Enter on a focused button or link does that button's job.
  if (e.key === 'Enter' && target.closest('button, a, summary')) return;
  if (roundKeys?.(e)) { e.preventDefault(); return; }
  // With nothing focused (after a click elsewhere), Enter or Space still moves on.
  if ((e.key === 'Enter' || e.key === ' ') && !e.shiftKey && !target.closest('button, a, summary')) {
    const go = main.querySelector<HTMLButtonElement>('.pub-next, .pub-again');
    if (go) { e.preventDefault(); go.click(); }
  }
});

/* ---------------------------------------------------------------- page */

// Read the save the way the daily does, so a save the data can no longer show counts as not played.
const todaySave = endless ? dailyProgress(today) : null;
const dailyDone = !!todaySave && todaySave.rounds.every(okDayRound) && todaySave.answers.length === ROUNDS;
const alt = endless
  ? h('p', { class: 'pub-alt' }, h('a', { class: 'daily-link', href: DAILY_HREF }, dailyDone ? 'Today’s ten: see your result' : 'Back to today’s ten'), ' · same ten for everyone, every day.')
  : h('p', { class: 'pub-alt' }, 'Want more? ', h('a', { class: 'daily-link', href: ENDLESS_HREF }, 'Keep arguing'), ': winner stays on, first wrong answer ends it.');
alt.querySelector('a[href="?keep-arguing"]')?.addEventListener('click', freshRunIfOver);

if (endless) strip.hidden = true;
root.append(
  frameNav({ home: '../', stats: '../stats/#pub' }),
  frameHeader('Pub Argument',
    endless ? 'Keep arguing · winner stays on' : `Nº ${today} · ${frameDate()}`,
    endless ? frameTotal(total, 'in a row', 'Current run') : frameTotal(total, `of ${ROUNDS} points`, 'Score')),
  strip, main, storageNote, alt,
  h('details', { class: 'pub-help', open: firstVisit() }, h('summary', {}, 'How to play'),
    h('p', {}, 'Ten rounds a day, the same for everyone, from a fair argument to a proper one. Five kinds of round:'),
    h('ul', { class: 'help-types' },
      h('li', {}, h('b', {}, 'Higher or lower.'), ' Two cars, one spec: pick the one that wins.'),
      h('li', {}, h('b', {}, 'Pub claim.'), ' A mate says something confident. True, or rubbish?'),
      h('li', {}, h('b', {}, 'Whose spec sheet?'), ' A few figures, no name. Which of three cars is it?'),
      h('li', {}, h('b', {}, 'In order.'), ' Four cars: tap them best first. One swap off scores half.'),
      h('li', {}, h('b', {}, 'Guess the figure.'), ' Slide to your number. Within 5% scores a point, within 12% half (for how many were built, 15% and 35%).')),
    h('p', {}, `Number keys answer (1, 2, 3, 4), Enter moves on. A wrong answer doesn’t end the day: you play all ten and score out of ${ROUNDS}, in half points.`),
    h('p', {}, 'Every figure is quoted in its source’s own units, from a pinned Wikipedia revision; tap Source to check it. Near-ties are never asked: if the gap is inside the noise, it isn’t a fair question.'),
    h('p', {}, h('a', { class: 'daily-link', href: ENDLESS_HREF }, 'Keep arguing'), ' is higher or lower, winner stays on, and it gets harder the longer you last. One wrong answer ends the run.')),
  frameFooter('Every figure sourced. Every argument settled.'),
  announcer,
);
root.querySelectorAll<HTMLAnchorElement>('.pub-help a[href="?keep-arguing"]').forEach((a) => a.addEventListener('click', freshRunIfOver));

(endless ? keepArguing() : daily())();
