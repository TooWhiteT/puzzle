import { useEffect, useRef, useState } from 'react';
import { loadTexture } from './texture-source';

interface PocReport {
  readonly renderer: string;
  readonly texture: string;
  readonly cameras: number;
  readonly clicks: number;
  readonly drags: number;
  readonly trayClicks: number;
  readonly context: string;
  readonly error: string;
}

const initialReport: PocReport = {
  renderer: 'loading',
  texture: 'loading',
  cameras: 0,
  clicks: 0,
  drags: 0,
  trayClicks: 0,
  context: 'active',
  error: '',
};

export function PhaserPoc() {
  const host = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState(initialReport);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const controller = new AbortController();
    let dispose = () => {};
    const mount = async () => {
      const [{ default: Phaser }, source] = await Promise.all([
        import('phaser'),
        loadTexture(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      let current: PocReport = { ...initialReport, texture: source.mode };
      const publish = (patch: Partial<PocReport>) => {
        if (controller.signal.aborted) return;
        current = { ...current, ...patch };
        setReport(current);
      };
      class CompatibilityScene extends Phaser.Scene {
        create() {
          const texture = this.textures.addCanvas('poc-atlas', source.canvas);
          if (!texture) throw new Error('Dynamic texture registration failed');
          texture.add('left', 0, 0, 0, 32, 64);
          texture.add('right', 0, 32, 0, 32, 64);
          texture.refresh();
          const piece = this.add
            .image(180, 180, 'poc-atlas', 'left')
            .setDisplaySize(80, 160)
            .setInteractive();
          const trayPiece = this.add
            .image(1096, 180, 'poc-atlas', 'right')
            .setDisplaySize(64, 128)
            .setInteractive();
          this.cameras.main.setViewport(0, 0, 448, 360).setBackgroundColor('#e7eee9');
          const tray = this.cameras
            .add(448, 0, 192, 360)
            .setScroll(1000, 0)
            .setBackgroundColor('#dce5e8');
          tray.ignore(piece);
          this.cameras.main.ignore(trayPiece);
          piece.on('pointerdown', () => publish({ clicks: current.clicks + 1 }));
          trayPiece.on('pointerdown', () => publish({ trayClicks: current.trayClicks + 1 }));
          this.input.setDraggable(piece);
          piece.on('drag', (_pointer: Phaser.Input.Pointer, x: number, y: number) =>
            piece.setPosition(x, y),
          );
          piece.on('dragend', () => publish({ drags: current.drags + 1 }));
          publish({
            renderer: this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
            cameras: this.cameras.cameras.length,
          });
        }
      }
      const canvasOnly = new URLSearchParams(location.search).get('renderer') === 'canvas';
      const game = new Phaser.Game({
        type: canvasOnly ? Phaser.CANVAS : Phaser.AUTO,
        parent: container,
        width: 640,
        height: 360,
        backgroundColor: '#e7eee9',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        render: { antialias: false, pixelArt: true, preserveDrawingBuffer: true },
        audio: { noAudio: true },
        banner: false,
        scene: CompatibilityScene,
      });
      const lost = () => publish({ context: 'lost' });
      const restored = () => publish({ context: 'restored' });
      game.canvas.addEventListener('webglcontextlost', lost);
      game.canvas.addEventListener('webglcontextrestored', restored);
      dispose = () => {
        game.canvas.removeEventListener('webglcontextlost', lost);
        game.canvas.removeEventListener('webglcontextrestored', restored);
        // No game state exists in this POC. Destruction owns the GPU resources and canvas.
        game.destroy(true);
      };
    };
    void mount().catch((error: unknown) => {
      if (!controller.signal.aborted)
        setReport({
          ...initialReport,
          error: error instanceof Error ? error.message : 'POC failed',
        });
    });
    return () => {
      controller.abort();
      dispose();
    };
  }, []);

  return (
    <section aria-label="Phaser 兼容性检查">
      <div className="poc-canvas" ref={host} data-testid="poc-canvas" />
      <dl className="checks">
        <div>
          <dt>渲染器</dt>
          <dd data-testid="renderer">{report.renderer}</dd>
        </div>
        <div>
          <dt>纹理路径</dt>
          <dd data-testid="texture-mode">{report.texture}</dd>
        </div>
        <div>
          <dt>Camera</dt>
          <dd data-testid="camera-count">{report.cameras}</dd>
        </div>
        <div>
          <dt>点击</dt>
          <dd data-testid="click-count">{report.clicks}</dd>
        </div>
        <div>
          <dt>拖动释放</dt>
          <dd data-testid="drag-count">{report.drags}</dd>
        </div>
        <div>
          <dt>右侧点击</dt>
          <dd data-testid="tray-click-count">{report.trayClicks}</dd>
        </div>
        <div>
          <dt>GPU 上下文</dt>
          <dd data-testid="context-state">{report.context}</dd>
        </div>
      </dl>
      {report.error && <p role="alert">{report.error}</p>}
      <p className="hint">拖动左侧色块，点击右侧色块以检查两个 Camera 的输入。</p>
    </section>
  );
}
