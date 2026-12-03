import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Point, PuzzleState } from '../packages/puzzle-core/src/index.js';

interface Debug {
  state(): PuzzleState;
  point(id: number): Point | null;
  target(id: number, offset: Point): Point | null;
  project(point: Point): Point | null;
  frames(): readonly number[];
  resetFrames(): void;
  pauseRendering(): void;
  resumeRendering(): void;
  diagnostics(): {
    readonly attempts: number;
    readonly cameras: number;
    readonly worldImages: number;
    readonly trayActive: number;
    readonly trayPool: number;
    readonly atlasBytes: number;
    readonly atlasMode: string;
    readonly zoom: number;
    readonly center: Point;
    readonly layout: {
      readonly dpr: number;
      readonly tray: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
      };
      readonly horizontal: boolean;
    };
  };
}
declare global {
  interface Window {
    puzzleDebug: Debug;
  }
}
async function ready(page: Page, query = '', pieces = 4) {
  await page.goto(`/?legacy=1&test=1&pieces=${pieces}${query}`);
  await expect(page.getByTestId('game-canvas')).toHaveAttribute(
    'data-renderer',
    /^(WebGL|Canvas)$/,
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByTestId('game-canvas').locator('canvas')).toHaveCount(1);
}
async function state(page: Page) {
  return page.evaluate(() => {
    const debug = window.puzzleDebug;
    return debug.state();
  });
}
async function dragPiece(page: Page, id: number, offset: Point) {
  const [start, end] = await page.evaluate(
    ({ id, offset }) => {
      const debug = window.puzzleDebug;
      return [debug.point(id), debug.target(id, offset)];
    },
    { id, offset },
  );
  if (!start || !end) throw new Error('Piece geometry unavailable');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
}

test('M2 renders real cropped frames, isolates cameras, and commits a tray drag once', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  const initial = await state(page);
  expect(initial.tray.length).toBe(4);
  await dragPiece(page, 1, { x: 0, y: 0 });
  await expect(page.getByTestId('sequence')).toHaveText('1');
  const current = await state(page);
  expect(current.tray).toEqual([2, 3, 4]);
  const stats = await page.evaluate(() => window.puzzleDebug.diagnostics());
  expect(stats.cameras).toBe(3);
  expect(stats.attempts).toBe(1);
  expect(stats.worldImages).toBe(1);
  await page.getByRole('button', { name: /撤销/ }).click();
  await expect(page.getByTestId('sequence')).toHaveText('2');
  expect((await state(page)).tray).toEqual(initial.tray);
  expect(errors).toEqual([]);
});
test('M2 desktop release snaps and merges as one command, with one-step undo', async ({ page }) => {
  await ready(page, '&fixture=desktop');
  // Native mobile WebKit rounds mouse coordinates to CSS pixels. Aim at the
  // neighbor center; exact threshold inclusion is pinned by the Core fixtures.
  await dragPiece(page, 1, { x: 300 * 256, y: -180 * 256 });
  await expect(page.getByTestId('sequence')).toHaveText('1');
  expect((await state(page)).groups.find((group) => group.id === 1)?.pieceIds).toEqual([1, 2]);
  await page.getByRole('button', { name: /撤销/ }).click();
  expect((await state(page)).groups.length).toBe(4);
});

test('M2 completes the real image and freezes commands after the final place', async ({
  page,
}, info) => {
  await ready(page);
  for (const id of [1, 2, 3, 4]) await dragPiece(page, id, { x: 0, y: 0 });
  await expect(page.getByTestId('sequence')).toHaveText('4');
  await expect(page.getByTestId('progress')).toHaveText('100%');
  await expect(page.getByText('每一块，都找到了伙伴。')).toBeVisible();
  await expect(page.getByRole('button', { name: /撤销/ })).toBeDisabled();
  const current = await state(page);
  expect(current.status).toBe('COMPLETED');
  expect(current.groups.length).toBe(1);
  expect(current.tray).toEqual([]);
  await page.getByRole('button', { name: '适应画面' }).click();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  // Check the actual compositor image, not a mock texture or a preserved WebGL drawing buffer.
  const canvas = page.getByTestId('game-canvas').locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas hidden');
  const point = await page.evaluate(() =>
    window.puzzleDebug.project({ x: (1160 / 1600) * 1048576, y: (820 / 1000) * 655360 }),
  );
  if (!point) throw new Error('Missing projection');
  const png = await canvas.screenshot();
  const rgb = await page.evaluate(
    async ({ url, x, y, width, height }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const copy = document.createElement('canvas');
      copy.width = image.naturalWidth;
      copy.height = image.naturalHeight;
      const context = copy.getContext('2d');
      if (!context) throw new Error('2D unavailable');
      context.drawImage(image, 0, 0);
      return [
        ...context.getImageData(
          Math.floor((x / width) * copy.width),
          Math.floor((y / height) * copy.height),
          1,
          1,
        ).data,
      ];
    },
    {
      url: `data:image/png;base64,${png.toString('base64')}`,
      x: point.x - box.x,
      y: point.y - box.y,
      width: box.width,
      height: box.height,
    },
  );
  for (const [index, expected] of [245, 223, 165, 255].entries())
    expect(Math.abs((rgb[index] ?? 0) - expected)).toBeLessThanOrEqual(4);
  await page.screenshot({
    path: `../output/playwright/m2-complete-${info.project.name}.png`,
    fullPage: true,
  });
});

test('M2 cancels drag on pointercancel and blur without changing history', async ({ page }) => {
  await ready(page, '&fixture=desktop');
  const initial = await state(page);
  const start = await page.evaluate(() => window.puzzleDebug.point(1));
  if (!start) throw new Error('Missing piece');
  for (const kind of ['pointercancel', 'blur']) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 35, start.y + 25, { steps: 4 });
    expect(await state(page)).toEqual(initial);
    if (kind === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else await page.getByTestId('game-canvas').locator('canvas').dispatchEvent('pointercancel');
    await page.mouse.up();
    expect(await state(page)).toEqual(initial);
  }
});

test('M2 camera controls and React rerenders keep the same canvas and core revision', async ({
  page,
}) => {
  await ready(page, '&fixture=desktop');
  const initial = await state(page);
  const canvas = page.getByTestId('game-canvas').locator('canvas');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    element.dataset.identity = 'original';
  });
  const zoom = await page.evaluate(() => window.puzzleDebug.diagnostics().zoom);
  await page.getByRole('button', { name: '放大', exact: true }).click();
  expect(await page.evaluate(() => window.puzzleDebug.diagnostics().zoom)).toBeGreaterThan(zoom);
  await page.getByRole('button', { name: '操作说明' }).click();
  await page.getByRole('button', { name: '知道了' }).click();
  await page.getByRole('combobox', { name: '目标片数' }).selectOption('1000');
  await expect(canvas).toHaveAttribute('data-identity', 'original');
  expect(await state(page)).toEqual(initial);
});

test('M2 preserves render pause requested before asynchronous mounting and resumes input', async ({
  page,
}) => {
  await ready(page, '&fixture=desktop&pause=1');
  const initial = await state(page);
  await page.evaluate(() => window.puzzleDebug.resetFrames());
  await dragPiece(page, 1, { x: 300 * 256, y: -180 * 256 });
  await page.waitForTimeout(100);
  expect(await state(page)).toEqual(initial);
  expect(await page.evaluate(() => window.puzzleDebug.frames().length)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.puzzleDebug.resumeRendering());
  await dragPiece(page, 1, { x: 300 * 256, y: -180 * 256 });
  await expect(page.getByTestId('sequence')).toHaveText('1');
  await page.evaluate(() => window.puzzleDebug.pauseRendering());
  const paused = await state(page);
  await dragPiece(page, 3, { x: 300 * 256, y: 180 * 256 });
  expect(await state(page)).toEqual(paused);
});

test('M2 virtualizes a 1000-piece tray and routes wheel events without changing core state', async ({
  page,
}) => {
  await ready(page, '', 1000);
  const initial = await state(page);
  expect(initial.groups.length).toBe(1000);
  const stats = await page.evaluate(() => window.puzzleDebug.diagnostics());
  expect(stats.worldImages).toBe(0);
  expect(stats.trayPool).toBeLessThan(60);
  expect(stats.trayActive).toBeLessThan(60);
  expect(stats.atlasBytes).toBeLessThanOrEqual(96 * 1024 * 1024);
  expect(stats.layout.dpr).toBeLessThanOrEqual(1.5);
  const canvas = await page.getByTestId('game-canvas').locator('canvas').boundingBox();
  if (!canvas) throw new Error('Canvas missing');
  const dimensions = await page
    .getByTestId('game-canvas')
    .locator('canvas')
    .evaluate((element: HTMLCanvasElement) => ({ width: element.width, height: element.height }));
  await page.mouse.move(
    canvas.x +
      ((stats.layout.tray.x + stats.layout.tray.width / 2) / dimensions.width) * canvas.width,
    canvas.y +
      ((stats.layout.tray.y + stats.layout.tray.height / 2) / dimensions.height) * canvas.height,
  );
  if (stats.layout.horizontal) {
    await page.mouse.move(
      canvas.x + canvas.width - 25,
      canvas.y +
        ((stats.layout.tray.y + stats.layout.tray.height / 2) / dimensions.height) * canvas.height,
    );
    await page.mouse.down();
    await page.mouse.move(
      canvas.x + 25,
      canvas.y +
        ((stats.layout.tray.y + stats.layout.tray.height / 2) / dimensions.height) * canvas.height,
      { steps: 12 },
    );
    await page.mouse.up();
  } else await page.mouse.wheel(0, 2200);
  await expect.poll(() => page.evaluate(() => window.puzzleDebug.point(1))).toBeNull();
  expect((await page.evaluate(() => window.puzzleDebug.diagnostics())).zoom).toBe(stats.zoom);
  expect(await state(page)).toEqual(initial);
});

test('M2 survives 20 renderer remounts with one live canvas and preserved undo', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  await dragPiece(page, 1, { x: 0, y: 0 });
  const saved = await state(page);
  for (let i = 0; i < 20; i += 1) {
    await page.getByRole('button', { name: '卸载渲染' }).click();
    await expect(page.getByTestId('game-canvas').locator('canvas')).toHaveCount(0);
    await page.getByRole('button', { name: '挂载渲染' }).click();
    await expect(page.getByTestId('game-canvas')).toHaveAttribute(
      'data-renderer',
      /^(WebGL|Canvas)$/,
    );
    await expect(page.getByTestId('game-canvas').locator('canvas')).toHaveCount(1);
    expect(await state(page)).toEqual(saved);
  }
  await page.getByRole('button', { name: /撤销/ }).click();
  expect((await state(page)).tray.length).toBe(4);
  expect(errors).toEqual([]);
});

test('M2 Canvas and chunked main-thread fallback remain interactive offline', async ({
  page,
  context,
}) => {
  await ready(page, '&renderer=canvas&worker=fail');
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-renderer', 'Canvas');
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-atlas', 'main-thread');
  await context.setOffline(true);
  await dragPiece(page, 1, { x: 0, y: 0 });
  await expect(page.getByTestId('sequence')).toHaveText('1');
  await page.getByRole('button', { name: /撤销/ }).click();
  expect((await state(page)).tray.length).toBe(4);
});

test('M2 a merged group cannot be returned to the tray and its empty corner is not hit', async ({
  page,
}) => {
  await ready(page);
  for (const id of [1, 2, 3]) await dragPiece(page, id, { x: 0, y: 0 });
  const before = await state(page);
  expect(before.groups.find((group) => group.id === 1)?.pieceIds).toEqual([1, 2, 3]);
  const start = await page.evaluate(() => window.puzzleDebug.point(1));
  const tray = await page.evaluate(() => window.puzzleDebug.point(4));
  if (!start || !tray) throw new Error('Missing geometry');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(tray.x, tray.y, { steps: 8 });
  await page.mouse.up();
  expect(await state(page)).toEqual(before);
  await expect(page.getByText('组合需要留在桌面，只有单块可以放回托盘。')).toBeVisible();
  const hole = await page.evaluate(() => window.puzzleDebug.target(4, { x: 0, y: 0 }));
  if (!hole) throw new Error('Missing hole');
  await page.mouse.move(hole.x, hole.y);
  await page.mouse.down();
  await page.mouse.move(hole.x - 25, hole.y - 25, { steps: 4 });
  await page.mouse.up();
  expect(await state(page)).toEqual(before);
});

test('M2 single-piece return and undo restore its original desktop position', async ({ page }) => {
  await ready(page);
  await dragPiece(page, 1, { x: 0, y: 0 });
  const placed = await state(page);
  const point = await page.evaluate(() => window.puzzleDebug.point(1));
  if (!point) throw new Error('Piece missing');
  await page.mouse.click(point.x, point.y);
  await page.getByRole('button', { name: '放回托盘', exact: true }).click();
  await expect(page.getByTestId('tray-count')).toHaveText('4');
  expect((await state(page)).tray).toEqual([2, 3, 4, 1]);
  await page.getByRole('button', { name: /撤销/ }).click();
  const restored = await state(page);
  expect(restored.groups).toEqual(placed.groups);
  expect(restored.tray).toEqual(placed.tray);
});

test('M2 resize and orientation preserve canvas identity, groups and undo', async ({ page }) => {
  test.setTimeout(60000);
  await ready(page, '&fixture=desktop');
  await dragPiece(page, 1, { x: 300 * 256, y: -180 * 256 });
  const saved = await state(page);
  const canvas = page.getByTestId('game-canvas').locator('canvas');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    element.dataset.identity = 'orientation';
  });
  for (let i = 0; i < 20; i += 1) {
    const portrait = i % 2 === 0;
    await page.setViewportSize(
      portrait ? { width: 480, height: 850 } : { width: 1200, height: 760 },
    );
    await expect
      .poll(() => page.evaluate(() => window.puzzleDebug.diagnostics().layout.horizontal))
      .toBe(portrait);
  }
  await expect(canvas).toHaveAttribute('data-identity', 'orientation');
  expect(await state(page)).toEqual(saved);
  await page.getByRole('button', { name: /撤销/ }).click();
  expect((await state(page)).groups.length).toBe(4);
});

test('M2 GPU recovery keeps the latest core state and usable texture frames', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Deterministic context-loss extension is available in Chromium test projects.',
  );
  await ready(page);
  await dragPiece(page, 1, { x: 0, y: 0 });
  const saved = await state(page);
  const canvas = page.getByTestId('game-canvas').locator('canvas');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2') ?? element.getContext('webgl');
    const extension = gl?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('GPU loss extension unavailable');
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 200);
  });
  await expect(page.getByText('正在恢复画面，拼图状态已保留')).toBeVisible();
  await expect(page.getByText('正在恢复画面，拼图状态已保留')).toBeHidden();
  expect(await state(page)).toEqual(saved);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          !(element.getContext('webgl2') ?? element.getContext('webgl'))?.isContextLost(),
      ),
    )
    .toBe(true);
  expect(await page.evaluate(() => window.puzzleDebug.diagnostics().worldImages)).toBe(1);
  await page.getByRole('button', { name: /撤销/ }).click();
  expect((await state(page)).tray.length).toBe(4);
});

test.describe('M2 touch input', () => {
  test.use({ hasTouch: true });
  test('native touch tap places once; Chromium second-finger pinch cancels a pending drag', async ({
    page,
    browserName,
  }) => {
    await ready(page);
    const [start, end] = await page.evaluate(() => {
      const debug = window.puzzleDebug;
      return [debug.point(1), debug.target(1, { x: 0, y: 0 })];
    });
    if (!start || !end) throw new Error('Missing touch coordinates');
    await page.touchscreen.tap(start.x, start.y);
    await page.touchscreen.tap(end.x, end.y);
    await expect(page.getByTestId('sequence')).toHaveText('1');
    expect((await state(page)).tray.length).toBe(3);
    if (browserName === 'chromium') {
      const saved = await state(page);
      const point = await page.evaluate(() => window.puzzleDebug.point(1));
      if (!point) throw new Error('Missing touch piece');
      const client = await page.context().newCDPSession(page);
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: point.x, y: point.y, id: 1 }],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: point.x + 25, y: point.y + 20, id: 1 }],
      });
      expect(await state(page)).toEqual(saved);
      const zoom = await page.evaluate(() => window.puzzleDebug.diagnostics().zoom);
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: point.x + 25, y: point.y + 20, id: 1 },
          { x: point.x + 95, y: point.y + 20, id: 2 },
        ],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: point.x + 15, y: point.y + 20, id: 1 },
          { x: point.x + 125, y: point.y + 20, id: 2 },
        ],
      });
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await client.detach();
      expect(await state(page)).toEqual(saved);
      expect(await page.evaluate(() => window.puzzleDebug.diagnostics().zoom)).toBeGreaterThan(
        zoom,
      );
    }
  });
});
