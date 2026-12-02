import {
  formatCountdown,
  hasSent,
  loadGame,
  loadRecord,
  markSent,
  msUntilTomorrow,
  puzzleNumber,
  recordFinish,
  roundIndexFor,
  saveGame,
  type PlayRecord,
} from './daily.ts';
import { h } from './dom.ts';
import {
  CLUE_COUNT,
  MAX_PICKS,
  clueValue,
  finish,
  guess,
  newGame,
  picks,
  reveal,
  shareText,
  totalScore,
  type Entry,
  type GameState,
} from './game.ts';
import { createLens } from './lens.ts';
import { ROUNDS, TIERS, TIER_MULTIPLIER, type Answer, type Tier } from './rounds.ts';
import { loadTally, sendPicks, type Tally } from './stats.ts';

const TIER_NAME: Record<Tier, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare' };

export function renderPlay(root: HTMLElement, params: URLSearchParams): void {
  const practiceArg = params.get('r');
  const practiceIndex = practiceArg !== null ? Number(practiceArg) - 1 : NaN;
  const isPractice = Number.isInteger(practiceIndex) && practiceIndex >= 0 && practiceIndex < ROUNDS.length;

  const puzzle = puzzleNumber();
  const roundIndex = isPractice ? practiceIndex : roundIndexFor(puzzle, ROUNDS.length);
  const round = ROUNDS[roundIndex];
  const label = isPractice ? `Practice ${roundIndex + 1}/${ROUNDS.length}` : `Nº ${puzzle}`;
  const saveKey = `day-${puzzle}`;
  const answerById = new Map(round.answers.map((a) => [a.id, a]));

  let state: GameState = (!isPractice && loadGame(saveKey)) || newGame();
  let flash = '';
  let suggestion: { text: string; answer: Answer } | null = null;
  let tally: Tally | null | 'loading' = null;
  let record: PlayRecord | null = isPractice ? null : loadRecord();

  /* ------------------------------------------------------------ shell */

  const dotNum = h('b');
  const dotLabel = h('span');
  const dot = h('div', { class: 'dot', role: 'status', 'aria-live': 'polite' }, dotNum, dotLabel);
  const lensBox = h('div', { class: 'lens' }, dot);
  const masthead = h(
    'header',
    { class: 'masthead' },
    h(
      'div',
      { class: 'title' },
      h('h1', {}, 'How', h('br'), 'Early?'),
      h('p', { class: 'sub' }, `${label} · name it before it resolves`),
    ),
    lensBox,
  );
  const tray = h('section', { class: 'tray', 'aria-label': 'Your picks' });
  const firstVisit = !isPractice && record?.played === 0 && state.log.length === 0;
  const rules = h(
    'details',
    { class: 'rules', open: firstVisit },
    h('summary', {}, 'How to play'),
    h(
      'ul',
      {},
      h('li', {}, 'The clues describe a hidden category, from cryptic to plain. Name anything that belongs to it.'),
      h('li', {}, 'You get three picks. Each one scores the current clue value (5 down to 1) times its rarity: common ×1, uncommon ×2, rare ×3.'),
      h('li', {}, 'Everyone can find the obvious answer. The points are in the unusual ones.'),
      h('li', {}, 'A wrong guess opens the next clue. Bank your points whenever you like.'),
      h('li', {}, 'At the end you see every answer on the list, and how other players answered.'),
    ),
  );
  const list = h('ol', { class: 'clues', 'aria-label': 'Clues' });
  const play = h('section', { class: 'play' });
  const answersBox = h('section', { class: 'answers', 'aria-label': 'All answers' });
  const announcer = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const main = h('main', { class: 'wrap' }, masthead, tray, rules, list, play, answersBox, announcer);
  root.append(main);

  const lens = createLens(lensBox, 120);

  /* ----------------------------------------------------------- render */

  function render() {
    const over = state.status === 'done';
    dotNum.textContent = String(over ? totalScore(state) : clueValue(state));
    dotLabel.textContent = over ? 'total' : 'per pick';
    dot.setAttribute(
      'aria-label',
      over ? `Final score: ${totalScore(state)} points` : `A pick is worth ${clueValue(state)} times its rarity right now`,
    );
    lensBox.classList.toggle('done', over);

    renderTray(over);
    renderClues(over);
    play.classList.toggle('over', over);
    play.replaceChildren(over ? resultPanel() : guessForm());
    renderAnswers();
    lens.setWarp(over ? 0 : 1 - (state.revealed - 1) * 0.19);
  }

  function renderTray(over: boolean) {
    const mine = picks(state);
    const slots: HTMLElement[] = [];
    for (let i = 0; i < MAX_PICKS; i++) {
      const p = mine[i];
      const a = p?.answerId ? answerById.get(p.answerId) : undefined;
      slots.push(
        p && a
          ? h(
              'div',
              { class: `slot filled ${a.tier}` },
              h('span', { class: 'slot-label' }, a.label),
              h('span', { class: 'slot-meta' }, `${TIER_NAME[a.tier]} ×${TIER_MULTIPLIER[a.tier]} · +${p.points}`),
            )
          : h('div', { class: 'slot' }, h('span', { class: 'slot-meta' }, `Pick ${i + 1}`)),
      );
    }
    tray.replaceChildren(
      h('div', { class: 'slots' }, ...slots),
      h(
        'p',
        { class: 'scoreline' },
        h('b', {}, `${totalScore(state)} pts`),
        over ? null : ` · next pick scores ${clueValue(state)} × rarity`,
      ),
    );
  }

  function entryItem(e: Entry): HTMLElement {
    if (e.kind === 'pick') {
      const a = e.answerId ? answerById.get(e.answerId) : undefined;
      return h(
        'li',
        { class: `hit ${a?.tier ?? ''}` },
        h('b', {}, a?.label ?? e.text),
        ` — ${a ? `${a.tier} ×${TIER_MULTIPLIER[a.tier]}` : ''}, +${e.points ?? 0}`,
        e.reply ? h('span', { class: 'note' }, e.reply) : null,
      );
    }
    return h('li', { class: `miss ${e.kind}` }, h('s', {}, e.text), ` — ${e.reply ?? ''}`);
  }

  function renderClues(over: boolean) {
    list.replaceChildren();
    for (let i = 0; i < CLUE_COUNT; i++) {
      const worth = String(CLUE_COUNT - i);
      if (i < state.revealed) {
        list.append(
          h('li', { class: 'clue' }, h('span', { class: 'n', 'aria-label': `Clue ${i + 1}, worth ${worth}` }, worth), h('p', {}, round.clues[i])),
        );
      } else if (over) {
        list.append(h('li', { class: 'clue unused' }, h('span', { class: 'n' }, worth), h('p', {}, h('em', {}, 'unused · '), round.clues[i])));
      } else {
        list.append(h('li', { class: 'clue locked' }, h('span', { class: 'n' }, worth), h('span', { class: 'lock' }, 'Locked')));
      }
      for (const e of state.log.filter((e) => e.atClue === i)) list.append(entryItem(e));
    }
  }

  function guessForm(): HTMLElement {
    const input = h('input', {
      id: 'guess',
      type: 'text',
      placeholder: picks(state).length ? 'Another pick…' : 'Your answer',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'send',
      maxlength: '60',
    }) as HTMLInputElement;
    if (suggestion) input.value = suggestion.text;

    const lastClue = state.revealed >= CLUE_COUNT;
    const score = totalScore(state);
    const revealBtn = h('button', { type: 'button', class: 'b2', disabled: lastClue }, lastClue ? 'Last clue' : 'Reveal −1');
    const bankBtn = h('button', { type: 'button', class: 'b3' }, score ? `Bank ${score}` : 'Give up');

    const suggestBox = suggestion ? suggestPanel(suggestion) : null;
    const form = h(
      'form',
      { class: 'guess' },
      h('label', { for: 'guess', class: 'sr-only' }, 'Your answer'),
      input,
      suggestBox,
      h('div', { class: 'btns three' }, h('button', { type: 'submit', class: 'b1' }, 'Guess'), revealBtn, bankBtn),
      h('p', { class: 'flash', 'aria-live': 'polite' }, flash),
    );

    input.addEventListener('input', () => {
      if (suggestion && input.value !== suggestion.text) {
        suggestion = null;
        suggestBox?.remove();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      apply(input.value, guess(state, round, input.value));
    });
    revealBtn.addEventListener('click', () => {
      flash = '';
      suggestion = null;
      state = reveal(state);
      persist();
      render();
      focusInput();
    });
    let armed = false;
    bankBtn.addEventListener('click', () => {
      // Ending the round can't be undone, so the first tap only asks.
      if (!armed) {
        armed = true;
        bankBtn.textContent = 'Tap again';
        bankBtn.classList.add('armed');
        setTimeout(() => {
          if (!bankBtn.isConnected) return;
          armed = false;
          bankBtn.textContent = score ? `Bank ${score}` : 'Give up';
          bankBtn.classList.remove('armed');
        }, 3000);
        return;
      }
      suggestion = null;
      state = finish(state);
      persist();
      onFinish();
      render();
    });
    return form;
  }

  function suggestPanel(s: { text: string; answer: Answer }): HTMLElement {
    const yes = h('button', { type: 'button', class: 'b1 small' }, `Yes, ${s.answer.label}`);
    const no = h('button', { type: 'button', class: 'b3 small' }, `No, keep “${s.text.trim()}”`);
    yes.addEventListener('click', () => apply(s.text, guess(state, round, s.text, { acceptId: s.answer.id })));
    no.addEventListener('click', () => apply(s.text, guess(state, round, s.text, { literal: true })));
    return h(
      'div',
      { class: 'suggest', role: 'group', 'aria-label': 'Spelling suggestion' },
      h('p', {}, 'Did you mean ', h('b', {}, s.answer.label), '?'),
      h('div', { class: 'btns' }, yes, no),
    );
  }

  function apply(text: string, result: ReturnType<typeof guess>) {
    flash = '';
    suggestion = null;
    const o = result.outcome;
    if (o.type === 'ignored') return focusInput();
    if (o.type === 'repeat') {
      flash = o.message;
      render();
      return focusInput();
    }
    if (o.type === 'suggest') {
      suggestion = { text, answer: o.answer };
      render();
      play.querySelector<HTMLButtonElement>('.suggest .b1')?.focus();
      return;
    }
    state = result.state;
    persist();
    announce(o);
    if (o.type === 'miss') lens.wobble();
    if (state.status === 'done') onFinish();
    render();
    if (state.status === 'playing') focusInput();
  }

  /* ----------------------------------------------------------- result */

  function resultPanel(): HTMLElement {
    const score = totalScore(state);
    const count = picks(state).length;
    const url = isPractice ? undefined : `${location.origin}${location.pathname}`;
    const text = shareText(state, round, label, url);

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
      const past = pastRounds();
      const after = past.find((i) => i > roundIndex) ?? past.find((i) => i !== roundIndex);
      if (after !== undefined) next.append(h('a', { href: `?r=${after + 1}` }, 'Another past round →'), ' · ');
      next.append(h('a', { href: './' }, "Today's round"));
    } else {
      const countdown = h('span');
      const update = () => (countdown.textContent = `Next round in ${formatCountdown(msUntilTomorrow())}`);
      update();
      // Stop once this panel has been replaced (it is attached right after we return).
      const timer = window.setInterval(() => (countdown.isConnected ? update() : clearInterval(timer)), 1000);
      next.append(countdown);
      // Only past rounds are offered, so practice never spoils an upcoming day.
      if (puzzle > 1) {
        const yesterday = roundIndexFor(puzzle - 1, ROUNDS.length) + 1;
        next.append(' · ', h('a', { href: `?r=${yesterday}` }, "Play yesterday's round"));
      }
    }

    const summary =
      count === MAX_PICKS ? 'Three picks, all banked.' : count ? `${count} of ${MAX_PICKS} picks banked.` : 'No picks this time.';
    return h(
      'div',
      { class: 'result' },
      h('p', { class: 'verdict' }, score ? `${score} points` : 'No points today'),
      h('p', { class: 'category' }, 'The category was ', h('b', {}, round.category), '.'),
      h('p', { class: 'note' }, `${summary} Every clue is open now: reread the first one.`),
      record ? h('p', { class: 'record' }, `Streak ${record.streak} · Best streak ${record.best} · Played ${record.played}`) : null,
      h('pre', { class: 'share' }, text),
      h('div', { class: 'btns' }, copyBtn),
      next,
    );
  }

  function renderAnswers() {
    const over = state.status === 'done';
    answersBox.hidden = !over;
    if (!over) return;

    const mine = new Set(picks(state).map((p) => p.answerId));
    const t = tally && tally !== 'loading' ? tally : null;
    const players = t?.players ?? 0;

    const head: HTMLElement[] = [h('h2', {}, 'Every answer on the list')];
    if (isPractice) head.push(h('p', { class: 'tally' }, 'Practice rounds don’t add to the shared numbers.'));
    else if (tally === 'loading') head.push(h('p', { class: 'tally' }, 'Counting how other players answered…'));
    else if (t && players === 1) head.push(h('p', { class: 'tally' }, 'You’re the first to finish today. Come back later to see how everyone else answered.'));
    else if (t && players > 1) head.push(h('p', { class: 'tally' }, `Percentages show how many of today’s ${players} players picked each answer. Answers with none were found by nobody.`));

    const groups = TIERS.map((tier) => {
      const items = round.answers.filter((a) => a.tier === tier);
      if (t) items.sort((a, b) => (t.counts[b.id] ?? 0) - (t.counts[a.id] ?? 0));
      return h(
        'div',
        { class: 'tier-group' },
        h('h3', {}, `${TIER_NAME[tier]} ×${TIER_MULTIPLIER[tier]}`, h('small', {}, ` · ${items.length}`)),
        h(
          'ul',
          { class: 'chips' },
          ...items.map((a) => {
            const count = t?.counts[a.id] ?? 0;
            const pct = t && players > 1 && count > 0 ? Math.max(1, Math.round((count / players) * 100)) : null;
            return h(
              'li',
              { class: `chip${mine.has(a.id) ? ' mine' : ''}`, title: a.aliases?.length ? `Also accepted: ${a.aliases.join(', ')}` : false },
              a.label,
              pct !== null ? h('span', { class: 'pct' }, `${pct}%`) : null,
            );
          }),
        ),
      );
    });
    answersBox.replaceChildren(...head, ...groups);
  }

  /** Rounds that have already been a daily, so playing them spoils nothing. */
  function pastRounds(): number[] {
    const out = new Set<number>();
    for (let d = Math.max(1, puzzle - ROUNDS.length); d < puzzle; d++) out.add(roundIndexFor(d, ROUNDS.length));
    out.delete(roundIndexFor(puzzle, ROUNDS.length));
    return [...out].sort((a, b) => a - b);
  }

  /* ------------------------------------------------------------ state */

  function onFinish() {
    if (isPractice) return;
    record = recordFinish(puzzle, totalScore(state));
    syncTally();
  }

  /** Send this browser's picks once, or just read the counts if already sent. */
  function syncTally() {
    tally = 'loading';
    const ids = picks(state).map((p) => p.answerId!).filter(Boolean);
    const request = hasSent(puzzle) ? loadTally(puzzle, round.id) : sendPicks(puzzle, round.id, ids);
    request.then((t) => {
      if (t && !hasSent(puzzle)) markSent(puzzle);
      tally = t;
      renderAnswers();
    });
  }

  function announce(o: ReturnType<typeof guess>['outcome']) {
    if (o.type !== 'pick' && o.type !== 'miss' && o.type !== 'fits') return;
    const e = o.entry;
    const a = e.answerId ? answerById.get(e.answerId) : undefined;
    announcer.textContent =
      o.type === 'pick' && a
        ? `${a.label}: ${a.tier}, plus ${e.points} points. ${e.reply ?? ''}`
        : `${e.text}: ${e.reply ?? ''}${o.type === 'miss' && state.status === 'playing' ? ' Next clue opened.' : ''}`;
  }

  function focusInput() {
    document.querySelector<HTMLInputElement>('#guess')?.focus();
  }

  function persist() {
    if (!isPractice) saveGame(saveKey, state);
  }

  lens.setWarp(state.status === 'done' ? 0 : 1 - (state.revealed - 1) * 0.19, true);
  if (state.status === 'done' && !isPractice) syncTally();
  render();
}
