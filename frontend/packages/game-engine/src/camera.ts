import type Phaser from 'phaser';
import { FP_SCALE } from '@puzzle/puzzle-core';
import type { Bounds, Point, PuzzleDefinition } from '@puzzle/puzzle-core';

export interface Viewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface StageLayout {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly world: Viewport;
  readonly tray: Viewport;
  readonly horizontal: boolean;
}
export function stageLayout(width: number, height: number, dpr: number): StageLayout {
  const horizontal = width / dpr < 720;
  const traySize = Math.min(
    horizontal ? 148 * dpr : 232 * dpr,
    (horizontal ? height : width) * 0.45,
  );
  return {
    width,
    height,
    dpr,
    horizontal,
    world: {
      x: 0,
      y: 0,
      width: horizontal ? width : width - traySize,
      height: horizontal ? height - traySize : height,
    },
    tray: {
      x: horizontal ? 0 : width - traySize,
      y: horizontal ? height - traySize : 0,
      width: horizontal ? width : traySize,
      height: horizontal ? traySize : height,
    },
  };
}
/** Rotation-free view transform, independent of Phaser's previous-frame camera matrix. */
export class CameraModel {
  center = { x: 0, y: 0 };
  zoom = 1;
  fitZoom = 1;
  viewport: Viewport = { x: 0, y: 0, width: 1, height: 1 };
  workspace: Bounds;
  constructor(readonly definition: PuzzleDefinition) {
    this.workspace = {
      minX: 0,
      minY: 0,
      maxX: definition.logicalWidth,
      maxY: definition.logicalHeight,
    };
  }
  resize(viewport: Viewport, dpr: number, oldDpr: number, first: boolean): void {
    this.viewport = viewport;
    this.fitZoom = Math.max(
      0.0001,
      Math.min(
        Math.max(1, viewport.width - 64 * dpr) / (this.definition.logicalWidth / FP_SCALE),
        Math.max(1, viewport.height - 64 * dpr) / (this.definition.logicalHeight / FP_SCALE),
      ),
    );
    if (first) this.fit();
    else {
      this.zoom = this.limitZoom((this.zoom / oldDpr) * dpr);
      this.clamp();
    }
  }
  fit(): void {
    this.fitBounds({
      minX: 0,
      minY: 0,
      maxX: this.definition.logicalWidth,
      maxY: this.definition.logicalHeight,
    });
  }
  fitBounds(bounds: Bounds): void {
    this.zoom = this.limitZoom(
      Math.min(
        (this.viewport.width * 0.9) / ((bounds.maxX - bounds.minX) / FP_SCALE),
        (this.viewport.height * 0.9) / ((bounds.maxY - bounds.minY) / FP_SCALE),
      ),
    );
    this.center = {
      x: (bounds.minX + bounds.maxX) / (FP_SCALE * 2),
      y: (bounds.minY + bounds.maxY) / (FP_SCALE * 2),
    };
    this.clamp();
  }
  limitZoom(value: number): number {
    return Math.max(this.fitZoom / 16, Math.min(this.fitZoom * 8, value));
  }
  world(point: Point): Point {
    const v = this.viewport;
    return {
      x: (this.center.x + (point.x - v.x - v.width / 2) / this.zoom) * FP_SCALE,
      y: (this.center.y + (point.y - v.y - v.height / 2) / this.zoom) * FP_SCALE,
    };
  }
  screen(point: Point): Point {
    const v = this.viewport;
    return {
      x: v.x + v.width / 2 + (point.x / FP_SCALE - this.center.x) * this.zoom,
      y: v.y + v.height / 2 + (point.y / FP_SCALE - this.center.y) * this.zoom,
    };
  }
  zoomAt(point: Point, zoom: number): void {
    const anchor = this.world(point);
    this.zoom = this.limitZoom(zoom);
    const after = this.world(point);
    this.center = {
      x: this.center.x + (anchor.x - after.x) / FP_SCALE,
      y: this.center.y + (anchor.y - after.y) / FP_SCALE,
    };
    this.clamp();
  }
  pan(dx: number, dy: number): void {
    this.center = { x: this.center.x - dx / this.zoom, y: this.center.y - dy / this.zoom };
    this.clamp();
  }
  clamp(): void {
    const axis = (center: number, min: number, max: number, size: number) =>
      size >= max - min
        ? (min + max) / 2
        : Math.max(min + size / 2, Math.min(max - size / 2, center));
    this.center = {
      x: axis(
        this.center.x,
        this.workspace.minX / FP_SCALE,
        this.workspace.maxX / FP_SCALE,
        this.viewport.width / this.zoom,
      ),
      y: axis(
        this.center.y,
        this.workspace.minY / FP_SCALE,
        this.workspace.maxY / FP_SCALE,
        this.viewport.height / this.zoom,
      ),
    };
  }
  visible(): Bounds {
    return {
      minX: (this.center.x - this.viewport.width / this.zoom / 2) * FP_SCALE,
      minY: (this.center.y - this.viewport.height / this.zoom / 2) * FP_SCALE,
      maxX: (this.center.x + this.viewport.width / this.zoom / 2) * FP_SCALE,
      maxY: (this.center.y + this.viewport.height / this.zoom / 2) * FP_SCALE,
    };
  }
}
export class CameraRig {
  readonly world: Phaser.Cameras.Scene2D.Camera;
  readonly tray: Phaser.Cameras.Scene2D.Camera;
  readonly overlay: Phaser.Cameras.Scene2D.Camera;
  readonly model: CameraModel;
  layout = stageLayout(1, 1, 1);
  #first = true;
  constructor(
    readonly scene: Phaser.Scene,
    definition: PuzzleDefinition,
  ) {
    this.model = new CameraModel(definition);
    this.world = scene.cameras.main.setBackgroundColor('#e9eee5');
    this.tray = scene.cameras.add().setOrigin(0, 0).setBackgroundColor('#f7f8f4');
    this.overlay = scene.cameras.add().setOrigin(0, 0);
  }
  resize(width: number, height: number, dpr: number): void {
    const oldDpr = this.layout.dpr;
    this.layout = stageLayout(width, height, dpr);
    const { world, tray } = this.layout;
    this.world.setViewport(world.x, world.y, world.width, world.height);
    this.tray.setViewport(tray.x, tray.y, tray.width, tray.height).setZoom(dpr);
    this.overlay.setViewport(0, 0, width, height).setScroll(0, 0).setZoom(dpr);
    this.model.resize(world, dpr, oldDpr, this.#first);
    this.#first = false;
    this.apply();
  }
  apply(): void {
    this.world.setZoom(this.model.zoom).centerOn(this.model.center.x, this.model.center.y);
  }
  layer(object: Phaser.GameObjects.GameObject, layer: 'world' | 'tray' | 'overlay'): void {
    if (layer !== 'world') this.world.ignore(object);
    if (layer !== 'tray') this.tray.ignore(object);
    if (layer !== 'overlay') this.overlay.ignore(object);
  }
  inTray(point: Point): boolean {
    const v = this.layout.tray;
    return point.x >= v.x && point.y >= v.y && point.x < v.x + v.width && point.y < v.y + v.height;
  }
}
