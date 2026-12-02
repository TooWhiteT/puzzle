import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateSquare, PuzzleEngine, readSnapshot } from '../src/index.js';
import type {
  InitialLayout,
  PuzzleCommand,
  PuzzleConfig,
  PuzzleDefinition,
  PuzzleSnapshot,
} from '../src/index.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../../../protocol/fixtures/core-v1/golden.json', import.meta.url),
    'utf8',
  ),
) as {
  config: PuzzleConfig;
  definition: PuzzleDefinition;
  initial: InitialLayout;
  trace: { command: PuzzleCommand | null; snapshot: PuzzleSnapshot }[];
};
describe('M1-17 independent Golden command outcomes', () => {
  it('matches hand-labelled geometry, every atomic snapshot, undo and completion', () => {
    expect(generateSquare(fixture.config, 1, 1)).toEqual(fixture.definition);
    const engine = new PuzzleEngine(fixture.config, fixture.definition, fixture.initial);
    for (const frame of fixture.trace) {
      if (frame.command) expect(engine.execute(frame.command).status).toBe('APPLIED');
      expect(JSON.parse(engine.serialize())).toEqual(frame.snapshot);
      expect(readSnapshot(frame.snapshot, fixture.config, fixture.definition)).toEqual(
        frame.snapshot,
      );
      engine.assertInvariants();
    }
    expect(engine.undo()).toMatchObject({ status: 'REJECTED', code: 'GAME_COMPLETED' });
  });
});
