import { h } from '../../dom.ts';
import { scoreAngle, type AnglePuzzle } from '../puzzles.ts';
import { s, tween, wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { lockButton, readout, stepper } from './controls.ts';

const W = 640, H = 380, C: [number, number] = [320, 205], LEN = 165;

const rad = (deg: number) => (deg * Math.PI) / 180;
/** A point at `deg` (counter-clockwise from east) and distance `r` from the vertex. */
const at = (deg: number, r: number): [number, number] => [C[0] + r * Math.cos(rad(deg)), C[1] - r * Math.sin(rad(deg))];

function wedge(from: number, sweep: number, r: number): string {
  const [x0, y0] = at(from, r), [x1, y1] = at(from + sweep, r);
  return `M${C[0]} ${C[1]} L${x0} ${y0} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${x1} ${y1} Z`;
}

function arc(from: number, sweep: number, r: number): string {
  const [x0, y0] = at(from, r), [x1, y1] = at(from + sweep, r);
  return `M${x0} ${y0} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${x1} ${y1}`;
}

export function angleView(p: AnglePuzzle): RoundView {
  return {
    ask: 'How many degrees is the marked angle?',
    scoring: '4 points off per degree',
    mount(ctx) {
      const a0 = p.rotation, a1 = p.rotation + p.angle;
      const ray = (deg: number, cls: string) => {
        const [x, y] = at(deg, LEN);
        return s('line', { class: cls, x1: C[0], y1: C[1], x2: x, y2: y });
      };

      const reveal = s('g');
      const svg = s('svg', { class: 'stage-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Two lines meeting at a point, with the angle between them marked' },
        s('rect', { class: 'well', x: 0, y: 0, width: W, height: H, rx: 14 }),
        s('path', { class: 'mark', d: arc(a0, p.angle, 34) }),
        reveal,
        ray(a0, 'line-ink'),
        ray(a1, 'line-ink'),
        s('circle', { class: 'vertex', cx: C[0], cy: C[1], r: 6 }),
      );
      ctx.stage.append(svg);

      // The slider starts unset so its resting place can't anchor the guess (F30).
      // Nothing about scoring changes: the locked-in number is scored as before.
      let guess: number | null = null;
      const out = readout('Your guess', '—');
      const input = h('input', { type: 'range', class: 'unset', min: '1', max: '179', step: '1', value: '90', 'aria-label': 'Angle in degrees', 'aria-valuetext': 'Not set yet' }) as HTMLInputElement;
      const set = (v: number) => {
        guess = Math.max(1, Math.min(179, Math.round(v)));
        input.value = String(guess);
        input.classList.remove('unset');
        input.removeAttribute('aria-valuetext');
        out.value.textContent = `${guess}°`;
        lock.disabled = false;
      };
      input.addEventListener('input', () => set(Number(input.value)));
      const lock = lockButton(() => submit());
      lock.disabled = true;
      // Fine steps start from the middle of the scale until there is a guess.
      ctx.controls.append(out.el, input, stepper((d) => set((guess ?? 90) + d), '°'), lock);

      async function submit() {
        if (guess === null) return;
        const pick = guess;
        const score = scoreAngle(p, pick);
        const off = Math.abs(pick - p.angle);
        ctx.finish(pick, score, off === 0 ? `Exactly ${p.angle}°.` : `You said ${pick}°. It was ${p.angle}°, ${off}° off.`);

        // Your line first, then the real angle sweeps open.
        const [gx, gy] = at(a0 + pick, LEN + 18);
        const yours = s('line', { class: 'line-guess', x1: C[0], y1: C[1], x2: C[0], y2: C[1] });
        const yourLabel = s('text', { class: 'label-guess', x: gx, y: gy, 'text-anchor': 'middle', 'dominant-baseline': 'middle', opacity: 0 }, `you ${pick}°`);
        reveal.append(yours, yourLabel);
        await tween(500, (t) => {
          const [x, y] = at(a0 + pick, LEN * t);
          yours.setAttribute('x2', String(x));
          yours.setAttribute('y2', String(y));
        });
        yourLabel.setAttribute('opacity', '1');
        await wait(250);

        const fill = s('path', { class: 'wedge' });
        const mid = at(a0 + p.angle / 2, 78);
        const label = s('text', { class: 'label-true', x: mid[0], y: mid[1], 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, '0°');
        reveal.prepend(fill);
        reveal.append(label);
        await tween(900, (t) => {
          fill.setAttribute('d', wedge(a0, Math.max(0.01, p.angle * t), 120));
          label.textContent = `${Math.round(p.angle * t)}°`;
        });
      }
    },
  };
}
