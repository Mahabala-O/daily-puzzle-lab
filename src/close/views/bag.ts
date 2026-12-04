import { h } from '../../dom.ts';
import { bagOutcome, bestHaul, bustIndex, CRACK, scoreBag, type BagPuzzle, type Token } from '../puzzles.ts';
import { wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { readout } from './controls.ts';

const KINDS: Token[] = [1, 2, 3, 5, CRACK];

function token(t: Token, extra = ''): HTMLElement {
  return t === CRACK
    ? h('span', { class: `tok crack ${extra}`, role: 'img', 'aria-label': 'crack' }, '✕')
    : h('span', { class: `tok gem v${t} ${extra}`, role: 'img', 'aria-label': `gem worth ${t}` }, t);
}

export function bagView(p: BagPuzzle): RoundView {
  return {
    ask: 'Draw gems from the bag. The second crack empties your haul. Bank whenever you like.',
    scoring: 'Score: your haul out of the best possible',
    mount(ctx) {
      let draws = ctx.bagDraws;
      const inBag = h('div', { class: 'bag-left' });
      const drawn = h('div', { class: 'bag-drawn', 'aria-live': 'polite' });
      const note = h('p', { class: 'bag-note' });
      ctx.stage.append(
        h('div', { class: 'bag-stage' },
          h('div', { class: 'bag-section' }, h('div', { class: 'tick-label' }, 'STILL IN THE BAG'), inBag),
          h('div', { class: 'bag-section' }, h('div', { class: 'tick-label' }, 'DRAWN'), drawn),
          note,
        ),
      );

      const haul = readout('Your haul', '0');
      const pips = h('div', { class: 'pips', 'aria-label': 'Cracks drawn' });
      const drawBtn = h('button', { type: 'button', class: 'primary' }, 'Draw') as HTMLButtonElement;
      const bankBtn = h('button', { type: 'button', class: 'secondary' }, 'Bank') as HTMLButtonElement;
      ctx.controls.append(haul.el, h('div', { class: 'readout small' }, h('span', { class: 'readout-label' }, 'Cracks'), pips),
        h('div', { class: 'two' }, drawBtn, bankBtn));

      function render(fresh: boolean) {
        const o = bagOutcome(p, draws);
        haul.value.textContent = String(o.haul);
        bankBtn.textContent = `Bank ${o.haul}`;
        bankBtn.disabled = draws === 0;
        pips.replaceChildren(h('i', { class: o.cracks >= 1 ? 'on' : '' }), h('i', { class: o.cracks >= 2 ? 'on' : '' }));
        pips.setAttribute('aria-label', `${o.cracks} of 2 cracks drawn`);

        const left = p.tokens.slice(draws);
        inBag.replaceChildren(...KINDS.map((k) => {
          const n = left.filter((t) => t === k).length;
          return h('span', { class: `bag-count${n ? '' : ' none'}` }, token(k), `×${n}`);
        }));
        drawn.replaceChildren(...p.tokens.slice(0, draws).map((t, i) => token(t, fresh && i === draws - 1 ? 'pop' : '')));

        const gems = left.filter((t) => t !== CRACK).length, cracks = left.length - gems;
        note.textContent = o.cracks === 0
          ? `${gems} gems and ${cracks} cracks left. One crack is fine. Two and you lose it all.`
          : `One crack drawn. ${cracks} of the ${left.length} left are cracks, and the next one ends it.`;
      }

      drawBtn.addEventListener('click', () => {
        if (drawBtn.disabled) return;
        draws++;
        ctx.saveBagDraws(draws);
        render(true);
        if (bagOutcome(p, draws).busted) void end();
      });
      bankBtn.addEventListener('click', () => void end());

      async function end() {
        drawBtn.disabled = bankBtn.disabled = true;
        const o = bagOutcome(p, draws);
        const best = bestHaul(p), bust = bustIndex(p);
        const score = scoreBag(p, draws);
        const stopAt = `The most you could bank was ${best}, by stopping after ${bust} draw${bust === 1 ? '' : 's'}.`;
        ctx.finish(draws, score, o.busted
          ? `Second crack! Your haul is gone. ${stopAt}`
          : o.haul === best
            ? `You banked ${o.haul}, the most anyone could. ${draws === bust ? 'The next draw was the second crack.' : ''}`.trim()
            : `You banked ${o.haul}. ${stopAt}`);
        note.textContent = o.busted ? 'Bust.' : 'Here is what was coming next:';

        // Show what was still to come, up to the bust.
        if (!o.busted) {
          await wait(300);
          for (let i = draws; i <= bust && i < p.tokens.length; i++) {
            if (i === bust) drawn.append(h('span', { class: 'best-mark', title: 'Best place to stop' }, 'best stop'));
            drawn.append(token(p.tokens[i], 'ghost pop'));
            await wait(180);
          }
        } else {
          drawn.children[bust]?.before(h('span', { class: 'best-mark' }, 'best stop'));
        }
      }

      render(false);
      if (bagOutcome(p, draws).busted) void end();
    },
  };
}
