import { armedConfirm, frameDate, frameFooter, frameHeader, frameNav, frameRounds, frameTotal } from '../lab.ts';
import './style.css';
import { h } from '../dom.ts';
import { nextPuzzleLink } from '../today.ts';
import { reducedMotion, s } from '../close/ui.ts';
import { availablePoints, dailyCars, exactMake, exactVehicle, expireRound, guessVehicle, normalise, remainingMs, selectCars, shareText, startRound, suggestVehicleMatches, suggestVehicles, vehicleCatalogue, vehicleLabel, type Car, type Vehicle } from './game.ts';
import { cropRect, useClueProfiles } from './clues.ts';
import { photoSrcset } from './photos.ts';
import { dayNumber, firstVisit, loadProgress, loadStats, recordFinish, saveProgress } from './store.ts';
import { formatCountdown, msUntilTomorrow } from '../time.ts';

// The catalogue is most of the page's weight, so it ships as its own chunks.
// vite.config.ts preloads them beside this script; nothing renders until both
// arrive, so the first round appears in one step with no placeholder.
const [{ default: bank }, { default: modelNames }, { default: clueProfiles }] = await Promise.all([import('./cars.json'), import('./vehicles.json'), import('./clues.json')]);
useClueProfiles(clueProfiles);
const cars = bank as Car[];
const makes = [...new Set(cars.map(c => c.make))].sort();
const photographedModels = vehicleCatalogue(cars);
const catalogue = vehicleCatalogue<Vehicle>([...cars, ...modelNames]);
const today = dayNumber();
const query = new URLSearchParams(location.search);
const seedText = query.get('practice');
const practice = seedText !== null;
// Relaxed practice drops the clock (WCAG 2.2.1). Daily games always keep 30 seconds.
const relaxed = practice && query.get('relaxed') === '1';
const seed = practice ? Math.abs(Number(seedText) || 1) % 2_147_483_647 : today;
const key = practice ? `${relaxed ? 'relaxed' : 'practice'}-${seed}` : `day-${today}`;
const proposed = practice ? selectCars(cars, seed + 10_000_000) : dailyCars(cars, today);
// Saved games own their chosen cars, including v1 practice links and active timers.
const progress = loadProgress(key, proposed.map(c => c.id), cars.map(c => c.id));
const set = progress.ids.map(id => cars.find(c => c.id === id)!);
const answerNoun = 'cars';
const root = document.querySelector<HTMLDivElement>('#app')!;
root.classList.add('detail-app');
const announcer = h('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
const strip = frameRounds('Five rounds');
strip.classList.add('detail-rounds');
const total = h('span', {}, '0');
const main = h('main', { class: 'detail-game' });
const narrowScreen = () => matchMedia('(max-width: 600px)').matches;
let typingHeight: number | null = null;
function focusAnswer(keyboard = false) {
  if (keyboard || !narrowScreen()) (document.querySelector('#make-input') as HTMLInputElement | null)?.focus({ preventScroll: true });
}
function keepClueVisible() {
  const height = Math.round(window.visualViewport?.height ?? window.innerHeight);
  // Keyboard dismissal must not move a button between pointer-down and click.
  typingHeight = narrowScreen() && main.classList.contains('is-typing') ? Math.min(typingHeight ?? height, height) : null;
  main.style.setProperty('--detail-visible-height', `${typingHeight ?? height}px`);
  if (narrowScreen() && document.activeElement?.id === 'make-input') {
    requestAnimationFrame(() => main.scrollIntoView({ block: 'start', behavior: 'instant' }));
  }
}
window.visualViewport?.addEventListener('resize', keepClueVisible);
window.addEventListener('resize', keepClueVisible);
keepClueVisible();
const statsHost = h('div', { class: 'stats-host' });
const storageNote = h('p', { class: 'storage-note', hidden: true }, 'Browser storage is unavailable. You can play, but progress and stats won’t be saved.');
const announce = (message: string) => { announcer.textContent = message; };
function save() {
  if (!saveProgress(key, progress)) storageNote.hidden = false;
  if (!practice) recordFinish(today, progress.rounds);
}
function relaxedLink(): string { return `?practice=${Date.now() % 2_147_483_647}&relaxed=1`; }
const icon = (kind: 'check' | 'cross' | 'clock') => s('svg', { viewBox: '0 0 24 24', class: 'detail-icon', 'aria-hidden': 'true' },
  kind === 'check' ? s('path', { d: 'm5 12 4 4 10-10' }) : kind === 'cross' ? s('path', { d: 'm6 6 12 12M18 6 6 18' }) : s('g', {}, s('circle', { cx: 12, cy: 12, r: 9 }), s('path', { d: 'M12 6v6l4 2' })));

root.append(
  frameNav({ home: '../', stats: '../stats/#detail' }),
  frameHeader('In Detail', relaxed ? 'Relaxed practice · no timer · doesn’t affect your stats' : practice ? 'Practice · doesn’t affect your stats' : `Nº ${today} · ${frameDate()}`, frameTotal(total, 'of 500 points', 'Score')),
  strip, main, storageNote,
  h('details', { class: 'detail-help', open: firstVisit() }, h('summary', {}, 'How to play'),
    h('p', {}, `Five details, five cars. Name the model, or type the make and model. A unique model name is enough; make-only answers don’t count. Choose a suggestion to complete the name. You have ${relaxed ? 'no time limit' : '30 seconds'} and three guesses per car.`),
    h('p', {}, `Start at 100 points. Each wrong guess costs 30 points; a wider crop costs 20. A correct answer is worth at least 20. A skip${relaxed ? '' : ' or timeout'} scores zero.${relaxed ? '' : ' The timer keeps running if you leave or reload the page.'}`),
    relaxed ? null : h('p', {}, 'Want more time? ', h('a', { class: 'daily-link', href: relaxedLink() }, 'Play a relaxed practice set'), ' with no timer. It doesn’t count toward your stats.'),
    h('p', {}, `${photographedModels.length} models and ${cars.length} photographed details, from everyday cars old and new to performance and special cars. A new daily set arrives at local midnight. Stats stay in this browser; practice doesn’t count.`)),
  statsHost,
  frameFooter('Small details. Big giveaways.'),
  announcer,
);

let clockFace: HTMLElement | null = null;
let clockBar: HTMLElement | null = null;
let lastSaid = -1;
let disarmSkip: (() => void) | null = null;
function renderStrip() {
  total.textContent = String(progress.rounds.reduce((sum, r) => sum + r.score, 0));
  strip.replaceChildren(...progress.rounds.map((r, i) => h('li', {
    class: `${i === progress.current ? 'current' : ''} ${r.outcome ? 'finished' : ''} ${r.outcome === 'correct' ? 'solved' : r.outcome ? 'missed' : ''}`,
    'aria-current': i === progress.current ? 'step' : false,
    'aria-label': `Round ${i + 1}${r.outcome ? `, ${r.outcome === 'correct' ? 'found' : 'missed'}, ${r.score} points` : i === progress.current ? ', current' : ', upcoming'}`,
  }, h('span', { class: 'round-number' }, String(i + 1)),
    r.outcome ? icon(r.outcome === 'correct' ? 'check' : 'cross') : null,
    h('span', { class: 'round-caption' }, r.outcome ? `${r.score} pts` : i === progress.current ? 'In focus' : 'To come'))));
}

/**
 * The image is drawn at frame width ÷ crop width, so a tight crop needs the
 * full photo even on a phone; the smaller copies serve the revealed photo on
 * low-density screens. Set srcset and sizes before src so only one file loads.
 */
function setPhotoSource(image: HTMLImageElement, car: Car, frame: HTMLElement, cropWidth: number) {
  const shown = frame.getBoundingClientRect().width || 600;
  image.sizes = `${Math.ceil(shown / (cropWidth || 1))}px`;
  image.srcset = photoSrcset(car);
  image.src = car.image;
}

function cropStyle(car: Car, wider: boolean): string {
  const [x, y, w, ht] = cropRect(car, wider);
  return `width:${100 / w}%;height:${100 / ht}%;left:${-100 * x / w}%;top:${-100 * y / ht}%`;
}

/** tone: 'error' for a wrong or repeated guess; everything else is neutral guidance. */
function showRound(feedback = '', animate = '', tone: 'info' | 'error' = 'info') {
  if (progress.current >= 5) return showSummary();
  const i = progress.current, car = set[i], round = progress.rounds[i];
  expireRound(round); save(); renderStrip();
  clockFace = null; clockBar = null;
  const started = round.deadline !== null;
  const revealed = round.outcome !== null;
  const typing = main.dataset.round === String(i) && main.classList.contains('is-typing');
  if (!typing) typingHeight = null;
  main.dataset.round = String(i);
  main.className = `detail-game ${revealed ? 'is-revealed' : ''} ${typing ? 'is-typing' : ''} ${animate}`;
  // No src yet: the right size is chosen once the frame is laid out (below).
  const image = h('img', { alt: revealed ? `${car.make} ${car.model}` : `Cropped car ${car.detail.toLowerCase()}. Identify the model.`, class: 'detail-image', style: revealed ? '' : cropStyle(car, round.wider), decoding: 'async', draggable: 'false' }) as HTMLImageElement;
  const frame = h('div', { class: `detail-photo ${!started && !revealed ? 'is-covered' : ''}` }, image);
  // Where the crop sat on screen, so the reveal can open out from exactly there (F22).
  const cropBox = revealed && animate ? main.querySelector('.detail-photo')?.getBoundingClientRect() : undefined;
  if (revealed && animate === 'celebrate') {
    frame.append(h('div', { class: 'confetti', 'aria-hidden': 'true' }, ...Array.from({ length: 14 }, (_, n) => h('i', { style: `--n:${n};--dx:${Math.cos(n * 2.4) * 160}px;--dy:${Math.sin(n * 2.4) * 160}px;--rotation:${n * 67}deg` }))));
  }
  const imageIssue = h('div', { class: 'image-issue', hidden: true, role: 'alert' }, h('p', {}, 'The photo couldn’t load. Retry to see the detail.'));
  const retry = h('button', { type: 'button', class: 'secondary' }, 'Retry photo');
  retry.addEventListener('click', () => { imageIssue.hidden = true; image.removeAttribute('srcset'); image.src = `${car.image}?retry=${Date.now()}`; });
  imageIssue.append(retry); frame.append(imageIssue);
  image.addEventListener('error', () => {
    imageIssue.hidden = false;
    // A broken photo is not a playable round. Refund this round's deadline.
    if (!round.outcome) { round.deadline = null; save(); }
  });
  image.addEventListener('load', () => {
    if (started && !round.outcome && round.deadline === null) { startRound(round, Date.now(), relaxed); save(); }
  });
  const stage = h('section', { class: 'detail-stage', style: `--photo-ratio:${(car.width / car.height).toFixed(4)}`, 'aria-label': revealed ? 'The full photograph' : 'Car detail' }, h('div', { class: 'photo-slot' }, frame),
    h('div', { class: 'photo-caption' }, h('span', {}, revealed ? 'The bigger picture' : round.wider ? 'Wider crop' : 'A little piece of the puzzle'), h('span', {}, car.detail)));
  const panel = h('section', { class: 'detail-controls', 'aria-label': revealed ? 'Round result' : 'Your answer' });
  main.replaceChildren(stage, panel);
  setPhotoSource(image, car, frame, revealed ? 1 : cropRect(car, round.wider)[2]);
  if (cropBox) openOut(frame, image, cropRect(car, round.wider), cropBox);

  if (revealed) {
    if (progress.rounds.every(r => r.outcome)) renderStats();
    const won = round.outcome === 'correct';
    // A miss stays quiet: neutral headline, no big "+0". The photo and the name carry the moment (F7).
    panel.classList.add(won ? 'is-won' : 'is-miss');
    panel.append(h('div', { class: 'result-mark' }, icon(won ? 'check' : round.outcome === 'timeout' ? 'clock' : 'cross'),
      won ? 'Nice spot.' : round.outcome === 'timeout' ? 'Time’s up.' : round.outcome === 'skipped' ? 'One for next time.' : 'A tricky detail.'),
      h('h2', { class: 'reveal-make', tabindex: '-1' }, car.model),
      h('p', { class: 'reveal-model' }, car.make),
      won ? h('p', { class: 'earned' }, `+${round.score}`, h('span', {}, ' points')) : h('p', { class: 'no-points' }, 'No points this time.'),
      h('p', { class: 'round-note' }, won ? `${round.guesses.length === 1 ? 'First' : round.guesses.length === 2 ? 'Second' : 'Third'} guess${round.wider ? ' · wider crop' : ''}` : 'The full photo gives it away.'),
    );
    const next = h('button', { class: 'primary next-button', type: 'button' }, i === 4 ? 'See your results' : 'Next detail');
    next.addEventListener('click', () => { progress.current++; lastSaid = -1; save(); renderStats(); showRound(); main.scrollIntoView({ block: 'start', behavior: 'instant' }); });
    panel.append(next, keyHint(i === 4 ? 'to see your results' : 'for the next detail'), h('p', { class: 'photo-credit' }, 'Photo: ', h('a', { href: car.sourceUrl, target: '_blank', rel: 'noopener noreferrer' }, car.author), ' · ',
      h('a', { href: car.licenseUrl, target: '_blank', rel: 'noopener noreferrer' }, car.license), '. Cropped for play.'));
    if (animate) announce(`${won ? 'Correct.' : 'Round over.'} ${car.make} ${car.model}. ${round.score} points.`);
    if (animate || !narrowScreen()) next.focus({ preventScroll: true });
    return;
  }

  const seconds = h('span', {}, '30'); clockFace = seconds;
  const fill = h('i'); clockBar = fill;
  if (relaxed) { clockFace = null; clockBar = null; }
  const timer = relaxed
    ? h('p', { class: 'detail-timer is-relaxed' }, h('span', { class: 'relaxed-badge' }, 'Relaxed'), 'No timer. Take your time.')
    : h('div', { class: 'detail-timer', role: 'timer', 'aria-label': 'Seconds remaining', 'aria-live': 'off' }, icon('clock'), seconds, h('span', {}, 'seconds'));
  panel.append(timer);
  if (!relaxed) panel.append(h('div', { class: 'timer-track', 'aria-hidden': 'true' }, fill));
  panel.append(
    h('h2', {}, 'Name the model.'), h('p', { class: 'answer-intro' }, 'You know the details. Can you place the model?'));

  const form = h('form', { class: 'make-form', autocomplete: 'off' });
  const label = h('label', { for: 'make-input' }, 'Make and model');
  const input = h('input', { id: 'make-input', type: 'text', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'make-options', 'aria-describedby': 'make-help make-feedback', placeholder: 'e.g. Golf, MX-5, Porsche 911…', autocomplete: 'off', spellcheck: 'false', maxlength: '100', disabled: !started }) as HTMLInputElement;
  const options = h('div', { id: 'make-options', class: 'make-options', role: 'listbox', 'aria-label': 'Matching cars', hidden: true });
  const note = h('p', { id: 'make-feedback', class: `make-feedback is-${tone}`, 'aria-live': 'polite' }, feedback);
  // The suggestion list drops over the note, so an open list repeats it as its first row (F1).
  const listNote = h('p', { class: 'options-note', 'aria-hidden': 'true' });
  function setNote(text: string, kind: 'info' | 'error' = 'info') {
    note.textContent = text; note.className = `make-feedback is-${kind}`;
    listNote.textContent = text; listNote.className = `options-note is-${kind}`;
  }
  const submit = h('button', { type: 'submit', class: 'primary guess-button', disabled: !started }, 'Guess car') as HTMLButtonElement;
  let suggestions: string[] = [], active = -1;
  const optionRows = () => Array.from(options.querySelectorAll('[role="option"]'));
  function closeOptions() { options.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
  function choose(make: string) { input.value = make; input.focus(); closeOptions(); setNote(`${make} filled in. Confirm your guess.`); }
  function drawOptions() {
    const matches = suggestVehicleMatches(input.value, catalogue).map(m => ({ label: vehicleLabel(m.car), alias: m.alias }))
      .filter(m => !round.guesses.includes(m.label));
    // A lone suggestion that only repeats the typed name would just cover the Guess button (F17).
    const echo = matches.length === 1 && !matches[0].alias && normalise(matches[0].label) === normalise(input.value);
    const shown = echo ? [] : matches;
    suggestions = shown.map(m => m.label);
    active = -1;
    listNote.textContent = note.textContent; listNote.className = note.className.replace('make-feedback', 'options-note');
    listNote.hidden = !note.textContent;
    options.replaceChildren(listNote, ...shown.map(({ label: make, alias }, index) => {
      const option = h('button', { id: `make-option-${index}`, type: 'button', role: 'option', 'aria-selected': 'false', tabindex: '-1' },
        make, alias ? h('span', { class: 'option-alias' }, ` · ${alias}`) : null);
      option.addEventListener('pointerdown', e => e.preventDefault());
      option.addEventListener('click', () => choose(make));
      return option;
    }));
    options.hidden = suggestions.length === 0;
    input.setAttribute('aria-expanded', String(!options.hidden)); input.removeAttribute('aria-activedescendant');
  }
  input.addEventListener('input', () => { setNote(''); drawOptions(); });
  input.addEventListener('focus', () => {
    if (input.value) drawOptions();
    if (narrowScreen()) main.classList.add('is-typing');
    keepClueVisible();
  });
  input.addEventListener('blur', closeOptions);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeOptions(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && suggestions.length) {
      e.preventDefault(); options.hidden = false; input.setAttribute('aria-expanded', 'true');
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
      optionRows().forEach((el, j) => el.setAttribute('aria-selected', String(j === active)));
      input.setAttribute('aria-activedescendant', `make-option-${active}`);
      optionRows()[active]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && !options.hidden && active >= 0) { e.preventDefault(); choose(suggestions[active]); }
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const keepTyping = document.activeElement === input;
    if (expireRound(round)) { save(); showRound('', 'ran-out'); return; }
    const matchedCar = exactVehicle(input.value, catalogue);
    const make = matchedCar && vehicleLabel(matchedCar);
    if (!make) {
      const completions = suggestVehicles(input.value, catalogue).map(vehicleLabel);
      if (exactMake(input.value, makes)) { setNote('Add the model, then choose the car from the suggestions. A make alone doesn’t use a guess.'); drawOptions(); input.focus(); }
      else if (completions.length === 1) choose(completions[0]);
      else { setNote(completions.length ? 'Choose the model you mean from the suggestions. Spelling help is free.' : 'Type a model, or the make and model. Spelling help is free.'); input.focus(); drawOptions(); }
      return;
    }
    const result = guessVehicle(round, matchedCar, car);
    save();
    if (result === 'duplicate') { setNote(`You already tried ${make}. Try another model.`, 'error'); return; }
    if (result === 'closed') return showRound();
    if (result === 'correct') return showRound('', 'celebrate');
    announce(`${make} isn’t the car. ${3 - round.guesses.length} ${round.guesses.length === 2 ? 'guess' : 'guesses'} left.`);
    showRound(`${make} isn’t the car. ${3 - round.guesses.length} ${round.guesses.length === 2 ? 'guess' : 'guesses'} left.`, 'wrong-guess', 'error');
    focusAnswer(keepTyping);
  });
  form.append(label, h('div', { class: 'make-combobox' }, input, options),
    h('p', { id: 'make-help', class: 'input-help' }, 'Model required. Pick a suggestion—typos are on us.'), note, submit);
  // Before the clock starts the answer controls hold their space but stay out of sight
  // and out of the tab order, so the photo's Start button is the only action (F10).
  const answer = h('div', { class: `answer-area ${started ? '' : 'is-waiting'}`, inert: !started });
  answer.append(form, h('div', { class: 'guess-history', 'aria-label': 'Cars already guessed' }, ...round.guesses.map(g => h('span', {}, icon('cross'), g))),
    h('p', { class: 'points-note' }, `${availablePoints(round)} points available · ${3 - round.guesses.length} ${round.guesses.length === 2 ? 'guess' : 'guesses'} left`),
    h('p', { class: 'points-hint' }, 'Each wrong guess costs 30 points.'));
  panel.append(answer);
  const wider = h('button', { class: 'secondary wider-button', type: 'button', disabled: !started || round.wider }, round.wider ? 'Wider crop used' : 'Show a little more (−20 pts)');
  wider.addEventListener('click', event => {
    if (expireRound(round)) { save(); showRound('', 'ran-out'); return; }
    if (round.wider || round.outcome || round.deadline === null) return;
    round.wider = true; save(); showRound(relaxed ? 'A little more to go on.' : 'A little more to go on. The timer is still running.');
    focusAnswer(event.detail === 0);
  });
  // A skip can't be undone, so like How Early's Give up the first tap only arms it (F18).
  const skip = h('button', { class: 'skip-button', type: 'button', disabled: !started }, 'Skip this detail');
  const skipGate = armedConfirm(armed => {
    skip.textContent = armed ? 'Tap again to skip' : 'Skip this detail';
    skip.classList.toggle('armed', armed);
    if (armed) announce('Press Skip again to skip this detail.');
  });
  skip.addEventListener('click', () => {
    if (!skipGate.press()) return;
    if (!expireRound(round)) round.outcome = 'skipped'; save(); showRound('', 'ran-out');
  });
  skip.addEventListener('blur', skipGate.disarm);
  disarmSkip = skipGate.disarm;
  answer.append(wider, skip);

  if (!started) {
    const ready = h('button', { type: 'button', class: 'primary start-round', disabled: true }, 'Loading photo…') as HTMLButtonElement;
    const overlay = h('div', { class: 'ready-layer' }, relaxed ? null : icon('clock'), h('p', {}, `Detail ${i + 1} of 5`), h('strong', {}, relaxed ? 'Look as long as you like.' : '30 seconds. Trust your eye.'), ready, keyHint('to start'));
    frame.append(overlay);
    const loaded = () => {
      ready.disabled = false; ready.textContent = i === 0 ? 'Start the first detail' : 'Start this detail'; imageIssue.hidden = true;
      // A disabled button can't take focus, so focus it once the photo is ready.
      const free = !document.activeElement || document.activeElement === document.body || document.activeElement.classList.contains('next-button');
      if (!narrowScreen() && ready.isConnected && free) ready.focus({ preventScroll: true });
    };
    image.addEventListener('load', loaded);
    if (image.complete && image.naturalWidth) loaded();
    ready.addEventListener('click', event => {
      startRound(round, Date.now(), relaxed); save(); showRound('', 'just-started'); announce(relaxed ? 'No timer. Name the model.' : 'Thirty seconds. Name the model.');
      if (narrowScreen()) main.scrollIntoView({ block: 'start', behavior: 'instant' });
      focusAnswer(event.detail === 0);
    });
  }
  updateClock();
}

/**
 * The reveal: the frame grows from the square crop to the photo's own shape
 * while the picture zooms out from the crop to the whole car. The image keeps
 * its final pixel size and only scales uniformly, so it never stretches.
 */
function openOut(frame: HTMLElement, image: HTMLElement, crop: number[], from: DOMRect) {
  const to = frame.getBoundingClientRect();
  const [x, y, w] = crop;
  if (reducedMotion() || !to.width || !from.width || !w || typeof frame.animate !== 'function') return;
  const k = from.width / (w * to.width);
  const timing = { duration: 720, easing: 'cubic-bezier(.16, 1, .3, 1)' };
  const size = { width: `${to.width}px`, height: `${to.height}px` };
  frame.animate([{ width: `${from.width}px`, height: `${from.height}px` }, size], timing);
  image.animate([{ ...size, transform: `translate(${-x * to.width * k}px, ${-y * to.height * k}px) scale(${k})` }, { ...size, transform: 'none' }], timing);
}

/** "Space or Enter" hint for keyboard players; hidden on touch screens. */
function keyHint(what: string): HTMLElement {
  return h('p', { class: 'key-hint', 'aria-hidden': 'true' }, 'or press ', h('kbd', {}, 'Space'), ' ', what);
}

/* Space or Enter anywhere on the page starts the round or moves on, so a
   keyboard player never needs the mouse between rounds. Keys aimed at a
   field, link or button keep their normal meaning. */
/* Any other tap or key puts an armed Skip back (F18). */
const otherInput = (e: Event) => { if (!(e.target as HTMLElement).closest?.('.skip-button')) disarmSkip?.(); };
document.addEventListener('pointerdown', otherInput, true);
document.addEventListener('keydown', otherInput, true);

document.addEventListener('keydown', e => {
  // Mid-round with nothing focused (after a reload, or a click on the photo): just start typing.
  const field = document.querySelector<HTMLInputElement>('#make-input:not(:disabled)');
  if (field && e.key.length === 1 && e.key !== ' ' && !e.altKey && !e.ctrlKey && !e.metaKey &&
      !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) {
    field.focus({ preventScroll: true });
    return;
  }
  if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if ((e.target as HTMLElement).closest('input, textarea, select, button, a, summary, [contenteditable]')) return;
  const action = main.querySelector<HTMLButtonElement>('.start-round:not(:disabled), .next-button');
  if (!action) return;
  e.preventDefault();
  action.click();
});

function updateClock() {
  if (progress.current >= 5) return;
  const round = progress.rounds[progress.current];
  if (round.outcome) return;
  if (expireRound(round)) { save(); renderStats(); showRound('', 'ran-out'); return; }
  const ms = remainingMs(round), seconds = Math.ceil(ms / 1000);
  if (clockFace) { clockFace.textContent = String(seconds); clockFace.closest('.detail-timer')?.classList.toggle('urgent', seconds <= 10); }
  if (clockBar) { clockBar.style.transform = `scaleX(${ms / 30_000})`; clockBar.classList.toggle('urgent', seconds <= 10); }
  if (round.deadline !== null && (seconds === 10 || seconds === 5) && lastSaid !== seconds) { announce(`${seconds} seconds left.`); lastSaid = seconds; }
}
setInterval(updateClock, 100);
document.addEventListener('visibilitychange', updateClock);

function renderStats() {
  const wasOpen = document.querySelector<HTMLDetailsElement>('#your-stats')?.open ?? false;
  const stats = loadStats();
  const streak = stats.lastDay >= today - 1 ? stats.streak : 0;
  const details = h('details', { id: 'your-stats', class: 'detail-stats', open: wasOpen }, h('summary', {}, 'This game’s stats'),
    h('p', { class: 'stats-explanation' }, 'Daily games, saved in this browser. Practice doesn’t count.'),
    h('p', { class: 'stats-explanation' }, h('a', { class: 'daily-link', href: '../stats/#detail' }, 'View all your Squint stats')),
    h('dl', { class: 'stats-grid' }, ...[
      [stats.played, 'Played'], [stats.played ? Math.round(stats.totalScore / stats.played) : 0, 'Average / 500'],
      [stats.bestScore, 'Best / 500'], [streak, 'Day streak'], [stats.bestStreak, 'Best streak'],
      [stats.played ? `${Math.round(stats.correct / (stats.played * 5) * 100)}%` : '—', 'Cars identified'],
    ].map(([value, label]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
    h('h3', {}, 'Cars identified per game'),
    h('ol', { class: 'stats-distribution', start: '0' }, ...stats.distribution.map((count, found) => h('li', {}, h('span', {}, String(found)),
      h('span', { class: 'distribution-bar', style: `--bar:${count ? Math.max(5, count / Math.max(1, ...stats.distribution) * 100) : 0}%` }, h('span', {}, String(count)))))));
  statsHost.replaceChildren(details);
}

function showSummary() {
  save(); renderStats(); renderStrip(); clockFace = null; clockBar = null;
  const score = progress.rounds.reduce((sum, r) => sum + r.score, 0);
  const found = progress.rounds.filter(r => r.outcome === 'correct').length;
  const text = shareText(today, progress.rounds, `${location.origin}/in-detail/`, practice, relaxed);
  main.className = 'detail-game detail-summary';
  main.replaceChildren();
  const copy = h('button', { type: 'button', class: 'primary' }, 'Copy result');
  const shared = h('pre', { class: 'share', tabindex: '0' }, text);
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'Select the result below to copy'; const selection = window.getSelection(); const range = document.createRange(); range.selectNodeContents(shared); selection?.removeAllRanges(); selection?.addRange(range); }
  });
  const countdown = h('span', { class: 'mono' }, formatCountdown(msUntilTomorrow()));
  const interval = setInterval(() => { if (!countdown.isConnected) return clearInterval(interval); countdown.textContent = formatCountdown(msUntilTomorrow()); }, 1000);
  // Heading, then score and Copy result, then the breakdown: on a phone the share action sits above the fold.
  main.append(
    h('header', { class: 'summary-head' }, h('h2', { tabindex: '-1' }, found === 5 ? 'An eye for every detail.' : found >= 3 ? 'You know your cars.' : 'It’s all in the details.'),
      h('p', { class: 'summary-line' }, `${found} of 5 ${answerNoun} found · ${practice ? 'practice complete' : 'today’s set complete'}`)),
    h('aside', { class: 'summary-actions' }, h('p', { class: 'summary-score' }, String(score), h('span', {}, '/500')), copy,
      // Hand off to the next unplayed game today, or to stats once all three are done (F20).
      nextPuzzleLink('detail'), shared,
      h('a', { class: 'secondary link', href: `?practice=${Date.now() % 2_147_483_647}` }, 'Play a practice set'),
      h('a', { class: 'daily-link', href: relaxedLink() }, 'Relaxed practice, no timer'),
      practice ? h('a', { class: 'daily-link', href: './' }, 'Back to today’s game') : dayNumber() !== today
        ? h('a', { class: 'daily-link', href: './' }, 'A new daily set is ready') : h('p', { class: 'next-set' }, 'Next daily set in ', countdown)),
    h('ol', { class: 'detail-breakdown', 'aria-label': 'Your five cars' }, ...set.map((car, i) => h('li', {}, h('img', { src: car.image, srcset: photoSrcset(car), sizes: `${Math.ceil(Math.max(72, 60 * car.width / car.height))}px`, alt: '', loading: 'lazy' }),
      h('div', {}, h('strong', {}, car.model), h('span', {}, car.make), h('small', {}, progress.rounds[i].outcome === 'correct' ? 'Found it' : progress.rounds[i].outcome === 'timeout' ? 'Time ran out' : progress.rounds[i].outcome === 'skipped' ? 'Skipped' : 'Three guesses used')),
      h('span', { class: 'breakdown-score' }, `${progress.rounds[i].score}`)))));
  (main.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
}

renderStats();
showRound();
