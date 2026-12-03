import type Phaser from 'phaser';
import type { RenderState, RenderPatch } from '@puzzle/puzzle-core';
import { applyRenderPatch } from '@puzzle/puzzle-core';
import { ResourceScope } from './lifecycle.js';
import { createScenes } from './scenes.js';
import type { SceneSurface } from './scenes.js';

export type ControllerPhase =
  'loading' | 'ready' | 'context-lost' | 'restored' | 'error' | 'disposed';
export interface ControllerOptions {
  readonly renderer?: 'auto' | 'canvas';
  readonly createSurface: (scene: Phaser.Scene, signal: AbortSignal) => Promise<SceneSurface>;
  readonly onPhase: (phase: ControllerPhase, error?: string) => void;
}
/** M2-01: owns a single Phaser Game per mounted session; React rerenders never recreate it. */
export class GameController {
  readonly #scope = new ResourceScope();
  #game: Phaser.Game | undefined;
  #surface: SceneSurface | undefined;
  #host: HTMLElement | undefined;
  #state: RenderState | undefined;
  #mounted = false;
  #disposed = false;
  #paused = false;
  #contextLost = false;
  #size = { width: 1, height: 1, dpr: 1 };
  constructor(readonly options: ControllerOptions) {}
  get canvas(): HTMLCanvasElement | undefined {
    return this.#game?.canvas;
  }
  get revision(): string | undefined {
    return this.#state?.revision;
  }
  get rendererName(): string {
    return this.#game?.renderer.type === 2 ? 'WebGL' : 'Canvas';
  }
  async mount(host: HTMLElement): Promise<void> {
    if (this.#disposed || this.#mounted)
      throw new Error('Controller is already mounted or disposed');
    this.#mounted = true;
    this.#host = host;
    this.options.onPhase('loading');
    const { default: runtime } = await import('phaser');
    if (this.#scope.signal.aborted) return;
    this.#measure();
    const context = {
      signal: this.#scope.signal,
      create: (scene: Phaser.Scene) => this.options.createSurface(scene, this.#scope.signal),
      ready: (surface: SceneSurface) => {
        if (this.#disposed) {
          surface.dispose();
          return;
        }
        this.#surface = surface;
        this.#applySize();
        if (this.#state) surface.sync(this.#state);
        if (this.#paused) {
          surface.setInputEnabled(false);
          this.#game?.loop.sleep();
        }
        this.options.onPhase('ready');
      },
      failed: (error: unknown) =>
        this.options.onPhase('error', error instanceof Error ? error.message : '初始化失败'),
    };
    const game = new runtime.Game({
      type: this.options.renderer === 'canvas' ? runtime.CANVAS : runtime.AUTO,
      parent: host,
      width: this.#size.width * this.#size.dpr,
      height: this.#size.height * this.#size.dpr,
      backgroundColor: '#edf0e9',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: runtime.Scale.NONE, zoom: 1 / this.#size.dpr },
      render: { antialias: true, pixelArt: false, roundPixels: false },
      fps: { target: 60 },
      scene: createScenes(runtime, context),
    });
    this.#game = game;
    this.#scope.own(() => {
      this.#surface?.dispose();
      this.#surface = undefined;
      let destroyed = false;
      game.events.once(runtime.Core.Events.DESTROY, () => {
        destroyed = true;
      });
      game.destroy(true);
      const flush = () => {
        if (destroyed) return;
        const gl = game.renderer && 'gl' in game.renderer ? game.renderer.gl : undefined;
        game.step(0, 0);
        if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
      };
      // Public step flushes deferred destruction even while RAF sleeps. Finish boot first.
      if (game.isRunning) flush();
      else game.events.once(runtime.Core.Events.READY, () => queueMicrotask(flush));
    });
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(host);
    this.#scope.own(() => observer.disconnect());
    this.#scope.listen(window, 'blur', () => this.#surface?.cancelInput());
    this.#scope.listen(document, 'visibilitychange', () => {
      if (document.hidden) this.#surface?.cancelInput();
    });
    this.#scope.listen(game.canvas, 'webglcontextlost', () => {
      this.#contextLost = true;
      this.#surface?.setInputEnabled(false);
      this.options.onPhase('context-lost');
    });
    const restore = () => {
      if (this.#disposed) return;
      try {
        this.#contextLost = false;
        this.#surface?.recover();
        if (this.#state) this.#surface?.sync(this.#state);
        if (this.#paused) {
          this.#surface?.setInputEnabled(false);
          this.#game?.loop.sleep();
        }
        this.options.onPhase('restored');
      } catch {
        this.options.onPhase('error', '图形恢复失败，逻辑状态仍保留，请重新载入画面。');
      }
    };
    // Phaser emits this only after rebuilding its GL resources; do not use the raw DOM restored event.
    game.renderer.on(runtime.Renderer.Events.RESTORE_WEBGL, restore);
    this.#scope.own(() => game.renderer.off(runtime.Renderer.Events.RESTORE_WEBGL, restore));
  }
  #measure(): void {
    const rect = this.#host?.getBoundingClientRect();
    this.#size = {
      width: Math.max(1, Math.floor(rect?.width ?? 1)),
      height: Math.max(1, Math.floor(rect?.height ?? 1)),
      dpr: Math.min(1.5, window.devicePixelRatio || 1),
    };
  }
  #applySize(): void {
    const { width, height, dpr } = this.#size;
    if (this.#game?.isBooted) {
      this.#game.scale.resize(Math.round(width * dpr), Math.round(height * dpr));
      this.#game.scale.setZoom(1 / dpr);
    }
    this.#surface?.resize(Math.round(width * dpr), Math.round(height * dpr), dpr);
  }
  resize(): void {
    if (this.#disposed) return;
    this.#surface?.cancelInput();
    this.#measure();
    this.#applySize();
  }
  sync(state: RenderState): void {
    this.#state = state;
    this.#surface?.sync(state);
  }
  patch(patch: RenderPatch): void {
    if (this.#state) this.#state = applyRenderPatch(this.#state, patch);
    this.#surface?.patch(patch);
  }
  pauseRendering(): void {
    this.#surface?.setInputEnabled(false);
    this.#paused = true;
    this.#game?.loop.sleep();
  }
  resumeRendering(): void {
    if (this.#disposed) return;
    this.#paused = false;
    this.#surface?.setInputEnabled(!this.#contextLost);
    this.#game?.loop.wake();
  }
  get paused(): boolean {
    return this.#paused;
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#scope.dispose();
    this.#game = undefined;
    this.#host = undefined;
    this.options.onPhase('disposed');
  }
}
