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

/** The four rules, shown as a strip so nobody has to guess what the round is. */
function rules(): HTMLElement {
  const rule = (icon: HTMLElement, text: string) => h('li', {}, icon, h('span', {}, text));
  const pair = h('span', { class: 'tok-pair' }, token(CRACK, 'mini'), token(CRACK, 'mini'));
  const gems = h('span', { class: 'tok-pair' }, token(2, 'mini'), token(5, 'mini'));
  return h('ol', { class: 'bag-rules' },
    rule(gems, 'Each gem adds its number to your haul.'),
    rule(token(CRACK, 'mini'), 'The first crack is just a warning.'),
    rule(pair, 'The second crack loses the whole haul.'),
    rule(h('span', { class: 'tok mini keep', 'aria-hidden': 'true' }, '✓'), 'Stop whenever you like to keep it.'),
  );
}

export function bagView(p: BagPuzzle): RoundView {
  return {
    ask: 'Pull stones out of the bag one at a time. Stop before the second crack.',
    scoring: 'Score: your haul out of the best haul possible today',
    mount(ctx) {
      let draws = ctx.bagDraws;
      const inBag = h('div', { class: 'bag-left' });
      const drawn = h('div', { class: 'bag-drawn', 'aria-live': 'polite' });
      const risk = h('p', { class: 'bag-risk' });
      ctx.stage.append(
        h('div', { class: 'bag-stage' },
          rules(),
          h('div', { class: 'bag-section' }, h('div', { class: 'tick-label' }, 'STILL IN THE BAG'), inBag),
          h('div', { class: 'bag-section' }, h('div', { class: 'tick-label' }, 'PULLED OUT'), drawn),
          risk,
        ),
      );

      const haul = readout('Your haul', '0');
      const pips = h('div', { class: 'pips', 'aria-label': 'Cracks drawn' });
      const drawBtn = h('button', { type: 'button', class: 'primary' }, 'Pull a stone') as HTMLButtonElement;
      const bankBtn = h('button', { type: 'button', class: 'secondary wide' }, 'Stop and keep 0') as HTMLButtonElement;
      ctx.controls.append(haul.el, h('div', { class: 'readout small' }, h('span', { class: 'readout-label' }, 'Cracks'), pips),
        drawBtn, bankBtn);

      function render(fresh: boolean) {
        const o = bagOutcome(p, draws);
        haul.value.textContent = String(o.haul);
        bankBtn.textContent = `Stop and keep ${o.haul}`;
        bankBtn.disabled = draws === 0;
        pips.replaceChildren(h('i', { class: o.cracks >= 1 ? 'on' : '' }), h('i', { class: o.cracks >= 2 ? 'on' : '' }));
        pips.setAttribute('aria-label', `${o.cracks} of 2 cracks drawn`);

        const left = p.tokens.slice(draws);
        inBag.replaceChildren(...KINDS.map((k) => {
          const n = left.filter((t) => t === k).length;
          return h('span', { class: `bag-count${n ? '' : ' none'}` }, token(k), `×${n}`);
        }));
        drawn.replaceChildren(...p.tokens.slice(0, draws).map((t, i) => token(t, fresh && i === draws - 1 ? 'pop' : '')));
        if (!draws) drawn.append(h('span', { class: 'bag-empty' }, 'Nothing yet. Pull your first stone.'));

        const cracks = left.filter((t) => t === CRACK).length;
        const pct = Math.round((cracks / left.length) * 100);
        risk.replaceChildren(o.cracks === 0
          ? h('span', {}, 'Next pull is a crack: ', h('b', {}, `${cracks} in ${left.length} (${pct}%)`), '. That would only be a warning.')
          : h('span', { class: 'hot' }, 'Careful: ', h('b', {}, `${cracks} in ${left.length} (${pct}%)`), ' chance the next pull loses everything.'));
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
        const stopAt = `The best haul was ${best}: stopping after ${bust} pull${bust === 1 ? '' : 's'}, just before the second crack.`;
        ctx.finish(draws, score, o.busted
          ? `Second crack. The haul is lost. ${stopAt}`
          : o.haul === best
            ? `You kept ${o.haul}, the best haul possible today.`
            : `You kept ${o.haul}. ${stopAt}`);
        risk.textContent = o.busted ? 'Bust.' : 'Here’s what was coming next:';

        // Show what was still to come, up to the bust.
        if (!o.busted) {
          await wait(300);
          for (let i = draws; i <= bust && i < p.tokens.length; i++) {
            if (i === bust) drawn.append(h('span', { class: 'best-mark' }, 'best stop'));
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
