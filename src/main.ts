import '@fontsource/syne/800.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/space-mono/700.css';
import './style.css';

import { formatCountdown, loadGame, msUntilTomorrow, puzzleNumber, roundIndexFor, saveGame } from './daily.ts';
import { CLUE_COUNT, finalScore, guess, newGame, pointsInPlay, reveal, shareText, type GameState } from './game.ts';
import { createOpArt, type OpArt } from './opart.ts';
import { ROUNDS, type Round } from './rounds.ts';

type Child = Node | string | null | false | undefined;

/** Tiny element builder. Text always goes in as text, never as HTML. */
function h(tag: string, props: Record<string, string | boolean> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

const root = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);

if (params.has('all')) renderReview();
else startGame();

/* ------------------------------------------------------------------ game */

function startGame() {
  const practice = params.get('r');
  const practiceIndex = practice !== null ? Number(practice) - 1 : NaN;
  const isPractice = Number.isInteger(practiceIndex) && practiceIndex >= 0 && practiceIndex < ROUNDS.length;

  const puzzle = puzzleNumber();
  const roundIndex = isPractice ? practiceIndex : roundIndexFor(puzzle, ROUNDS.length);
  const round = ROUNDS[roundIndex];
  const label = isPractice ? `PRACTICE ${roundIndex + 1}/${ROUNDS.length}` : `Nº ${puzzle}`;
  const saveKey = `day-${puzzle}`;

  let state: GameState = (!isPractice && loadGame(saveKey)) || newGame();
  let flash = '';

  // Static shell
  const dotNum = h('b');
  const dot = h('div', { class: 'dot', role: 'status', 'aria-live': 'polite' }, dotNum, h('span', {}, 'POINTS'));
  const masthead = h(
    'header',
    { class: 'masthead' },
    h('div', { class: 'title' }, h('h1', {}, 'How', h('br'), 'Early?'), h('p', { class: 'sub' }, `${label} — guess before it resolves`)),
    dot,
  );
  const rules = h(
    'details',
    { class: 'rules' },
    h('summary', {}, 'How to play'),
    h(
      'ul',
      {},
      h('li', {}, 'Name the thing the clues describe. The first clue is the most cryptic.'),
      h('li', {}, 'Guess with one clue showing for 5 points. Every extra clue costs a point.'),
      h('li', {}, 'A wrong guess also opens the next clue, so guess early only if you dare.'),
      h('li', {}, 'Miss with all five clues showing and the round resolves without you.'),
    ),
  );
  const list = h('ol', { class: 'clues', 'aria-label': 'Clues' });
  const play = h('section', { class: 'play' });
  const main = h('main', { class: 'wrap' }, masthead, rules, list, play);
  root.append(main);

  const art: OpArt = createOpArt(
    root,
    () => {
      const r = dot.getBoundingClientRect();
      const host = root.getBoundingClientRect();
      return { x: r.left - host.left + r.width / 2, y: r.top - host.top + r.height / 2 };
    },
    () => ({ width: root.clientWidth, height: Math.max(window.innerHeight, main.offsetHeight + main.offsetTop) }),
  );

  const warpFor = (s: GameState) => (s.status === 'playing' ? 1 - (s.revealed - 1) * 0.19 : 0);

  function render() {
    const over = state.status !== 'playing';
    dotNum.textContent = String(over ? finalScore(state) : pointsInPlay(state));
    dot.classList.toggle('won', state.status === 'won');
    dot.classList.toggle('lost', state.status === 'lost');
    dot.setAttribute('aria-label', over ? `Final score ${finalScore(state)} points` : `${pointsInPlay(state)} points in play`);

    list.replaceChildren();
    for (let i = 0; i < CLUE_COUNT; i++) {
      const worth = String(CLUE_COUNT - i);
      if (i < state.revealed) {
        list.append(h('li', { class: 'clue' }, h('span', { class: 'n', 'aria-label': `Clue ${i + 1}, worth ${worth}` }, worth), h('p', {}, round.clues[i])));
      } else if (over) {
        list.append(
          h('li', { class: 'clue unused' }, h('span', { class: 'n' }, worth), h('p', {}, h('em', {}, 'unused · '), round.clues[i])),
        );
      } else {
        list.append(h('li', { class: 'clue locked' }, h('span', { class: 'n' }, worth), h('span', { class: 'lock' }, 'Locked')));
      }
      for (const g of state.guesses.filter((g) => g.atClue === i)) {
        if (g.result === 'correct') list.append(h('li', { class: 'hit' }, h('b', {}, g.text), ' — got it!'));
        else list.append(h('li', { class: `miss ${g.result}` }, h('s', {}, g.text), ` — ${g.reply ?? ''}`));
      }
    }

    play.classList.toggle('over', over);
    play.replaceChildren(over ? resultPanel() : guessForm());
    art.setWarp(warpFor(state));
    requestAnimationFrame(() => art.redraw());
  }

  function guessForm(): HTMLElement {
    const input = h('input', {
      id: 'guess',
      type: 'text',
      placeholder: 'Your answer',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'send',
      maxlength: '60',
    }) as HTMLInputElement;
    const lastClue = state.revealed >= CLUE_COUNT;
    const revealBtn = h('button', { type: 'button', class: 'b2', disabled: lastClue }, lastClue ? 'Last clue' : 'Reveal −1');
    const form = h(
      'form',
      { class: 'guess' },
      h('label', { for: 'guess', class: 'sr-only' }, 'Your answer'),
      input,
      h('div', { class: 'btns' }, h('button', { type: 'submit', class: 'b1' }, 'Guess'), revealBtn),
      h('p', { class: 'flash', 'aria-live': 'polite' }, flash),
    );

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const result = guess(state, round, input.value);
      flash = '';
      if (result.event === 'empty') return input.focus();
      if (result.event === 'repeat') {
        flash = 'You already tried that one.';
        render();
        return focusInput();
      }
      state = result.state;
      if (result.typo) flash = 'typo';
      persist();
      if (result.event !== 'correct') art.wobble();
      render();
      if (state.status === 'playing') focusInput();
    });
    revealBtn.addEventListener('click', () => {
      flash = '';
      state = reveal(state);
      persist();
      render();
      focusInput();
    });
    return form;
  }

  function resultPanel(): HTMLElement {
    const won = state.status === 'won';
    const text = shareText(state, label);
    const copyBtn = h('button', { type: 'button', class: 'b1' }, 'Copy result');
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Copied';
      } catch {
        copyBtn.textContent = 'Select & copy above';
      }
    });

    const next = h('p', { class: 'next' });
    if (isPractice) {
      const n = (roundIndex + 1) % ROUNDS.length;
      next.append(h('a', { href: `?r=${n + 1}` }, 'Next practice round →'), ' · ', h('a', { href: './' }, "Today's round"));
    } else {
      const update = () => (next.textContent = `Next round in ${formatCountdown(msUntilTomorrow())}`);
      update();
      // Stop once this panel has been replaced (it is attached right after we return).
      const timer = window.setInterval(() => (next.isConnected ? update() : clearInterval(timer)), 1000);
    }

    return h(
      'div',
      { class: `result ${won ? 'won' : 'lost'}` },
      h('p', { class: 'verdict' }, won ? `Got it on clue ${state.revealed}` : 'It resolved without you'),
      h('p', { class: 'answer' }, won ? 'It was ' : 'The answer was ', h('b', {}, round.answer), '.'),
      flash === 'typo' && won ? h('p', { class: 'note' }, 'We forgave the spelling.') : null,
      h('p', { class: 'note' }, 'Every clue is now open. Reread the first one.'),
      h('pre', { class: 'share' }, text),
      h('div', { class: 'btns' }, copyBtn),
      next,
    );
  }

  function focusInput() {
    document.querySelector<HTMLInputElement>('#guess')?.focus();
  }

  function persist() {
    if (!isPractice) saveGame(saveKey, state);
  }

  art.setWarp(warpFor(state), true);
  render();
}

/* ---------------------------------------------------------------- review */

/** `?all` — every round with every clue open, for checking clue order. */
function renderReview() {
  document.title = 'How Early? — all rounds';
  const items = ROUNDS.map((r: Round, i) =>
    h(
      'article',
      { class: 'review-round' },
      h('h2', {}, h('span', {}, String(i + 1).padStart(2, '0')), r.answer),
      h('ol', {}, ...r.clues.map((c, j) => h('li', {}, h('b', {}, String(CLUE_COUNT - j)), c))),
      h('p', {}, h('em', {}, 'Accepts: '), r.accept.join(' · ')),
      r.near.length ? h('p', {}, h('em', {}, 'Near misses: '), r.near.map((n) => n.guesses.join('/')).join(' · ')) : null,
      h('a', { href: `?r=${i + 1}` }, 'Play this round →'),
    ),
  );
  root.append(
    h(
      'main',
      { class: 'wrap review' },
      h('header', { class: 'masthead' }, h('div', { class: 'title' }, h('h1', {}, 'All', h('br'), 'Rounds'), h('p', { class: 'sub' }, `${ROUNDS.length} rounds · clues from 5 points down to 1`))),
      ...items,
    ),
  );
}
