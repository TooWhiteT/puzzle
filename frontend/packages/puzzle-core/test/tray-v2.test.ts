import { describe, expect, it } from 'vitest';
import {
  applyStatePatch,
  createConfig,
  createSnapshot,
  generateSquare,
  PuzzleEngine,
  readCommand,
  readSnapshot,
} from '../src/index.js';
import type { CommandResult, PuzzleSnapshot } from '../src/index.js';

function game() {
  const seed = '00000001000000020000000300000004';
  const config = createConfig({
    protocolVersion: 2,
    imageId: 'tray-test',
    imageVersion: '1',
    targetPieceCount: 4,
    snapDistanceFp: 100,
    cutSeed: seed,
    scatterSeed: seed,
  });
  const definition = generateSquare(config, 1, 1);
  const initial = {
    offsets: definition.pieces.map(({ id }) => ({ pieceId: id, offset: { x: 0, y: 0 } })),
    tray: [3, 1, 4, 2],
    workspace: { minX: 0, minY: 0, maxX: definition.logicalWidth, maxY: definition.logicalHeight },
  };
  return { engine: new PuzzleEngine(config, definition, initial), config, definition, initial };
}
function applied(result: CommandResult) {
  expect(result.status).toBe('APPLIED');
  if (result.status !== 'APPLIED') throw new Error('Expected transaction');
  return result;
}
describe('M2-15 prerequisite: versioned atomic tray commands', () => {
  it('places/snaps/merges once, restores the exact tray index and never permits group return', () => {
    const { engine, config, definition, initial } = game();
    let replica = engine.getState();
    for (const command of [
      { type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } },
      { type: 'PLACE_FROM_TRAY', pieceId: 2, targetOffset: { x: 60, y: 80 } },
    ]) {
      const result = applied(engine.execute(command));
      replica = applyStatePatch(replica, result.patch);
      expect(replica).toEqual(engine.getState());
    }
    expect(engine.getState().tray).toEqual([3, 4]);
    expect(engine.getState().groups[0]?.pieceIds).toEqual([1, 2]);
    const before = engine.serialize();
    expect(engine.execute({ type: 'RETURN_TO_TRAY', pieceId: 1 })).toMatchObject({
      status: 'REJECTED',
      code: 'ONLY_SINGLE_PIECE',
    });
    expect(engine.serialize()).toBe(before);
    applied(engine.undo());
    expect(engine.getState().tray).toEqual([3, 4, 2]);
    applied(engine.execute({ type: 'RETURN_TO_TRAY', pieceId: 1 }));
    expect(engine.getState().tray).toEqual([3, 4, 2, 1]);
    const restored = new PuzzleEngine(config, definition, initial);
    restored.restore(engine.serialize());
    applied(restored.undo());
    expect(restored.getState().tray).toEqual([3, 4, 2]);
    applied(restored.undo());
    expect(restored.getState().tray).toEqual(initial.tray);
    expect(restored.getSummary().statistics).toEqual({ moves: 3, undos: 3, merges: 1 });
    restored.assertInvariants();
  });
  it('rejects mixed versions and forged tray history atomically; no-op consumes no sequence', () => {
    const { engine, config, definition } = game();
    expect(engine.execute({ type: 'RETURN_TO_TRAY', pieceId: 1 })).toEqual({ status: 'NO_OP' });
    expect(engine.getState().sequence).toBe(0);
    expect(() => readCommand({ type: 'RETURN_TO_TRAY', pieceId: 1 }, 1)).toThrow('Unsupported');
    applied(
      engine.execute({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: -100, y: 0 } }),
    );
    const saved = engine.serialize();
    const snapshot = engine.getSnapshot();
    const corrupt = createSnapshot(
      snapshot.definitionHash,
      snapshot.configHash,
      snapshot.state,
      snapshot.history.map((entry) => ({
        ...entry,
        inversePatch: { ...entry.inversePatch, tray: [1, 4, 3, 2] },
      })),
      snapshot.statistics,
      2,
    );
    expect(() => engine.restore(corrupt)).toThrow('history');
    expect(engine.serialize()).toBe(saved);
    const mixed: PuzzleSnapshot = { ...snapshot, snapshotVersion: 1 };
    expect(() => readSnapshot(mixed, config, definition)).toThrow('version');
    expect(
      engine.execute({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } }),
    ).toMatchObject({ status: 'REJECTED', code: 'PIECE_NOT_IN_TRAY' });
    applied(engine.undo());
    expect(engine.getState().workspace.minX).toBe(0);
  });
  it('completion is one place transaction and terminal commands remain frozen', () => {
    const { engine } = game();
    for (const id of [1, 2, 3, 4])
      applied(
        engine.execute({ type: 'PLACE_FROM_TRAY', pieceId: id, targetOffset: { x: 0, y: 0 } }),
      );
    expect(engine.getSummary().status).toBe('COMPLETED');
    expect(engine.getState().tray).toEqual([]);
    expect(engine.getState().sequence).toBe(4);
    expect(engine.undo()).toMatchObject({ status: 'REJECTED', code: 'GAME_COMPLETED' });
    expect(readSnapshot(engine.serialize(), engine.config, engine.definition)).toEqual(
      engine.getSnapshot(),
    );
  });
  it('retains exactly 50 transfer transactions across restore and restores their tray order', () => {
    const { engine, config, definition, initial } = game();
    let retainedBase = engine.getState();
    for (let index = 0; index < 60; index += 1) {
      applied(
        engine.execute(
          index % 2 === 0
            ? { type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: -100, y: 0 } }
            : { type: 'RETURN_TO_TRAY', pieceId: 1 },
        ),
      );
      if (index === 9) retainedBase = engine.getState();
    }
    expect(engine.getSnapshot().history.length).toBe(50);
    const restored = new PuzzleEngine(config, definition, initial);
    restored.restore(engine.serialize());
    for (let index = 0; index < 50; index += 1) applied(restored.undo());
    expect(restored.getState().tray).toEqual(retainedBase.tray);
    expect(restored.getState().groups).toEqual(retainedBase.groups);
    expect(restored.getState().workspace).toEqual(retainedBase.workspace);
    expect(restored.getState().sequence).toBe(110);
    expect(restored.getSummary().statistics).toEqual({ moves: 60, undos: 50, merges: 0 });
    expect(restored.undo()).toMatchObject({ status: 'REJECTED', code: 'NO_UNDO_HISTORY' });
  });
});
