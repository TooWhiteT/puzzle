import type Phaser from 'phaser';
import type { AtlasFrame, PreparedAtlas } from '@puzzle/game-worker';

/** CPU canvas pages stay alive until the texture manager has released every registered frame. */
export class TextureAtlasManager {
  readonly #frames: Map<number, AtlasFrame>;
  readonly #keys: string[] = [];
  #disposed = false;
  constructor(
    readonly scene: Phaser.Scene,
    readonly atlas: PreparedAtlas,
    readonly reference?: HTMLCanvasElement,
  ) {
    this.#frames = new Map(atlas.frames.map((frame) => [frame.id, frame]));
    try {
      for (const [pageId, page] of atlas.pages.entries()) {
        const key = `puzzle-atlas-${pageId}`;
        this.#keys.push(key);
        const texture = scene.textures.addCanvas(key, page);
        if (!texture) throw new Error('图集注册失败');
        for (const frame of atlas.frames.filter((item) => item.page === pageId))
          texture.add(String(frame.id), 0, frame.x, frame.y, frame.width, frame.height);
        texture.refresh();
      }
      if (reference) {
        const texture = scene.textures.addCanvas('puzzle-reference', reference);
        if (!texture) throw new Error('参考图注册失败');
        texture.refresh();
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  frame(id: number): AtlasFrame {
    const frame = this.#frames.get(id);
    if (!frame) throw new Error('缺少拼块纹理');
    return frame;
  }
  key(id: number): string {
    const key = this.#keys[this.frame(id).page];
    if (!key) throw new Error('缺少图集页');
    return key;
  }
  recover(): void {
    if (this.#disposed) return;
    for (const key of this.#keys) {
      const texture = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
      texture.refresh();
    }
    if (this.reference)
      (this.scene.textures.get('puzzle-reference') as Phaser.Textures.CanvasTexture).refresh();
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const key of this.#keys)
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.atlas.dispose();
    if (this.reference) {
      if (this.scene.textures.exists('puzzle-reference'))
        this.scene.textures.remove('puzzle-reference');
      this.reference.width = this.reference.height = 1;
    }
    this.#frames.clear();
  }
}
