import { h } from '../../dom.ts';
import {
  bestRoute, canVisit, inVan, isPickup, PARCELS, partnerOf, routeLength, ROUTE_H, ROUTE_W, scoreRoute, STOP_COUNT,
  VAN_CAPACITY, type Pt, type RoutePuzzle,
} from '../puzzles.ts';
import { fmt, s, tween, wait } from '../ui.ts';
import type { RoundView } from '../view.ts';
import { readout } from './controls.ts';

const LETTERS = 'ABCDE';
const letter = (i: number) => LETTERS[i % PARCELS];

const house = (x: number, y: number) => `M${x - 13} ${y + 12} V${y - 2} L${x} ${y - 15} L${x + 13} ${y - 2} V${y + 12} Z`;

export function routeView(p: RoutePuzzle): RoundView {
  return {
    ask: 'Collect each parcel and drop it at the house with the same letter, then return to the depot. Your van holds two parcels at a time. You can take back your last stop until the final drop sends the van home.',
    scoring: '3 points off per percent longer than the best',
    mount(ctx) {
      // On narrow screens, draw the map in portrait: swapping x and y keeps
      // every distance the same, and the map gets much bigger.
      const flip = matchMedia('(max-width: 600px)').matches;
      const at = ([x, y]: Pt): Pt => (flip ? [y, x] : [x, y]);
      const [VW, VH] = flip ? [ROUTE_H, ROUTE_W] : [ROUTE_W, ROUTE_H];
      // Pick up where today's route left off, if it's valid. Stops can be taken
      // back one at a time until the last drop-off closes the route (F29).
      const order: number[] = [];
      for (const i of ctx.routeSoFar) {
        if (!canVisit(order, i).ok) break;
        order.push(i);
      }
      let done = false;
      const pathFor = (o: number[], close: boolean) => {
        const pts: Pt[] = [p.depot, ...o.map((i) => p.stops[i])];
        if (close) pts.push(p.depot);
        return 'M' + pts.map((q) => at(q).join(' ')).join(' L');
      };

      const yours = s('path', { class: 'route-guess' });
      const preview = s('line', { class: 'route-preview' });
      const best = s('path', { class: 'route-best' });
      const pairs = s('g', { class: 'pairs', 'aria-hidden': 'true' },
        ...Array.from({ length: PARCELS }, (_, i) => {
          const [a, b] = [at(p.stops[i]), at(p.stops[i + PARCELS])];
          return s('line', { class: 'pair-line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
        }));

      const stopEls = p.stops.map((q, i) => {
        const [x, y] = at(q);
        const pick = isPickup(i);
        const g = s('g', { class: `stop ${pick ? 'pickup' : 'dropoff'}`, tabindex: 0, role: 'button',
          'aria-label': pick ? `Pick up parcel ${letter(i)}` : `Drop off parcel ${letter(i)}` },
          s('circle', { class: 'stop-hit', cx: x, cy: y, r: 26 }),
          pick ? s('circle', { class: 'stop-dot', cx: x, cy: y, r: 14 }) : s('path', { class: 'stop-dot', d: house(x, y) }),
          s('text', { class: 'stop-num', x, y: y + (pick ? 4.5 : 7), 'text-anchor': 'middle' }, letter(i)),
        );
        const choose = () => {
          if (done) return;
          const check = canVisit(order, i);
          if (!check.ok) {
            if (check.reason !== 'visited') refuse(g, check.reason === 'van-full'
              ? `The van is full. Drop a parcel off before picking up ${letter(i)}.`
              : `Pick up parcel ${letter(i)} before you can deliver it.`);
            return;
          }
          order.push(i);
          ctx.saveRouteSoFar(order);
          hidePreview();
          update();
          if (order.length === STOP_COUNT) void submit();
        };
        const show = () => showPreview(i);
        g.addEventListener('pointerenter', show);
        g.addEventListener('focus', show);
        g.addEventListener('pointerleave', hidePreview);
        g.addEventListener('blur', hidePreview);
        g.addEventListener('click', choose);
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose();
          }
        });
        return g;
      });

      const [dx, dy] = at(p.depot);
      const svg = s('svg', { class: 'stage-svg', viewBox: `0 0 ${VW} ${VH}`, role: 'group', 'aria-label': 'A map with a depot, five pickups and five houses' },
        s('rect', { class: 'well', x: 0, y: 0, width: VW, height: VH, rx: 14 }),
        pairs, yours, preview, best,
        s('rect', { class: 'depot', x: dx - 14, y: dy - 14, width: 28, height: 28, rx: 4 }),
        s('text', { class: 'depot-label', x: dx, y: dy + 30, 'text-anchor': 'middle' }, 'DEPOT'),
        ...stopEls,
      );
      ctx.stage.append(svg, h('div', { class: 'route-legend', 'aria-hidden': 'true' },
        h('span', {}, h('i', { class: 'lg-pick' }), 'pick up'),
        h('span', {}, h('i', { class: 'lg-drop' }), 'drop off'),
        h('span', {}, h('i', { class: 'lg-depot' }), 'start and finish')));

      const len = readout('Route length', '0');
      const van = h('div', { class: 'van', 'aria-live': 'polite' });
      const message = h('p', { class: 'route-msg', role: 'status' });
      const undo = h('button', { type: 'button', class: 'secondary route-undo' }, 'Undo last stop') as HTMLButtonElement;
      undo.addEventListener('click', () => {
        if (done || !order.length) return;
        const last = order.pop()!;
        ctx.saveRouteSoFar(order);
        hidePreview();
        update();
        message.textContent = `Took back ${isPickup(last) ? 'the pickup' : 'the drop-off'} at ${letter(last)}.`;
      });
      ctx.controls.append(len.el,
        h('div', { class: 'readout small' }, h('span', { class: 'readout-label' }, 'In the van'), van),
        message,
        undo,
        h('p', { class: 'route-final' }, h('b', {}, 'How it works.'), ' Tap a stop to drive there. Changed your mind? Undo the last stop. The final drop-off sends the van back to the depot and locks the route in.'));

      /** A dashed line from where the van is to the stop you're considering. */
      function showPreview(i: number) {
        if (done || !canVisit(order, i).ok) return hidePreview();
        const from = at(order.length ? p.stops[order[order.length - 1]] : p.depot), to = at(p.stops[i]);
        preview.setAttribute('x1', String(from[0]));
        preview.setAttribute('y1', String(from[1]));
        preview.setAttribute('x2', String(to[0]));
        preview.setAttribute('y2', String(to[1]));
        preview.classList.add('on');
      }
      function hidePreview() {
        preview.classList.remove('on');
      }

      function refuse(g: SVGGElement, text: string) {
        message.textContent = text;
        g.classList.remove('nope');
        void g.getBoundingClientRect();
        g.classList.add('nope');
      }

      function update() {
        const full = order.length === STOP_COUNT;
        yours.setAttribute('d', order.length ? pathFor(order, full) : '');
        len.value.textContent = fmt(routeLength(p, order));
        const load = inVan(order);
        van.replaceChildren(...Array.from({ length: VAN_CAPACITY }, (_, k) =>
          h('span', { class: `slot${load[k] !== undefined ? ' full' : ''}` }, load[k] !== undefined ? letter(load[k]) : '')));
        van.setAttribute('aria-label', load.length ? `Carrying ${load.map(letter).join(' and ')}` : 'Empty');
        const delivered = order.filter((i) => !isPickup(i)).length;
        message.textContent = full ? 'All delivered. Back to the depot.' : `${delivered} of ${PARCELS} delivered.`;
        undo.disabled = done || !order.length;
        undo.hidden = done;
        stopEls.forEach((g, i) => g.classList.toggle('blocked', !done && !order.includes(i) && !canVisit(order, i).ok));
        stopEls.forEach((g, i) => {
          g.classList.toggle('visited', order.includes(i));
          g.classList.toggle('waiting', isPickup(i) === false && order.includes(partnerOf(i)) && !order.includes(i));
        });
      }
      update();
      // A finished route that wasn't scored (a reload at the last moment) is scored now.
      if (order.length === STOP_COUNT) void submit();

      async function submit() {
        if (done) return;
        done = true;
        update();
        const b = bestRoute(p);
        const mine = routeLength(p, order);
        const score = scoreRoute(p, order);
        const pct = Math.round((mine / b.length - 1) * 100);
        ctx.finish([...order], score, mine <= b.length + 0.5
          ? `Your route: ${fmt(mine)}. That’s the shortest one there is.`
          : `Your route: ${fmt(mine)}. The shortest: ${fmt(b.length)}. Yours is ${pct === 0 ? 'under 1' : pct}% longer.`);

        await wait(200);
        yours.classList.add('faded');
        best.setAttribute('d', pathFor(b.order, true));
        const total = best.getTotalLength();
        best.style.strokeDasharray = `${total}`;
        await tween(1800, (t) => {
          best.style.strokeDashoffset = String(total * (1 - t));
        });
        best.style.strokeDasharray = '';
        best.style.strokeDashoffset = '';
        best.classList.add('settled');
      }
    },
  };
}
