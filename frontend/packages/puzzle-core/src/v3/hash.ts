import { sha256 } from '@noble/hashes/sha2.js';
import { canonicalize, utf8 } from '../canonical.js';
import { ensure } from '../model.js';
export function versionHash(
  domain: 'definition' | 'config' | 'history' | 'state',
  payload: unknown,
  version: 2 | 3,
): string {
  ensure(
    (domain === 'definition' && version === 2) || (domain !== 'definition' && version === 3),
    'Unsupported new hash domain',
  );
  return [...sha256(utf8(`puzzle:${domain}:v${version}\n${canonicalize(payload)}`))]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}
