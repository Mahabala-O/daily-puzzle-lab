/**
 * The round bank for "How Early?".
 *
 * Each round hides a category behind five clues, from cryptic (a pick is worth
 * 5 points) to plain (worth 1). Players name anything in the category. Every
 * answer on the list has a rarity tier that multiplies its points, so the
 * obvious answer always scores something but the unusual one scores more.
 *
 * Answer ids are derived from labels and are used as keys for the shared
 * answer counts, so renaming a label starts its count from zero.
 */
export type Tier = 'common' | 'uncommon' | 'rare';

export const TIER_MULTIPLIER: Record<Tier, number> = { common: 1, uncommon: 2, rare: 3 };
export const TIERS: Tier[] = ['rare', 'uncommon', 'common'];

export interface Answer {
  id: string;
  label: string;
  tier: Tier;
  aliases?: string[];
  /** Shown when someone finds this answer. */
  note?: string;
}

export interface NearMiss {
  guesses: string[];
  reply: string;
}

export interface RuleResult {
  /** True: obeys the category but isn't on the list, so it costs nothing. */
  fits: boolean;
  reply: string;
}

export interface Round {
  id: string;
  /** The first puzzle number this round can be picked for. Rounds added later
      set it to a future day, so the schedule of past days never changes. */
  since?: number;
  /** Revealed when the round ends. */
  category: string;
  clues: [string, string, string, string, string];
  answers: Answer[];
  near: NearMiss[];
  /** Treat "keys" and "key" as the same guess. Off for spelling-based rounds. */
  plurals?: boolean;
  /** Leading words to ignore, e.g. "break" in "break the ice". */
  prefixes?: string[];
  /** Judges guesses that aren't on the list, for categories with a checkable rule. */
  rule?: (raw: string) => RuleResult | null;
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function ans(label: string, tier: Tier, more: { aliases?: string[]; note?: string } = {}): Answer {
  return { id: slug(label), label, tier, ...more };
}

/** Several plain answers of the same tier. */
function many(tier: Tier, ...labels: string[]): Answer[] {
  return labels.map((l) => ans(l, tier));
}

const C: Tier = 'common';
const U: Tier = 'uncommon';
const R: Tier = 'rare';

const letters = (raw: string) => raw.toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');
const reverse = (s: string) => [...s].reverse().join('');
const digits = (raw: string) => {
  const s = raw.replace(/[\s,]/g, '');
  return /^\d{1,7}$/.test(s) ? Number(s) : null;
};

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function numberWords(n: number): string[] {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [n % 10 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : TENS[n / 10]];
  return [];
}
const num = (n: number, tier: Tier, note?: string) => ans(String(n), tier, { aliases: numberWords(n), note });

function factor(n: number): number[] {
  const out: number[] = [];
  for (let p = 2; p * p <= n; p++) while (n % p === 0) { out.push(p); n /= p; }
  if (n > 1) out.push(n);
  return out;
}
const isPrime = (n: number) => n > 1 && factor(n).length === 1;

function fibonacciUpTo(limit: number): number[] {
  const out = [0, 1];
  while (out[out.length - 1] + out[out.length - 2] <= limit) out.push(out[out.length - 1] + out[out.length - 2]);
  return out;
}

/** Separate runs of a doubled letter: "bookkeeper" has three. */
function doubles(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length - 1; i++) if (s[i] === s[i + 1]) { n++; i++; }
  return n;
}

const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Elements whose symbol does follow their English name, for the Latin-symbols round. */
const PLAIN_SYMBOLS: Record<string, string> = {
  hydrogen: 'H', helium: 'He', lithium: 'Li', beryllium: 'Be', boron: 'B', carbon: 'C', nitrogen: 'N', oxygen: 'O',
  fluorine: 'F', neon: 'Ne', magnesium: 'Mg', aluminium: 'Al', aluminum: 'Al', silicon: 'Si', phosphorus: 'P',
  sulfur: 'S', sulphur: 'S', chlorine: 'Cl', argon: 'Ar', calcium: 'Ca', titanium: 'Ti', chromium: 'Cr',
  manganese: 'Mn', cobalt: 'Co', nickel: 'Ni', zinc: 'Zn', arsenic: 'As', bromine: 'Br', krypton: 'Kr',
  iodine: 'I', xenon: 'Xe', platinum: 'Pt', uranium: 'U', plutonium: 'Pu', radium: 'Ra', radon: 'Rn', neodymium: 'Nd',
  bismuth: 'Bi', barium: 'Ba', cadmium: 'Cd', caesium: 'Cs', cesium: 'Cs', selenium: 'Se',
};

const containsRule = (needle: string, label: string) => (raw: string): RuleResult | null =>
  letters(raw).includes(needle) && letters(raw).length > needle.length
    ? { fits: true, reply: `It has ${label}, but it isn't on our list yet. No penalty.` }
    : null;

export const ROUNDS: Round[] = [
  {
    id: 'keys',
    category: 'Things that have keys',
    plurals: true,
    clues: [
      'Some of them unlock, some of them play, and some of them explain.',
      'You might keep yours on a ring.',
      'Lose them and you could be stuck outside all night.',
      'A pianist presses 88 of them.',
      'Name something that has keys.',
    ],
    answers: [
      ans('Piano', C, { aliases: ['grand piano', 'upright piano'], note: 'Eighty-eight of them, usually.' }),
      ans('Keyboard', C, { aliases: ['computer keyboard'] }),
      ans('Computer', C, { aliases: ['laptop', 'pc'] }),
      ans('Lock', C, { aliases: ['bike lock', 'door lock'] }),
      ans('Door', C, { aliases: ['front door'] }),
      ans('House', C, { aliases: ['home', 'apartment', 'flat'] }),
      ans('Car', C, { aliases: ['automobile', 'truck', 'van'] }),
      ...many(U, 'Padlock', 'Typewriter', 'Calculator', 'Accordion', 'Safe', 'Locker', 'Diary', 'Gate'),
      ans('Organ', U, { aliases: ['pipe organ', 'church organ'] }),
      ans('Synthesizer', U, { aliases: ['synth', 'synthesiser'] }),
      ans('Phone', U, { aliases: ['telephone', 'keypad', 'phone keypad'] }),
      ans('Jail', U, { aliases: ['prison', 'jail cell', 'prison cell'] }),
      ans('Hotel', U, { aliases: ['hotel room'] }),
      ans('Treasure chest', U, { aliases: ['chest'] }),
      ans('Music', U, { aliases: ['song', 'key signature', 'piece of music', 'tune'], note: 'C major, D minor... musicians have keys too.' }),
      ans('Janitor', U, { aliases: ['caretaker', 'custodian'] }),
      ans('Keyring', U, { aliases: ['key ring', 'keychain', 'key chain'] }),
      ans('Mailbox', U, { aliases: ['letterbox', 'postbox'] }),
      ans('Map', R, { aliases: ['map legend', 'legend'], note: 'The key explains the symbols. Lovely.' }),
      ans('Florida', R, { aliases: ['florida keys'], note: 'The Florida Keys. Geography wins.' }),
      ans('Cipher', R, { aliases: ['code', 'encryption', 'cryptography', 'secret code'], note: 'Cryptographic keys. Very spy.' }),
      ans('Database', R, { aliases: ['primary key'], note: 'Primary keys. Someone has written SQL.' }),
      ans('Answer key', R, { aliases: ['answer sheet', 'exam', 'test', 'quiz'], note: 'Teachers keep that one hidden.' }),
      ans('Basketball court', R, { aliases: ['basketball'], note: 'The painted area under the hoop is called the key.' }),
      ...many(R, 'Clarinet', 'Flute', 'Oboe', 'Bassoon', 'Harpsichord'),
      ans('Saxophone', R, { aliases: ['sax'] }),
      ans('Guitar', R, { aliases: ['tuning keys', 'tuning pegs'], note: 'Tuning keys count. Sneaky.' }),
      ans('Music box', R, { aliases: ['wind-up toy', 'windup toy', 'clockwork toy'], note: 'Wound up with a little key.' }),
      ans('Sardine tin', R, { aliases: ['sardine can', 'sardines'], note: 'Old tins came with a tiny key. Deep cut.' }),
      ans('Roller skates', R, { aliases: ['roller skate', 'skates', 'skate key'], note: 'A skate key. Very vintage.' }),
      ans('Saint Peter', R, { aliases: ['st peter', 'peter', 'heaven', 'pearly gates'], note: 'The keys to the kingdom. Heavenly pick.' }),
      ans('City', R, { aliases: ['key to the city'], note: 'The key to the city. A civic honour.' }),
    ],
    near: [
      { guesses: ['xylophone', 'glockenspiel', 'marimba', 'vibraphone'], reply: 'Those are bars, not keys.' },
      { guesses: ['drum', 'drums', 'drum kit'], reply: 'Drums have heads, not keys.' },
      { guesses: ['trumpet', 'trombone', 'tuba'], reply: 'Valves and slides, not keys.' },
      { guesses: ['mouse', 'computer mouse', 'remote', 'remote control', 'tv remote'], reply: 'Buttons, technically. So close.' },
      { guesses: ['harp'], reply: 'Strings and pedals, but no keys.' },
      { guesses: ['key', 'keys'], reply: 'Ha. Name something that HAS them.' },
      { guesses: ['keyhole', 'lockpick'], reply: 'That is how you get in, not what has the keys.' },
    ],
  },
  {
    id: 'palindromes',
    category: 'Words that read the same backwards',
    clues: [
      'Coming or going, they look the same.',
      'The date 22/02/2022 was one.',
      'Turn them around and nothing changes.',
      'They read the same backwards as forwards.',
      'Name a palindrome: a word that reads the same both ways.',
    ],
    answers: [
      ans('Racecar', C, { aliases: ['race car'] }),
      ...many(C, 'Level', 'Kayak', 'Radar', 'Mom', 'Dad', 'Noon', 'Wow', 'Madam', 'Civic'),
      ...many(U, 'Refer', 'Rotor', 'Tenet', 'Stats', 'Solos', 'Peep', 'Toot', 'Deed', 'Did', 'Gag', 'Nun', 'Eye', 'Ewe',
        'Pop', 'Pup', 'Tot', 'Bib', 'Gig', 'Pip', 'Sis', 'Bob', 'Anna', 'Hannah', 'Otto', 'Eve', 'Mum', 'Sees', 'Kook', 'Sagas'),
      ...many(R, 'Rotator', 'Deified', 'Redivider', 'Reviver', 'Repaper', 'Minim', 'Sexes', 'Shahs'),
      ans('Malayalam', R, { note: 'A language of southern India. Lovely find.' }),
      ans('Detartrated', R, { note: 'One of the longest in English.' }),
      ans('Tattarrattat', R, { note: 'James Joyce’s knock on the door, from Ulysses.' }),
      ans('Aibohphobia', R, { note: 'The fear of palindromes. Allegedly.' }),
      ans('Tacocat', R, { aliases: ['taco cat'] }),
      ans('Never odd or even', R, { note: 'A whole phrase. Show-off.' }),
      ans('A man, a plan, a canal: Panama', R, { aliases: ['a man a plan a canal panama'] }),
      ans('Was it a car or a cat I saw', R, { aliases: ['was it a car or a cat i saw?'] }),
      ans('Step on no pets', R),
    ],
    near: [
      { guesses: ['palindrome', 'palindromes'], reply: 'Ha. That word is not one itself.' },
      { guesses: ['stressed', 'desserts'], reply: 'Different trick: backwards it is a different word.' },
      { guesses: ['kayaks', 'racecars', 'levels', 'radars'], reply: 'So close! The S breaks the spell.' },
    ],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 2) return null;
      if (s.length >= 3 && s === reverse(s)) return { fits: true, reply: 'That reads the same both ways, but it isn’t on our list. No penalty.' };
      return { fits: false, reply: `Backwards that's “${reverse(s)}”.` };
    },
  },
  {
    id: 'primes-under-100',
    category: 'Prime numbers below 100',
    clues: [
      'Every whole number above 1 is built from them, in exactly one way.',
      'Eratosthenes caught them with a sieve.',
      'Only one of them is even.',
      'They can only be divided evenly by 1 and themselves.',
      'Name a prime number below 100.',
    ],
    answers: [
      num(2, C, 'The only even one.'), num(3, C), num(5, C), num(7, C), num(11, C, 'A palindrome, too.'), num(13, C),
      num(17, U), num(19, U), num(23, U), num(29, U), num(31, U), num(37, U), num(97, U, 'The biggest one allowed today.'),
      num(41, R), num(43, R), num(47, R), num(53, R), num(59, R), num(61, R), num(67, R), num(71, R),
      num(73, R, 'Sheldon Cooper’s favourite number.'), num(79, R), num(83, R), num(89, R, 'A Fibonacci number, too.'),
    ],
    near: [
      { guesses: ['1', 'one'], reply: 'One is lonely, but not prime.' },
      { guesses: ['0', 'zero'], reply: 'Zero is divisible by everything. Not prime.' },
      { guesses: ['57'], reply: 'Looks prime, doesn’t it? It’s 3 × 19.' },
      { guesses: ['91'], reply: 'Sneaky one: 7 × 13.' },
    ],
    rule(raw) {
      const n = digits(raw);
      if (n === null || n < 2) return null;
      if (isPrime(n)) return { fits: true, reply: 'Prime! But today’s list stops below 100. No penalty.' };
      return { fits: false, reply: `That's ${factor(n).join(' × ')}.` };
    },
  },
  {
    id: 'hidden-cat',
    category: 'Words with CAT hidden inside',
    plurals: true,
    clues: [
      'Curiosity killed one, but it lives on inside plenty of words.',
      'It hides in plain sight in some long words.',
      'Three letters that purr.',
      'C, A, T, in that order, somewhere in the word.',
      'Name a word that contains CAT.',
    ],
    answers: [
      ans('Catalog', C, { aliases: ['catalogue'] }),
      ans('Catnap', C, { aliases: ['cat nap'] }),
      ...many(C, 'Catch', 'Cattle', 'Category', 'Caterpillar', 'Catapult', 'Catfish', 'Catwalk'),
      ans('Catering', U, { aliases: ['cater', 'caterer'] }),
      ...many(U, 'Scatter', 'Location', 'Vacation', 'Education', 'Delicate', 'Indicate', 'Duplicate', 'Communicate',
        'Certificate', 'Catastrophe', 'Cathedral', 'Wildcat', 'Bobcat', 'Tomcat', 'Polecat', 'Copycat', 'Locate', 'Vacate',
        'Allocate', 'Advocate', 'Catchphrase', 'Catamaran', 'Cataract', 'Catacomb', 'Catalyst', 'Dedicate'),
      ans('Pizzicato', R, { note: 'Plucked strings, with a cat inside.' }),
      ans('Decathlon', R, { note: 'Ten events and one cat.' }),
      ans('Multiplication', R, { note: 'Maths with a cat in it.' }),
      ...many(R, 'Eradicate', 'Fabricate', 'Syndicate', 'Intricate', 'Sophisticated', 'Dislocate', 'Muscat', 'Scathing',
        'Catkin', 'Catsup', 'Placate', 'Abdicate', 'Medicate', 'Prevaricate', 'Obfuscate', 'Silicate', 'Pontificate',
        'Bifurcate', 'Truncate', 'Reciprocate', 'Equivocate', 'Lubricate', 'Suffocate'),
    ],
    near: [
      { guesses: ['cat', 'cats'], reply: 'Ha. Bury it inside a longer word.' },
      { guesses: ['kitten', 'kitty', 'feline', 'dog', 'lion', 'tiger'], reply: 'Wrong kind of cat. We want the letters C-A-T.' },
      { guesses: ['act', 'tack', 'tact'], reply: 'Same letters, wrong order.' },
    ],
    rule: containsRule('cat', 'a CAT'),
  },
  {
    id: 'silent-k',
    category: 'Words with a silent K',
    plurals: true,
    clues: [
      'Written down, but never heard.',
      'Old English speakers pronounced it; the rest of us gave up.',
      'It stands in front of an N and says nothing at all.',
      'The eleventh letter, keeping quiet.',
      'Name a word with a silent K.',
    ],
    answers: [
      ans('Knife', C, { aliases: ['knives'] }),
      ans('Knit', C, { aliases: ['knitting'] }),
      ...many(C, 'Knee', 'Know', 'Knock', 'Knight', 'Knot'),
      ...many(U, 'Knob', 'Knuckle', 'Knack', 'Kneel', 'Knew', 'Known', 'Knowledge', 'Knapsack', 'Knead', 'Knelt',
        'Knickers', 'Kneecap', 'Knockout', 'Knotty'),
      ans('Acknowledge', R, { note: 'A silent K in the middle. Nice.' }),
      ans('Knackered', R, { note: 'Very British. Very tired.' }),
      ans('Knick-knack', R, { aliases: ['knickknack'] }),
      ans('Know-how', R, { aliases: ['knowhow'] }),
      ...many(R, 'Knave', 'Knell', 'Knoll', 'Knish', 'Knurl', 'Knout', 'Knickerbocker', 'Knotweed', 'Knucklehead',
        'Unknown', 'Doorknob', 'Penknife'),
    ],
    near: [
      { guesses: ['kite', 'kick', 'kitchen', 'king'], reply: 'That K is loud and proud.' },
      { guesses: ['pneumonia', 'psychology', 'psychic'], reply: 'Silent letter, wrong letter: that’s a silent P.' },
      { guesses: ['write', 'wrist', 'wrong', 'wrap', 'wreck'], reply: 'Silent W! Wrong letter.' },
      { guesses: ['thumb', 'lamb', 'comb', 'climb', 'doubt'], reply: 'Silent B. So close.' },
      { guesses: ['hour', 'honest', 'honour', 'honor'], reply: 'Silent H. Keep going.' },
      { guesses: ['island', 'aisle'], reply: 'Silent S. Nearly.' },
    ],
    rule: (raw) =>
      letters(raw).includes('kn')
        ? { fits: true, reply: 'Silent K? Sounds right, but it isn’t on our list. No penalty.' }
        : null,
  },
  {
    id: 'fibonacci',
    category: 'Fibonacci numbers below 1000',
    clues: [
      'Sunflower seeds and pinecone scales tend to spiral in them.',
      'A 13th-century Italian made them famous in Europe.',
      'Each is the sum of the previous pair.',
      '1, 1, 2, 3, 5…',
      'Name a Fibonacci number below 1000.',
    ],
    answers: [
      num(1, C), num(2, C), num(3, C), num(5, C), num(8, C), num(13, C, 'Prime, too.'),
      num(21, U), num(34, U), num(55, U), num(89, U, 'Prime, too.'), num(144, U, 'Also 12 squared: the only Fibonacci square besides 0 and 1.'),
      num(0, R, 'Depending on who you ask, it starts here.'), num(233, R), num(377, R), num(610, R), num(987, R, 'The last one before 1000.'),
    ],
    near: [{ guesses: ['fibonacci', 'leonardo', 'golden ratio', 'phi'], reply: 'Right neighbourhood. Now name one of the numbers.' }],
    rule(raw) {
      const n = digits(raw);
      if (n === null) return null;
      const fib = fibonacciUpTo(Math.max(n, 1000) * 2);
      if (fib.includes(n)) return { fits: true, reply: 'Fibonacci, yes, but today we stop below 1000. No penalty.' };
      const above = fib.find((f) => f > n)!;
      const below = [...fib].reverse().find((f) => f < n)!;
      return { fits: false, reply: `Not Fibonacci: it falls between ${below} and ${above}.` };
    },
  },
  {
    id: 'semordnilaps',
    category: 'Words that spell a different word backwards',
    clues: [
      'Each one is hiding a second word.',
      'Cousins of ‘level’ and ‘noon’, only rebellious.',
      'Reading them right to left changes their meaning.',
      'Spell them backwards and you get a different real word.',
      'Name a word that spells another word backwards, like ‘stop’ and ‘pots’.',
    ],
    answers: [
      ...pairs(C, 'Stressed/Desserts', 'Live/Evil', 'Star/Rats', 'God/Dog', 'Stop/Pots', 'Spot/Tops', 'Top/Pot', 'Ten/Net',
        'Now/Won', 'Nap/Pan', 'Pit/Tip', 'Raw/War', 'Gum/Mug', 'Draw/Ward', 'Trap/Part', 'Step/Pets', 'Saw/Was'),
      ...pairs(U, 'Drawer/Reward', 'Diaper/Repaid', 'Straw/Warts', 'Lager/Regal', 'Loop/Pool', 'Keep/Peek', 'Time/Emit',
        'Liar/Rail', 'Wolf/Flow', 'Strap/Parts', 'Mined/Denim', 'Devil/Lived', 'Doom/Mood', 'Plug/Gulp', 'Golf/Flog',
        'Keel/Leek', 'Stun/Nuts', 'Pans/Snap', 'Tips/Spit', 'Spool/Loops', 'Diva/Avid', 'Drab/Bard', 'Garb/Brag',
        'Snub/Buns', 'Tub/But', 'Sub/Bus', 'Mad/Dam', 'Laced/Decal', 'Tide/Edit', 'Smart/Trams', 'Taps/Spat',
        'Pools/Sloop', 'Stab/Bats', 'Pins/Snip', 'Reed/Deer', 'Leer/Reel', 'Pal/Lap', 'Not/Ton', 'Yap/Pay', 'May/Yam',
        'Ban/Nab', 'Bag/Gab', 'Tar/Rat', 'Rap/Par', 'Nit/Tin', 'Gut/Tug', 'Lever/Revel', 'Spoons/Snoops'),
      ans('Semordnilap / Palindromes', R, { aliases: ['semordnilap', 'palindromes'], note: 'The name for these is one itself.' }),
      ans('Gateman / Name tag', R, { aliases: ['gateman', 'nametag', 'name tag'] }),
      ans('Pupils / Slip-up', R, { aliases: ['pupils', 'slipup', 'slip up'] }),
      ...pairs(R, 'Deliver/Reviled', 'Reknit/Tinker', 'Animal/Lamina', 'Sports/Strops', 'Redraw/Warder'),
    ],
    near: [
      { guesses: ['dessert'], reply: 'Nearly! Add the S: desserts, backwards, is stressed.' },
      { guesses: ['palindrome'], reply: 'Close. Make it plural and it works.' },
    ],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 2) return null;
      if (s === reverse(s)) return { fits: false, reply: 'That’s a palindrome: the same word both ways. We want a different word.' };
      return { fits: false, reply: `Backwards that's “${reverse(s)}”. Not on our list.` };
    },
  },
  {
    id: 'ough',
    category: 'Words containing OUGH',
    plurals: true,
    clues: [
      'Four letters with at least seven pronunciations.',
      'A famous nightmare for anyone learning English spelling.',
      'It rhymes with ‘go’ in one word and with ‘cow’ in another.',
      'O, U, G and H, in that order.',
      'Name a word that contains OUGH.',
    ],
    answers: [
      ...many(C, 'Through', 'Though', 'Thought', 'Tough', 'Rough', 'Enough', 'Cough', 'Dough', 'Bought', 'Brought'),
      ...many(U, 'Thorough', 'Fought', 'Sought', 'Ought', 'Bough', 'Plough', 'Trough', 'Drought', 'Borough', 'Doughnut',
        'Throughout', 'Although', 'Toughen', 'Roughly', 'Nought', 'Breakthrough', 'Thoughtful', 'Wrought'),
      ans('Slough', R, { note: 'Rhymes with cow or with cuff, depending on the meaning.' }),
      ans('Hiccough', R, { note: 'An old spelling of hiccup.' }),
      ans('Lough', R, { note: 'Irish for lake, said like ‘loch’.' }),
      ans('Sough', R, { note: 'The sighing sound of wind in trees.' }),
      ans('Chough', R, { note: 'A crow with red legs.' }),
      ans('Brougham', R, { note: 'A horse-drawn carriage, said ‘broom’.' }),
      ...many(R, 'Furlough', 'Roughage', 'Doughty', 'Thoroughfare', 'Ploughshare'),
    ],
    near: [
      { guesses: ['tuff', 'cuff', 'ruff', 'stuff'], reply: 'Sounds right. Now spell it the scary way.' },
      { guesses: ['thru', 'tho', 'donut', 'plow'], reply: 'The short spelling skips the OUGH.' },
      { guesses: ['laugh', 'caught', 'taught', 'daughter', 'naughty', 'slaughter'], reply: 'AUGH, not OUGH. Close!' },
    ],
    rule: containsRule('ough', 'OUGH'),
  },
  /* ---------------------------------------------------------------
     Added for puzzle Nº 7 onward. New rounds join the rotation on
     their `since` day, so adding one never changes a past day.
     --------------------------------------------------------------- */
  {
    id: 'double-doubles',
    since: 7,
    category: 'Words with two sets of double letters',
    clues: [
      'Twice as nice, and then twice again.',
      'One famous word has three of them in a row, and it keeps the books.',
      'Look for a letter standing next to its twin, then find another pair.',
      'Two separate spots where a letter appears twice in a row.',
      'Name a word with two double letters, like LL and OO.',
    ],
    answers: [
      ...many(C, 'Coffee', 'Balloon', 'Football', 'Committee', 'Address', 'Success', 'Toffee', 'Tennessee'),
      ans('Mississippi', C, { note: 'Three doubles. Show-off.' }),
      ans('Bookkeeper', C, { note: 'OO, KK, EE: three in a row.' }),
      ...many(U, 'Raccoon', 'Tattoo', 'Bassoon', 'Doorbell', 'Cookbook', 'Possess', 'Assess', 'Embarrass', 'Millennium',
        'Accessory', 'Cappuccino', 'Goddess', 'Teepee', 'Misspell', 'Unnecessary', 'Successful', 'Aggressive',
        'Occurrence', 'Goodness', 'Sweetness', 'Bitterness', 'Peekaboo', 'Wheelbarrow', 'Grasshopper', 'Occasionally',
        'Accidentally'),
      ans('Woolly', U, { aliases: ['wooly'] }),
      ans('Accommodation', U, { note: 'Two Cs, two Ms. The most misspelt word in English, maybe.' }),
      ans('Kookaburra', R, { note: 'A laughing bird with two doubles.' }),
      ans('Chattanooga', R, { note: 'Choo choo.' }),
      ans('Hullabaloo', R),
      ans('Voodoo', R),
      ans('Muumuu', R, { note: 'A loose Hawaiian dress. Two double Us!' }),
      ans('Sleeplessness', R, { note: 'EE, SS, SS. Tiring.' }),
      ...many(R, 'Coffeepot', 'Doorstopper', 'Keenness', 'Woollen', 'Annually', 'Fluffiness', 'Possessive'),
    ],
    near: [{ guesses: ['double', 'twice', 'twin'], reply: 'Ha. Not one double letter in that.' }],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 4) return null;
      const n = doubles(s);
      if (n >= 2) return { fits: true, reply: 'Two doubles, yes! It just isn’t on our list. No penalty.' };
      return { fits: false, reply: n === 1 ? 'Only one double letter in that one. You need two.' : 'No double letters in that at all.' };
    },
  },
  {
    id: 'five-vowels',
    since: 7,
    category: 'Words that use all five vowels',
    clues: [
      'Each one holds a complete set.',
      'Some manage it in seven letters; one of those is a giant tree.',
      'Y doesn’t count here.',
      'A, E, I, O and U all appear somewhere in the word.',
      'Name a word that contains all five vowels.',
    ],
    answers: [
      ans('Sequoia', C, { note: 'Seven letters, five vowels. The famous one.' }),
      ...many(C, 'Education', 'Equation', 'Automobile', 'Communicate', 'Cauliflower', 'Regulation', 'Dialogue'),
      ans('Favourite', C, { note: 'Only the British spelling has the U.' }),
      ans('Behaviour', C, { note: 'Only the British spelling has the U.' }),
      ...many(U, 'Simultaneous', 'Precarious', 'Ambidextrous', 'Euphoria', 'Encouraging', 'Questionable', 'Unquestionable',
        'Pneumonia', 'Outpatient', 'Housemaid', 'Tenacious', 'Gregarious', 'Discourage', 'Miscellaneous', 'Ultraviolet'),
      ans('Authorize', U, { aliases: ['authorise'] }),
      ans('Facetious', R, { note: 'A, E, I, O, U, in alphabetical order!' }),
      ans('Abstemious', R, { note: 'All five, in alphabetical order.' }),
      ans('Uncomplimentary', R, { note: 'All five in reverse order. Lovely.' }),
      ans('Mozambique', R, { note: 'A country with the full set.' }),
      ...many(R, 'Mendacious', 'Nefarious', 'Vexatious', 'Sacrilegious', 'Instantaneous', 'Consequential', 'Rheumatoid',
        'Warehousing'),
    ],
    near: [{ guesses: ['vowel', 'vowels', 'aeiou'], reply: 'Ha. Now find a real word that uses all of them.' }],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 5) return null;
      const missing = [...'aeiou'].filter((v) => !s.includes(v));
      if (!missing.length) return { fits: true, reply: 'All five! It just isn’t on our list. No penalty.' };
      return { fits: false, reply: `Missing ${missing.map((v) => v.toUpperCase()).join(', ')}.` };
    },
  },
  {
    id: 'y-only',
    since: 7,
    category: 'Words whose only vowel is Y',
    clues: [
      'They manage without the usual help.',
      'One letter is doing a job it normally only does part-time.',
      'No A, E, I, O or U anywhere.',
      'The only vowel sound comes from a Y.',
      'Name a word with no vowels except Y.',
    ],
    answers: [
      ans('Rhythm', C, { note: 'The longest common one.' }),
      ...many(C, 'Gym', 'Myth', 'Fly', 'Sky', 'Dry', 'Cry', 'Try', 'Why', 'Shy', 'My', 'Spy'),
      ...many(U, 'Sly', 'Pry', 'Fry', 'By', 'Lynx', 'Nymph', 'Hymn', 'Crypt', 'Lymph', 'Glyph', 'Tryst', 'Wry', 'Thy',
        'Sync', 'Synth', 'Psych', 'Spry', 'Pygmy', 'Flyby', 'Cyst', 'Shyly', 'Dryly'),
      ans('Syzygy', R, { note: 'Three Ys and nothing else. An alignment of planets.' }),
      ans('Myrrh', R, { note: 'Gold, frankincense and no vowels.' }),
      ans('Sphynx', R, { note: 'The hairless cat.' }),
      ...many(R, 'Sylph', 'Spryly', 'Slyly', 'Wryly', 'Pyx'),
    ],
    near: [
      { guesses: ['cwm', 'crwth'], reply: 'A Welsh W doing a vowel’s job. Lovely, but we wanted Y.' },
      { guesses: ['y'], reply: 'Just the letter? Hide it in a word.' },
    ],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 2) return null;
      const vowel = s.match(/[aeiou]/);
      if (vowel) return { fits: false, reply: `That has a proper vowel in it: ${vowel[0].toUpperCase()}.` };
      if (!s.includes('y')) return { fits: false, reply: 'No vowels at all, not even a Y.' };
      return { fits: true, reply: 'Only Y, yes! It just isn’t on our list. No penalty.' };
    },
  },
  {
    id: 'q-without-u',
    since: 7,
    category: 'Words with a Q that isn’t followed by U',
    clues: [
      'They break a rule every school spelling test teaches.',
      'Many of them came into English from Arabic or Chinese.',
      'One is a small country on the Gulf.',
      'A Q with no U after it.',
      'Name a word with a Q that isn’t followed by U.',
    ],
    answers: [
      ans('Qatar', C, { aliases: ['qatari'] }),
      ans('Iraq', C),
      ans('Iraqi', C),
      ans('Qi', C, { note: 'Every Scrabble player’s favourite.' }),
      ans('Qwerty', C, { aliases: ['qwerty keyboard'], note: 'The top row of your keyboard.' }),
      ...many(U, 'Burqa', 'Niqab', 'Qigong', 'Chongqing', 'Faqir', 'Tranq', 'Qantas'),
      ans('Qing', U, { aliases: ['qing dynasty'] }),
      ans('Coq au vin', U, { note: 'A chicken dish with a sneaky Q.' }),
      ans('Q-tip', U, { aliases: ['qtip', 'q tip', 'q tips'] }),
      ans('Iqaluit', R, { note: 'The capital of Nunavut, in Canada.' }),
      ans('Qiviut', R, { note: 'The soft wool of a musk ox.' }),
      ans('Qoph', R, { note: 'A letter of the Hebrew alphabet.' }),
      ans('Cinq', R, { note: 'French for five. Allowed.' }),
      ans('Qawwali', R, { note: 'Sufi devotional music.' }),
      ...many(R, 'Aqaba', 'Qanat', 'Sheqel', 'Waqf', 'Talaq', 'Nastaliq', 'Umiaq', 'Qadi', 'Qibla'),
    ],
    near: [
      { guesses: ['queen', 'quick', 'quiz', 'question', 'quarter', 'quilt', 'queue', 'quiet'], reply: 'That Q has its U. The rule wins this time.' },
      { guesses: ['q'], reply: 'Just the letter? Hide it in a word.' },
    ],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 2) return null;
      if (!s.includes('q')) return { fits: false, reply: 'No Q in that one.' };
      if (/q(?!u)/.test(s)) return { fits: true, reply: 'A Q with no U, yes! It just isn’t on our list. No penalty.' };
      return { fits: false, reply: 'Every Q there has its U.' };
    },
  },
  {
    id: 'hidden-number',
    since: 7,
    category: 'Words with a number hidden inside',
    plurals: true,
    clues: [
      'Count on finding something inside.',
      'There’s arithmetic hiding in the spelling.',
      'It might be as small as one or as big as ten.',
      'A number word, like ONE or TEN, spelled out inside a longer word.',
      'Name a word that hides a number, like the ONE in money.',
    ],
    answers: [
      ...many(C, 'Money', 'Honey', 'Phone', 'Bone', 'Stone', 'Alone', 'Someone', 'Gone', 'Done', 'Often', 'Tent', 'Kitten',
        'Tennis', 'Listen', 'Weight', 'Height'),
      ...many(U, 'Lonely', 'Tone', 'Zone', 'Cone', 'Throne', 'Ozone', 'Anyone', 'Everyone', 'Honest', 'Atone', 'Cyclone',
        'Hormone', 'Pioneer', 'Freight', 'Weighty', 'Canine', 'Feminine', 'Attend', 'Potent', 'Tender', 'Written', 'Mitten',
        'Content', 'Pretend', 'Extend', 'Rotten', 'Bitten', 'Gluten', 'Patent', 'Tenant', 'Sentence', 'Attention'),
      ans('Network', R, { note: 'A TWO, hiding in plain sight.' }),
      ans('Artwork', R, { note: 'TWO, tucked in the middle.' }),
      ans('Footwork', R, { note: 'TWO, tucked in the middle.' }),
      ans('Asinine', R, { note: 'NINE at the end. Very clever.' }),
      ans('Leonine', R, { note: 'NINE, in a lion.' }),
      ...many(R, 'Sleight', 'Component', 'Monetary', 'Nonetheless', 'Phonetic'),
    ],
    near: [
      {
        guesses: ['eighteen', 'sixteen', 'seventeen', 'fourteen', 'nineteen', 'sixty', 'seventy', 'ninety', 'eighty', 'tenth',
          'sixth', 'seventh', 'ninth', 'eighth', 'fourth'],
        reply: 'That IS a number. Hide one inside an ordinary word.',
      },
    ],
    rule(raw) {
      const s = letters(raw);
      if (s.length < 3) return null;
      if (NUMBER_WORDS.includes(s)) return { fits: false, reply: 'That’s the number itself. Hide it in a longer word.' };
      const found = NUMBER_WORDS.find((w) => s.includes(w));
      return found ? { fits: true, reply: `It hides ${found.toUpperCase()}! It just isn’t on our list. No penalty.` } : null;
    },
  },
  {
    id: 'teeth',
    since: 7,
    category: 'Things that have teeth',
    plurals: true,
    clues: [
      'Some bite, some grip, and some just keep your hair in place.',
      'Some close your jacket, others keep a clock ticking.',
      'A dentist would only look after some of them.',
      'They have teeth, real or otherwise.',
      'Name something that has teeth.',
    ],
    answers: [
      ans('Comb', C, { aliases: ['hair comb'] }),
      ans('Saw', C, { aliases: ['hacksaw', 'handsaw', 'saw blade'] }),
      ans('Zipper', C, { aliases: ['zip'] }),
      ans('Gear', C, { aliases: ['cog', 'gearwheel', 'gearbox'] }),
      ans('Dog', C, { aliases: ['puppy'] }),
      ans('Cat', C, { aliases: ['kitten'] }),
      ans('Human', C, { aliases: ['person', 'people', 'me', 'you', 'mouth'] }),
      ...many(C, 'Shark', 'Crocodile', 'Lion', 'Tiger', 'Wolf'),
      ...many(U, 'Alligator', 'Rake', 'Fork', 'Chainsaw', 'Horse', 'Beaver', 'Rat', 'Mouse', 'Piranha', 'Sprocket', 'Skull',
        'Bear'),
      ans('Key', U, { note: 'The teeth line up the pins inside the lock.' }),
      ans('Bread knife', U, { aliases: ['serrated knife', 'steak knife'] }),
      ans('Hippo', U, { aliases: ['hippopotamus'] }),
      ans('Bear trap', U, { aliases: ['trap', 'gin trap'] }),
      ans('Dentures', U, { aliases: ['false teeth'] }),
      ans('Hair clip', U, { aliases: ['claw clip'] }),
      ans('Dinosaur', U, { aliases: ['t rex', 'tyrannosaurus', 'tyrannosaurus rex'] }),
      ans('Snail', R, { note: 'Thousands of microscopic ones, on a ribbon.' }),
      ans('Leech', R, { note: 'About three hundred of them. Ouch.' }),
      ans('Dandelion', R, { note: 'From dent de lion: lion’s tooth.' }),
      ans('Law', R, { aliases: ['legislation', 'rule'], note: 'A law with teeth. Lovely.' }),
      ans('Pinking shears', R, { aliases: ['pinking scissors'] }),
      ans('Excavator', R, { aliases: ['digger', 'bucket'] }),
      ans('Leaf', R, { aliases: ['leaves'], note: 'Botanists really do call some leaves toothed.' }),
      ...many(R, 'Tape dispenser', 'Sea urchin', 'Lamprey'),
    ],
    near: [
      { guesses: ['tooth', 'teeth'], reply: 'Ha. Name something that HAS them.' },
      { guesses: ['chicken', 'hen', 'bird', 'duck'], reply: 'Birds lost their teeth millions of years ago. As rare as hen’s teeth.' },
      { guesses: ['turtle', 'tortoise'], reply: 'Beaks, not teeth.' },
      { guesses: ['anteater', 'platypus'], reply: 'No teeth at all, oddly.' },
    ],
  },
  {
    id: 'crack',
    since: 7,
    category: 'Things you can crack',
    plurals: true,
    prefixes: ['crack', 'open'],
    clues: [
      'Comedians, chefs and codebreakers all do it.',
      'Some need a hammer, some need a clue, and some need only a good mood.',
      'Done right, it might make you rich, make you laugh or make breakfast.',
      'You can crack it.',
      'Name something you can crack.',
    ],
    answers: [
      ans('Egg', C),
      ans('Joke', C),
      ans('Code', C, { aliases: ['cipher', 'password', 'combination'] }),
      ans('Safe', C, { aliases: ['vault'] }),
      ans('Nut', C, { aliases: ['walnut', 'peanut', 'pistachio', 'almond', 'hazelnut', 'coconut'] }),
      ans('Knuckles', C, { aliases: ['knuckle', 'fingers', 'joints'] }),
      ans('Window', C, { aliases: ['glass', 'windscreen', 'windshield'] }),
      ans('Phone screen', C, { aliases: ['screen', 'phone'] }),
      ans('Smile', U, { aliases: ['grin'] }),
      ans('Case', U, { aliases: ['mystery', 'crime'], note: 'Detective work.' }),
      ans('Beer', U, { aliases: ['can', 'cold one', 'bottle'], note: 'Crack open a cold one.' }),
      ans('Back', U, { aliases: ['spine'] }),
      ans('Ice', U, { aliases: ['ice cube', 'frozen lake'] }),
      ans('Puzzle', U, { aliases: ['riddle', 'problem'] }),
      ans('Lobster', U, { aliases: ['crab', 'crab claw', 'lobster claw'] }),
      ans('Bone', U),
      ...many(U, 'Neck', 'Mirror', 'Ceiling', 'Wall', 'Lips', 'Whip', 'Book'),
      ans('Crème brûlée', R, { aliases: ['creme brulee'], note: 'The best bit of dessert.' }),
      ans('Dawn', R, { aliases: ['crack of dawn'], note: 'Up at the crack of dawn.' }),
      ans('Voice', R, { note: 'Puberty does it for free.' }),
      ans('Wise', R, { aliases: ['wisecrack'], note: 'To crack wise: make a joke. Old-school.' }),
      ans('Software', R, { aliases: ['program', 'video game'] }),
      ans('Market', R, { aliases: ['top ten', 'charts'], note: 'Crack the market, or crack the top ten.' }),
      ans('Ground', R, { aliases: ['earth', 'soil'], note: 'In a drought or an earthquake.' }),
      ans('Paint', R, { aliases: ['painting', 'varnish'], note: 'Old paint crackles. Restorers call it craquelure.' }),
      ans('Pavement', R, { aliases: ['sidewalk', 'path'] }),
      ans('Glacier', R),
    ],
    near: [
      { guesses: ['crack', 'cracks'], reply: 'Ha. Name the thing that gets cracked.' },
      { guesses: ['drug', 'drugs', 'cocaine'], reply: 'Wrong kind of crack. Keep it clean.' },
    ],
  },
  {
    id: 'rings',
    since: 7,
    category: 'Things that have rings',
    plurals: true,
    clues: [
      'Count them to find out how old something is, or how often someone won.',
      'One planet wears the most famous set.',
      'Some ring, some are worn, and some are fought inside.',
      'They have rings.',
      'Name something that has rings.',
    ],
    answers: [
      ans('Saturn', C),
      ans('Tree', C, { aliases: ['tree trunk', 'trunk'] }),
      ans('Phone', C, { aliases: ['telephone', 'mobile', 'mobile phone', 'cell phone'] }),
      ans('Doorbell', C, { aliases: ['bell', 'church bell'] }),
      ans('Boxing', C, { aliases: ['boxing ring', 'boxer'] }),
      ans('Olympics', C, { aliases: ['olympic flag', 'olympic rings', 'olympic logo'], note: 'Five of them.' }),
      ans('Circus', C, { aliases: ['circus ring'] }),
      ans('Finger', C, { aliases: ['hand'] }),
      ans('Bride', U, { aliases: ['wedding', 'groom', 'married couple'] }),
      ans('Gymnastics', U, { aliases: ['gymnast', 'still rings'] }),
      ans('Ear', U, { aliases: ['earring'] }),
      ans('Nose', U, { aliases: ['nose ring'] }),
      ans('Binder', U, { aliases: ['ring binder', 'folder'] }),
      ans('Smoker', U, { aliases: ['smoke', 'smoke ring', 'pipe'] }),
      ans('Wrestling', U, { aliases: ['wrestling ring', 'wrestler'] }),
      ans('Bull', U, { aliases: ['bullring', 'bullfight'] }),
      ...many(U, 'Onion', 'Jupiter', 'Uranus', 'Neptune'),
      ans('Bathtub', R, { aliases: ['bath', 'tub'], note: 'The dreaded bathtub ring.' }),
      ans('Coffee table', R, { aliases: ['table'], note: 'Mug rings. Use a coaster.' }),
      ans('Benzene', R, { note: 'The most famous ring in chemistry.' }),
      ans('Gas stove', R, { aliases: ['gas hob', 'hob', 'burner', 'cooker'] }),
      ans('Pineapple', R, { note: 'From a tin.' }),
      ans('Earthworm', R, { aliases: ['worm'], note: 'Over a hundred little ring segments.' }),
      ans('Fairy ring', R, { aliases: ['mushroom', 'toadstool'] }),
      ans('Lord of the Rings', R, { aliases: ['frodo', 'sauron', 'mordor', 'hobbit'] }),
      ans('Lifebuoy', R, { aliases: ['life ring', 'life preserver'] }),
      ans('Eyes', R, { aliases: ['eye', 'tired eyes'], note: 'Rings under them. Get some sleep.' }),
      ans('Calamari', R, { aliases: ['squid'] }),
      ans('Lemur', R, { aliases: ['ring-tailed lemur', 'raccoon'], note: 'Rings round the tail.' }),
      ans('Ring road', R, { aliases: ['bypass'] }),
    ],
    near: [
      { guesses: ['ring', 'rings'], reply: 'Ha. Name something that HAS them.' },
      { guesses: ['earth', 'mars', 'venus', 'mercury', 'sun', 'moon'], reply: 'No rings there. Only the big outer planets have them.' },
    ],
  },
  {
    id: 'units-after-people',
    since: 7,
    category: 'Units of measurement named after people',
    plurals: true,
    clues: [
      'Each one is a tribute, quietly used millions of times a day.',
      'Your light bulb, your fridge and your thermometer all honour someone.',
      'A scientist’s surname, lowercased and turned into a quantity.',
      'Units like these, each named after a scientist.',
      'Name a unit of measurement named after a person.',
    ],
    answers: [
      ans('Watt', C, { note: 'James Watt, of steam engine fame.' }),
      ans('Volt', C, { note: 'Alessandro Volta, who built the first battery.' }),
      ans('Newton', C),
      ans('Celsius', C, { aliases: ['degrees celsius'] }),
      ans('Fahrenheit', C, { aliases: ['degrees fahrenheit'] }),
      ans('Kelvin', C, { note: 'Lord Kelvin, who was born William Thomson.' }),
      ans('Ampere', C, { aliases: ['amp'] }),
      ...many(C, 'Joule', 'Hertz', 'Ohm'),
      ans('Decibel', U, { aliases: ['bel'], note: 'Alexander Graham Bell.' }),
      ans('Richter', U, { aliases: ['richter scale'] }),
      ans('Mach', U, { aliases: ['mach number'] }),
      ans('Angstrom', U, { aliases: ['ångström'] }),
      ans('Farad', U, { note: 'Michael Faraday.' }),
      ...many(U, 'Pascal', 'Tesla', 'Coulomb', 'Henry', 'Weber', 'Siemens', 'Curie', 'Gauss', 'Becquerel', 'Gray',
        'Sievert', 'Dalton'),
      ans('Roentgen', R, { aliases: ['röntgen', 'rontgen'] }),
      ans('Poise', R, { note: 'Jean Poiseuille, who studied blood flow.' }),
      ans('Jansky', R, { note: 'Radio astronomers use it.' }),
      ans('Erlang', R, { note: 'For telephone traffic. Deep cut.' }),
      ans('Beaufort', R, { aliases: ['beaufort scale'] }),
      ans('Mohs', R, { aliases: ['mohs scale'] }),
      ans('Einstein', R, { note: 'A mole of photons. Very obscure.' }),
      ans('Réaumur', R, { aliases: ['reaumur'] }),
      ...many(R, 'Rankine', 'Maxwell', 'Oersted', 'Stokes', 'Debye', 'Lambert', 'Svedberg', 'Gilbert'),
    ],
    near: [
      {
        guesses: ['metre', 'meter', 'kilogram', 'gram', 'second', 'litre', 'liter', 'mile', 'foot', 'inch', 'pound', 'candela',
          'mole', 'calorie', 'byte'],
        reply: 'A real unit, but not named after anyone.',
      },
    ],
  },
  {
    id: 'latin-symbols',
    since: 7,
    category: 'Elements whose symbol doesn’t match their English name',
    clues: [
      'Their signatures are written in an older language.',
      'Ancient Rome left its mark on the periodic table.',
      'Chemists abbreviate them in ways that seem to make no sense.',
      'Elements whose chemical symbols come from Latin or German names.',
      'Name a chemical element whose symbol doesn’t match its English name.',
    ],
    answers: [
      ans('Iron', C, { aliases: ['fe', 'ferrum'] }),
      ans('Gold', C, { aliases: ['au', 'aurum'] }),
      ans('Silver', C, { aliases: ['ag', 'argentum'] }),
      ans('Lead', C, { aliases: ['pb', 'plumbum'], note: 'Plumbum, hence plumber.' }),
      ans('Sodium', C, { aliases: ['na', 'natrium'] }),
      ans('Potassium', U, { aliases: ['k', 'kalium'] }),
      ans('Copper', U, { aliases: ['cu', 'cuprum'], note: 'From Cyprus, where the Romans mined it.' }),
      ans('Mercury', U, { aliases: ['hg', 'hydrargyrum', 'quicksilver'], note: 'Hydrargyrum: liquid silver.' }),
      ans('Tin', U, { aliases: ['sn', 'stannum'] }),
      ans('Tungsten', R, { aliases: ['w', 'wolfram'], note: 'W, for wolfram.' }),
      ans('Antimony', R, { aliases: ['sb', 'stibium'], note: 'Sb, for stibium.' }),
    ],
    near: [],
    rule(raw) {
      const symbol = PLAIN_SYMBOLS[letters(raw)];
      return symbol ? { fits: false, reply: `Its symbol is ${symbol}. That matches.` } : null;
    },
  },
  {
    id: 'one-neighbour',
    since: 7,
    category: 'Countries that border exactly one other country',
    clues: [
      'Each of them has only one neighbour to argue with.',
      'One is completely surrounded by another, like the hole in a doughnut.',
      'Islands and peninsulas make it easier.',
      'Each shares a land border with just one other country.',
      'Name a country with a land border with exactly one other country.',
    ],
    answers: [
      ans('Ireland', C, { aliases: ['republic of ireland', 'eire'] }),
      ans('South Korea', C, { aliases: ['korea'] }),
      ...many(C, 'Portugal', 'Canada', 'Denmark', 'Haiti', 'Dominican Republic'),
      ans('Vatican City', U, { aliases: ['vatican', 'holy see'] }),
      ...many(U, 'Monaco', 'San Marino', 'Lesotho', 'Qatar', 'Gambia', 'Brunei'),
      ans('East Timor', R, { aliases: ['timor-leste'], note: 'Its only neighbour is Indonesia.' }),
      ans('Papua New Guinea', R, { aliases: ['png'], note: 'Shares an island with Indonesia.' }),
    ],
    near: [
      { guesses: ['united kingdom', 'uk', 'britain', 'great britain', 'england'], reply: 'Arguable: Gibraltar gives the UK a border with Spain too. We left it out.' },
      { guesses: ['spain', 'france', 'italy', 'germany', 'united states', 'usa', 'america', 'china', 'russia', 'brazil', 'india'], reply: 'Far too many neighbours.' },
      { guesses: ['australia', 'japan', 'new zealand', 'iceland', 'madagascar', 'cuba', 'sri lanka', 'jamaica', 'philippines'], reply: 'No land neighbours at all.' },
      { guesses: ['north korea'], reply: 'Three: South Korea, China and Russia.' },
      { guesses: ['mexico'], reply: 'Three: the US, Guatemala and Belize.' },
    ],
  },
  {
    id: 'true-berries',
    since: 7,
    category: 'Fruits that are true berries, botanically',
    plurals: true,
    clues: [
      'Scientists and grocers disagree about what to call them.',
      'The yellow thing you peel for breakfast secretly belongs here.',
      'Strawberries need not apply.',
      'Fruits that are true berries, botanically speaking.',
      'Name a fruit that is a true berry, botanically.',
    ],
    answers: [
      ...many(C, 'Banana', 'Grape', 'Tomato', 'Blueberry', 'Cranberry', 'Avocado'),
      ans('Kiwi', C, { aliases: ['kiwifruit', 'kiwi fruit'] }),
      ans('Eggplant', U, { aliases: ['aubergine'] }),
      ans('Chili pepper', U, { aliases: ['chilli', 'chili', 'pepper', 'bell pepper', 'capsicum', 'jalapeno'] }),
      ans('Watermelon', U, { aliases: ['melon'] }),
      ans('Blackcurrant', U, { aliases: ['currant', 'redcurrant'] }),
      ans('Squash', U, { aliases: ['zucchini', 'courgette', 'gourd'] }),
      ...many(U, 'Cucumber', 'Pumpkin', 'Gooseberry', 'Persimmon', 'Guava', 'Papaya', 'Pomegranate', 'Huckleberry'),
      ans('Lemon', R, { note: 'Citrus fruits are a special berry called a hesperidium.' }),
      ans('Orange', R, { note: 'Citrus fruits are a special berry called a hesperidium.' }),
      ans('Lime', R, { note: 'Citrus fruits are a special berry called a hesperidium.' }),
      ans('Grapefruit', R, { note: 'Citrus fruits are a special berry called a hesperidium.' }),
      ans('Date', R, { note: 'Yes, really.' }),
      ...many(R, 'Passion fruit', 'Lingonberry', 'Tomatillo', 'Feijoa', 'Pawpaw'),
    ],
    near: [
      { guesses: ['strawberry'], reply: 'Not a true berry: the seeds are on the outside. Botany is weird.' },
      { guesses: ['raspberry', 'blackberry', 'mulberry', 'boysenberry'], reply: 'Despite the name, that’s a cluster of tiny drupes, not a berry.' },
      { guesses: ['cherry', 'peach', 'plum', 'olive', 'mango', 'apricot', 'nectarine'], reply: 'That’s a drupe: one hard stone in the middle.' },
      { guesses: ['apple', 'pear', 'quince'], reply: 'That’s a pome, not a berry.' },
      { guesses: ['pineapple', 'fig'], reply: 'That one is a multiple fruit, not a berry.' },
    ],
  },
  {
    id: 'colours-from-things',
    since: 7,
    category: 'Colours named after things',
    clues: [
      'Each one borrowed its name from somewhere else.',
      'Some came from the fruit bowl, some from the jewellery box.',
      'Painters, decorators and crayon makers rely on them.',
      'Shades named after a thing: a fruit, a stone, a flower, a place.',
      'Name a colour that is named after an object, food, plant or place.',
    ],
    answers: [
      ans('Orange', C, { note: 'The fruit came first. The colour was just “yellow-red”.' }),
      ...many(C, 'Lime', 'Olive', 'Peach', 'Lavender', 'Turquoise', 'Gold', 'Silver', 'Chocolate', 'Cream', 'Salmon', 'Lemon',
        'Mint'),
      ans('Burgundy', U, { note: 'A wine region in France.' }),
      ans('Mauve', U, { note: 'French for the mallow flower.' }),
      ans('Indigo', U, { note: 'A plant used to dye cloth.' }),
      ans('Teal', U, { note: 'A duck! The colour of its head.' }),
      ans('Navy', U, { note: 'The colour of naval uniforms.' }),
      ans('Khaki', U, { note: 'Urdu for dusty.' }),
      ans('Fuchsia', U, { note: 'A flower named after a botanist.' }),
      ans('Magenta', U, { note: 'Named after a battle in Italy.' }),
      ans('Sienna', U, { note: 'The earth around the city of Siena.' }),
      ...many(U, 'Coral', 'Mustard', 'Cherry', 'Plum', 'Lilac', 'Violet', 'Rose', 'Amber', 'Emerald', 'Ruby', 'Jade', 'Ivory',
        'Charcoal', 'Slate', 'Sand', 'Rust', 'Wine', 'Honey', 'Caramel', 'Saffron', 'Sapphire', 'Apricot', 'Raspberry',
        'Aubergine', 'Copper', 'Bronze', 'Coffee', 'Tangerine', 'Moss', 'Pistachio'),
      ans('Pink', R, { note: 'Probably from the flowers called pinks, not the other way round.' }),
      ans('Puce', R, { note: 'French for flea!' }),
      ans('Taupe', R, { note: 'French for mole.' }),
      ans('Cerise', R, { note: 'French for cherry.' }),
      ans('Chartreuse', R, { note: 'A green French liqueur.' }),
      ans('Maroon', R, { note: 'From the French for chestnut.' }),
      ans('Sepia', R, { note: 'Cuttlefish ink.' }),
      ans('Carmine', R, { note: 'Made from crushed insects.' }),
      ans('Umber', R, { note: 'Earth from Umbria, maybe.' }),
      ...many(R, 'Vermilion', 'Celadon', 'Aquamarine', 'Ochre', 'Cobalt', 'Heliotrope', 'Periwinkle', 'Mahogany', 'Cinnamon',
        'Eggshell', 'Oxblood', 'Pewter', 'Gunmetal', 'Thistle', 'Wisteria', 'Marigold'),
    ],
    near: [
      { guesses: ['red', 'blue', 'green', 'yellow', 'purple', 'brown', 'black', 'white', 'grey', 'gray'], reply: 'A colour, but its name didn’t come from anything else.' },
    ],
  },
  {
    id: 'sounds-like-a-letter',
    since: 7,
    category: 'Words that sound exactly like a letter',
    clues: [
      'Say them out loud and you’re partway through a nursery song.',
      'A buzzing insect, a body of salt water and a hot drink all belong.',
      'Spelled with several letters, said like just one.',
      'Each sounds exactly like one letter of the alphabet.',
      'Name a word that sounds just like a single letter.',
    ],
    answers: [
      ...many(C, 'Bee', 'Sea', 'See', 'Tea', 'Eye', 'You', 'Why', 'Pea', 'Queue', 'Are', 'Oh'),
      ...many(U, 'Be', 'Tee', 'Pee', 'Owe', 'Ewe', 'Yew', 'Cue', 'Aye', 'Jay', 'Gee', 'Ex'),
      ans('Dee', R, { note: 'A river, or a name.' }),
      ans('Wye', R, { note: 'A river in Wales.' }),
      ans('Ell', R, { note: 'An old unit for measuring cloth.' }),
      ans('Em', R, { note: 'Printers measure in ems.' }),
      ans('En', R, { note: 'Half an em, for printers.' }),
      ans('Ess', R, { note: 'An S-shaped curve.' }),
      ans('Arr', R, { note: 'Pirates say it all the time.' }),
      ans('Kay', R),
    ],
    near: [
      { guesses: ['a', 'b', 'c', 'i', 'o', 'u', 'x', 'y', 'q', 't'], reply: 'That’s the letter itself. Find a word that sounds like one.' },
      { guesses: ['hey', 'eh', 'ay'], reply: 'Close to A, but not quite the same sound.' },
    ],
  },
  {
    id: 'things-with-an-eye',
    since: 7,
    category: 'Things that have an eye',
    plurals: true,
    clues: [
      'Some of them can’t see a thing.',
      'It is calm right in the middle of the worst one.',
      'Thread goes through the smallest one.',
      'Things with an eye, real or otherwise.',
      'Name something that has an eye.',
    ],
    answers: [
      ans('Needle', C, { aliases: ['sewing needle'] }),
      ans('Storm', C, { aliases: ['hurricane', 'cyclone', 'typhoon', 'tornado'] }),
      ans('Potato', C, { aliases: ['potatoes', 'spud'] }),
      ans('Human', C, { aliases: ['person', 'people', 'face', 'you', 'me'] }),
      ans('Animal', C, {
        aliases: ['cat', 'dog', 'bird', 'fish', 'horse', 'cow', 'lion', 'mouse', 'frog', 'pig', 'sheep', 'rabbit', 'bear',
          'shark', 'whale', 'monkey', 'snake', 'tiger', 'wolf', 'fox', 'deer', 'duck', 'chicken', 'elephant', 'giraffe',
          'crocodile'],
        note: 'Every animal counts as one answer, or this would be too easy.',
      }),
      ans('Camera', C, { aliases: ['lens', 'webcam'] }),
      ans('Peacock', U, { aliases: ['peacock feather'], note: 'Eyes on every tail feather.' }),
      ans('Hook', U, { aliases: ['hook and eye'] }),
      ans('Dartboard', U, { aliases: ['bullseye', 'bulls eye', 'target'] }),
      ans('London Eye', U, { aliases: ['ferris wheel', 'big wheel'] }),
      ans('Detective', U, { aliases: ['private eye', 'private investigator'] }),
      ans('Fly', U, { aliases: ['housefly'], note: 'Thousands of tiny lenses.' }),
      ans('Spider', U, { note: 'Usually eight of them.' }),
      ans('Cyclops', U, { note: 'Just the one.' }),
      ans('Pyramid', U, { aliases: ['dollar bill', 'eye of providence'] }),
      ans('Shoe', U, { aliases: ['eyelet'], note: 'The holes for the laces are eyelets.' }),
      ...many(U, 'Owl', 'Eagle', 'Octopus'),
      ans('Mind', R, { aliases: ['minds eye'], note: 'The mind’s eye.' }),
      ans('Beholder', R, { note: 'Beauty is in the eye of the beholder.' }),
      ans('Scallop', R, { note: 'Up to two hundred tiny eyes.' }),
      ans('Starfish', R, { note: 'An eye at the tip of each arm.' }),
      ans('Newt', R, { note: 'Eye of newt. On every witch’s shopping list.' }),
      ans('Horus', R, { aliases: ['eye of horus'] }),
      ans('Sauron', R, { aliases: ['eye of sauron'] }),
      ans('Cat’s eye', R, { aliases: ['cats eye', 'road stud'], note: 'The reflectors in the middle of the road.' }),
      ans('Daisy', R, { note: 'Its name comes from “day’s eye”.' }),
      ans('Bolt', R, { aliases: ['eye bolt'] }),
      ans('Rope', R, { aliases: ['eye splice'] }),
    ],
    near: [
      { guesses: ['eye', 'eyes'], reply: 'Ha. Name something that HAS one.' },
      { guesses: ['worm', 'earthworm', 'sponge', 'coral', 'tree', 'plant'], reply: 'Not an eye in sight.' },
    ],
  },
  {
    id: 'pairs',
    since: 7,
    category: 'Things that come in pairs',
    plurals: true,
    clues: [
      'Lose one and the other is suddenly useless.',
      'Two by two, an old boat filled up with them.',
      'You usually buy them two at a time.',
      'Things that come in twos.',
      'Name something that comes in a pair.',
    ],
    answers: [
      ans('Socks', C),
      ans('Shoes', C, { aliases: ['trainers', 'boots', 'sneakers'] }),
      ans('Gloves', C, { aliases: ['mittens'] }),
      ans('Earrings', C),
      ans('Twins', C),
      ans('Eyes', C, { aliases: ['eye'] }),
      ans('Ears', C, { aliases: ['ear'] }),
      ans('Dice', C, { aliases: ['die'] }),
      ans('Chopsticks', C),
      ans('Hands', C, { aliases: ['hand'] }),
      ans('Feet', C, { aliases: ['foot'] }),
      ans('Glasses', U, { aliases: ['spectacles', 'sunglasses'], note: 'One frame, two lenses.' }),
      ans('Trousers', U, { aliases: ['pants', 'jeans', 'shorts'], note: 'Two legs, one garment.' }),
      ans('Scissors', U, { note: 'Two blades, one pair.' }),
      ans('Headphones', U, { aliases: ['earphones', 'earbuds'] }),
      ans('Skates', U, { aliases: ['ice skates', 'roller skates'] }),
      ans('Salt and pepper', U, { aliases: ['salt', 'pepper', 'salt and pepper shakers'] }),
      ans('Couple', U, { aliases: ['newlyweds'] }),
      ans('Drumsticks', U),
      ...many(U, 'Lungs', 'Kidneys', 'Wings', 'Curtains', 'Speakers', 'Oars', 'Cymbals', 'Pliers', 'Tweezers', 'Bookends',
        'Knees', 'Elbows', 'Shoulders', 'Arms', 'Legs', 'Tongs', 'Binoculars', 'Handcuffs', 'Dumbbells', 'Maracas', 'Skis'),
      ans('Animals on the ark', R, { aliases: ['noah', 'noahs ark', 'ark'], note: 'Two by two.' }),
      ans('Aces', R, { aliases: ['playing cards', 'cards'], note: 'In poker, a pair beats nothing.' }),
      ans('Hemispheres', R, { aliases: ['brain', 'brain hemispheres'] }),
      ans('Bellows', R, { note: 'A pair of bellows, oddly.' }),
      ans('Pyjamas', R, { aliases: ['pajamas'] }),
      ans('Antennae', R, { aliases: ['antenna', 'antennas'] }),
      ...many(R, 'Nostrils', 'Tonsils', 'Ovaries', 'Collarbones', 'Castanets', 'Knickers', 'Antlers', 'Tights'),
    ],
    near: [
      { guesses: ['pair', 'pairs', 'two', 'duo'], reply: 'Ha. Name the thing that comes in one.' },
      { guesses: ['nose', 'mouth', 'heart', 'head'], reply: 'Just the one of those, usually.' },
      { guesses: ['triplets', 'tricycle'], reply: 'Three is a crowd.' },
    ],
  },
];

/** Word pairs like "Stressed/Desserts": either word is accepted. */
function pairs(tier: Tier, ...items: string[]): Answer[] {
  return items.map((item) => {
    const [a, b] = item.split('/');
    return ans(`${a} / ${b}`, tier, { aliases: [a, b] });
  });
}
