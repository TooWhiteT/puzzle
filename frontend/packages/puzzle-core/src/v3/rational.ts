import { ensure } from '../model.js';
import { roundRatio } from '../numeric.js';
export interface Rational {
  readonly n: bigint;
  readonly d: bigint;
}
export function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) {
    const r = a % b;
    a = b;
    b = r;
  }
  return a;
}
export function rat(n: bigint, d = 1n): Rational {
  ensure(d !== 0n, 'Zero denominator');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
export const addR = (a: Rational, b: Rational) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const subR = (a: Rational, b: Rational) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mulR = (a: Rational, b: Rational) => rat(a.n * b.n, a.d * b.d);
export const divR = (a: Rational, b: Rational) => rat(a.n * b.d, a.d * b.n);
export const cmpR = (a: Rational, b: Rational) => a.n * b.d - b.n * a.d;
export const roundR = (a: Rational) => Number(roundRatio(a.n, a.d));
export const encodeR = (a: Rational) => `${a.n}/${a.d}`;
export function decodeR(s: string): Rational {
  ensure(/^-?(0|[1-9][0-9]*)\/[1-9][0-9]*$/.test(s), 'Invalid rational');
  const [n, d] = s.split('/');
  ensure(n !== undefined && d !== undefined, 'Missing rational');
  const v = rat(BigInt(n), BigInt(d));
  ensure(encodeR(v) === s, 'Noncanonical rational');
  return v;
}
