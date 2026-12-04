import { h } from '../../dom.ts';
import { radiusAt, scoreGlass, volumeTo, levelFor, type Glass, type GlassPuzzle } from '../puzzles.ts';
import { dragOn, s, tween, wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { lockButton, readout, stepper } from './controls.ts';

const W = 640, H = 340, GROUND = 290;
const LEFT = 170, RIGHT = 470;
/** How flat the ellipses that suggest roundness are. */
const TILT = 0.14;

function outline(g: Glass, cx: number): string {
  return `M${cx - g.top} ${GROUND - g.height} L${cx - g.bottom} ${GROUND} L${cx + g.bottom} ${GROUND} L${cx + g.top} ${GROUND - g.height}`;
}

function liquid(g: Glass, cx: number, level: number): string {
  const r = radiusAt(g, level), y = GROUND - level;
  return `M${cx - g.bottom} ${GROUND} L${cx + g.bottom} ${GROUND} L${cx + r} ${y} L${cx - r} ${y} Z`;
}

function drawGlass(g: Glass, cx: number, level: number) {
  const body = s('path', { class: 'drink', d: liquid(g, cx, level) });
  const surface = s('ellipse', { class: 'drink-top', cx, cy: GROUND - level, rx: radiusAt(g, level), ry: radiusAt(g, level) * TILT });
  const set = (lv: number) => {
    body.setAttribute('d', liquid(g, cx, lv));
    surface.setAttribute('cy', String(GROUND - lv));
    surface.setAttribute('rx', String(radiusAt(g, lv)));
    surface.setAttribute('ry', String(radiusAt(g, lv) * TILT));
    const hide = lv < 0.5 ? '0' : '1';
    body.setAttribute('opacity', hide);
    surface.setAttribute('opacity', hide);
  };
  set(level);
  const group = s('g', {},
    s('ellipse', { class: 'glass-back', cx, cy: GROUND, rx: g.bottom, ry: g.bottom * TILT }),
    body, surface,
    s('path', { class: 'glass', d: outline(g, cx) }),
    s('ellipse', { class: 'glass-rim', cx, cy: GROUND - g.height, rx: g.top, ry: g.top * TILT }),
  );
  return { group, set };
}

export function glassView(p: GlassPuzzle): RoundView {
  return {
    ask: 'Pour the drink into the empty glass. Where will it come up to?',
    scoring: '4 points off per percent of the glass',
    mount(ctx) {
      const from = drawGlass(p.from, LEFT, p.fill);
      const to = drawGlass(p.to, RIGHT, 0);
      const T = p.to;
      const lineY = (lv: number) => GROUND - lv;
      const reach = Math.max(T.top, T.bottom) + 22;
      const guessLine = s('line', { class: 'level-guess', x1: RIGHT - reach, x2: RIGHT + reach });
      const handle = s('circle', { class: 'handle', cx: RIGHT + reach, r: 11 });
      const hit = s('rect', { class: 'hit', x: RIGHT - 160, y: GROUND - T.height - 20, width: 320, height: T.height + 40 });
      const after = s('g');

      // Crop to the glasses so they're as large as possible, on phones especially.
      const top = GROUND - Math.max(p.from.height, p.to.height) - 34;
      const x0 = 50, vw = W - 2 * x0, vh = H - top;
      const svg = s('svg', { class: 'stage-svg', viewBox: `${x0} ${top} ${vw} ${vh}`, role: 'img', 'aria-label': `A ${p.from.kind} with a drink in it and an empty ${p.to.kind}` },
        s('rect', { class: 'well', x: x0, y: top, width: vw, height: vh, rx: 14 }),
        s('line', { class: 'ground', x1: x0 + 20, x2: W - x0 - 20, y1: GROUND, y2: GROUND }),
        from.group, to.group,
        s('text', { class: 'pour', x: (LEFT + RIGHT) / 2, y: GROUND - 60, 'text-anchor': 'middle' }, '→'),
        s('text', { class: 'tick-label', x: LEFT, y: GROUND + 26, 'text-anchor': 'middle' }, `THIS ${p.from.kind.toUpperCase()}`),
        s('text', { class: 'tick-label', x: RIGHT, y: GROUND + 26, 'text-anchor': 'middle' }, `INTO THIS ${p.to.kind.toUpperCase()}`),
        guessLine, handle, after, hit,
      );
      ctx.stage.append(svg);

      const steps = Math.round(T.height);
      let guess = Math.round(T.height / 2);
      const out = readout('Your line', '');
      const input = h('input', { type: 'range', min: '0', max: String(steps), step: '1', value: String(guess), 'aria-label': 'Level in the empty glass' }) as HTMLInputElement;
      const set = (v: number) => {
        guess = Math.max(0, Math.min(steps, Math.round(v)));
        input.value = String(guess);
        out.value.textContent = `${Math.round((guess / T.height) * 100)}% full`;
        guessLine.setAttribute('y1', String(lineY(guess)));
        guessLine.setAttribute('y2', String(lineY(guess)));
        handle.setAttribute('cy', String(lineY(guess)));
      };
      set(guess);
      input.addEventListener('input', () => set(Number(input.value)));
      const stopDrag = dragOn(svg, hit, (_x, y) => set(GROUND - y));
      const lock = lockButton(() => submit(), 'Pour it');
      ctx.controls.append(out.el, input, stepper((d) => set(guess + d)), lock);

      async function submit() {
        stopDrag();
        hit.remove();
        handle.remove();
        const score = scoreGlass(p, guess);
        const pct = Math.round((Math.abs(guess - p.answer) / T.height) * 100);
        const way = guess < p.answer ? 'low' : 'high';
        const truePct = Math.round((p.answer / T.height) * 100);
        ctx.finish(guess, score, pct === 0
          ? `It comes up to ${truePct}% of the glass. You had it.`
          : `It comes up to ${truePct}% of the glass. Your line was ${pct}% of the glass too ${way}.`);

        after.append(s('text', { class: 'label-guess', x: RIGHT + reach + 6, y: lineY(guess) + 4 }, 'you'));
        // Pour: the first glass empties as the second fills, volume for volume.
        const total = volumeTo(p.from, p.fill);
        await tween(1600, (t) => {
          from.set(levelFor(p.from, total * (1 - t)));
          to.set(levelFor(p.to, total * t));
        });
        await wait(100);
        const y = lineY(p.answer);
        after.append(
          s('line', { class: 'level-true', x1: RIGHT - reach, x2: RIGHT + reach, y1: y, y2: y }),
          s('text', { class: 'label-true small', x: RIGHT - reach - 6, y: y + 4, 'text-anchor': 'end' }, `${truePct}%`),
        );
      }
    },
  };
}
