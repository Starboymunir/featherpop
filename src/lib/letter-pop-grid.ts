// Letter Pop boards.
//
// Shared by the game (the browser rolls a fresh random board each round) and
// by challenges (the SERVER rolls one board and stores its 16 letters, so both
// players get exactly the same letters in the same places).

export const GRID_SIZE = 4;
const CELLS = GRID_SIZE * GRID_SIZE;

// Weighted letter bags (kid-friendly, biased toward word-forming letters).
const VOWELS = "AEIOU";
const isVowel = (ch: string) => VOWELS.includes(ch);
// Vowel frequency ~ English (E/A most common, U least).
const VOWEL_BAG = "EEEEEAAAAOOOIIIU";
// Common consonants weighted up; rare ones (J/X/Q/Z) appear rarely.
const CONSONANT_BAG =
  "RRRTTTNNNSSSLLLDDDGGBBCCMMPPHHFFWWYYKV" + "JXQZ";
const pickFrom = (bag: string) => bag[Math.floor(Math.random() * bag.length)];

// Target 5–7 vowels on a 16-cell board so words are always formable.
const MIN_VOWELS = 5;
const MAX_VOWELS = 7;
// 2×2 quadrant of a cell — used to spread vowels so they're never all boxed
// into one corner.
const quadrantOf = (idx: number) => {
  const r = Math.floor(idx / GRID_SIZE);
  const c = idx % GRID_SIZE;
  return (r < 2 ? 0 : 1) * 2 + (c < 2 ? 0 : 1);
};

/** The cells touching `idx` (sideways, up/down and diagonal). */
export function neighborsOf(idx: number): number[] {
  const r = Math.floor(idx / GRID_SIZE);
  const c = idx % GRID_SIZE;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr,
        nc = c + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      out.push(nr * GRID_SIZE + nc);
    }
  }
  return out;
}

const shuffledNeighborsOf = (idx: number) =>
  neighborsOf(idx).sort(() => Math.random() - 0.5);

export function rollGrid(seedWord?: string): {
  grid: string[];
  seededPath?: number[];
} {
  const grid: (string | null)[] = new Array(CELLS).fill(null);
  let seededPath: number[] | undefined;

  // 1) Place the seeded key word along an adjacent path (fixed cells).
  if (seedWord) {
    const word = seedWord.toUpperCase().replace(/[^A-Z]/g, "");
    if (word.length >= 1 && word.length <= CELLS) {
      for (let tries = 0; tries < 60; tries++) {
        const start = Math.floor(Math.random() * CELLS);
        const path: number[] = [start];
        let ok = true;
        for (let i = 1; i < word.length; i++) {
          const last = path[path.length - 1];
          const next = shuffledNeighborsOf(last).find((n) => !path.includes(n));
          if (next === undefined) {
            ok = false;
            break;
          }
          path.push(next);
        }
        if (ok && path.length === word.length) {
          for (let i = 0; i < word.length; i++) grid[path[i]] = word[i];
          seededPath = path;
          break;
        }
      }
    }
  }

  // 2) Decide which empty cells become vowels: at least one per quadrant, and
  //    at least MIN_VOWELS total, spread out rather than clustered.
  const empties: number[] = [];
  for (let i = 0; i < CELLS; i++) if (grid[i] === null) empties.push(i);
  empties.sort(() => Math.random() - 0.5);

  let vowelCount = 0;
  const quadHasVowel = [false, false, false, false];
  for (let i = 0; i < CELLS; i++) {
    if (grid[i] !== null && isVowel(grid[i]!)) {
      vowelCount++;
      quadHasVowel[quadrantOf(i)] = true;
    }
  }

  const vowelCells = new Set<number>();
  const totalVowels = () => vowelCount + vowelCells.size;
  // Ensure each quadrant has a vowel.
  for (let q = 0; q < 4; q++) {
    if (quadHasVowel[q] || totalVowels() >= MAX_VOWELS) continue;
    const cell = empties.find(
      (e) => quadrantOf(e) === q && !vowelCells.has(e),
    );
    if (cell !== undefined) vowelCells.add(cell);
  }
  // Top up to a random target in [MIN, MAX] for some variety.
  const targetVowels =
    MIN_VOWELS + Math.floor(Math.random() * (MAX_VOWELS - MIN_VOWELS + 1));
  for (const e of empties) {
    if (totalVowels() >= targetVowels) break;
    if (!vowelCells.has(e)) vowelCells.add(e);
  }

  // 3) Fill the rest.
  for (const e of empties) {
    grid[e] = vowelCells.has(e) ? pickFrom(VOWEL_BAG) : pickFrom(CONSONANT_BAG);
  }

  return { grid: grid as string[], seededPath };
}

/**
 * How many different words of 3 to `maxLen` letters can be traced on a board.
 * Used to pick a generous board for a challenge (short paths only, so it is
 * quick: a few thousand paths).
 */
export function countWords(
  grid: string[],
  isWord: (word: string) => boolean,
  maxLen = 5,
): number {
  const seen = new Set<string>();
  const used = new Array<boolean>(CELLS).fill(false);
  const walk = (idx: number, word: string) => {
    if (word.length >= 3 && !seen.has(word) && isWord(word)) seen.add(word);
    if (word.length >= maxLen) return;
    used[idx] = true;
    for (const n of neighborsOf(idx)) {
      if (!used[n]) walk(n, word + grid[n]);
    }
    used[idx] = false;
  };
  for (let i = 0; i < CELLS; i++) walk(i, grid[i]);
  return seen.size;
}
