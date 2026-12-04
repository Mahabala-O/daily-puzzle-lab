import { h } from '../../dom.ts';
import { bestRoute, routeLength, ROUTE_H, ROUTE_W, scoreRoute, STOP_COUNT, type Pt, type RoutePuzzle } from '../puzzles.ts';
import { fmt, s, tween, wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { lockButton, readout } from './controls.ts';

const NAMES = 'ABCDEF';

export function routeView(p: RoutePuzzle): RoundView {
  return {
    ask: 'Start at the depot, visit every stop, and come back. Tap the stops in order.',
    scoring: '2.5 points off per percent longer than the best',
    mount(ctx) {
      const order: number[] = [];
      const pathFor = (o: number[], close: boolean) => {
        const pts: Pt[] = [p.depot, ...o.map((i) => p.stops[i])];
        if (close) pts.push(p.depot);
        return 'M' + pts.map(([x, y]) => `${x} ${y}`).join(' L');
      };

      const yours = s('path', { class: 'route-guess' });
      const best = s('path', { class: 'route-best' });
      const stopEls = p.stops.map(([x, y], i) => {
        const num = s('text', { class: 'stop-num', x, y: y + 4.5, 'text-anchor': 'middle' }, NAMES[i]);
        const g = s('g', { class: 'stop', tabindex: 0, role: 'button', 'aria-label': `Stop ${NAMES[i]}` },
          s('circle', { class: 'stop-hit', cx: x, cy: y, r: 28 }),
          s('circle', { class: 'stop-dot', cx: x, cy: y, r: 13 }),
          num,
        );
        const choose = () => {
          if (done || order.includes(i)) return;
          order.push(i);
          update();
        };
        g.addEventListener('click', choose);
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose();
          }
        });
        return { g, num };
      });
      const [dx, dy] = p.depot;
      const svg = s('svg', { class: 'stage-svg', viewBox: `0 0 ${ROUTE_W} ${ROUTE_H}`, role: 'group', 'aria-label': 'A map with a depot and six stops' },
        s('rect', { class: 'well', x: 0, y: 0, width: ROUTE_W, height: ROUTE_H, rx: 14 }),
        yours, best,
        s('rect', { class: 'depot', x: dx - 14, y: dy - 14, width: 28, height: 28, rx: 4 }),
        s('text', { class: 'depot-label', x: dx, y: dy + 30, 'text-anchor': 'middle' }, 'DEPOT'),
        ...stopEls.map((e) => e.g),
      );
      ctx.stage.append(svg);

      const len = readout('Route length', '0');
      const count = h('div', { class: 'readout small' }, h('span', { class: 'readout-label' }, 'Stops'), h('span', { class: 'mono' }, `0 / ${STOP_COUNT}`));
      const undo = h('button', { type: 'button', class: 'secondary' }, 'Undo') as HTMLButtonElement;
      const clear = h('button', { type: 'button', class: 'secondary' }, 'Clear') as HTMLButtonElement;
      const lock = lockButton(() => submit(), 'Deliver');
      undo.addEventListener('click', () => {
        order.pop();
        update();
      });
      clear.addEventListener('click', () => {
        order.length = 0;
        update();
      });
      ctx.controls.append(len.el, count, h('div', { class: 'two' }, undo, clear), lock);

      let done = false;
      function update() {
        const full = order.length === STOP_COUNT;
        yours.setAttribute('d', order.length ? pathFor(order, full) : '');
        len.value.textContent = fmt(routeLength(p, order) - (full ? 0 : order.length ? distBack() : 0));
        count.lastChild!.textContent = `${order.length} / ${STOP_COUNT}`;
        stopEls.forEach((e, i) => {
          const at = order.indexOf(i);
          e.g.classList.toggle('visited', at >= 0);
          e.num.textContent = at >= 0 ? String(at + 1) : NAMES[i];
        });
        undo.disabled = clear.disabled = order.length === 0 || done;
        lock.disabled = !full || done;
      }
      /** While the route is open, don't count the trip home yet. */
      function distBack() {
        const last = p.stops[order[order.length - 1]];
        return Math.hypot(last[0] - p.depot[0], last[1] - p.depot[1]);
      }
      update();

      async function submit() {
        done = true;
        update();
        const b = bestRoute(p);
        const mine = routeLength(p, order);
        const score = scoreRoute(p, order);
        const pct = Math.round((mine / b.length - 1) * 100);
        ctx.finish([...order], score, mine <= b.length + 0.5
          ? `Your route: ${fmt(mine)}. That's the shortest one there is.`
          : `Your route: ${fmt(mine)}. The shortest: ${fmt(b.length)}. Yours is ${pct === 0 ? 'under 1' : pct}% longer.`);

        await wait(200);
        yours.classList.add('faded');
        best.setAttribute('d', pathFor(b.order, true));
        const total = best.getTotalLength();
        best.style.strokeDasharray = `${total}`;
        await tween(1400, (t) => {
          best.style.strokeDashoffset = String(total * (1 - t));
        });
        best.style.strokeDasharray = '';
        best.style.strokeDashoffset = '';
        best.classList.add('settled');
      }
    },
  };
}
