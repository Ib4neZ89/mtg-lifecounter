/** Returns a float in [0, 1). Injectable for tests. */
export type Rng = () => number;

/** Unbiased integer in [0, n) from the Web Crypto API (rejection sampling). */
function cryptoInt(n: number): number {
  const range = 2 ** 32;
  const limit = range - (range % n);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

/** Integer in [0, n). Without rng it uses the Web Crypto API; with rng (tests) it maps rng() linearly. */
export function randomInt(n: number, rng?: Rng): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  if (!rng) return cryptoInt(n);
  return Math.min(n - 1, Math.floor(rng() * n));
}

export const DICE = [4, 6, 8, 10, 12, 20] as const;

export function rollDie(sides: number, rng?: Rng): number {
  return randomInt(sides, rng) + 1;
}

export type CoinSide = 'heads' | 'tails';

export function flipCoin(rng?: Rng): CoinSide {
  return randomInt(2, rng) === 0 ? 'heads' : 'tails';
}

export function pickIndex(count: number, rng?: Rng): number {
  return randomInt(count, rng);
}
