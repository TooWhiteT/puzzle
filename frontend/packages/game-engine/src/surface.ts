import type Phaser from 'phaser';
import { FP_SCALE, isPlaying } from '@puzzle/puzzle-core';
import type { Point, GameDefinition, RenderState, RenderPatch } from '@puzzle/puzzle-core';
import { prepareAtlas, prepareReference, STANDARD_QUALITY } from '@puzzle/game-worker';
import { Minimap } from './minimap.js';
import { CameraRig } from './camera.js';
import { TextureAtlasManager } from './atlas-manager.js';
import { RenderRegistry } from './rendering.js';
import { PointerRouter } from './input.js';
import type { Selection } from './input.js';
import { DragPreview, TrayRenderer } from './tray.js';
import type { SceneSurface } from './scenes.js';
import type { RenderResult } from '@puzzle/puzzle-core';

export interface SurfaceOptions {
  readonly image: Blob;
  readonly definition: GameDefinition;
  readonly state: RenderState;
  readonly workerMode?: 'auto' | 'main' | 'fail';
  readonly submit: (command: unknown) => RenderResult;
  readonly onSelection: (selection: Selection) => void;
  readonly references?: boolean;
  readonly board?: boolean;
}
export class PuzzleSurface implements SceneSurface {
  readonly cameras: CameraRig;
  readonly registry: RenderRegistry;
  readonly tray: TrayRenderer;
  readonly input: PointerRouter;
  readonly minimap: Minimap;
  readonly #ghost: Phaser.GameObjects.Image | undefined;
  #edgesOnly = false;
  readonly #preview: DragPreview;
  readonly #background: Phaser.GameObjects.Graphics;
  #disposed = false;
  #inputExternallyEnabled = true;
  #viewDirty = true;
  #releaseOffset: Point | undefined;
  readonly frameTimes: number[] = [];
  #lastFrame = 0;
  readonly inputFrameLatencies: number[] = [];
  #lastConsumedInput = 0;
  #minimapDirty = true;
  #lastMinimap = 0;
  private constructor(
    readonly scene: Phaser.Scene,
    readonly atlas: TextureAtlasManager,
    readonly options: SurfaceOptions,
  ) {
    this.cameras = new CameraRig(scene, options.definition);
    this.registry = new RenderRegistry(
      scene,
      options.definition,
      atlas,
      this.cameras,
      options.state,
    );
    this.tray = new TrayRenderer(scene, this.cameras, atlas, options.definition);
    this.tray.setIds(options.state.tray);
    this.#preview = new DragPreview(scene, this.cameras, atlas, options.definition);
    this.#background = scene.add.graphics().setDepth(-100);
    this.cameras.layer(this.#background, 'world');
    if (atlas.reference) {
      this.#ghost = scene.add
        .image(0, 0, 'puzzle-reference')
        .setOrigin(0)
        .setDisplaySize(
          options.definition.logicalWidth / FP_SCALE,
          options.definition.logicalHeight / FP_SCALE,
        )
        .setAlpha(0.22)
        .setDepth(-90)
        .setVisible(false);
      this.cameras.layer(this.#ghost, 'world');
    }
    this.minimap = new Minimap(scene, this.cameras, this.registry);
    if (!options.references) this.minimap.enabled = false;
    this.input = new PointerRouter(
      scene.game.canvas,
      this.cameras,
      this.registry,
      this.tray,
      this.#preview,
      (command) => {
        const data = command as { readonly targetOffset?: Point };
        this.#releaseOffset = data.targetOffset;
        try {
          return options.submit(command);
        } finally {
          this.#releaseOffset = undefined;
        }
      },
      options.onSelection,
      () => {
        this.#viewDirty = true;
      },
      () => this.#cancelAnimations(),
      this.minimap,
    );
  }
  static async create(
    scene: Phaser.Scene,
    signal: AbortSignal,
    options: SurfaceOptions,
  ): Promise<PuzzleSurface> {
    const renderer = scene.game.renderer;
    const maxTexture =
      'gl' in renderer ? Number(renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE)) : 2048;
    const pageSize = Math.min(STANDARD_QUALITY.pageSize, maxTexture);
    if (pageSize < 16) throw new Error('当前图形设备不可用，请重新载入画面。');
    const data = await prepareAtlas(
      {
        image: options.image,
        definition: options.definition,
        options: { ...STANDARD_QUALITY, pageSize },
      },
      signal,
      options.workerMode ?? 'auto',
    );
    if (signal.aborted) {
      data.dispose();
      signal.throwIfAborted();
    }
    let atlas: TextureAtlasManager | undefined;
    try {
      const reference = options.references
        ? await prepareReference(options.image, signal)
        : undefined;
      if (signal.aborted) {
        if (reference) reference.width = reference.height = 1;
        signal.throwIfAborted();
      }
      atlas = new TextureAtlasManager(scene, data, reference);
      return new PuzzleSurface(scene, atlas, options);
    } catch (error) {
      atlas?.dispose();
      data.dispose();
      throw error;
    }
  }
  sync(state: RenderState): void {
    if (this.#disposed) return;
    this.input.cancel();
    this.#cancelAnimations();
    this.registry.sync(state);
    this.#refreshInput();
    this.#refreshTray();
    this.#drawBackground();
    this.#viewDirty = true;
  }
  patch(patch: RenderPatch): void {
    if (this.#disposed) return;
    if (!patch.geometry) {
      this.registry.patch(patch);
      this.#refreshInput();
      return;
    }
    this.input.cancel();
    this.#cancelAnimations();
    this.registry.patch(patch);
    this.#refreshInput();
    this.#refreshTray();
    this.#drawBackground();
    this.#viewDirty = true;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.#releaseOffset && !reduced)
      for (const group of patch.geometry.upsertGroups) {
        const record = this.registry.groups.get(group.id);
        if (!record) continue;
        if (
          group.pieceIds.length === 1 &&
          (this.#releaseOffset.x !== group.offset.x || this.#releaseOffset.y !== group.offset.y)
        ) {
          const final = { x: record.root.x, y: record.root.y };
          record.root.setPosition(
            final.x + (this.#releaseOffset.x - group.offset.x) / FP_SCALE,
            final.y + (this.#releaseOffset.y - group.offset.y) / FP_SCALE,
          );
          this.scene.tweens.add({
            targets: record.root,
            x: final.x,
            y: final.y,
            duration: 120,
            ease: 'Quad.Out',
          });
        } else {
          record.root.setAlpha(0.7);
          this.scene.tweens.add({ targets: record.root, alpha: 1, duration: 120 });
        }
      }
  }
  #cancelAnimations(): void {
    this.scene.tweens.killAll();
    for (const record of this.registry.groups.values()) {
      record.preview(record.group.offset);
      record.root.setAlpha(1);
    }
  }
  resize(width: number, height: number, dpr: number): void {
    if (this.#disposed) return;
    this.cancelInput();
    this.cameras.resize(width, height, dpr);
    this.tray.render();
    this.#drawBackground();
    this.#viewDirty = true;
  }
  #drawBackground(): void {
    const bounds = this.registry.state.workspace;
    const graphics = this.#background;
    graphics
      .clear()
      .lineStyle(1.5 / Math.max(0.01, this.cameras.model.zoom), 0x9daa92, 0.45)
      .strokeRect(
        bounds.minX / FP_SCALE,
        bounds.minY / FP_SCALE,
        (bounds.maxX - bounds.minX) / FP_SCALE,
        (bounds.maxY - bounds.minY) / FP_SCALE,
      );
    if (this.options.board)
      graphics
        .lineStyle(2 / Math.max(0.01, this.cameras.model.zoom), 0x859476, 0.8)
        .strokeRect(
          0,
          0,
          this.options.definition.logicalWidth / FP_SCALE,
          this.options.definition.logicalHeight / FP_SCALE,
        );
  }
  #refreshTray(): void {
    this.tray.setIds(
      this.registry.state.tray.filter(
        (id) => !this.#edgesOnly || this.registry.piece(id).isBorderPiece,
      ),
    );
  }
  setViews(views: { ghost: boolean; edges: boolean; minimap: boolean; background: string }): void {
    this.#ghost?.setVisible(views.ghost);
    this.#edgesOnly = views.edges;
    this.registry.setEdgesOnly(views.edges);
    this.#refreshTray();
    this.minimap.enabled = views.minimap;
    this.cameras.world.setBackgroundColor(views.background);
    this.#viewDirty = true;
  }
  update(): void {
    if (this.#disposed) return;
    const now = performance.now();
    if (this.#lastFrame && this.frameTimes.length < 10000)
      this.frameTimes.push(now - this.#lastFrame);
    this.#lastFrame = now;
    if (
      this.input.lastInputAt > this.#lastConsumedInput &&
      this.inputFrameLatencies.length < 10000
    ) {
      this.inputFrameLatencies.push(now - this.input.lastInputAt);
      this.#lastConsumedInput = this.input.lastInputAt;
    }
    this.registry.cull(this.#viewDirty);
    this.#minimapDirty ||= this.#viewDirty;
    if (this.#minimapDirty && now - this.#lastMinimap >= 100) {
      this.minimap.draw();
      this.#lastMinimap = now;
      this.#minimapDirty = false;
    }
    this.#viewDirty = false;
  }
  fit(): void {
    this.cancelInput();
    const definition = this.options.definition;
    const bounds = [...this.registry.groups.values()]
      .map((record) => record.bounds)
      .reduce(
        (a, b) => ({
          minX: Math.min(a.minX, b.minX),
          minY: Math.min(a.minY, b.minY),
          maxX: Math.max(a.maxX, b.maxX),
          maxY: Math.max(a.maxY, b.maxY),
        }),
        { minX: 0, minY: 0, maxX: definition.logicalWidth, maxY: definition.logicalHeight },
      );
    this.cameras.model.fitBounds(bounds);
    this.cameras.apply();
    this.#viewDirty = true;
  }
  fitWorkspace(): void {
    this.cancelInput();
    this.cameras.model.fitBounds(this.registry.state.workspace);
    this.cameras.apply();
    this.#viewDirty = true;
  }
  focusLargestGroup(): void {
    this.cancelInput();
    const group = [...this.registry.groups.values()].sort(
      (a, b) => b.group.pieceIds.length - a.group.pieceIds.length || a.group.id - b.group.id,
    )[0];
    if (group) this.cameras.model.fitBounds(group.bounds);
    this.cameras.apply();
    this.#viewDirty = true;
  }
  zoom(factor: number): void {
    const v = this.cameras.layout.world;
    this.cancelInput();
    this.cameras.model.zoomAt(
      { x: v.x + v.width / 2, y: v.y + v.height / 2 },
      this.cameras.model.zoom * factor,
    );
    this.cameras.apply();
    this.#viewDirty = true;
  }
  cancelInput(): void {
    this.input.cancel();
    this.#cancelAnimations();
  }
  setInputEnabled(enabled: boolean): void {
    this.#inputExternallyEnabled = enabled;
    this.#refreshInput();
  }
  #refreshInput(): void {
    this.input.setEnabled(this.#inputExternallyEnabled && isPlaying(this.registry.state));
  }
  recover(): void {
    this.atlas.recover();
    this.minimap.draw();
    this.setInputEnabled(true);
    this.#viewDirty = true;
  }
  screenPiece(id: number): Point | undefined {
    if (this.registry.state.tray.includes(id)) return this.tray.screen(id);
    const group = [...this.registry.groups.values()].find((item) =>
      item.group.pieceIds.includes(id),
    );
    if (!group) return undefined;
    const piece = this.registry.piece(id);
    return this.cameras.model.screen({
      x:
        piece.origin.x +
        (piece.localBounds.minX + piece.localBounds.maxX) / 2 +
        group.group.offset.x,
      y:
        piece.origin.y +
        (piece.localBounds.minY + piece.localBounds.maxY) / 2 +
        group.group.offset.y,
    });
  }
  diagnostics() {
    return {
      revision: this.registry.state.revision,
      worldImages: this.registry.imageCount,
      visibleImages: [...this.registry.groups.values()]
        .filter((group) => group.root.visible)
        .reduce((sum, group) => sum + group.images.filter(({ image }) => image.visible).length, 0),
      groups: this.registry.groups.size,
      trayActive: this.tray.activeCount,
      trayPool: this.tray.poolSize,
      atlasPages: this.atlas.atlas.pages.length,
      atlasBytes: this.atlas.atlas.bytes,
      atlasMode: this.atlas.atlas.mode,
      cameras: this.scene.cameras.cameras.length,
      attempts: this.input.attempts,
      phase: this.input.phase,
      zoom: this.cameras.model.zoom,
      center: { ...this.cameras.model.center },
      layout: this.cameras.layout,
      ghost: this.#ghost?.visible ?? false,
      edgesOnly: this.#edgesOnly,
      minimap: this.minimap.enabled,
    };
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.input.dispose();
    this.#cancelAnimations();
    this.#preview.dispose();
    this.tray.dispose();
    this.registry.dispose();
    this.#background.destroy();
    this.#ghost?.destroy();
    this.minimap.dispose();
    this.atlas.dispose();
  }
}
