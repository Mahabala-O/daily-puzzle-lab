/**
 * A small circle of warped op-art stripes behind the points dot.
 * `warp` 1 is fully bent; 0 is resolved (almost flat). The rest of the page
 * stays plain, so the effect is a focal point rather than a wallpaper.
 */
const NS = 'http://www.w3.org/2000/svg';

export interface Lens {
  /** Ease toward a new warp, or jump straight there with `instant`. */
  setWarp(target: number, instant?: boolean): void;
  /** Briefly over-bend the stripes, e.g. after a wrong guess. */
  wobble(): void;
}

export function createLens(host: HTMLElement, size: number): Lens {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('lens-art');
  host.prepend(svg);

  const gap = 8;
  const centre = size / 2;
  const sigma = size * 0.26;
  const amplitude = size * 0.3;
  const paths: SVGPathElement[] = [];
  for (let i = 0; i < Math.ceil(size / gap) + 8; i++) {
    const p = document.createElementNS(NS, 'path');
    svg.appendChild(p);
    paths.push(p);
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let warp = 1;
  let target = 1;
  let kick = 0;
  let frame = 0;

  function draw() {
    const w = warp + kick;
    paths.forEach((path, i) => {
      const y0 = i * gap - 4 * gap;
      let d = '';
      for (let x = -4; x <= size + 4; x += 3) {
        const dist2 = (x - centre) ** 2 + (y0 - centre) ** 2;
        const bulge = amplitude * Math.exp(-dist2 / (2 * sigma * sigma));
        const wave = 1.6 * Math.sin(x / 13 + y0 / 19) * (0.2 + 0.8 * w);
        const y = y0 + wave + bulge * w * Math.sign(y0 - centre + 0.01);
        d += `${x === -4 ? 'M' : 'L'}${x} ${y.toFixed(1)}`;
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
      warp += (target - warp) * 0.1;
      kick *= 0.88;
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
      kick = 0.5;
      animate();
    },
  };
}
