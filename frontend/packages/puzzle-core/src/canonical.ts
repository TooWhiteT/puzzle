import { sha256 } from '@noble/hashes/sha2.js';
import { ensure } from './model.js';

export type HashDomain = 'definition' | 'config' | 'history' | 'state';
const MAX_JSON_DEPTH = 64;
const MAX_JSON_CHARS = 16 * 1024 * 1024;

/** Pure ES UTF-8 encoding, rejecting lone surrogates rather than replacing them. */
export function utf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const low = text.charCodeAt(++i);
      ensure(low >= 0xdc00 && low <= 0xdfff, 'Unpaired Unicode surrogate');
      code = 0x10000 + ((code - 0xd800) << 10) + low - 0xdc00;
    } else ensure(code < 0xdc00 || code > 0xdfff, 'Unpaired Unicode surrogate');
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >>> 6), 0x80 | (code & 63));
    else if (code < 0x10000)
      bytes.push(0xe0 | (code >>> 12), 0x80 | ((code >>> 6) & 63), 0x80 | (code & 63));
    else
      bytes.push(
        0xf0 | (code >>> 18),
        0x80 | ((code >>> 12) & 63),
        0x80 | ((code >>> 6) & 63),
        0x80 | (code & 63),
      );
  }
  return Uint8Array.from(bytes);
}

/** RFC8785 for the Game Core integer-only JSON subset. Object keys use UTF-16 order. */
export function canonicalize(value: unknown): string {
  const ancestors = new Set<object>();
  const encode = (item: unknown, depth: number): string => {
    ensure(depth <= MAX_JSON_DEPTH, 'JSON nesting limit exceeded');
    if (item === null) return 'null';
    if (typeof item === 'string') {
      utf8(item);
      return JSON.stringify(item);
    }
    if (typeof item === 'boolean') return item ? 'true' : 'false';
    if (typeof item === 'number') {
      ensure(Number.isSafeInteger(item), 'JSON number must be a safe integer');
      return Object.is(item, -0) ? '0' : JSON.stringify(item);
    }
    ensure(typeof item === 'object', 'Unsupported JSON value');
    ensure(!ancestors.has(item), 'Cyclic JSON value');
    ancestors.add(item);
    let result: string;
    if (Array.isArray(item)) {
      ensure(
        item.every((_, i) => Object.hasOwn(item, i)) && Object.keys(item).length === item.length,
        'Sparse or extended JSON array',
      );
      result = '[' + item.map((child) => encode(child, depth + 1)).join(',') + ']';
    } else {
      const prototype: unknown = Object.getPrototypeOf(item);
      ensure(prototype === null || prototype === Object.prototype, 'JSON object must be plain');
      const object = item as Record<string, unknown>;
      ensure(Object.getOwnPropertySymbols(item).length === 0, 'JSON symbols are unsupported');
      result =
        '{' +
        Object.keys(object)
          .sort()
          .map((key) => {
            const descriptor = Object.getOwnPropertyDescriptor(item, key);
            ensure(descriptor && 'value' in descriptor, 'JSON accessors are unsupported');
            return encode(key, depth + 1) + ':' + encode(object[key], depth + 1);
          })
          .join(',') +
        '}';
    }
    ancestors.delete(item);
    return result;
  };
  return encode(value, 0);
}

/** Parse decimal numbers exactly before any Number conversion (1.000...001 is not integer 1). */
function parseInteger(raw: string): number {
  const match = /^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(raw);
  ensure(match, 'Invalid JSON number');
  const fraction = match[3] ?? '';
  let digits = ((match[2] ?? '') + fraction).replace(/^0+/, '');
  if (digits.length === 0) return 0;
  const exponent = Number(match[4] ?? '0');
  ensure(Number.isSafeInteger(exponent), 'JSON number exceeds integer range');
  const scale = exponent - fraction.length;
  if (scale >= 0) {
    ensure(digits.length + scale <= 16, 'JSON number exceeds safe integer range');
    digits += '0'.repeat(scale);
  } else {
    const zeros = /0*$/.exec(digits)?.[0].length ?? 0;
    ensure(zeros >= -scale, 'JSON number must be an integer');
    digits = digits.slice(0, digits.length + scale);
  }
  const exact = BigInt((match[1] ?? '') + digits);
  ensure(
    exact >= -9007199254740991n && exact <= 9007199254740991n,
    'JSON number exceeds safe integer range',
  );
  return Number(exact);
}

/** Strict JSON boundary: duplicate keys and lossy integer parsing are forbidden. */
export function parseCoreJson(text: string): unknown {
  ensure(typeof text === 'string' && text.length <= MAX_JSON_CHARS, 'JSON input limit exceeded');
  let position = 0;
  const space = () => {
    while (' \t\r\n'.includes(text[position] ?? '\0')) position += 1;
  };
  const string = (): string => {
    const start = position++;
    while (position < text.length) {
      const char = text[position++];
      if (char === '\\') position += 1;
      else if (char === '"') {
        let result: unknown;
        try {
          result = JSON.parse(text.slice(start, position));
        } catch {
          ensure(false, 'Invalid JSON string');
        }
        ensure(typeof result === 'string', 'Invalid JSON string');
        utf8(result);
        return result;
      }
    }
    throw new SyntaxError('Unterminated JSON string');
  };
  const value = (depth: number): unknown => {
    ensure(depth <= MAX_JSON_DEPTH, 'JSON nesting limit exceeded');
    space();
    const char = text[position];
    if (char === '"') return string();
    if (char === '{') {
      position += 1;
      space();
      const result = Object.create(null) as Record<string, unknown>;
      if (text[position] === '}') {
        position += 1;
        return result;
      }
      while (position < text.length) {
        ensure(text[position] === '"', 'Expected JSON property');
        const key = string();
        ensure(!Object.hasOwn(result, key), 'Duplicate JSON property');
        space();
        ensure(text[position++] === ':', 'Expected JSON colon');
        result[key] = value(depth + 1);
        space();
        const next = text[position++];
        if (next === '}') return result;
        ensure(next === ',', 'Expected JSON object separator');
        space();
      }
    } else if (char === '[') {
      position += 1;
      space();
      const result: unknown[] = [];
      if (text[position] === ']') {
        position += 1;
        return result;
      }
      while (position < text.length) {
        result.push(value(depth + 1));
        space();
        const next = text[position++];
        if (next === ']') return result;
        ensure(next === ',', 'Expected JSON array separator');
        space();
      }
    } else {
      for (const [literal, result] of [
        ['true', true],
        ['false', false],
        ['null', null],
      ] as const) {
        if (text.startsWith(literal, position)) {
          position += literal.length;
          return result;
        }
      }
      const number = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(
        text.slice(position),
      )?.[0];
      ensure(number, 'Invalid JSON value');
      position += number.length;
      return parseInteger(number);
    }
    throw new SyntaxError('Unterminated JSON container');
  };
  const result = value(0);
  space();
  ensure(position === text.length, 'Trailing JSON content');
  return result;
}
export function domainHash(domain: HashDomain, payload: unknown, version: 1 | 2 = 1): string {
  ensure(
    version === 1 || (version === 2 && domain !== 'definition'),
    'Unsupported hash domain version',
    'UNSUPPORTED_VERSION',
  );
  return [...sha256(utf8(`puzzle:${domain}:v${version}\n${canonicalize(payload)}`))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
export function cloneDto<T>(value: T): T {
  return parseCoreJson(canonicalize(value)) as T;
}
