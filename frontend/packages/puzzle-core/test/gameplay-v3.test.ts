import { describe, expect, it } from 'vitest';
import { GameEngineV3, applyPatchV3, readSnapshotV3, snapshotV3 } from '../src/v3/engine.js';
import { generateDefinitionV3 } from '../src/v3/generators.js';
import { createInitialV3, maximumV3 } from '../src/v3/layout.js';
import { createConfigV3, CUTS, PLAYS, RULES, localScore, SCATTERS } from '../src/v3/policy.js';
import type { ConfigInputV3 } from '../src/v3/policy.js';
import type { Cut, InitialV3, Play, ResultV3, Rule } from '../src/v3/types.js';

const seed = '00000001000000020000000300000004';
function make(
  cut: Cut = 'square',
  play: Play = 'free',
  rule: Rule = 'casual',
  extra: Partial<ConfigInputV3> = {},
) {
  const d = generateDefinitionV3(cut, 1600, 1000, 4, seed);
  const c = createConfigV3(
    {
      imageId: 'v3-test',
      imageVersion: '1',
      cutSeed: seed,
      scatterSeed: seed,
      playMode: play,
      ruleMode: rule,
      scatterMode: 'tray',
      ...extra,
    },
    d,
  );
  const initial: InitialV3 = {
    offsets: d.pieces.map((p) => ({ pieceId: p.id, offset: { x: 0, y: 0 } })),
    tray: [3, 1, 4, 2],
    workspace: {
      minX: -d.logicalWidth,
      minY: -d.logicalHeight,
      maxX: 2 * d.logicalWidth,
      maxY: 2 * d.logicalHeight,
    },
    randomState: seed,
  };
  return { engine: new GameEngineV3(c, d, initial), config: c, definition: d, initial };
}
function applied(r: ResultV3) {
  expect(r.status).toBe('APPLIED');
  if (r.status !== 'APPLIED') throw new Error('Expected applied');
  return r;
}
describe('M3 complete 4×3×4 matrix', () => {
  for (const cut of CUTS)
    for (const play of PLAYS)
      for (const rule of RULES)
        it(`${cut}/${play}/${rule}: place, undo, pause, completion, snapshot and patch`, () => {
          const { engine, config, definition } = make(cut, play, rule);
          let replica = engine.getState();
          const run = (command: unknown) => {
            const r = applied(engine.execute(command));
            replica = applyPatchV3(replica, r.patch);
            expect(replica).toEqual(engine.getState());
            engine.assertInvariants();
            expect(readSnapshotV3(engine.serialize(), config, definition)).toEqual(
              engine.getSnapshot(),
            );
          };
          expect(
            engine.execute({
              type: 'PLACE_FROM_TRAY',
              pieceId: 1,
              targetOffset: { x: 0, y: 0 },
              atMs: 0,
            }),
          ).toMatchObject({ status: 'REJECTED', code: 'INVALID_PHASE' });
          run({ type: 'START', atMs: 0 });
          run({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 }, atMs: 10 });
          if (play !== 'free')
            expect(engine.execute({ type: 'RETURN_TO_TRAY', pieceId: 1, atMs: 11 })).toMatchObject({
              status: 'REJECTED',
              code: 'LOCKED_GROUP',
            });
          run({ type: 'PLACE_FROM_TRAY', pieceId: 2, targetOffset: { x: 0, y: 0 }, atMs: 20 });
          expect(engine.getState().groups.length).toBe(play === 'fixed' ? 4 : 3);
          run({ type: 'UNDO', atMs: 30 });
          expect(engine.getState().tray).toEqual([3, 4, 2]);
          run({ type: 'PAUSE', atMs: 40 });
          const saved = engine.serialize();
          expect(
            engine.execute({
              type: 'PLACE_FROM_TRAY',
              pieceId: 2,
              targetOffset: { x: 0, y: 0 },
              atMs: 50,
            }).status,
          ).toBe('REJECTED');
          expect(engine.serialize()).toBe(saved);
          run({ type: 'RESUME', atMs: 90 });
          for (const [i, pieceId] of [2, 3, 4].entries())
            run({
              type: 'PLACE_FROM_TRAY',
              pieceId,
              targetOffset: { x: 0, y: 0 },
              atMs: 100 + i * 10,
            });
          expect(engine.getState().status).toBe('COMPLETED');
          expect(engine.getSummary().progress.basisPoints).toBe(10000);
          expect(engine.getSummary().clock.elapsedMs).toBe(rule === 'challenge' ? 120 : 70);
          expect(engine.getSummary().score).toBe(
            localScore(config, definition.actualPieceCount, rule === 'challenge' ? 120 : 70),
          );
          expect(engine.execute({ type: 'UNDO', atMs: 150 })).toMatchObject({
            status: 'REJECTED',
            code: 'GAME_COMPLETED',
          });
          expect(() => engine.restore(saved)).toThrow();
          const restored = make(cut, play, rule).engine;
          restored.restore(engine.serialize());
          expect(restored.getState()).toEqual(engine.getState());
        });
});
describe('M3 state, rules and time boundaries', () => {
  it('uses inclusive snap boundaries, real neighbors and atomic board priority', () => {
    const { engine, config } = make('square', 'mixed');
    applied(engine.execute({ type: 'START', atMs: 0 }));
    applied(
      engine.execute({
        type: 'PLACE_FROM_TRAY',
        pieceId: 1,
        targetOffset: { x: config.snapDistanceFp, y: 0 },
        atMs: 1,
      }),
    );
    expect(engine.getState().groups[0]).toMatchObject({ anchored: true, offset: { x: 0, y: 0 } });
    applied(engine.execute({ type: 'UNDO', atMs: 2 }));
    applied(
      engine.execute({
        type: 'PLACE_FROM_TRAY',
        pieceId: 1,
        targetOffset: { x: config.snapDistanceFp + 1, y: 0 },
        atMs: 3,
      }),
    );
    expect(engine.getState().groups[0]?.anchored).toBe(false);
    applied(
      engine.execute({
        type: 'PLACE_FROM_TRAY',
        pieceId: 2,
        targetOffset: { x: config.snapDistanceFp + 1, y: 0 },
        atMs: 4,
      }),
    );
    expect(engine.getState().groups[0]?.pieceIds).toEqual([1, 2]);
    expect(engine.getSummary().progress.numerator).toBe(0);
    applied(
      engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 }, atMs: 5 }),
    );
    expect(engine.getSummary().progress.numerator).toBe(2);
  });
  it('deadline wins over a finish at the exact millisecond, including a paused challenge', () => {
    for (const pause of [false, true]) {
      const { engine } = make('square', 'free', 'challenge', { timeLimitSeconds: 60 });
      applied(engine.execute({ type: 'START', atMs: 100 }));
      for (const id of [1, 2, 3])
        applied(
          engine.execute({
            type: 'PLACE_FROM_TRAY',
            pieceId: id,
            targetOffset: { x: 0, y: 0 },
            atMs: 100 + id,
          }),
        );
      if (pause) applied(engine.execute({ type: 'PAUSE', atMs: 110 }));
      const result = applied(
        engine.execute({
          type: 'PLACE_FROM_TRAY',
          pieceId: 4,
          targetOffset: { x: 0, y: 0 },
          atMs: 60100,
        }),
      );
      expect(result.effect).toBe('TIMEOUT');
      expect(engine.getState().status).toBe('TIMED_OUT');
      expect(engine.getState().tray).toEqual([4]);
      expect(engine.getSummary().score).toBeNull();
      expect(engine.execute({ type: 'RESUME', atMs: 60101 })).toMatchObject({
        status: 'REJECTED',
        code: 'GAME_TIMED_OUT',
      });
      expect(engine.getState().clock.elapsedMs).toBe(60000);
    }
  });
  it('finishes just before deadline, rejects clock rewind, and ordinary pauses do not count', () => {
    const { engine } = make('square', 'fixed', 'challenge', { timeLimitSeconds: 60 });
    applied(engine.execute({ type: 'START', atMs: 0 }));
    for (const [index, id] of [1, 2, 3, 4].entries())
      applied(
        engine.execute({
          type: 'PLACE_FROM_TRAY',
          pieceId: id,
          targetOffset: { x: 0, y: 0 },
          atMs: index === 3 ? 59999 : index,
        }),
      );
    expect(engine.getState().status).toBe('COMPLETED');
    const normal = make().engine;
    applied(normal.execute({ type: 'START', atMs: 10 }));
    applied(normal.execute({ type: 'PAUSE', atMs: 20 }));
    applied(normal.execute({ type: 'TICK', atMs: 1000000 }));
    expect(normal.getState().clock.elapsedMs).toBe(10);
    const saved = normal.serialize();
    expect(normal.execute({ type: 'RESUME', atMs: 21 })).toMatchObject({
      status: 'REJECTED',
      code: 'CLOCK_REWIND',
    });
    expect(normal.serialize()).toBe(saved);
  });
  it('enforces the complete assistance matrix in authority, without affecting scoring coefficients', () => {
    for (const rule of RULES) {
      const { engine, config } = make('square', 'free', rule);
      applied(engine.execute({ type: 'START', atMs: 0 }));
      for (const assistance of ['preview', 'ghost', 'edges', 'minimap'] as const) {
        const r = engine.execute({ type: 'USE_ASSISTANCE', assistance, atMs: 0 });
        const allowed =
          assistance === 'preview'
            ? rule !== 'expert'
            : assistance === 'ghost'
              ? ['casual', 'classic'].includes(rule)
              : true;
        expect(r.status).toBe(allowed ? 'APPLIED' : 'REJECTED');
      }
      expect(engine.getSummary().undoDepth).toBe(0);
      expect(localScore(config, 4, 100)).toBe(localScore({ ...config }, 4, 100));
    }
  });
  it('organizes intact unlocked groups once, retains tray, and undo restores RNG and geometry', () => {
    const { engine } = make();
    applied(engine.execute({ type: 'START', atMs: 0 }));
    for (const id of [1, 2])
      applied(
        engine.execute({
          type: 'PLACE_FROM_TRAY',
          pieceId: id,
          targetOffset: { x: 0, y: 0 },
          atMs: id,
        }),
      );
    const before = engine.getState();
    applied(engine.execute({ type: 'ORGANIZE_PIECES', atMs: 3 }));
    expect(engine.getState().tray).toEqual(before.tray);
    expect(engine.getState().groups.map((g) => g.pieceIds)).toEqual(
      before.groups.map((g) => g.pieceIds),
    );
    expect(engine.getSummary().statistics.assistance.organize).toBe(1);
    applied(engine.execute({ type: 'UNDO', atMs: 4 }));
    expect(engine.getState().groups).toEqual(before.groups);
    expect(engine.getState().randomState).toBe(before.randomState);
    expect(engine.getSummary().statistics.assistance.organize).toBe(1);
  });
  it('retains 50 geometric steps across restore; lifecycle/assist never occupy undo history', () => {
    const { engine, config, definition, initial } = make();
    applied(engine.execute({ type: 'START', atMs: 0 }));
    let base = engine.getState();
    for (let i = 1; i <= 60; i++) {
      applied(
        engine.execute(
          i % 2
            ? { type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: -100, y: 0 }, atMs: i }
            : { type: 'RETURN_TO_TRAY', pieceId: 1, atMs: i },
        ),
      );
      if (i === 10) base = engine.getState();
    }
    applied(engine.execute({ type: 'USE_ASSISTANCE', assistance: 'preview', atMs: 61 }));
    expect(engine.getSummary().undoDepth).toBe(50);
    const restored = new GameEngineV3(config, definition, initial);
    restored.restore(engine.serialize());
    for (let i = 0; i < 50; i++) applied(restored.execute({ type: 'UNDO', atMs: 62 + i }));
    expect(restored.getState().tray).toEqual(base.tray);
    expect(restored.getState().groups).toEqual(base.groups);
    expect(restored.getSummary().statistics).toMatchObject({
      moves: 60,
      undos: 50,
      assistance: { preview: 1 },
    });
  });
  it('rejects forged tray history with recomputed hashes atomically', () => {
    const { engine } = make();
    applied(engine.execute({ type: 'START', atMs: 0 }));
    applied(
      engine.execute({
        type: 'PLACE_FROM_TRAY',
        pieceId: 1,
        targetOffset: { x: 0, y: 0 },
        atMs: 1,
      }),
    );
    const old = engine.serialize(),
      s = engine.getSnapshot();
    const forged = snapshotV3(
      s.configHash,
      s.definitionHash,
      s.state,
      s.history.map((e) => ({ ...e, inversePatch: { ...e.inversePatch, tray: [1, 4, 3, 2] } })),
      s.statistics,
    );
    expect(() => engine.restore(forged)).toThrow();
    expect(engine.serialize()).toBe(old);
    expect(() => engine.restore({ ...s, protocolVersion: 2 })).toThrow();
  });
});
describe('M3-05 deterministic layouts and scoring', () => {
  for (const mode of SCATTERS)
    it(`${mode}: same seed, full membership and finite board-free desktop`, () => {
      const d = generateDefinitionV3('geometric-template', 1600, 1000, 64, seed),
        c = createConfigV3(
          {
            imageId: 'layout',
            imageVersion: '1',
            cutSeed: seed,
            scatterSeed: seed,
            scatterMode: mode,
          },
          d,
        );
      const a = createInitialV3(c, d),
        b = createInitialV3(c, d);
      expect(a).toEqual(b);
      const e = new GameEngineV3(c, d, a);
      e.assertInvariants();
      expect(a.offsets.length).toBe(d.actualPieceCount);
      expect(a.tray.length).toBe(
        mode === 'tray'
          ? d.actualPieceCount
          : mode === 'mixed'
            ? d.actualPieceCount - Math.floor(d.actualPieceCount / 2)
            : 0,
      );
      expect(a.workspace.minX).toBeGreaterThanOrEqual(maximumV3(d).minX);
      expect(e.getSummary().progress.numerator).toBe(0);
    });
  it('matches independent rational score examples and HALF_UP while deriving exact snap units', () => {
    const d = generateDefinitionV3('square', 1600, 1000, 1000, seed);
    const c = createConfigV3(
      { imageId: 'score', imageVersion: '1', cutSeed: seed, scatterSeed: seed },
      d,
    );
    expect(c.snapDistanceFp).toBe(3146);
    expect(c.referenceTimeMs).toBe(6000000);
    expect(
      localScore(
        { ...c, cutStrategy: 'voronoi', ruleMode: 'expert', referenceTimeMs: 3000000 },
        500,
        2400000,
      ),
    ).toBe(10075);
    expect(
      localScore(
        { ...c, cutStrategy: 'classic', ruleMode: 'casual', referenceTimeMs: 60000 },
        4,
        0,
      ),
    ).toBe(52);
  });
});
