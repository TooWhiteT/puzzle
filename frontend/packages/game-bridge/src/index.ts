import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import { PuzzleEngine } from '@puzzle/puzzle-core';
import type {
  CommandResult,
  GameSummary,
  InitialLayout,
  PuzzleConfig,
  PuzzleDefinition,
  PuzzleState,
  StatePatch,
} from '@puzzle/puzzle-core';

export interface RenderPort<S = PuzzleState, P = StatePatch> {
  readonly revision: string | undefined;
  sync(state: S): void;
  patch(patch: P): void;
}
export * from './v3.js';
export interface BridgeSelection {
  readonly groupId: number | null;
  readonly pieceId: number | null;
  readonly inTray: boolean;
}
export type BridgePhase = 'loading' | 'ready' | 'context-lost' | 'restored' | 'error' | 'disposed';
export interface GameUiState {
  readonly summary: GameSummary;
  readonly trayCount: number;
  readonly phase: BridgePhase;
  readonly error: string;
  readonly selection: BridgeSelection | null;
  readonly selectionSize: number;
}
const errors: Record<string, string> = {
  ONLY_SINGLE_PIECE: '组合需要留在桌面，只有单块可以放回托盘。',
  PIECE_NOT_IN_TRAY: '这块拼图已经在桌面上。',
  GROUP_IN_TRAY: '请先从托盘取出碎片。',
  GAME_COMPLETED: '拼图已完成，当前结果已冻结。',
  NO_UNDO_HISTORY: '当前没有可以撤销的操作。',
};

/** Sole mutation gateway. Zustand receives low-frequency summaries, never full piece positions. */
export class GameBridge {
  readonly #engine: PuzzleEngine;
  readonly store: StoreApi<GameUiState>;
  readonly #unsubscribe: () => void;
  #renderer: RenderPort | undefined;
  #disposed = false;
  constructor(config: PuzzleConfig, definition: PuzzleDefinition, initial: InitialLayout) {
    this.#engine = new PuzzleEngine(config, definition, initial);
    this.store = createStore<GameUiState>()(() => ({
      summary: this.#engine.getSummary(),
      trayCount: this.#engine.getState().tray.length,
      phase: 'loading',
      error: '',
      selection: null,
      selectionSize: 0,
    }));
    this.#unsubscribe = this.#engine.subscribe((event) => {
      if (event.type === 'STATE_RESTORED') {
        this.resync();
        this.#publish();
      }
    });
  }
  get definition(): PuzzleDefinition {
    return this.#engine.definition;
  }
  get config(): PuzzleConfig {
    return this.#engine.config;
  }
  getState(): PuzzleState {
    return this.#engine.getState();
  }
  serialize(): string {
    return this.#engine.serialize();
  }
  attach(renderer: RenderPort): () => void {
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
  submit(command: unknown): CommandResult {
    const result = this.#engine.execute(command);
    if (result.status === 'APPLIED') {
      if (this.#renderer) {
        try {
          if (this.#renderer.revision !== result.patch.fromRevision) this.resync();
          else this.#renderer.patch(result.patch);
        } catch {
          try {
            this.resync();
          } catch {
            this.setPhase('error', '画面同步失败，可重新载入画面，当前逻辑状态仍保留。');
          }
        }
      }
      this.#publish();
    } else if (result.status === 'REJECTED')
      this.store.setState({ error: errors[result.code] ?? result.message });
    return result;
  }
  #publish(): void {
    const summary = this.#engine.getSummary();
    const state = this.#engine.getState();
    const selected = this.store.getState().selection;
    const selection =
      selected?.groupId !== null &&
      selected?.groupId !== undefined &&
      !state.groups.some((group) => group.id === selected.groupId)
        ? null
        : selected
          ? {
              ...selected,
              inTray: selected.pieceId !== null && state.tray.includes(selected.pieceId),
            }
          : null;
    this.store.setState({
      summary,
      trayCount: state.tray.length,
      error: this.store.getState().phase === 'error' ? this.store.getState().error : '',
      selection,
      selectionSize:
        state.groups.find((group) => group.id === selection?.groupId)?.pieceIds.length ?? 0,
    });
  }
  select(selection: BridgeSelection | null): void {
    this.store.setState({
      selection,
      selectionSize:
        this.#engine.getState().groups.find((group) => group.id === selection?.groupId)?.pieceIds
          .length ?? 0,
    });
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
