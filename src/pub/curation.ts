/**
 * Hand-kept editorial layer between the sourced data (data/car-specs/cars.json)
 * and what Pub Argument shows players. Used only by trim.ts at build time,
 * never shipped to the browser.
 *
 * The full data set's notes are audit notes for curators (which table agrees,
 * wikitext, citation state). Players see none of them: only the short
 * player-facing notes below, which cover test figures, limiters, estimates,
 * combined outputs and gross ratings.
 */

/** Player-facing footnotes, keyed `${id}:${stat}`. Plain words, under 90 characters. */
export const PLAYER_NOTES: Readonly<Record<string, string>> = {
  // Power and torque: how the figure was rated.
  'peugeot-205-gti-19:power': 'Later catalysed cars: 122 PS.',
  'toyota-supra-a80-turbo:power': 'US rating. Japanese-market cars: 280 PS.',
  'bmw-m5-e60:power': 'Full output needs P500 mode; the default mode gives 294 kW.',
  'porsche-918:power': 'Combined petrol and electric output.',
  'porsche-918:torque': 'Combined petrol and electric torque.',
  'chevy-corvette-c8:power': '495 hp with the optional performance exhaust.',
  'mini-cooper-s-r53:power': 'Initial rating; later raised to 125 kW.',
  'mini-cooper-s-r53:torque': 'Initial rating; later raised to 220 Nm.',
  'aston-db5:power': 'Gross rating; about 210 bhp net.',
  'tvr-griffith-500:torque': '320 lb-ft with a catalyst.',
  'toyota-prius-xw20:power': 'Combined hybrid system output.',
  'nissan-skyline-gtr-r34:power': 'Advertised figure. Real output was higher.',
  'porsche-taycan-turbo-s:power': 'With overboost and launch control; 460 kW otherwise.',
  'volvo-850-t5r:power': 'With overboost; 225 PS without.',
  'mazda-rx7-fd:power': 'Launch rating; later Japanese-market cars made 280 PS.',
  'mitsubishi-evo-ix:power': 'Japanese-market cars were advertised at 280 PS.',
  'buick-gnx:power': 'Factory rating. Real output was nearer 300 bhp.',
  'buick-gnx:torque': 'Factory rating. Real torque was nearer 420 lb-ft.',
  'mclaren-p1:power': 'Combined petrol and electric output.',
  'mclaren-p1:torque': 'Combined petrol and electric torque.',
  'ferrari-laferrari:power': 'Combined V12 and hybrid output.',
  'ferrari-laferrari:torque': 'Combined V12 and hybrid torque.',
  'ford-mustang-boss-302:power': 'SAE gross rating.',
  'dodge-charger-426-hemi:power': 'SAE gross rating.',
  'dodge-charger-426-hemi:torque': 'SAE gross rating.',
  'pontiac-gto-1964:power': 'Standard engine; the Tri-Power option made 348 bhp.',
  'ac-cobra-427:power': 'Street car; semi-competition cars made 485 bhp.',
  'koenigsegg-agera-rs:power': 'An optional 1 MW package gave 1,360 PS.',
  'abarth-500:torque': 'Normal mode; 206 Nm in Sport mode.',

  // Acceleration: magazine tests and claims.
  'toyota-supra-a80-turbo:accel': 'Car and Driver test, with a one-foot rollout.',
  'jaguar-etype-s1-38:accel': 'The Motor’s 1961 road test.',
  'aston-db5:accel': 'Autocar road test, 1964.',
  'lambo-countach-lp400:accel': 'Magazine test; Lamborghini quoted no figure.',
  'tesla-model-s-plaid:accel': 'Motor Trend instrumented test.',
  'nissan-gtr-r35-2009:accel': 'Motor Trend test.',
  'porsche-930-33:accel': 'Auto, Motor und Sport test.',
  'lambo-diablo:accel': 'Auto Motor und Sport test.',
  'dodge-challenger-hellcat:accel': 'Car and Driver test.',
  'honda-civic-type-r-ek9:accel': 'Magazine figure, not a Honda claim.',
  'lambo-murcielago-lp640:accel': 'Road & Track test.',
  'lotus-esprit-v8:accel': 'Car and Driver test, 1998.',
  'gmc-syclone:accel': 'Car and Driver test.',
  'ferrari-f50:accel': 'Car and Driver road test.',
  'ford-mustang-gt-s550:accel': 'Motor Trend test.',
  'ferrari-enzo:accel': 'Motor Trend test, with rollout; 3.3 s without.',
  'chevy-corvette-c2-fuelie:accel': 'Motor Trend road test.',
  'honda-integra-type-r-dc2:accel': 'Motor Trend test.',
  'chevy-corvette-c5-z06:accel': 'Magazine test.',
  'porsche-959:accel': 'Magazine test.',
  'porsche-carrera-gt:accel': 'Car and Driver test, 2004.',
  'ferrari-f40:accel': 'Sport Auto test, 1988.',
  'delorean-dmc12:accel': 'Claimed. Road & Track measured 10.5 s.',
  'rimac-nevera:accel': 'Rimac’s own record run.',
  'mazda-mx5-na-16:accel': 'Mazda’s figure; Car and Driver measured 9.2 s.',
  'dodge-viper-rt10:accel': 'Dodge’s claim; Car and Driver measured 4.4 s.',

  // Top speed: limiters, measured runs, estimates.
  'bmw-m5-e60:topSpeed': 'Electronically limited.',
  'audi-rs2:topSpeed': 'Electronically limited.',
  'bmw-m2-comp-f87:topSpeed': 'Electronically limited.',
  'audi-rs6-c7:topSpeed': 'Electronically limited.',
  'toyota-gr-yaris:topSpeed': 'Electronically limited.',
  'bmw-m3-e46:topSpeed': 'Electronically limited.',
  'bmw-m5-e39:topSpeed': 'Electronically limited.',
  'bmw-m3-g80-comp:topSpeed': 'Electronically limited.',
  'bugatti-chiron:topSpeed': 'Electronically limited.',
  'bugatti-veyron:topSpeed': 'Recorded in top-speed mode; otherwise limited to 343 km/h.',
  'ferrari-testarossa:topSpeed': 'An estimate.',
  'lambo-countach-lp400:topSpeed': 'Measured by Auto, Motor und Sport; 315 km/h was claimed.',
  'porsche-930-33:topSpeed': 'Measured by Auto, Motor und Sport.',
  'dodge-viper-rt10:topSpeed': 'Car and Driver test.',
  'jaguar-etype-s1-38:topSpeed': 'The Motor’s 1961 test car did 149.1 mph.',
  'ferrari-enzo:topSpeed': 'Measured, not a factory rating.',
  'ferrari-f40:topSpeed': 'Measured.',
  'ford-taurus-sho-1989:topSpeed': 'Car and Driver test.',
  'koenigsegg-agera-rs:topSpeed': 'Two-way average on a record run, not a rated top speed.',
  'rimac-nevera:topSpeed': 'Achieved on a top-speed run, not a rated figure.',
  'lambo-miura-sv:topSpeed': 'Factory claim.',

  // Weight.
  'koenigsegg-agera-rs:curbWeight': 'With all fluids and half a tank of fuel.',
  'mclaren-570s:curbWeight': 'With fluids.',

  // Production.
  'bmw-m5-e60:produced': 'Saloons only.',
  'mclaren-f1:produced': 'Road cars only; 106 including prototypes and racers.',
  'fiat-nuova-500:produced': 'The original Nuova 500 of 1957–60 only.',
  'pontiac-gto-1964:produced': 'Standard-engine cars only; 32,450 GTOs in all.',
  'aston-vanquish-v12:produced': 'Non-S cars only.',
  'bmw-m3-e92:produced': 'Coupés only.',
  'delorean-dmc12:produced': 'An estimate.',
  'koenigsegg-agera-rs:produced': 'Planned as 25; two more were built.',
  'bmw-m3-e46:produced': 'Coupés and convertibles, CSL included.',
};

/**
 * Weights that can't be asked against a factory kerb (or dry) figure:
 * `unknown` where the source doesn't say kerb or dry, `measured` where it is
 * a magazine test weight (full fuel, options) rather than a factory figure.
 * The engine only pairs weights on the curb or dry basis.
 */
export const WEIGHT_BASIS: Readonly<Record<string, 'unknown' | 'measured'>> = {
  'ferrari-testarossa': 'unknown',
  'lancia-stratos': 'unknown',
  'aston-db5': 'unknown',
  'porsche-911-rs-27': 'unknown',
  'lotus-elise-s1': 'unknown',
  'ac-cobra-427': 'unknown',
  'ford-taurus-sho-1989': 'unknown',
  'bmw-m5-e39': 'unknown',
  'ferrari-enzo': 'measured',
  'ferrari-laferrari': 'measured',
  'lambo-aventador-lp700': 'measured',
  'chevy-corvette-c8': 'measured',
  'maserati-mc20': 'measured',
  'bmw-m3-e46': 'measured',
  'ferrari-458': 'measured',
  'mclaren-720s': 'measured',
};

/** Generations whose source label doesn't read well on a card (null hides it). */
export const GENERATION_NAMES: Readonly<Record<string, string | null>> = {
  'toyota-gr-supra-30': 'A90',
  'rimac-nevera': null,
  'lotus-esprit-v8': null,
};

/** Markets whose source wording is too long or too vague for a card. */
const MARKET_NAMES: Readonly<Record<string, string>> = {
  US: 'United States',
  UK: 'United Kingdom',
  'US & EU': 'United States and Europe',
  'Europe/Japan': 'Europe and Japan',
  'Japan/Europe': 'Japan and Europe',
  'All markets except North America': 'Outside North America',
};

const stripParens = (s: string) => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();

/**
 * The production years as a plain range for a card: "1976–1983",
 * "2019–present", "1987", "1960s". Months, notes in brackets and anything
 * after a semicolon are dropped.
 */
export function displayYears(years: string): string {
  const s = stripParens(years.split(';')[0]).replace(/model years?/i, '').trim();
  if (/^\d{4}s$/.test(s)) return s;
  const all = s.match(/\d{4}/g) ?? [];
  if (!all.length) return s;
  const first = all[0]!;
  let last: string | null = all.length > 1 ? all[all.length - 1]! : null;
  const short = /[–-]\s*(\d{2})$/.exec(s);
  if (!last && short) last = first.slice(0, 2) + short[1];
  const open = /present/i.test(s) || /[–-]\s*$/.test(s);
  if (open) return `${first}–present`;
  return last && last !== first ? `${first}–${last}` : first;
}

/** A generation label for a card: no bracketed asides, a capital first letter. */
export function displayGeneration(generation: string | null): string | null {
  if (!generation) return null;
  const s = stripParens(generation);
  return s ? s[0].toUpperCase() + s.slice(1) : null;
}

/** A market for a card: spelled out, no bracketed asides. */
export function displayMarket(market: string | null): string | null {
  if (!market) return null;
  if (/catalytic converter/i.test(market)) return 'Catalyst markets';
  if (/^export markets/i.test(market)) return 'Export markets';
  const s = stripParens(market);
  return MARKET_NAMES[s] ?? (s || null);
}
