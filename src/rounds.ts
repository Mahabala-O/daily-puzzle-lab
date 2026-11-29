/**
 * The round bank for "How Early?".
 *
 * Each round has exactly five clues, ordered from most cryptic (worth 5 points)
 * to most obvious (worth 1). A good first clue is true and specific but only
 * makes sense once you know the answer; each later clue should genuinely
 * narrow things down.
 *
 * `accept` lists answers that count as correct (matching ignores case,
 * punctuation, spacing and leading articles, and forgives small typos in
 * longer words). `near` lists tempting wrong answers with a custom reply.
 */
export interface NearMiss {
  guesses: string[];
  reply: string;
}

export interface Round {
  answer: string;
  accept: string[];
  clues: [string, string, string, string, string];
  near: NearMiss[];
}

export const ROUNDS: Round[] = [
  {
    answer: 'Undo',
    accept: ['undo', 'ctrl z', 'ctrl+z', 'control z', 'cmd z', 'command z', '⌘z', 'undo button'],
    clues: [
      'It pops one thing off a stack you never see.',
      'Its sibling only exists once you have used it.',
      'The most common apology in software.',
      'It reverses your last change.',
      'Ctrl+Z, or ⌘Z.',
    ],
    near: [
      { guesses: ['redo', 'ctrl y', 'ctrl shift z', 'cmd shift z'], reply: 'Right family, wrong direction. That is its sibling.' },
      { guesses: ['delete', 'backspace', 'del'], reply: 'Close in spirit, but this can bring back what backspace removed.' },
      { guesses: ['escape', 'esc', 'cancel'], reply: 'That runs away. This one walks back.' },
      { guesses: ['revert', 'rollback', 'roll back'], reply: 'Same idea, bigger hammer. Think smaller and everyday.' },
    ],
  },
  {
    answer: 'Zero',
    accept: ['zero', '0', 'nought', 'naught', 'nil', 'the number zero'],
    clues: [
      'Brahmagupta wrote down rules for it in 628 CE.',
      'Roman numerals never had one.',
      'Add it to anything and nothing changes.',
      'The only number that is neither positive nor negative.',
      'Love, in tennis.',
    ],
    near: [
      { guesses: ['one', '1'], reply: 'Multiplying by that changes nothing. Adding is a different number.' },
      { guesses: ['infinity', 'infinite'], reply: 'The other end of the imagination. Come back down.' },
      { guesses: ['null', 'none', 'nothing', 'empty'], reply: 'Philosophically, yes. Now name the number.' },
      { guesses: ['empty set'], reply: 'Close cousin. That is the set; this is the number.' },
    ],
  },
  {
    answer: 'Palindrome',
    accept: ['palindrome', 'palindromes', 'palindromic', 'a palindrome'],
    clues: [
      'The date 22/02/2022 was one.',
      'Hannah, Otto and Anna all have one for a name.',
      '“A man, a plan, a canal: Panama” is a famous one.',
      'It reads the same forwards and backwards.',
      'Racecar. Kayak. Level.',
    ],
    near: [
      { guesses: ['anagram', 'anagrams'], reply: 'Same letters, yes, but here the order matters. Both ways.' },
      { guesses: ['mirror', 'reverse', 'backwards', 'symmetry', 'symmetrical'], reply: 'Warm. What do you call words that do that?' },
      { guesses: ['ambigram'], reply: 'Lovely guess. Those flip visually; this reads backwards.' },
    ],
  },
  {
    answer: 'The letter E',
    accept: ['e', 'letter e', 'the letter e', 'e letter'],
    clues: [
      'A 1939 novel, Gadsby, runs about 50,000 words without it.',
      'In Morse code it is a single dot.',
      'It is worth just one point in Scrabble.',
      'The most common letter in English.',
      'It comes right after D.',
    ],
    near: [
      { guesses: ['t', 'a', 'o', 'i', 'n', 's'], reply: 'Very common, but not THE most common.' },
      { guesses: ['letter', 'vowel', 'a vowel'], reply: 'Right category. Which one?' },
    ],
  },
  {
    answer: 'Pi',
    accept: ['pi', 'π', '3.14', '3.14159', '3.1415', 'pie'],
    clues: [
      'People compete to recite it, and the records run to tens of thousands of digits.',
      'Archimedes boxed it in between 3 10/71 and 3 1/7.',
      'It never ends and never repeats.',
      'It is celebrated every March 14th.',
      'A circle’s circumference divided by its diameter.',
    ],
    near: [
      { guesses: ['e', 'eulers number', 'euler number'], reply: 'Also irrational and also famous, but not March 14th’s guest.' },
      { guesses: ['phi', 'golden ratio'], reply: 'Another irrational celebrity. Think round, not golden.' },
      { guesses: ['root 2', 'square root of 2', 'sqrt 2', 'sqrt2'], reply: 'Irrational, yes. Wrong shape: think circles.' },
      { guesses: ['tau', 'τ'], reply: 'Ha, you are exactly double. Halve it.' },
    ],
  },
  {
    answer: 'Semicolon',
    accept: ['semicolon', 'semi colon', 'semi-colon', ';', 'a semicolon'],
    clues: [
      'Kurt Vonnegut said all it does is show you have been to college.',
      'In Greek, this mark is how you ask a question.',
      'It joins two complete thoughts without a conjunction.',
      'In many programming languages, forgetting it breaks the build.',
      'Half a full stop, half a comma.',
    ],
    near: [
      { guesses: ['colon', ':'], reply: 'Half right. Literally.' },
      { guesses: ['comma', ','], reply: 'Part of it! Now stack a dot on top.' },
      { guesses: ['question mark', '?'], reply: 'Only in Greek. Name the mark itself.' },
      { guesses: ['dash', 'em dash', 'hyphen'], reply: 'Writers swap them, but this one has a dot.' },
    ],
  },
  {
    answer: 'Sudoku',
    accept: ['sudoku', 'su doku', 'su-doku', 'sudoku puzzle'],
    clues: [
      'Its name is short for a Japanese phrase meaning “the digits must remain single.”',
      'No arithmetic needed: the numbers could just as well be letters or colours.',
      'Every row, column and box gets each symbol exactly once.',
      'Usually a 9×9 grid.',
      'The newspaper puzzle where you fill in 1 to 9.',
    ],
    near: [
      { guesses: ['latin square'], reply: 'Mathematically spot on. What is the puzzle called?' },
      { guesses: ['kakuro', 'kenken', 'ken ken'], reply: 'Close relative, but that one makes you do sums.' },
      { guesses: ['crossword', 'crossword puzzle'], reply: 'Its neighbour on the puzzle page.' },
      { guesses: ['magic square'], reply: 'That one adds up. This one never needs to.' },
    ],
  },
  {
    answer: 'Leap year',
    accept: ['leap year', 'leap years', 'a leap year', 'leapyear'],
    clues: [
      '2000 was one. 1900 was not.',
      'It exists because Earth takes about 365.24 days to go around the Sun.',
      'Some people only get a real birthday once every four of them.',
      'It has 366 days.',
      'February gets a 29th.',
    ],
    near: [
      { guesses: ['leap day', 'february 29', 'feb 29', 'february 29th', '29th february'], reply: 'That is its special day. What is the whole thing called?' },
      { guesses: ['olympics', 'world cup'], reply: 'Also every four years! Not a sports event, though.' },
      { guesses: ['solstice', 'equinox'], reply: 'Right sky, wrong event.' },
      { guesses: ['calendar'], reply: 'Warm. A particular kind of calendar year.' },
    ],
  },
  {
    answer: 'Onomatopoeia',
    accept: ['onomatopoeia', 'onomatopoeic', 'onomatopoetic'],
    clues: [
      'Dogs say “woof” in English, “wau” in German and “wan” in Japanese.',
      'Comic books are full of it: BAM, POW, KAPOW.',
      'Its own name is famously hard to spell.',
      'Words that sound like what they describe.',
      'Buzz. Sizzle. Hiss.',
    ],
    near: [
      { guesses: ['alliteration'], reply: 'Another sound trick, but that one repeats starting letters.' },
      { guesses: ['sound effect', 'sound effects', 'sfx'], reply: 'Warm! What is the fancy word for those?' },
      { guesses: ['simile', 'metaphor', 'personification', 'hyperbole'], reply: 'Figure of speech, yes. Wrong one.' },
    ],
  },
  {
    answer: 'Bluetooth',
    accept: ['bluetooth', 'blue tooth'],
    clues: [
      'It is named after a 10th-century Danish king.',
      'Its logo merges two runes: that king’s initials.',
      '“Pairing” is the awkward first step.',
      'Wireless headphones and car stereos lean on it.',
      'The little blue icon next to Wi-Fi.',
    ],
    near: [
      { guesses: ['wifi', 'wi fi', 'wireless'], reply: 'Its neighbour in the settings menu.' },
      { guesses: ['nfc'], reply: 'Another short-range radio, even shorter. Not this one.' },
      { guesses: ['airdrop', 'airpods'], reply: 'That uses it under the hood. Name the technology.' },
    ],
  },
  {
    answer: 'Haiku',
    accept: ['haiku', 'haikus', 'hokku', 'a haiku'],
    clues: [
      'In the most famous one, Bashō’s frog jumps into an old pond.',
      'It traditionally includes a word hinting at the season.',
      'English versions count syllables instead of Japanese sound units.',
      'Three short lines.',
      'Five, seven, five.',
    ],
    near: [
      { guesses: ['tanka'], reply: 'Its cousin, which keeps going for two more lines.' },
      { guesses: ['limerick'], reply: 'Wrong country, very wrong vibe.' },
      { guesses: ['sonnet'], reply: 'Eleven lines too many.' },
      { guesses: ['poem', 'poetry'], reply: 'Yes, but which kind?' },
    ],
  },
  {
    answer: 'Rubik’s Cube',
    accept: ['rubiks cube', 'rubik cube', 'rubiks', 'rubix cube', 'rubics cube', 'magic cube'],
    clues: [
      'Its inventor reportedly took about a month to solve it the first time.',
      'Any scramble can be solved in 20 moves or fewer.',
      'It has about 43 quintillion possible positions.',
      'Speedcubers solve it in a few seconds.',
      'Six faces, nine stickers each, one Hungarian inventor.',
    ],
    near: [
      { guesses: ['tetris'], reply: 'A famous puzzle, but that one is Russian, and it falls.' },
      { guesses: ['pyraminx', 'megaminx'], reply: 'Same family, wrong shape.' },
      { guesses: ['cube', 'puzzle cube', 'speed cube'], reply: 'Yes! Give it its proper name.' },
    ],
  },
];
