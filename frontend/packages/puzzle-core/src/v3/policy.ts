import { cloneDto, parseCoreJson } from '../canonical.js';
import { deepFreeze, ensure, integer, record } from '../model.js';
import { roundRatio } from '../numeric.js';
import { assertSeed } from '../random.js';
import type {
  Assistance,
  ConfigV3,
  Cut,
  GameDefinition,
  GroupV3,
  Play,
  Rule,
  Scatter,
} from './types.js';

export const CUTS: readonly Cut[] = ['square', 'classic', 'geometric-template', 'voronoi'];
export const PLAYS: readonly Play[] = ['fixed', 'free', 'mixed'];
export const RULES: readonly Rule[] = ['casual', 'classic', 'challenge', 'expert'];
export const SCATTERS: readonly Scatter[] = ['random', 'grid', 'mixed', 'tray'];
export function integerSqrt(n: bigint): bigint {
  ensure(n >= 0n, 'Negative square root');
  if (n < 2n) return n;
  let a = n,
    b = (a + 1n) / 2n;
  while (b < a) {
    a = b;
    b = (a + n / a) / 2n;
  }
  return a;
}
export function averageScale(d: GameDefinition): number {
  return Number(
    integerSqrt((BigInt(d.logicalWidth) * BigInt(d.logicalHeight)) / BigInt(d.actualPieceCount)),
  );
}
export const recommendedScatter = (n: number): Scatter =>
  n <= 100 ? 'random' : n <= 256 ? 'grid' : n <= 500 ? 'mixed' : 'tray';
export function snapForRule(d: GameDefinition, rule: Rule): number {
  const p = { casual: 12, classic: 8, challenge: 8, expert: 4 }[rule];
  return Math.max(1, Number(roundRatio(BigInt(averageScale(d)) * BigInt(p), 100n)));
}
export function cutOf(d: GameDefinition): Cut {
  return {
    'square-grid-v1': 'square',
    'classic-grid-v1': 'classic',
    'template-tiling-v1': 'geometric-template',
    'voronoi-halfplane-v1': 'voronoi',
  }[d.generatorVersion] as Cut;
}
export interface ConfigInputV3 {
  readonly imageId: string;
  readonly imageVersion: string;
  readonly targetPieceCount?: number;
  readonly cutStrategy?: Cut;
  readonly playMode?: Play;
  readonly ruleMode?: Rule;
  readonly scatterMode?: Scatter;
  readonly cutSeed: string;
  readonly scatterSeed: string;
  readonly timeLimitSeconds?: number;
}
export function createConfigV3(input: ConfigInputV3, d: GameDefinition): ConfigV3 {
  const rule = input.ruleMode ?? 'casual';
  ensure(RULES.includes(rule), 'Unsupported rule');
  const ref = Math.max(60, 6 * d.actualPieceCount) * 1000;
  ensure(
    rule === 'challenge' || input.timeLimitSeconds === undefined,
    'Only challenge has a time limit',
  );
  if (input.timeLimitSeconds !== undefined)
    integer(input.timeLimitSeconds, 60, 86400, 'time limit seconds');
  const config: ConfigV3 = {
    protocolVersion: 3,
    hashVersion: 'jcs-sha256-v3',
    generatorVersion: d.generatorVersion,
    prngVersion: 'xoshiro128ss-v1',
    ruleVersion: 'rules-v1',
    scatterVersion: 'scatter-v1',
    scoringVersion: 'local-score-v1',
    imageId: input.imageId,
    imageVersion: input.imageVersion,
    targetPieceCount: input.targetPieceCount ?? d.targetPieceCount,
    cutStrategy: input.cutStrategy ?? cutOf(d),
    playMode: input.playMode ?? 'free',
    ruleMode: rule,
    scatterMode: input.scatterMode ?? recommendedScatter(d.actualPieceCount),
    cutSeed: input.cutSeed,
    scatterSeed: input.scatterSeed,
    rotationEnabled: false,
    maxUndoSteps: 50,
    snapDistanceFp: snapForRule(d, rule),
    referenceTimeMs: ref,
    timeLimitMs: rule === 'challenge' ? (input.timeLimitSeconds ?? (2 * ref) / 1000) * 1000 : null,
  };
  const result = readConfigV3(config);
  validateConfigDefinition(result, d);
  return result;
}
const CONFIG_KEYS = [
  'protocolVersion',
  'hashVersion',
  'generatorVersion',
  'prngVersion',
  'ruleVersion',
  'scatterVersion',
  'scoringVersion',
  'imageId',
  'imageVersion',
  'cutStrategy',
  'playMode',
  'ruleMode',
  'scatterMode',
  'targetPieceCount',
  'rotationEnabled',
  'maxUndoSteps',
  'cutSeed',
  'scatterSeed',
  'snapDistanceFp',
  'referenceTimeMs',
  'timeLimitMs',
];
export function readConfigV3(input: unknown): ConfigV3 {
  const v = typeof input === 'string' ? parseCoreJson(input) : cloneDto(input);
  record(v, CONFIG_KEYS, 'config v3');
  ensure(
    v.protocolVersion === 3 &&
      v.hashVersion === 'jcs-sha256-v3' &&
      v.prngVersion === 'xoshiro128ss-v1' &&
      v.ruleVersion === 'rules-v1' &&
      v.scatterVersion === 'scatter-v1' &&
      v.scoringVersion === 'local-score-v1',
    'Unsupported v3 versions',
    'UNSUPPORTED_VERSION',
  );
  ensure(
    CUTS.includes(v.cutStrategy as Cut) &&
      PLAYS.includes(v.playMode as Play) &&
      RULES.includes(v.ruleMode as Rule) &&
      SCATTERS.includes(v.scatterMode as Scatter),
    'Unsupported v3 mode',
    'UNSUPPORTED_MODE',
  );
  ensure(
    ['square-grid-v1', 'classic-grid-v1', 'template-tiling-v1', 'voronoi-halfplane-v1'].includes(
      String(v.generatorVersion),
    ),
    'Unsupported generator',
  );
  ensure(v.rotationEnabled === false && v.maxUndoSteps === 50, 'Invalid rotation/history policy');
  for (const k of ['imageId', 'imageVersion'])
    ensure(
      typeof v[k] === 'string' && v[k].length > 0 && v[k].length <= 512,
      'Invalid image reference',
    );
  integer(v.targetPieceCount, 4, 1000, 'target');
  integer(v.snapDistanceFp, 1, 16777216, 'snap');
  integer(v.referenceTimeMs, 60000, 6000000, 'reference time');
  assertSeed(v.cutSeed);
  assertSeed(v.scatterSeed);
  if (v.ruleMode === 'challenge') {
    integer(v.timeLimitMs, 60000, 86400000, 'time limit');
    ensure(v.timeLimitMs % 1000 === 0, 'Time limit must be integer seconds');
  } else ensure(v.timeLimitMs === null, 'Unexpected time limit');
  return deepFreeze(v as unknown as ConfigV3);
}
export function validateConfigDefinition(c: ConfigV3, d: GameDefinition): void {
  ensure(
    c.generatorVersion === d.generatorVersion &&
      c.cutStrategy === cutOf(d) &&
      c.targetPieceCount === d.targetPieceCount,
    'Config/definition mismatch',
  );
  ensure(
    c.snapDistanceFp === snapForRule(d, c.ruleMode) &&
      c.referenceTimeMs === Math.max(60, 6 * d.actualPieceCount) * 1000,
    'Derived rule parameters mismatch',
  );
  if (d.protocolVersion === 2) ensure(c.cutSeed === d.generation.cutSeed, 'Cut seed mismatch');
}
export function assistanceAllowed(rule: Rule, assistance: Assistance): boolean {
  return assistance === 'preview'
    ? rule !== 'expert'
    : assistance === 'ghost'
      ? rule === 'casual' || rule === 'classic'
      : true;
}
export function gameProgress(
  d: GameDefinition,
  groups: readonly GroupV3[],
  tray: readonly number[],
  play: Play,
) {
  const locked = groups.filter((g) => g.anchored).reduce((n, g) => n + g.pieceIds.length, 0),
    denominator = play === 'free' ? d.actualPieceCount - 1 : d.actualPieceCount,
    numerator = play === 'free' ? d.actualPieceCount - groups.length : locked;
  const completed =
    tray.length === 0 && (play === 'free' ? groups.length === 1 : locked === d.actualPieceCount);
  return deepFreeze({
    numerator,
    denominator,
    basisPoints: completed ? 10000 : Math.min(9999, Math.floor((numerator * 10000) / denominator)),
    completed,
  });
}
export function localScore(c: ConfigV3, n: number, elapsedMs: number): number {
  integer(n, 4, 1000, 'score count');
  integer(elapsedMs, 0, Number.MAX_SAFE_INTEGER, 'elapsed');
  const cut = { classic: 10000, square: 11000, 'geometric-template': 12000, voronoi: 13000 }[
      c.cutStrategy
    ],
    rule = { casual: 10000, classic: 11000, challenge: 13000, expert: 15000 }[c.ruleMode];
  const ref = BigInt(c.referenceTimeMs),
    time = BigInt(elapsedMs),
    num = BigInt(n) * 10n * BigInt(cut) * BigInt(rule) * (13n * ref + 7n * time),
    den = 100000000n * 10n * (ref + time);
  const result = Number(roundRatio(num, den));
  integer(result, 0, Number.MAX_SAFE_INTEGER, 'score');
  return result;
}
