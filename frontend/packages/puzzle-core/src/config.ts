import { assertSeed } from './random.js';
import { cloneDto } from './canonical.js';
import { deepFreeze, ensure, integer, MAX_COORDINATE, record, VERSIONS } from './model.js';
import type { PuzzleConfig } from './model.js';

const configKeys = [
  'protocolVersion',
  'generatorVersion',
  'prngVersion',
  'hashVersion',
  'imageId',
  'imageVersion',
  'cutStrategy',
  'playMode',
  'ruleMode',
  'targetPieceCount',
  'rotationEnabled',
  'maxUndoSteps',
  'snapDistanceFp',
  'cutSeed',
  'scatterSeed',
] as const;
export function assertConfig(value: unknown): asserts value is PuzzleConfig {
  record(value, configKeys, 'config');
  ensure(
    value.protocolVersion === 1 || value.protocolVersion === 2,
    'Unsupported protocolVersion',
    'UNSUPPORTED_VERSION',
  );
  ensure(
    value.hashVersion === `jcs-sha256-v${value.protocolVersion}`,
    'Unsupported hashVersion',
    'UNSUPPORTED_VERSION',
  );
  for (const key of ['generatorVersion', 'prngVersion'] as const) {
    ensure(value[key] === VERSIONS[key], `Unsupported ${key}`, 'UNSUPPORTED_VERSION');
  }
  ensure(
    value.cutStrategy === 'square' && value.playMode === 'free' && value.ruleMode === 'casual',
    'M1 supports square/free/casual only',
    'UNSUPPORTED_MODE',
  );
  ensure(
    value.rotationEnabled === false && value.maxUndoSteps === 50,
    'Rotation and history policy mismatch',
  );
  for (const key of ['imageId', 'imageVersion'] as const)
    ensure(typeof value[key] === 'string' && (value[key] as string).length > 0, `Invalid ${key}`);
  integer(value.targetPieceCount, 4, 1000, 'targetPieceCount');
  integer(value.snapDistanceFp, 0, MAX_COORDINATE, 'snapDistanceFp');
  assertSeed(value.cutSeed);
  assertSeed(value.scatterSeed);
}
export interface ConfigInput {
  readonly protocolVersion?: 1 | 2;
  readonly imageId: string;
  readonly imageVersion: string;
  readonly targetPieceCount?: number;
  readonly snapDistanceFp: number;
  readonly cutSeed: string;
  readonly scatterSeed: string;
}
export function createConfig(input: ConfigInput): PuzzleConfig {
  const config: PuzzleConfig = {
    protocolVersion: input.protocolVersion ?? 1,
    generatorVersion: VERSIONS.generatorVersion,
    prngVersion: VERSIONS.prngVersion,
    hashVersion: input.protocolVersion === 2 ? 'jcs-sha256-v2' : VERSIONS.hashVersion,
    imageId: input.imageId,
    imageVersion: input.imageVersion,
    cutStrategy: 'square',
    playMode: 'free',
    ruleMode: 'casual',
    targetPieceCount: input.targetPieceCount ?? 64,
    rotationEnabled: false,
    maxUndoSteps: 50,
    snapDistanceFp: input.snapDistanceFp,
    cutSeed: input.cutSeed,
    scatterSeed: input.scatterSeed,
  };
  assertConfig(config);
  return deepFreeze(cloneDto(config));
}
