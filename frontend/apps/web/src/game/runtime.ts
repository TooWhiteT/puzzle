import { GameBridgeV3 } from '@puzzle/game-bridge';
import { createConfigV3 } from '@puzzle/puzzle-core';
import type { Cut, Play, Rule, Scatter } from '@puzzle/puzzle-core';
import { prepareDefinition } from '@puzzle/game-worker';

export const SEED = '00000001000000020000000300000004';
export interface SessionOptions {
  readonly cut: Cut;
  readonly play: Play;
  readonly rule: Rule;
  readonly scatter: Scatter | 'auto';
  readonly target: number;
  readonly seconds?: number;
}
/** Monotonic elapsed input. A wall-clock rollback cannot add remaining time. No persistence in M3. */
export class LocalClock {
  readonly #monoStart: number;
  readonly #wallStart: number;
  #last = 0;
  #testOffset = 0;
  constructor(
    readonly testEnabled = false,
    readonly monotonic = () => performance.now(),
    readonly wall = () => Date.now(),
  ) {
    this.#monoStart = monotonic();
    this.#wallStart = wall();
  }
  now(): number {
    this.#last = Math.max(
      this.#last,
      Math.floor(this.monotonic() - this.#monoStart),
      Math.floor(this.wall() - this.#wallStart),
    );
    return this.#last + this.#testOffset;
  }
  advanceForTest(ms: number): void {
    if (!this.testEnabled || !Number.isSafeInteger(ms) || ms < 0) throw new Error('测试时钟不可用');
    this.#testOffset += ms;
  }
}
let attempt = 0;
export async function createSession(options: SessionOptions, signal: AbortSignal) {
  const query = new URLSearchParams(location.search);
  const definition = await prepareDefinition(
    { cut: options.cut, width: 8, height: 5, target: options.target, seed: SEED },
    signal,
    query.get('worker') === 'main' ? 'main' : query.get('worker') === 'fail' ? 'fail' : 'auto',
  );
  signal.throwIfAborted();
  const config = createConfigV3(
    {
      imageId: 'm2-mountain-original',
      imageVersion: '1',
      cutSeed: SEED,
      scatterSeed: SEED,
      playMode: options.play,
      ruleMode: options.rule,
      ...(options.scatter === 'auto' ? {} : { scatterMode: options.scatter }),
      ...(options.rule === 'challenge' && options.seconds !== undefined
        ? { timeLimitSeconds: options.seconds }
        : {}),
    },
    definition,
  );
  const clock = new LocalClock(query.get('test') === '1');
  return { id: ++attempt, options, bridge: new GameBridgeV3(config, definition, clock), clock };
}
export type Session = Awaited<ReturnType<typeof createSession>>;

/** Rendering and React lifetime never own elapsed time. Keep this attached until the attempt is discarded. */
export function runSession(session: Session): () => void {
  const { bridge } = session;
  const timer = window.setInterval(() => {
    const status = bridge.store.getState().summary.status;
    if (status === 'RUNNING' || (status === 'PAUSED' && bridge.config.ruleMode === 'challenge'))
      bridge.tick();
  }, 250);
  const background = () => {
    if (bridge.store.getState().summary.status === 'RUNNING') bridge.submit({ type: 'PAUSE' });
    else if (bridge.config.ruleMode === 'challenge') bridge.tick();
  };
  const visibility = () => {
    if (document.hidden) background();
    else if (bridge.config.ruleMode === 'challenge') bridge.tick();
  };
  window.addEventListener('blur', background);
  window.addEventListener('pagehide', background);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    clearInterval(timer);
    window.removeEventListener('blur', background);
    window.removeEventListener('pagehide', background);
    document.removeEventListener('visibilitychange', visibility);
  };
}
