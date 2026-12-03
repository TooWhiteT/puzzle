import type Phaser from 'phaser';
import { FP_SCALE, applyRenderPatch } from '@puzzle/puzzle-core';
import type {
  Bounds,
  PieceDefinition,
  GroupV3,
  Point,
  GameDefinition,
  RenderState,
  RenderPatch,
} from '@puzzle/puzzle-core';
import type { TextureAtlasManager } from './atlas-manager.js';
import type { CameraRig } from './camera.js';
import { intersects, pieceBounds, PieceHitGeometry, SpatialIndex } from './hit-test.js';

export class PieceRenderer {
  constructor(
    readonly scene: Phaser.Scene,
    readonly atlas: TextureAtlasManager,
    readonly cameras: CameraRig,
  ) {}
  create(
    piece: PieceDefinition,
    layer: 'world' | 'tray' | 'overlay' = 'world',
  ): Phaser.GameObjects.Image {
    const frame = this.atlas.frame(piece.id);
    const image = this.scene.add
      .image(0, 0, this.atlas.key(piece.id), String(piece.id))
      .setOrigin(0, 0);
    image.setDisplaySize(frame.logicalWidth / FP_SCALE, frame.logicalHeight / FP_SCALE);
    this.cameras.layer(image, layer);
    return image;
  }
  position(image: Phaser.GameObjects.Image, piece: PieceDefinition, offset: Point): void {
    const frame = this.atlas.frame(piece.id);
    image.setPosition(
      (piece.origin.x + offset.x + frame.logicalOffsetX) / FP_SCALE,
      (piece.origin.y + offset.y + frame.logicalOffsetY) / FP_SCALE,
    );
  }
}
export class GroupRenderer {
  readonly root: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
  readonly container: Phaser.GameObjects.Container | undefined;
  offset: Point;
  bounds: Bounds;
  constructor(
    public group: GroupV3,
    readonly images: readonly { piece: PieceDefinition; image: Phaser.GameObjects.Image }[],
    readonly renderer: PieceRenderer,
    readonly depth: number,
  ) {
    this.offset = group.offset;
    const first = images[0];
    if (!first) throw new Error('空渲染组');
    this.bounds = images
      .map(({ piece }) => pieceBounds(piece, group.offset))
      .reduce((a, b) => ({
        minX: Math.min(a.minX, b.minX),
        minY: Math.min(a.minY, b.minY),
        maxX: Math.max(a.maxX, b.maxX),
        maxY: Math.max(a.maxY, b.maxY),
      }));
    if (images.length === 1) {
      first.image.addToDisplayList();
      this.root = first.image;
      this.container = undefined;
    } else {
      const container = renderer.scene.add.container(0, 0);
      this.container = container;
      this.root = container;
      renderer.cameras.layer(container, 'world');
      for (const { image, piece } of images) {
        container.add(image);
        renderer.position(image, piece, { x: 0, y: 0 });
      }
    }
    this.root.setDepth(depth);
    this.preview(group.offset);
  }
  preview(offset: Point): void {
    this.offset = offset;
    if (this.container) this.container.setPosition(offset.x / FP_SCALE, offset.y / FP_SCALE);
    else {
      const item = this.images[0];
      if (item) this.renderer.position(item.image, item.piece, offset);
    }
  }
  update(group: GroupV3): void {
    const dx = group.offset.x - this.group.offset.x;
    const dy = group.offset.y - this.group.offset.y;
    this.bounds = {
      minX: this.bounds.minX + dx,
      minY: this.bounds.minY + dy,
      maxX: this.bounds.maxX + dx,
      maxY: this.bounds.maxY + dy,
    };
    this.group = group;
    this.preview(group.offset);
  }
  currentBounds(): Bounds {
    const dx = this.offset.x - this.group.offset.x;
    const dy = this.offset.y - this.group.offset.y;
    return {
      minX: this.bounds.minX + dx,
      minY: this.bounds.minY + dy,
      maxX: this.bounds.maxX + dx,
      maxY: this.bounds.maxY + dy,
    };
  }
  detach(): void {
    if (this.container) {
      this.container.removeAll(false);
      this.container.destroy();
    } else this.root.removeFromDisplayList();
  }
}
export class RenderRegistry {
  readonly #pieces: Map<number, PieceDefinition>;
  readonly #images = new Map<number, Phaser.GameObjects.Image>();
  readonly groups = new Map<number, GroupRenderer>();
  readonly index = new SpatialIndex();
  readonly hitGeometry: PieceHitGeometry;
  readonly pieceRenderer: PieceRenderer;
  #state: RenderState;
  #depth = 0;
  #dirty = true;
  #edgesOnly = false;
  constructor(
    readonly scene: Phaser.Scene,
    readonly definition: GameDefinition,
    readonly atlas: TextureAtlasManager,
    readonly cameras: CameraRig,
    state: RenderState,
  ) {
    this.#pieces = new Map(definition.pieces.map((piece) => [piece.id, piece]));
    this.hitGeometry = new PieceHitGeometry(definition);
    this.pieceRenderer = new PieceRenderer(scene, atlas, cameras);
    this.#state = state;
    this.sync(state);
  }
  get state(): RenderState {
    return this.#state;
  }
  get imageCount(): number {
    return this.#images.size;
  }
  setEdgesOnly(enabled: boolean): void {
    this.#edgesOnly = enabled;
    this.#dirty = true;
  }
  shown(group: GroupV3): boolean {
    return (
      !this.#edgesOnly ||
      group.anchored ||
      group.pieceIds.length > 1 ||
      this.piece(group.pieceIds[0] ?? 0).isBorderPiece
    );
  }
  piece(id: number): PieceDefinition {
    const piece = this.#pieces.get(id);
    if (!piece) throw new Error('未知拼块');
    return piece;
  }
  #remove(id: number): void {
    this.groups.get(id)?.detach();
    this.groups.delete(id);
    this.index.remove(id);
  }
  #upsert(group: GroupV3): void {
    if (group.pieceIds.length === 1 && this.#state.tray.includes(group.pieceIds[0] ?? 0)) return;
    const items = group.pieceIds.map((id) => {
      const piece = this.piece(id);
      let image = this.#images.get(id);
      if (!image) {
        image = this.pieceRenderer.create(piece);
        this.#images.set(id, image);
      }
      return { piece, image };
    });
    const record = new GroupRenderer(group, items, this.pieceRenderer, ++this.#depth);
    this.groups.set(group.id, record);
    this.index.set(group.id, record.bounds);
  }
  sync(state: RenderState): void {
    for (const id of [...this.groups.keys()]) this.#remove(id);
    this.#state = state;
    for (const [id, image] of this.#images)
      if (state.tray.includes(id)) {
        image.destroy();
        this.#images.delete(id);
      }
    for (const group of state.groups) this.#upsert(group);
    this.cameras.model.workspace = state.workspace;
    this.#dirty = true;
  }
  patch(patch: RenderPatch): void {
    const state = applyRenderPatch(this.#state, patch);
    if (!patch.geometry) {
      this.#state = state;
      return;
    }
    const reusable = new Set<number>();
    for (const group of patch.geometry.upsertGroups) {
      const current = this.groups.get(group.id);
      if (
        current &&
        !state.tray.includes(group.id) &&
        current.group.pieceIds.length === group.pieceIds.length &&
        group.pieceIds.every((id, index) => id === current.group.pieceIds[index])
      )
        reusable.add(group.id);
    }
    for (const id of new Set([
      ...patch.geometry.removedGroupIds,
      ...patch.geometry.upsertGroups.map((group) => group.id).filter((id) => !reusable.has(id)),
    ]))
      this.#remove(id);
    this.#state = state;
    for (const id of state.tray) {
      const image = this.#images.get(id);
      if (image) {
        image.destroy();
        this.#images.delete(id);
      }
    }
    for (const group of patch.geometry.upsertGroups) {
      const current = reusable.has(group.id) ? this.groups.get(group.id) : undefined;
      if (current) {
        current.update(group);
        this.index.set(group.id, current.bounds);
      } else this.#upsert(group);
    }
    this.cameras.model.workspace = state.workspace;
    this.#dirty = true;
  }
  bringToFront(id: number): void {
    const group = this.groups.get(id);
    if (group) group.root.setDepth(++this.#depth);
  }
  preview(id: number, offset: Point): void {
    this.groups.get(id)?.preview(offset);
    this.#dirty = true;
  }
  cancelPreview(): void {
    for (const group of this.groups.values())
      if (group.offset !== group.group.offset) group.preview(group.group.offset);
    this.#dirty = true;
  }
  hit(point: Point): { readonly groupId: number; readonly pieceId: number } | undefined {
    const candidates = this.index
      .point(point)
      .map((id) => this.groups.get(id))
      .filter((group) => group !== undefined)
      .sort((a, b) => b.root.depth - a.root.depth);
    for (const group of candidates.filter((g) => !g.group.anchored && this.shown(g.group)))
      for (const { piece } of [...group.images].reverse())
        if (
          this.hitGeometry.contains(piece.id, {
            x: point.x - group.group.offset.x,
            y: point.y - group.group.offset.y,
          })
        )
          return { groupId: group.group.id, pieceId: piece.id };
    return undefined;
  }
  cull(force = false): void {
    if (!this.#dirty && !force) return;
    this.#dirty = false;
    const visible = this.cameras.model.visible();
    const margin = (48 * FP_SCALE) / Math.max(0.01, this.cameras.model.zoom);
    const buffered = {
      minX: visible.minX - margin,
      minY: visible.minY - margin,
      maxX: visible.maxX + margin,
      maxY: visible.maxY + margin,
    };
    for (const group of this.groups.values()) {
      const shown = this.shown(group.group) && intersects(group.currentBounds(), buffered);
      group.root.setVisible(shown);
      if (group.container && group.images.length > 16 && this.definition.actualPieceCount > 256)
        for (const { image, piece } of group.images)
          image.setVisible(shown && intersects(pieceBounds(piece, group.offset), buffered));
      else if (shown) for (const { image } of group.images) image.setVisible(true);
    }
  }
  dispose(): void {
    for (const id of [...this.groups.keys()]) this.#remove(id);
    for (const image of this.#images.values()) image.destroy();
    this.#images.clear();
    this.index.clear();
  }
}
