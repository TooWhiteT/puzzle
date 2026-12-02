import { expect, it } from 'vitest';
import { applyStatePatch, createConfig, generateSquare } from '@puzzle/puzzle-core';
import { GameBridge } from '../src/index.js';
import type { PuzzleState } from '@puzzle/puzzle-core';

it('M2-16 sends patches to the renderer, summaries to UI, and resyncs a revision gap', () => {
  const seed = '00000001000000020000000300000004';
  const config = createConfig({
    protocolVersion: 2,
    imageId: 'bridge-test',
    imageVersion: '1',
    targetPieceCount: 4,
    snapDistanceFp: 100,
    cutSeed: seed,
    scatterSeed: seed,
  });
  const definition = generateSquare(config, 1, 1);
  const bridge = new GameBridge(config, definition, {
    offsets: definition.pieces.map(({ id }) => ({ pieceId: id, offset: { x: 0, y: 0 } })),
    workspace: { minX: 0, minY: 0, maxX: definition.logicalWidth, maxY: definition.logicalHeight },
    tray: [1, 2, 3, 4],
  });
  let state: PuzzleState = bridge.getState();
  let synced = 0;
  let patches = 0;
  bridge.attach({
    get revision() {
      return state.revision;
    },
    sync(next) {
      state = next;
      synced += 1;
    },
    patch(patch) {
      state = applyStatePatch(state, patch);
      patches += 1;
    },
  });
  expect(
    bridge.submit({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } }).status,
  ).toBe('APPLIED');
  expect(patches).toBe(1);
  expect(state).toEqual(bridge.getState());
  state = { ...state, revision: '0' };
  expect(bridge.submit({ type: 'RETURN_TO_TRAY', pieceId: 1 }).status).toBe('APPLIED');
  expect(synced).toBe(2);
  expect(state).toEqual(bridge.getState());
  expect(Object.keys(bridge.store.getState()).sort()).toEqual([
    'error',
    'phase',
    'selection',
    'selectionSize',
    'summary',
    'trayCount',
  ]);
  let failSync = false;
  bridge.attach({
    revision: state.revision,
    sync() {
      if (failSync) throw new Error('renderer unavailable');
    },
    patch() {
      throw new Error('patch failed');
    },
  });
  failSync = true;
  expect(
    bridge.submit({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } }).status,
  ).toBe('APPLIED');
  expect(bridge.store.getState()).toMatchObject({ phase: 'error', trayCount: 3 });
  expect(bridge.store.getState().error).toContain('画面同步失败');
  bridge.dispose();
  expect(bridge.submit({ type: 'UNDO' }).status).toBe('REJECTED');
});
