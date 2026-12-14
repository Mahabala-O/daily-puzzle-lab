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
