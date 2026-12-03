import type Phaser from 'phaser';
import type { RenderState, RenderPatch } from '@puzzle/puzzle-core';

export interface SceneSurface {
  sync(state: RenderState): void;
  patch(patch: RenderPatch): void;
  resize(width: number, height: number, dpr: number): void;
  update(time: number, delta: number): void;
  cancelInput(): void;
  setInputEnabled(enabled: boolean): void;
  recover(): void;
  dispose(): void;
}
export interface SceneContext {
  readonly signal: AbortSignal;
  create(scene: Phaser.Scene): Promise<SceneSurface>;
  ready(surface: SceneSurface): void;
  failed(error: unknown): void;
}
/** Scene classes are created after the lazy Phaser import; module imports have no DOM side effects. */
export function createScenes(runtime: typeof Phaser, context: SceneContext) {
  class BootScene extends runtime.Scene {
    constructor() {
      super('BootScene');
    }
    create(): void {
      if (!context.signal.aborted) this.scene.start('PuzzleScene');
    }
  }
  class PuzzleScene extends runtime.Scene {
    #surface: SceneSurface | undefined;
    constructor() {
      super('PuzzleScene');
    }
    create(): void {
      this.events.once(runtime.Scenes.Events.SHUTDOWN, () => {
        this.#surface?.dispose();
        this.#surface = undefined;
      });
      void context
        .create(this)
        .then((surface) => {
          if (context.signal.aborted || !this.sys.isActive()) {
            surface.dispose();
            return;
          }
          this.#surface = surface;
          context.ready(surface);
        })
        .catch((error: unknown) => {
          if (!context.signal.aborted) context.failed(error);
        });
    }
    update(time: number, delta: number): void {
      this.#surface?.update(time, delta);
    }
  }
  return [BootScene, PuzzleScene];
}
