import type { Car } from './game.ts';

/** Smaller copies written by scripts/car-photo-sizes.py, next to each photo. */
export const PHOTO_WIDTHS = [320, 640];

export const photoVariant = (image: string, width: number): string => image.replace(/\.webp$/, `-${width}w.webp`);

/**
 * Every size of a car photo. Crop maths always uses the natural size from
 * cars.json, so whichever file the browser picks, the crop lands the same.
 */
export function photoSrcset(car: Pick<Car, 'image' | 'width'>): string {
  return [...PHOTO_WIDTHS.filter(w => w < car.width).map(w => `${photoVariant(car.image, w)} ${w}w`), `${car.image} ${car.width}w`].join(', ');
}

type Box = { width: number; height: number };
/**
 * The reveal (F22): the frame grows from the crop's box on screen to the
 * photo's own shape while the picture zooms out from the crop to the whole
 * car. `from` must be measured before the page switches to its revealed
 * layout, or the frame starts at its final shape. The image keeps its final
 * pixel size and only scales uniformly (transform-origin 0 0), so it never
 * stretches. Null when there is nothing to animate.
 */
export function revealKeyframes(from: Box, to: Box, crop: number[]) {
  const [x, y, w] = crop;
  if (!to.width || !from.width || !w) return null;
  const k = from.width / (w * to.width);
  const size = { width: `${to.width}px`, height: `${to.height}px` };
  return {
    frame: [{ width: `${from.width}px`, height: `${from.height}px` }, size],
    image: [{ ...size, transform: `translate(${-x * to.width * k}px, ${-y * to.height * k}px) scale(${k})` }, { ...size, transform: 'none' }],
  };
}
