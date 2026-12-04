import { h } from '../../dom.ts';
import { sampleCurve, scoreString, STRING_MAX, dist, type Pt, type StringPuzzle } from '../puzzles.ts';
import { dragOn, ruler, s, tween, wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { lockButton, readout, stepper } from './controls.ts';

const W = 640, H = 372;
const X0 = 20;
const BAR_Y = 256, TRUE_Y = 306, RULER_Y = 344;
const MIN = 20;

const pathOf = (pts: Pt[]) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L');

export function stringView(p: StringPuzzle): RoundView {
  return {
    ask: 'Pull the bar out to the length of the string, if you straightened it.',
    scoring: '3 points off per percent',
    mount(ctx) {
      const line = sampleCurve(p.points, 60);
      const ends = [line[0], line[line.length - 1]];

      const curve = s('path', { class: 'string', d: pathOf(line) });
      const pins = ends.map(([x, y]) => s('circle', { class: 'pin', cx: x, cy: y, r: 6 }));
      const bar = s('rect', { class: 'bar-guess', x: X0, y: BAR_Y, height: 14, rx: 2 });
      const handle = s('circle', { class: 'handle', cy: BAR_Y + 7, r: 11 });
      const hit = s('rect', { class: 'hit', x: 0, y: BAR_Y - 26, width: W, height: 66 });
      const after = s('g');
      const svg = s('svg', { class: 'stage-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'A curved string above a bar you can stretch' },
        s('rect', { class: 'well', x: 0, y: 0, width: W, height: 232, rx: 14 }),
        curve,
        ...pins,
        s('text', { class: 'tick-label left', x: X0, y: BAR_Y - 8 }, 'YOUR BAR'),
        bar, handle, after,
        ruler(X0, RULER_Y, STRING_MAX),
        hit,
      );
      ctx.stage.append(svg);

      let guess = 240;
      const out = readout('Your bar', String(guess));
      const input = h('input', { type: 'range', min: String(MIN), max: String(STRING_MAX), step: '1', value: String(guess), 'aria-label': 'Bar length' }) as HTMLInputElement;
      const set = (v: number) => {
        guess = Math.max(MIN, Math.min(STRING_MAX, Math.round(v)));
        input.value = String(guess);
        out.value.textContent = String(guess);
        bar.setAttribute('width', String(guess));
        handle.setAttribute('cx', String(X0 + guess));
      };
      set(guess);
      input.addEventListener('input', () => set(Number(input.value)));
      const stopDrag = dragOn(svg, hit, (x) => set(x - X0));
      const lock = lockButton(() => submit());
      ctx.controls.append(out.el, input, stepper((d) => set(guess + d)), lock);

      async function submit() {
        stopDrag();
        hit.remove();
        handle.remove();
        const score = scoreString(p, guess);
        const pct = Math.round((Math.abs(guess - p.length) / p.length) * 100);
        const way = guess < p.length ? 'short' : 'long';
        ctx.finish(guess, score, pct === 0
          ? `Your bar: ${guess}. The string: ${p.length}. Spot on.`
          : `Your bar: ${guess}. The string: ${p.length}. That's ${pct}% too ${way}.`);

        // Straighten the string along the line below your bar.
        const cum = [0];
        for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist(line[i - 1], line[i]));
        const k = p.length / cum[cum.length - 1];
        const flat: Pt[] = cum.map((c) => [X0 + c * k, TRUE_Y]);
        after.append(s('text', { class: 'tick-label left', x: X0, y: TRUE_Y - 12 }, 'THE STRING, STRAIGHTENED'));
        // Leave a faint copy of the curve where it was.
        curve.before(s('path', { class: 'string-ghost', d: pathOf(line) }));
        await tween(1300, (t) => {
          const moved = line.map(([x, y], i): Pt => [x + (flat[i][0] - x) * t, y + (flat[i][1] - y) * t]);
          curve.setAttribute('d', pathOf(moved));
          for (const [j, pin] of pins.entries()) {
            const [x, y] = j === 0 ? moved[0] : moved[moved.length - 1];
            pin.setAttribute('cx', String(x));
            pin.setAttribute('cy', String(y));
          }
        });
        await wait(150);

        // Bracket the gap between the two ends.
        const gx = X0 + guess, tx = X0 + p.length;
        const midY = (BAR_Y + 14 + TRUE_Y) / 2;
        after.append(
          s('path', { class: 'gap', d: `M${gx} ${BAR_Y + 14} V${midY} H${tx} V${TRUE_Y - 3}` }),
          s('text', { class: 'gap-label', x: Math.max(gx, tx) + 10, y: midY + 4 }, `${guess < p.length ? '−' : '+'}${pct}%`),
        );
      }
    },
  };
}
