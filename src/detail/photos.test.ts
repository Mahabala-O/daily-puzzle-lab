import { describe, expect, it } from 'vitest';
import { photoSrcset, revealKeyframes } from './photos.ts';

describe('revealKeyframes', () => {
  // A 1000 × 600 photo with a square crop (240 × 240 natural pixels), shown at
  // 270 × 270 while playing and at 500 × 300 once revealed.
  const crop = [0.2, 0.3, 0.24, 0.4];
  const cropBox = { width: 270, height: 270 };
  const photoBox = { width: 500, height: 300 };

  it('starts the frame at the crop’s own square box, not the revealed shape', () => {
    const keys = revealKeyframes(cropBox, photoBox, crop)!;
    expect(keys.frame[0]).toEqual({ width: '270px', height: '270px' });
    expect(keys.frame[1]).toEqual({ width: '500px', height: '300px' });
  });

  it('zooms the image so the crop fills the starting frame exactly', () => {
    const keys = revealKeyframes(cropBox, photoBox, crop)!;
    const [, tx, ty, k] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(keys.image[0].transform)!.map(Number);
    // The crop's top-left corner lands on the frame's corner...
    expect(0.2 * 500 * k + tx).toBeCloseTo(0);
    expect(0.3 * 300 * k + ty).toBeCloseTo(0);
    // ...and the crop spans the whole starting frame both ways, with no stretch.
    expect(0.24 * 500 * k).toBeCloseTo(270);
    expect(0.4 * 300 * k).toBeCloseTo(270);
    expect(keys.image[1].transform).toBe('none');
  });

  it('skips the animation when a box has no size', () => {
    expect(revealKeyframes({ width: 0, height: 0 }, photoBox, crop)).toBeNull();
    expect(revealKeyframes(cropBox, { width: 0, height: 0 }, crop)).toBeNull();
  });
});

describe('photoSrcset', () => {
  it('lists the smaller copies below the natural width, then the original', () => {
    expect(photoSrcset({ image: '/cars/1.webp', width: 1200 })).toBe('/cars/1-320w.webp 320w, /cars/1-640w.webp 640w, /cars/1.webp 1200w');
    expect(photoSrcset({ image: '/cars/2.webp', width: 555 })).toBe('/cars/2-320w.webp 320w, /cars/2.webp 555w');
  });
});
