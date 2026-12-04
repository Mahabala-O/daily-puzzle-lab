import profiles from './clues.json';
import type { Car } from './game.ts';

export type Category = 'lighting' | 'bodywork' | 'gear controls' | 'dashboard' | 'upholstery' | 'wheels' | 'trim';
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface Clue { category: Category; difficulty: Difficulty; segment: 'everyday' | 'performance' | 'special'; era: 'classic' | 'modern'; hintCrop?: number[] }
export const CATEGORIES: Category[] = ['lighting', 'bodywork', 'gear controls', 'dashboard', 'upholstery', 'wheels', 'trim'];
/** Editorial ratings describe recognition of the crop, not the rarity of the car. */
export const clueFor = (car: Car): Clue => (profiles as Record<string, Clue>)[car.id];

export function cropRect(car: Car, wider: boolean): number[] {
  if (!wider) return car.crop;
  const authored = clueFor(car)?.hintCrop;
  if (authored) return authored;
  const [x, y, w, h] = car.crop;
  const scale = Math.min(1.8, 1 / w, 1 / h);
  const nw = w * scale, nh = h * scale;
  return [Math.max(0, Math.min(1 - nw, x + w / 2 - nw / 2)), Math.max(0, Math.min(1 - nh, y + h / 2 - nh / 2)), nw, nh];
}
