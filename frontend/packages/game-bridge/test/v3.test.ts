import { describe, it, expect } from 'vitest';
import { GameBridgeV3 } from '../src/v3.js';
import { createConfigV3, generateDefinitionV3, applyPatchV3 } from '@puzzle/puzzle-core';
import type { StateV3 } from '@puzzle/puzzle-core';
const seed = '00000001000000020000000300000004';
function session(rule: 'classic' | 'challenge' = 'classic') {
  const d = generateDefinitionV3('classic', 8, 5, 4, seed);
  const c = createConfigV3(
    {
      imageId: 'bridge',
      imageVersion: '3',
      cutSeed: seed,
      scatterSeed: seed,
      scatterMode: 'tray',
      ruleMode: rule,
      playMode: 'mixed',
    },
    d,
  );
  let now = 0;
  const bridge = new GameBridgeV3(c, d, { now: () => now });
  return {
    bridge,
    setTime: (n: number) => {
      now = n;
    },
  };
}
describe('v3 bridge', () => {
  it('stamps its own clock, relays null geometry ticks and recovers revision gaps', () => {
    const { bridge, setTime } = session();
    let replica: StateV3 = bridge.getState();
    let syncs = 0;
    const renderer = {
      revision: replica.revision,
      sync(s: StateV3) {
        replica = s;
        this.revision = s.revision;
        syncs++;
      },
      patch(p: Parameters<typeof applyPatchV3>[1]) {
        replica = applyPatchV3(replica, p);
        this.revision = p.revision;
      },
    };
    const detach = bridge.attach(renderer);
    expect(bridge.submit({ type: 'START', atMs: 9000 }).status).toBe('APPLIED');
    expect(replica.clock.lastAtMs).toBe(0);
    setTime(1000);
    bridge.tick();
    expect(replica.clock.elapsedMs).toBe(1000);
    expect(replica.groups).toBe(bridge.getState().groups);
    renderer.revision = 'bad';
    setTime(2000);
    bridge.tick();
    expect(syncs).toBe(2);
    expect(replica).toEqual(bridge.getState());
    detach();
    bridge.dispose();
  });
  it('selection follows group merge and lock, assistance stays out of undo history', () => {
    const { bridge, setTime } = session();
    bridge.submit({ type: 'START' });
    setTime(1);
    bridge.select({ groupId: 1, pieceId: 1, inTray: true });
    bridge.submit({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } });
    expect(bridge.store.getState().selectionLocked).toBe(true);
    expect(bridge.store.getState().selection?.inTray).toBe(false);
    setTime(2);
    bridge.submit({ type: 'USE_ASSISTANCE', assistance: 'preview' });
    expect(bridge.store.getState().summary.undoDepth).toBe(1);
    bridge.submit({ type: 'UNDO' });
    expect(bridge.store.getState().selection?.inTray).toBe(true);
    expect(bridge.store.getState().summary.statistics.assistance.preview).toBe(1);
    bridge.dispose();
  });
  it('challenge keeps advancing with no renderer and timeout supersedes attempted geometry', () => {
    const { bridge, setTime } = session('challenge');
    bridge.submit({ type: 'START' });
    setTime(10);
    bridge.submit({ type: 'EXIT' });
    setTime(120000);
    const r = bridge.submit({ type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } });
    expect(r.status === 'APPLIED' && r.effect).toBe('TIMEOUT');
    expect(bridge.store.getState().summary.status).toBe('TIMED_OUT');
    expect(bridge.getState().tray).toHaveLength(4);
    expect(bridge.store.getState().summary.score).toBeNull();
    bridge.dispose();
  });
});
