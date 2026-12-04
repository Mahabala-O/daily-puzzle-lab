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
];

/** Word pairs like "Stressed/Desserts": either word is accepted. */
function pairs(tier: Tier, ...items: string[]): Answer[] {
  return items.map((item) => {
    const [a, b] = item.split('/');
    return ans(`${a} / ${b}`, tier, { aliases: [a, b] });
  });
}
