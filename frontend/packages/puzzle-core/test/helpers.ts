import { createConfig, generateSquare, maximumWorkspace, PuzzleEngine } from '../src/index.js';
import type { Bounds, InitialLayout, PuzzleConfig } from '../src/index.js';

export const SEED = '00000001000000020000000300000004';
export function setup(
  options: {
    count?: number;
    snap?: number;
    aligned?: boolean;
    workspace?: Bounds;
    tray?: readonly number[];
    ratio?: readonly [number, number];
  } = {},
) {
  const config = createConfig({
    imageId: 'fixture-image',
    imageVersion: '1',
    targetPieceCount: options.count ?? 4,
    snapDistanceFp: options.snap ?? 100,
    cutSeed: SEED,
    scatterSeed: SEED,
  });
  const definition = generateSquare(config, options.ratio?.[0] ?? 1, options.ratio?.[1] ?? 1);
  const initial: InitialLayout = {
    offsets: definition.pieces.map(({ id }) => ({
      pieceId: id,
      offset: options.aligned ? { x: 0, y: 0 } : { x: id * 257, y: id * 131 },
    })),
    workspace: options.workspace ?? maximumWorkspace(definition),
    ...(options.tray ? { tray: options.tray } : {}),
  };
  return { config, definition, initial, engine: new PuzzleEngine(config, definition, initial) };
}
export function withConfig(config: PuzzleConfig, patch: Partial<PuzzleConfig>): unknown {
  return { ...config, ...patch };
}
