import { createConfig, generateSquare, maximumWorkspace } from '@puzzle/puzzle-core';
import { quantizeOffset } from '@puzzle/game-engine';
import { GameBridge } from '@puzzle/game-bridge';

const SEED = '00000001000000020000000300000004';
let nextSession = 0;
export type DemoFixture = 'tray' | 'desktop' | 'overlap' | 'group';
export function createDemoSession(target: number, fixture: DemoFixture = 'tray') {
  const config = createConfig({
    protocolVersion: 2,
    imageId: 'm2-mountain-original',
    imageVersion: '1',
    targetPieceCount: target,
    snapDistanceFp: 8192,
    cutSeed: SEED,
    scatterSeed: SEED,
  });
  const definition = generateSquare(config, 8, 5);
  const desktop = fixture !== 'tray';
  const offsets = definition.pieces.map(({ id, origin, localBounds }) => {
    // Explicit demo/benchmark fixtures, not the M3 scatter strategy implementation.
    const offset =
      fixture === 'overlap'
        ? {
            x: definition.logicalWidth / 2 - origin.x - localBounds.maxX / 2,
            y: definition.logicalHeight / 2 - origin.y - localBounds.maxY / 2,
          }
        : fixture === 'group'
          ? { x: id === definition.actualPieceCount ? 1500 * 256 : 0, y: 0 }
          : desktop && definition.actualPieceCount === 4
            ? { x: (id === 1 || id === 3 ? -300 : 300) * 256, y: (id <= 2 ? -180 : 180) * 256 }
            : desktop
              ? {
                  x: (id % definition.columns) * 24 * 256,
                  y: Math.floor((id - 1) / definition.columns) * 24 * 256,
                }
              : { x: 0, y: 0 };
    return { pieceId: id, offset: quantizeOffset(offset) };
  });
  const workspace = desktop
    ? maximumWorkspace(definition)
    : { minX: 0, minY: 0, maxX: definition.logicalWidth, maxY: definition.logicalHeight };
  return {
    id: ++nextSession,
    bridge: new GameBridge(config, definition, {
      offsets,
      workspace,
      tray: desktop ? [] : definition.pieces.map(({ id }) => id),
    }),
    target,
  };
}

/** Repository-authored sample raster. No remote assets, uploaded content or random source. */
export async function createDemoImage(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持绘图');
  const sky = ctx.createLinearGradient(0, 0, 0, 1000);
  sky.addColorStop(0, '#e2d9c0');
  sky.addColorStop(0.5, '#d6ddd0');
  sky.addColorStop(1, '#c1cec5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1600, 1000);
  ctx.fillStyle = '#f4e8c9';
  ctx.beginPath();
  ctx.arc(1140, 220, 78, 0, Math.PI * 2);
  ctx.fill();
  const mountain = (points: readonly (readonly [number, number])[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 750);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(1600, 850);
    ctx.lineTo(0, 850);
    ctx.closePath();
    ctx.fill();
  };
  mountain(
    [
      [0, 440],
      [190, 320],
      [340, 435],
      [550, 220],
      [710, 395],
      [860, 330],
      [1040, 475],
      [1240, 295],
      [1470, 445],
      [1600, 390],
    ],
    '#9cafa5',
  );
  mountain(
    [
      [0, 630],
      [200, 510],
      [375, 570],
      [595, 405],
      [795, 600],
      [970, 485],
      [1180, 620],
      [1420, 455],
      [1600, 580],
    ],
    '#667e77',
  );
  mountain(
    [
      [0, 720],
      [230, 665],
      [410, 705],
      [650, 615],
      [870, 730],
      [1110, 680],
      [1390, 715],
      [1600, 650],
    ],
    '#3d5b56',
  );
  ctx.fillStyle = '#adc5bd';
  ctx.beginPath();
  ctx.moveTo(0, 785);
  ctx.bezierCurveTo(370, 700, 650, 770, 1020, 740);
  ctx.lineTo(1600, 790);
  ctx.lineTo(1600, 1000);
  ctx.lineTo(0, 1000);
  ctx.fill();
  ctx.strokeStyle = '#dce4d5';
  ctx.lineWidth = 4;
  for (let i = 0; i < 19; i += 1) {
    const y = 800 + i * 10;
    const x = 80 + ((i * 173) % 1200);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 90 + i * 3, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#71826d';
  ctx.beginPath();
  ctx.moveTo(900, 1000);
  ctx.bezierCurveTo(1030, 900, 1280, 920, 1600, 840);
  ctx.lineTo(1600, 1000);
  ctx.fill();
  ctx.fillStyle = '#d9bc85';
  ctx.fillRect(1120, 770, 180, 116);
  ctx.fillStyle = '#354c48';
  ctx.beginPath();
  ctx.moveTo(1090, 780);
  ctx.lineTo(1208, 692);
  ctx.lineTo(1330, 780);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5dfa5';
  ctx.fillRect(1144, 802, 34, 43);
  ctx.fillRect(1236, 802, 34, 43);
  ctx.fillStyle = '#7f6750';
  ctx.fillRect(1196, 817, 30, 69);
  const tree = (x: number, y: number, size: number) => {
    ctx.fillStyle = '#2e5148';
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x - size * 0.35, y);
    ctx.lineTo(x + size * 0.35, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4b5948';
    ctx.fillRect(x - 3, y - 6, 6, size * 0.2);
  };
  for (const [x, y, size] of [
    [75, 850, 240],
    [150, 845, 180],
    [1470, 902, 250],
    [1395, 890, 170],
    [1040, 865, 135],
    [450, 760, 105],
  ] as const)
    tree(x, y, size);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('样图生成失败'))),
      'image/png',
    ),
  );
  canvas.width = 1;
  canvas.height = 1;
  return blob;
}
