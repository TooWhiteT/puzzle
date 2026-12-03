import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import { GameEngineV3 } from '@puzzle/puzzle-core';
import type {
  ConfigV3,
  GameDefinition,
  InitialV3,
  PatchV3,
  ResultV3,
  StateV3,
  SummaryV3,
} from '@puzzle/puzzle-core';
import type { BridgePhase, BridgeSelection, RenderPort } from './index.js';

export interface ClockPort {
  now(): number;
}
export interface GameUiV3 {
  readonly summary: SummaryV3;
  readonly trayCount: number;
  readonly phase: BridgePhase;
  readonly error: string;
  readonly selection: BridgeSelection | null;
  readonly selectionSize: number;
  readonly selectionLocked: boolean;
}
/** v3 authority adapter. Time comes from an explicit port, never from Phaser or a Core global. */
export class GameBridgeV3 {
  readonly #engine: GameEngineV3;
  readonly store: StoreApi<GameUiV3>;
  readonly #unsubscribe: () => void;
  #renderer: RenderPort<StateV3, PatchV3> | undefined;
  #disposed = false;
  constructor(
    config: ConfigV3,
    definition: GameDefinition,
    readonly clock: ClockPort,
    initial?: InitialV3,
  ) {
    this.#engine = new GameEngineV3(config, definition, initial);
    this.store = createStore<GameUiV3>()(() => ({
      summary: this.#engine.getSummary(),
      trayCount: this.#engine.getState().tray.length,
      phase: 'loading',
      error: '',
      selection: null,
      selectionSize: 0,
      selectionLocked: false,
    }));
    this.#unsubscribe = this.#engine.subscribe((event) => {
      if (event.type === 'STATE_RESTORED') this.resync();
      else if (event.patch && this.#renderer) {
        try {
          if (this.#renderer.revision !== event.patch.fromRevision) this.resync();
          else this.#renderer.patch(event.patch);
        } catch {
          try {
            this.resync();
          } catch {
            this.setPhase('error', '画面同步失败，可重新载入画面，逻辑状态仍保留。');
          }
        }
      }
      this.#publish();
    });
  }
  get config() {
    return this.#engine.config;
  }
  get definition() {
    return this.#engine.definition;
  }
  getState() {
    return this.#engine.getState();
  }
  serialize() {
    return this.#engine.serialize();
  }
  attach(renderer: RenderPort<StateV3, PatchV3>): () => void {
    if (this.#disposed) throw new Error('Bridge disposed');
    this.#renderer = renderer;
    renderer.sync(this.#engine.getState());
    return () => {
      if (this.#renderer === renderer) this.#renderer = undefined;
    };
  }
  resync(): void {
    this.#renderer?.sync(this.#engine.getState());
  }
  submit(command: unknown): ResultV3 {
    const stamped =
      typeof command === 'object' && command !== null && !Array.isArray(command)
        ? { ...command, atMs: this.clock.now() }
        : command;
    const result = this.#engine.execute(stamped);
    if (result.status === 'REJECTED') this.store.setState({ error: result.message });
    return result;
  }
  tick(): ResultV3 {
    return this.submit({ type: 'TICK' });
  }
  #publish(): void {
    const state = this.#engine.getState(),
      selected = this.store.getState().selection;
    const group = selected?.pieceId
      ? state.groups.find((g) => g.pieceIds.includes(selected.pieceId ?? 0))
      : undefined;
    const selection =
      selected && group
        ? {
            ...selected,
            groupId: group.id,
            inTray: selected.pieceId !== null && state.tray.includes(selected.pieceId),
          }
        : null;
    this.store.setState({
      summary: this.#engine.getSummary(),
      trayCount: state.tray.length,
      error: this.store.getState().phase === 'error' ? this.store.getState().error : '',
      selection,
      selectionSize: group?.pieceIds.length ?? 0,
      selectionLocked: group?.anchored ?? false,
    });
  }
  select(selection: BridgeSelection | null): void {
    this.store.setState({ selection });
    this.#publish();
  }
  setPhase(phase: BridgePhase, error = ''): void {
    if (!this.#disposed) this.store.setState({ phase, error });
  }
  restore(snapshot: unknown): void {
    this.#engine.restore(snapshot);
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#renderer = undefined;
    this.#unsubscribe();
    this.#engine.dispose();
    this.store.setState({ phase: 'disposed' });
  }
}
