/**
 * Full-screen warped stripes. `warp` 1 is fully bent; 0 is resolved (almost flat).
 * The bulge centres on whatever point `center()` returns (in page coordinates),
 * so the stripes bend around the points dot wherever the layout puts it.
 * The drawing is as tall as the page, so it scrolls with the content.
 */
const NS = 'http://www.w3.org/2000/svg';
const GAP = 13;

export interface OpArt {
  /** Ease toward a new warp, or jump straight there with `instant`. */
  setWarp(target: number, instant?: boolean): void;
  /** Briefly over-bend the stripes, e.g. after a wrong guess. */
  wobble(): void;
  redraw(): void;
}

export function createOpArt(
  host: HTMLElement,
  center: () => { x: number; y: number },
  size: () => { width: number; height: number },
): OpArt {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('opart');
  host.prepend(svg);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let paths: SVGPathElement[] = [];
  let width = 0;
  let height = 0;
  let warp = 1;
  let target = 1;
  let kick = 0;
  let frame = 0;

  function build() {
    ({ width, height } = size());
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const count = Math.ceil((height + 160) / GAP);
    while (paths.length < count) {
      const p = document.createElementNS(NS, 'path');
      svg.appendChild(p);
      paths.push(p);
    }
    while (paths.length > count) paths.pop()!.remove();
  }

  function draw() {
    const { x: cx, y: cy } = center();
    const w = warp + kick;
    const sigma = Math.min(150, Math.max(110, width * 0.3));
    const step = width > 900 ? 9 : 6;
    paths.forEach((path, i) => {
      const y0 = i * GAP - 80;
      let d = '';
      for (let x = -10; x <= width + 10; x += step) {
        const dist2 = (x - cx) ** 2 + (y0 - cy) ** 2;
        const bulge = 78 * Math.exp(-dist2 / (2 * sigma * sigma));
        const wave = 4 * Math.sin(x / 38 + y0 / 70) * (0.25 + 0.75 * w);
        const y = y0 + wave + bulge * w * Math.sign(y0 - cy + 0.01);
        d += `${x === -10 ? 'M' : 'L'}${x} ${y.toFixed(1)}`;
      }
      path.setAttribute('d', d);
    });
  }

  function animate() {
    cancelAnimationFrame(frame);
    if (reduceMotion.matches) {
      warp = target;
      kick = 0;
      draw();
      return;
    }
    const tick = () => {
      warp += (target - warp) * 0.08;
      kick *= 0.9;
      draw();
      if (Math.abs(target - warp) > 0.002 || kick > 0.002) frame = requestAnimationFrame(tick);
      else {
        warp = target;
        kick = 0;
        draw();
      }
    };
    frame = requestAnimationFrame(tick);
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      build();
      draw();
    }, 80);
  });

  build();
  draw();

  return {
    setWarp(next, instant = false) {
      target = next;
      if (instant) {
        cancelAnimationFrame(frame);
        warp = next;
        kick = 0;
        draw();
        return;
      }
      animate();
    },
    wobble() {
      kick = 0.45;
      animate();
    },
    redraw() {
      const next = size();
      if (next.width !== width || next.height !== height) build();
      draw();
    },
  };
}
