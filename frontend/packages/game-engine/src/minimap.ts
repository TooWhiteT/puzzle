import type Phaser from 'phaser';
import type { Point } from '@puzzle/puzzle-core';
import { FP_SCALE } from '@puzzle/puzzle-core';
import type { CameraRig } from './camera.js';
import type { RenderRegistry } from './rendering.js';

/** View-only projection, rasterized only when dirty. One 162×116 texture avoids N graphics draws/frame. */
export class Minimap {
  readonly image: Phaser.GameObjects.Image;
  readonly texture: Phaser.Textures.CanvasTexture;
  enabled: boolean;
  readonly #rect = { x: 12, y: 12, width: 156, height: 110 };
  constructor(
    readonly scene: Phaser.Scene,
    readonly cameras: CameraRig,
    readonly registry: RenderRegistry,
  ) {
    this.enabled = typeof matchMedia !== 'undefined' && matchMedia('(min-width:720px)').matches;
    const texture = scene.textures.createCanvas('puzzle-minimap', 162, 116);
    if (!texture) throw new Error('小地图初始化失败');
    this.texture = texture;
    this.image = scene.add
      .image(9, 9, 'puzzle-minimap')
      .setOrigin(0)
      .setDepth(1000)
      .setVisible(false);
    cameras.layer(this.image, 'overlay');
  }
  hit(p: Point): boolean {
    const r = this.#rect,
      d = this.cameras.layout.dpr;
    return (
      this.enabled &&
      p.x / d >= r.x &&
      p.y / d >= r.y &&
      p.x / d <= r.x + r.width &&
      p.y / d <= r.y + r.height
    );
  }
  pan(p: Point): void {
    const b = this.registry.state.workspace,
      r = this.#rect,
      d = this.cameras.layout.dpr;
    this.cameras.model.center = {
      x:
        (b.minX + Math.max(0, Math.min(1, (p.x / d - r.x) / r.width)) * (b.maxX - b.minX)) /
        FP_SCALE,
      y:
        (b.minY + Math.max(0, Math.min(1, (p.y / d - r.y) / r.height)) * (b.maxY - b.minY)) /
        FP_SCALE,
    };
    this.cameras.model.clamp();
    this.cameras.apply();
  }
  draw(): void {
    this.image.setVisible(this.enabled);
    if (!this.enabled) return;
    const ctx = this.texture.context,
      b = this.registry.state.workspace,
      r = this.#rect;
    const x = (v: number) => 3 + ((v - b.minX) / (b.maxX - b.minX)) * r.width;
    const y = (v: number) => 3 + ((v - b.minY) / (b.maxY - b.minY)) * r.height;
    ctx.clearRect(0, 0, 162, 116);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.fillRect(0, 0, 162, 116);
    ctx.save();
    ctx.beginPath();
    ctx.rect(3, 3, r.width, r.height);
    ctx.clip();
    const d = this.registry.definition;
    ctx.strokeStyle = '#aab7a1';
    ctx.lineWidth = 1;
    ctx.strokeRect(x(0), y(0), x(d.logicalWidth) - x(0), y(d.logicalHeight) - y(0));
    for (const group of this.registry.groups.values()) {
      const v = group.bounds;
      ctx.fillStyle = group.group.anchored ? '#63784e' : '#a2aa96';
      ctx.fillRect(
        x(v.minX),
        y(v.minY),
        Math.max(1, x(v.maxX) - x(v.minX)),
        Math.max(1, y(v.maxY) - y(v.minY)),
      );
    }
    const v = this.cameras.model.visible();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#466b3d';
    ctx.strokeRect(x(v.minX), y(v.minY), x(v.maxX) - x(v.minX), y(v.maxY) - y(v.minY));
    ctx.restore();
    this.texture.refresh();
  }
  dispose(): void {
    this.image.destroy();
    if (this.scene.textures.exists('puzzle-minimap')) this.scene.textures.remove('puzzle-minimap');
  }
}
