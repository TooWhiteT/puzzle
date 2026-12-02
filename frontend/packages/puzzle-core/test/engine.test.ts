import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  applyStatePatch,
  canonicalize,
  cloneDto,
  createSnapshot,
  maximumWorkspace,
  PuzzleEngine,
  readSnapshot,
  AdjacencyGraph,
  GroupRegistry,
} from '../src/index.js';
import { moveTransaction } from '../src/transaction.js';
import type { CommandResult, GameEvent, PuzzleSnapshot } from '../src/index.js';
import { setup } from './helpers.js';

function applied(result: CommandResult) {
  expect(result.status).toBe('APPLIED');
  if (result.status !== 'APPLIED') throw new Error('Expected applied command');
  return result;
}

describe('M1-06–14 registry, offsets, snap, atomic commands and history', () => {
  it('prefers shared-edge count before size, then size before group ID', () => {
    const { config, definition } = setup({ count: 16, snap: 10 });
    const graph = new AdjacencyGraph(definition);
    for (const [aMembers, bMembers, expected] of [
      [[1, 2, 3, 4], [5, 9, 10], 5],
      [[2], [5, 9], 5],
    ] as const) {
      const occupied = new Set<number>([...aMembers, ...bMembers]);
      const aId = aMembers[0];
      const bId = bMembers[0];
      const groups = [
        { id: aId, pieceIds: aMembers, offset: { x: -5, y: 0 }, anchored: false as const },
        { id: bId, pieceIds: bMembers, offset: { x: 5, y: 0 }, anchored: false as const },
        ...definition.pieces
          .filter(({ id }) => !occupied.has(id))
          .map(({ id }) => ({
            id,
            pieceIds: [id],
            offset: { x: id * 1000, y: id * 1000 },
            anchored: false as const,
          })),
      ];
      const registry = new GroupRegistry(graph, groups, 16);
      const result = moveTransaction(
        registry,
        maximumWorkspace(definition),
        [],
        { type: 'MOVE_GROUP', groupId: 6, targetOffset: { x: 0, y: 0 } },
        config,
        definition,
      );
      expect(result?.groupId).toBe(expected);
      expect(result?.registry.get(expected).offset).toEqual({ x: 5, y: 0 });
      expect(registry.get(6).pieceIds).toEqual([6]); // Staged transaction leaves its source unchanged.
    }
  });
  it('moves + snaps + merges as one patch and undoes geometry without rolling counters back', () => {
    const { engine } = setup();
    const initial = engine.getState();
    const result = applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 514, y: 262 } }),
    );
    expect(result.patch.geometry.removedGroupIds).toEqual([2]);
    expect(engine.getState().groups[0]).toEqual({
      id: 1,
      pieceIds: [1, 2],
      offset: { x: 514, y: 262 },
      anchored: false,
    });
    expect(engine.getSummary().undoDepth).toBe(1);
    expect(engine.getSummary().progress.basisPoints).toBe(3333);
    expect(applyStatePatch(initial, result.patch)).toEqual(engine.getState());
    applied(engine.undo());
    expect(engine.getState().groups).toEqual(initial.groups);
    expect(engine.getSummary().revision).toBe('2');
    expect(engine.getSummary().statistics).toEqual({ moves: 1, undos: 1, merges: 1 });
  });
  it('includes the exact distance boundary, excludes non-neighbors and never chains loose snaps', () => {
    const { engine, initial, config, definition } = setup({ snap: 10 });
    const layout = {
      ...initial,
      offsets: [
        { pieceId: 1, offset: { x: 1000, y: 1000 } },
        { pieceId: 2, offset: { x: 0, y: 0 } },
        { pieceId: 3, offset: { x: 9, y: 0 } },
        { pieceId: 4, offset: { x: 500, y: 500 } },
      ],
    };
    const game = new PuzzleEngine(config, definition, layout);
    applied(game.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -10, y: 0 } }));
    expect(game.getState().groups.map((group) => group.pieceIds)).toEqual([[1, 2], [3], [4]]);
    applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: initial.offsets[3]?.offset }),
    );
    expect(engine.getSummary().groupCount).toBe(4);
  });
  it('ties by group ID and preserves the larger group ID on later merges', () => {
    const { config, definition, initial } = setup({ snap: 10 });
    const game = new PuzzleEngine(config, definition, {
      ...initial,
      offsets: [
        { pieceId: 1, offset: { x: 100, y: 100 } },
        { pieceId: 2, offset: { x: -5, y: 0 } },
        { pieceId: 3, offset: { x: 5, y: 0 } },
        { pieceId: 4, offset: { x: 500, y: 500 } },
      ],
    });
    applied(game.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 } }));
    expect(game.getState().groups[0]?.pieceIds).toEqual([1, 2]);
    expect(game.getState().groups[0]?.offset.x).toBe(-5);
    const other = setup({ snap: 0 });
    applied(
      other.engine.execute({ type: 'MOVE_GROUP', groupId: 2, targetOffset: { x: 1028, y: 524 } }),
    );
    applied(
      other.engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 1028, y: 524 } }),
    );
    expect(other.engine.getState().groups.find((group) => group.id === 2)?.pieceIds).toEqual([
      1, 2, 4,
    ]);
  });
  it('expands by original-image quarters, clamps the whole group and restores workspace on undo', () => {
    const base = setup();
    const w = base.definition.logicalWidth;
    const h = base.definition.logicalHeight;
    const { engine } = setup({
      aligned: true,
      snap: 0,
      workspace: { minX: 0, minY: 0, maxX: w, maxY: h },
    });
    applied(engine.execute({ type: 'MOVE_GROUP', groupId: 4, targetOffset: { x: 100, y: 100 } }));
    expect(engine.getState().workspace).toEqual({
      minX: 0,
      minY: 0,
      maxX: w + w / 4,
      maxY: h + h / 4,
    });
    applied(engine.undo());
    expect(engine.getState().workspace).toEqual({ minX: 0, minY: 0, maxX: w, maxY: h });
    applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 4, targetOffset: { x: 2 ** 24, y: 2 ** 24 } }),
    );
    const maximum = maximumWorkspace(base.definition);
    const group = engine.getState().groups.find(({ id }) => id === 4);
    expect(group?.offset).toEqual({ x: maximum.maxX - w, y: maximum.maxY - h });
    engine.assertInvariants();
  });
  it('keeps exactly the latest 50 effective entries and restores their entire usable history', () => {
    const { engine, config, definition, initial } = setup({ snap: 0 });
    for (let i = 1; i <= 60; i += 1)
      applied(
        engine.execute({
          type: 'MOVE_GROUP',
          groupId: 1,
          targetOffset: { x: -1000 * i, y: 10000 },
        }),
      );
    const loaded = new PuzzleEngine(config, definition, initial);
    loaded.restore(engine.serialize());
    expect(loaded.getSummary().undoDepth).toBe(50);
    for (let i = 0; i < 50; i += 1) applied(loaded.undo());
    expect(loaded.getState().groups[0]?.offset).toEqual({ x: -10000, y: 10000 });
    expect(loaded.undo()).toMatchObject({ status: 'REJECTED', code: 'NO_UNDO_HISTORY' });
    expect(loaded.getSummary().sequence).toBe(110);
  });
  it('ignores invalid/no-op commands and rejects tray movement and unsupported future features', () => {
    const { engine } = setup({ snap: 0 });
    const before = engine.serialize();
    expect(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 257, y: 131 } }),
    ).toEqual({ status: 'NO_OP' });
    for (const command of [
      { type: 'REDO' },
      { type: 'MERGE_GROUP', groupId: 1 },
      { type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0.5, y: 0 } },
      { type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 2 ** 24 + 1, y: 0 } },
      { type: 'UNDO', extra: true },
    ])
      expect(engine.execute(command).status).toBe('REJECTED');
    expect(engine.serialize()).toBe(before);
    const tray = setup({ tray: [1] });
    expect(
      tray.engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 } }),
    ).toMatchObject({ status: 'REJECTED', code: 'GROUP_IN_TRAY' });
    const invalidTray = {
      ...tray.initial,
      offsets: tray.initial.offsets.map((item) =>
        item.pieceId === 4 ? { ...item, offset: { x: 2 ** 24, y: 0 } } : item,
      ),
      tray: [4],
    };
    expect(() => new PuzzleEngine(tray.config, tray.definition, invalidTray)).toThrow('Invalid');
  });
  it('completes only as one connected group, freezes completion and exposes exact progress', () => {
    const { engine } = setup({ aligned: true, snap: 0 });
    const original = engine.getSnapshot();
    const result = applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 } }),
    );
    expect(result.events.at(-1)).toEqual({ type: 'GAME_COMPLETED' });
    expect(engine.getSummary()).toMatchObject({
      groupCount: 1,
      status: 'COMPLETED',
      canUndo: false,
      progress: { numerator: 3, denominator: 3, basisPoints: 10000, completed: true },
    });
    expect(engine.undo()).toMatchObject({ status: 'REJECTED', code: 'GAME_COMPLETED' });
    expect(() => engine.restore(original)).toThrow('frozen');
    expect(readSnapshot(engine.serialize(), engine.config, engine.definition)).toEqual(
      engine.getSnapshot(),
    );
  });
});

describe('M1-15/16 snapshot validation, patches and events', () => {
  it('rejects exhausted counters atomically and refuses missing patch revisions', () => {
    const { engine, config, definition } = setup({ snap: 0 });
    const initial = engine.getSnapshot();
    const state = { ...initial.state, revision: '9223372036854775807', sequence: 2147483647 };
    const exhausted = createSnapshot(initial.definitionHash, initial.configHash, state, [], {
      moves: 1073741824,
      undos: 1073741823,
      merges: 0,
    });
    readSnapshot(exhausted, config, definition);
    engine.restore(exhausted);
    const before = engine.serialize();
    expect(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -1000, y: 1000 } }),
    ).toMatchObject({ status: 'REJECTED', code: 'SEQUENCE_EXHAUSTED' });
    expect(engine.serialize()).toBe(before);
    const other = setup({ snap: 0 });
    const patch = applied(
      other.engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -1000, y: 1000 } }),
    ).patch;
    expect(() => applyStatePatch(engine.getState(), patch)).toThrow('gap');
  });
  it('restores atomically, verifies undo semantics as well as hashes, and rejects corrupt input', () => {
    const { engine } = setup();
    applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -1000, y: 1000 } }),
    );
    const saved = engine.serialize();
    const snapshot = cloneDto(engine.getSnapshot());
    expect(() =>
      engine.restore({ ...snapshot, state: { ...snapshot.state, groups: [] } }),
    ).toThrow();
    expect(engine.serialize()).toBe(saved);
    const badHistory = snapshot.history.map((entry) => ({
      ...entry,
      command: { ...entry.command, targetOffset: { x: 99999, y: 1234 } },
    }));
    const forged: PuzzleSnapshot = createSnapshot(
      snapshot.definitionHash,
      snapshot.configHash,
      snapshot.state,
      badHistory,
      snapshot.statistics,
    );
    expect(() => engine.restore(forged)).toThrow('history');
    expect(engine.serialize()).toBe(saved);
    expect(() =>
      engine.restore(saved.replace('"snapshotVersion":1', '"snapshotVersion":2')),
    ).toThrow('version');
    const reversed = {
      ...snapshot,
      state: { ...snapshot.state, groups: [...snapshot.state.groups].reverse() },
    };
    engine.restore(reversed);
    expect(engine.serialize()).toBe(saved);
  });
  it('delivers immutable low-frequency events after commit and isolates observer failures/reentrancy', () => {
    const { engine } = setup({ snap: 0 });
    const observed: GameEvent[] = [];
    engine.subscribe(() => {
      throw new Error('observer failed');
    });
    engine.subscribe((event) => {
      observed.push(event);
      expect(engine.undo()).toMatchObject({ status: 'REJECTED', code: 'REENTRANT_COMMAND' });
    });
    const result = applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -999, y: -999 } }),
    );
    expect(observed).toEqual(result.events);
    expect(engine.getSummary().sequence).toBe(1);
    expect(Object.isFrozen(result.patch.geometry.upsertGroups[0]?.offset)).toBe(true);
    engine.dispose();
    expect(engine.undo()).toMatchObject({ status: 'REJECTED', code: 'DISPOSED' });
  });
  it('preserves invariants and replicas through reproducible arbitrary moves and undos', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            undo: fc.boolean(),
            id: fc.integer({ min: 1, max: 4 }),
            x: fc.integer({ min: -2000000, max: 2000000 }),
            y: fc.integer({ min: -2000000, max: 2000000 }),
          }),
          { minLength: 1, maxLength: 60 },
        ),
        (operations) => {
          const { engine, config, definition, initial } = setup({ snap: 20 });
          let replica = engine.getState();
          for (const operation of operations) {
            const result = engine.execute(
              operation.undo
                ? { type: 'UNDO' }
                : {
                    type: 'MOVE_GROUP',
                    groupId: operation.id,
                    targetOffset: { x: operation.x, y: operation.y },
                  },
            );
            if (result.status === 'APPLIED') replica = applyStatePatch(replica, result.patch);
            engine.assertInvariants();
            expect(replica).toEqual(engine.getState());
          }
          const restored = new PuzzleEngine(config, definition, initial);
          restored.restore(engine.serialize());
          expect(canonicalize(restored.getSnapshot())).toBe(canonicalize(engine.getSnapshot()));
        },
      ),
      { seed: 11516, numRuns: 60 },
    );
  });
});
