import type Phaser from 'phaser';
import { FP_SCALE } from '@puzzle/puzzle-core';
import type { Point, GameDefinition } from '@puzzle/puzzle-core';
import type { TextureAtlasManager } from './atlas-manager.js';
import type { CameraRig } from './camera.js';
import type { PreviewPort, TrayInputPort } from './input.js';

interface Slot {
  readonly pieceId: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
/** Virtual visible cells + one-row overscan. The image pool is bounded by viewport demand, not N. */
export class TrayRenderer implements TrayInputPort {
  readonly #pool: Phaser.GameObjects.Image[] = [];
  readonly #slots = new Map<number, Slot>();
  readonly #background: Phaser.GameObjects.Graphics;
  readonly #pieces;
  #ids: readonly number[] = [];
  #scroll = 0;
  #selected: number | null = null;
  constructor(
    readonly scene: Phaser.Scene,
    readonly cameras: CameraRig,
    readonly atlas: TextureAtlasManager,
    definition: GameDefinition,
  ) {
    this.#pieces = new Map(definition.pieces.map((piece) => [piece.id, piece]));
    this.#background = scene.add.graphics();
    cameras.layer(this.#background, 'tray');
  }
  get activeCount(): number {
    return this.#slots.size;
  }
  get poolSize(): number {
    return this.#pool.length;
  }
  get scrollOffset(): number {
    return this.#scroll;
  }
  get header(): number {
    return this.cameras.layout.horizontal ? 32 : 48;
  }
  #geometry() {
    const { tray, dpr, horizontal } = this.cameras.layout;
    const width = tray.width / dpr;
    const height = tray.height / dpr;
    const columns = horizontal ? 1 : Math.max(1, Math.floor((width - 24) / 96));
    const cellWidth = horizontal ? 108 : (width - 24) / columns;
    const cellHeight = horizontal ? Math.max(60, height - this.header - 12) : 108;
    const extent = horizontal
      ? this.#ids.length * cellWidth + 24
      : Math.ceil(this.#ids.length / columns) * cellHeight + this.header + 12;
    return {
      width,
      height,
      columns,
      cellWidth,
      cellHeight,
      extent,
      visibleExtent: horizontal ? width : height,
    };
  }
  setIds(ids: readonly number[]): void {
    this.#ids = ids;
    if (this.#selected !== null && !ids.includes(this.#selected)) this.#selected = null;
    this.render();
  }
  select(id: number | null): void {
    this.#selected = id;
    this.render();
  }
  scroll(delta: number): void {
    this.#scroll += delta;
    this.render();
  }
  render(): void {
    const { horizontal } = this.cameras.layout;
    const g = this.#geometry();
    if (g.width < 32 || g.height < 32) return;
    this.#scroll = Math.max(0, Math.min(Math.max(0, g.extent - g.visibleExtent), this.#scroll));
    const firstRow = Math.max(
      0,
      Math.floor(this.#scroll / (horizontal ? g.cellWidth : g.cellHeight)) - 1,
    );
    const rows = Math.ceil(g.visibleExtent / (horizontal ? g.cellWidth : g.cellHeight)) + 3;
    const first = firstRow * (horizontal ? 1 : g.columns);
    const count = rows * (horizontal ? 1 : g.columns);
    this.#background.clear();
    this.#slots.clear();
    let used = 0;
    for (let index = first; index < Math.min(this.#ids.length, first + count); index += 1) {
      const pieceId = this.#ids[index];
      if (pieceId === undefined) continue;
      const frame = this.atlas.frame(pieceId);
      let image = this.#pool[used];
      if (!image) {
        image = this.scene.add
          .image(0, 0, this.atlas.key(pieceId), String(pieceId))
          .setOrigin(0, 0)
          .setDepth(2);
        this.cameras.layer(image, 'tray');
        this.#pool.push(image);
      }
      const cellX = horizontal
        ? 12 + index * g.cellWidth - this.#scroll
        : 12 + (index % g.columns) * g.cellWidth;
      const cellY = horizontal
        ? this.header
        : this.header + Math.floor(index / g.columns) * g.cellHeight - this.#scroll;
      this.#background
        .fillStyle(pieceId === this.#selected ? 0xdbe9ce : 0xffffff)
        .fillRoundedRect(cellX + 3, cellY + 3, g.cellWidth - 6, g.cellHeight - 6, 9);
      const ratio = Math.min((g.cellWidth - 20) / frame.width, (g.cellHeight - 20) / frame.height);
      const width = frame.width * ratio;
      const height = frame.height * ratio;
      const left = cellX + (g.cellWidth - width) / 2;
      const top = cellY + (g.cellHeight - height) / 2;
      image
        .setTexture(this.atlas.key(pieceId), String(pieceId))
        .setDisplaySize(width, height)
        .setPosition(left, top)
        .setVisible(true);
      this.#slots.set(pieceId, { pieceId, left, top, width, height });
      used += 1;
    }
    for (const image of this.#pool.slice(used)) image.setVisible(false);
    this.cameras.tray.setScroll(0, 0); // Pool coordinates already subtract the view-only scroll offset.
  }
  hit(point: Point): { readonly pieceId: number; readonly anchor: Point } | undefined {
    const { tray, dpr } = this.cameras.layout;
    const local = { x: (point.x - tray.x) / dpr, y: (point.y - tray.y) / dpr };
    if (local.y < this.header) return undefined;
    for (const slot of this.#slots.values()) {
      if (
        local.x < slot.left ||
        local.x > slot.left + slot.width ||
        local.y < slot.top ||
        local.y > slot.top + slot.height
      )
        continue;
      const frame = this.atlas.frame(slot.pieceId);
      const piece = this.#pieces.get(slot.pieceId);
      if (!piece) continue;
      const x =
        piece.origin.x +
        frame.logicalOffsetX +
        ((local.x - slot.left) / slot.width) * frame.logicalWidth;
      const y =
        piece.origin.y +
        frame.logicalOffsetY +
        ((local.y - slot.top) / slot.height) * frame.logicalHeight;
      return {
        pieceId: slot.pieceId,
        anchor: {
          x: Math.max(piece.origin.x, Math.min(piece.origin.x + piece.localBounds.maxX, x)),
          y: Math.max(piece.origin.y, Math.min(piece.origin.y + piece.localBounds.maxY, y)),
        },
      };
    }
    return undefined;
  }
  screen(pieceId: number): Point | undefined {
    const slot = this.#slots.get(pieceId);
    const { tray, dpr } = this.cameras.layout;
    if (!slot) return undefined;
    const left = Math.max(0, slot.left),
      right = Math.min(tray.width / dpr, slot.left + slot.width);
    const top = Math.max(this.header, slot.top),
      bottom = Math.min(tray.height / dpr, slot.top + slot.height);
    if (right <= left || bottom <= top) return undefined;
    return { x: tray.x + ((left + right) / 2) * dpr, y: tray.y + ((top + bottom) / 2) * dpr };
  }
  dispose(): void {
    this.#background.destroy();
    for (const image of this.#pool) image.destroy();
    this.#pool.length = 0;
    this.#slots.clear();
  }
}
export class DragPreview implements PreviewPort {
  #image: Phaser.GameObjects.Image | undefined;
  readonly #pieces;
  constructor(
    readonly scene: Phaser.Scene,
    readonly cameras: CameraRig,
    readonly atlas: TextureAtlasManager,
    definition: GameDefinition,
  ) {
    this.#pieces = new Map(definition.pieces.map((piece) => [piece.id, piece]));
  }
  show(pieceId: number, point: Point, anchor: Point): void {
    const piece = this.#pieces.get(pieceId);
    if (!piece) return;
    const frame = this.atlas.frame(pieceId);
    if (!this.#image) {
      this.#image = this.scene.add
        .image(0, 0, this.atlas.key(pieceId), String(pieceId))
        .setOrigin(0, 0)
        .setDepth(100000)
        .setAlpha(0.94);
      this.cameras.layer(this.#image, 'overlay');
    }
    const zoom = this.cameras.model.zoom / this.cameras.layout.dpr;
    const { dpr } = this.cameras.layout;
    this.#image
      .setTexture(this.atlas.key(pieceId), String(pieceId))
      .setDisplaySize(
        (frame.logicalWidth / FP_SCALE) * zoom,
        (frame.logicalHeight / FP_SCALE) * zoom,
      )
      .setPosition(
        point.x / dpr - ((anchor.x - piece.origin.x - frame.logicalOffsetX) / FP_SCALE) * zoom,
        point.y / dpr - ((anchor.y - piece.origin.y - frame.logicalOffsetY) / FP_SCALE) * zoom,
      )
      .setVisible(true);
  }
  hide(): void {
    this.#image?.setVisible(false);
  }
  dispose(): void {
    this.#image?.destroy();
    this.#image = undefined;
  }
}
