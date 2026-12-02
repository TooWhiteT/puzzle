import { ensure, integer } from './model.js';

export const SEED_PATTERN = /^[0-9a-f]{32}$/;
export function assertSeed(seed: unknown): asserts seed is string {
  ensure(
    typeof seed === 'string' && SEED_PATTERN.test(seed) && !/^0+$/.test(seed),
    'Invalid 128-bit seed',
  );
}
const rotateLeft = (value: number, bits: number): number =>
  ((value << bits) | (value >>> (32 - bits))) >>> 0;
/** xoshiro128** 1.1: state[1] is the scrambler input. No implicit seed or random source. */
export class Xoshiro128 {
  readonly #state: number[];
  constructor(seed: string) {
    assertSeed(seed);
    this.#state = [0, 8, 16, 24].map((start) => Number.parseInt(seed.slice(start, start + 8), 16));
  }
  nextUint32(): number {
    const [s0 = 0, s1 = 0, s2 = 0, s3 = 0] = this.#state;
    const result = Math.imul(rotateLeft(Math.imul(s1, 5), 7), 9) >>> 0;
    const t = s1 << 9;
    const next2 = s2 ^ s0;
    const next3 = s3 ^ s1;
    this.#state[0] = (s0 ^ next3) >>> 0;
    this.#state[1] = (s1 ^ next2) >>> 0;
    this.#state[2] = (next2 ^ t) >>> 0;
    this.#state[3] = rotateLeft(next3, 11);
    return result;
  }
  nextInt(bound: number): number {
    integer(bound, 1, 2 ** 32, 'random bound');
    const limit = Math.floor(2 ** 32 / bound) * bound;
    let value: number;
    do {
      value = this.nextUint32();
    } while (value >= limit);
    return value % bound;
  }
  getState(): string {
    return this.#state.map((value) => value.toString(16).padStart(8, '0')).join('');
  }
}
