import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Point, StateV3, SnapshotV3 } from '../packages/puzzle-core/src/index.js';
interface Debug3 {
  state(): StateV3;
  snapshot(): SnapshotV3;
  point(id: number): Point | null;
  target(id: number, offset: Point): Point | null;
  project(point: Point): Point | null;
  command(value: unknown): { status: string; code?: string };
  advanceTime(ms: number): void;
  diagnostics(): {
    attempts: number;
    visibleImages: number;
    trayActive: number;
    groups: number;
    center: Point;
    layout: { dpr: number; horizontal: boolean };
  };
  pauseRendering(): void;
  resumeRendering(): void;
}
async function ready(page: Page, query = '') {
  const parameters = new URLSearchParams('test=1&pieces=4&scatter=tray');
  for (const [key, value] of new URLSearchParams(query)) parameters.set(key, value);
  await page.goto(`/?${parameters.toString()}`);
  await expect(page.getByRole('button', { name: '开始', exact: true })).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-renderer', /WebGL|Canvas/);
  await expect(page.getByTestId('game-canvas')).toHaveCSS('visibility', 'hidden');
  await expect(page.getByLabel('原图预览窗口')).toHaveCount(0);
  await page.getByRole('button', { name: '开始', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('RUNNING');
  await page.getByTestId('game-canvas').scrollIntoViewIfNeeded();
}
async function drag(page: Page, id: number) {
  const points = await page.evaluate((id) => {
    const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
    return [d.point(id), d.target(id, { x: 0, y: 0 })];
  }, id);
  const [a, b] = points;
  if (!a || !b) throw new Error('Missing piece target');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
test('48 gameplay combinations finish through native tray drags', async ({ page }, info) => {
  test.skip(
    info.project.name !== 'chromium',
    'The exhaustive browser matrix runs in Chromium; other engines run each cut below.',
  );
  test.setTimeout(180000);
  for (const cut of ['square', 'classic', 'geometric-template', 'voronoi'])
    for (const play of ['fixed', 'free', 'mixed'])
      for (const rule of ['casual', 'classic', 'challenge', 'expert']) {
        await test.step(`${cut}/${play}/${rule}`, async () => {
          await ready(page, `&cut=${cut}&play=${play}&rule=${rule}`);
          await expect(page.getByRole('button', { name: '原图预览', exact: true }))[
            rule === 'expert' ? 'toBeDisabled' : 'toBeEnabled'
          ]();
          await expect(page.getByRole('button', { name: '幽灵参考', exact: true }))[
            rule === 'challenge' || rule === 'expert' ? 'toBeDisabled' : 'toBeEnabled'
          ]();
          for (const id of [1, 2, 3, 4]) await drag(page, id);
          await expect(page.getByTestId('game-status')).toHaveText('COMPLETED');
          await expect(page.getByTestId('progress')).toHaveText('100%');
          await expect(page.getByTestId('local-score')).toHaveText(/^[1-9][0-9]*$/);
          await expect(page.getByRole('button', { name: /撤销/ })).toBeDisabled();
        });
      }
});
for (const cut of ['square', 'classic', 'geometric-template', 'voronoi'])
  test(`${cut}: rendering, references, lock and undo`, async ({ page }) => {
    await ready(page, `&cut=${cut}&play=mixed&rule=classic`);
    await page.getByRole('button', { name: '原图预览', exact: true }).click();
    await expect(page.getByLabel('原图预览窗口')).toBeVisible();
    await page.getByRole('button', { name: '放大原图', exact: true }).click();
    await page.getByRole('button', { name: '关闭原图预览', exact: true }).click();
    await page.getByRole('button', { name: '幽灵参考', exact: true }).click();
    await page.getByLabel('桌面背景').selectOption('#303d40');
    await drag(page, 1);
    const locked = await page.evaluate(() => {
      const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
      return {
        state: d.state(),
        result: d.command({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 1, y: 1 } }),
      };
    });
    expect(locked.state.groups.find((g) => g.id === 1)?.anchored).toBe(true);
    expect(locked.result.code).toBe('LOCKED_GROUP');
    await page.getByRole('button', { name: /撤销/ }).click();
    await expect(page.getByTestId('tray-count')).toHaveText('4');
    for (const id of [1, 2, 3, 4]) await drag(page, id);
    await expect(page.getByTestId('game-status')).toHaveText('COMPLETED');
    await page.getByRole('button', { name: '退出', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
test('ordinary background pause masks pixels and requires manual resume', async ({ page }) => {
  await ready(page, '&rule=classic');
  await page.evaluate(() => {
    const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
    d.advanceTime(1000);
    window.dispatchEvent(new Event('blur'));
  });
  await expect(page.getByTestId('game-status')).toHaveText('PAUSED');
  const before = await page.evaluate(
    () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.state().clock.elapsedMs,
  );
  await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.advanceTime(20000),
  );
  expect(
    await page.evaluate(
      () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.state().clock.elapsedMs,
    ),
  ).toBe(before);
  await expect(page.getByTestId('game-canvas')).toHaveCSS('visibility', 'hidden');
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await expect(page.getByTestId('game-status')).toHaveText('RUNNING');
  await page.getByTestId('game-canvas').scrollIntoViewIfNeeded();
});
test('challenge preview, render sleep, exit and exact deadline cannot extend time; retry resets same config', async ({
  page,
}) => {
  await ready(page, '&rule=challenge&seconds=60&cut=classic');
  await page.getByRole('button', { name: '原图预览', exact: true }).click();
  await page.evaluate(() => {
    const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
    d.pauseRendering();
    d.advanceTime(10000);
    d.resumeRendering();
  });
  expect(
    await page.evaluate(
      () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.state().clock.elapsedMs,
    ),
  ).toBeGreaterThanOrEqual(10000);
  await page.getByRole('button', { name: '暂停', exact: true }).click();
  const configHash = await page.evaluate(
    () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot().configHash,
  );
  await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.advanceTime(60000),
  );
  await expect(page.getByTestId('game-status')).toHaveText('TIMED_OUT');
  await expect(page.getByRole('button', { name: '继续', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '原图预览', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('原图预览窗口')).toHaveCount(0);
  await expect(page.getByTestId('local-score')).toHaveCount(0);
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page.getByRole('button', { name: '开始', exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot().configHash,
    ),
  ).toBe(configHash);
});
test('organize preserves groups and tray, undo restores RNG; minimap moves only camera', async ({
  page,
}) => {
  await ready(page, '&scatter=grid');
  const before = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  await page.getByRole('button', { name: '自动整理', exact: true }).click();
  const after = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  expect(after.state.groups.map((g) => g.pieceIds)).toEqual(
    before.state.groups.map((g) => g.pieceIds),
  );
  expect(after.state.tray).toEqual(before.state.tray);
  expect(after.state.randomState).not.toBe(before.state.randomState);
  expect(after.history).toHaveLength(1);
  await page.getByRole('button', { name: /撤销/ }).click();
  const undone = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  expect(undone.state.groups).toEqual(before.state.groups);
  expect(undone.state.randomState).toBe(before.state.randomState);
  expect(undone.statistics.assistance.organize).toBe(1);
  const toggle = page.getByRole('button', { name: '小地图', exact: true });
  if ((await toggle.getAttribute('aria-pressed')) === 'false') await toggle.click();
  const canvas = await page.getByTestId('game-canvas').boundingBox();
  if (!canvas) throw new Error('Missing canvas');
  await page.mouse.click(canvas.x + 140, canvas.y + 92);
  const view = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  expect(view.state.groups).toEqual(undone.state.groups);
  expect(view.historyHash).toBe(undone.historyHash);
});
test('Canvas and failed Worker fallback retain cubic and convex geometry', async ({ page }) => {
  await ready(page, '&cut=voronoi&renderer=canvas&worker=fail&play=fixed');
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-atlas', 'main-thread');
  for (const id of [1, 2, 3, 4]) await drag(page, id);
  await expect(page.getByTestId('game-status')).toHaveText('COMPLETED');
});

test('edge filtering keeps authority, groups and tray order; clock ticks do not cancel a held drag', async ({
  page,
}) => {
  await ready(page, '&pieces=64&scatter=tray&play=free');
  const before = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  await page.getByRole('button', { name: '边缘筛选', exact: true }).click();
  const filtered = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  expect(filtered.state.groups).toEqual(before.state.groups);
  expect(filtered.state.tray).toEqual(before.state.tray);
  expect(filtered.historyHash).toBe(before.historyHash);
  await page.getByRole('button', { name: '边缘筛选', exact: true }).click();
  const points = await page.evaluate(() => {
    const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
    const id = d.state().tray[0] ?? 1;
    return { id, a: d.point(id), b: d.target(id, { x: 0, y: 0 }) };
  });
  if (!points.a || !points.b) throw new Error('Missing drag points');
  const attempts = await page.evaluate(
    () => (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.diagnostics().attempts,
  );
  await page.mouse.move(points.a.x, points.a.y);
  await page.mouse.down();
  await page.mouse.move(points.b.x, points.b.y, { steps: 4 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  const after = await page.evaluate(() => {
    const d = (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug;
    return { snapshot: d.snapshot(), diagnostics: d.diagnostics() };
  });
  expect(after.snapshot.state.tray).not.toContain(points.id);
  expect(after.snapshot.history).toHaveLength(1);
  expect(after.diagnostics.attempts).toBe(attempts + 1);
});

test('cubic textures and reference survive GPU restore; actual compositor retains image pixels', async ({
  page,
  browserName,
}, info) => {
  test.skip(
    browserName !== 'chromium',
    'Deterministic WEBGL_lose_context is tested in Chromium desktop and mobile.',
  );
  await ready(page, '&cut=classic&play=free&rule=casual');
  await drag(page, 1);
  const saved = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  const canvas = page.getByTestId('game-canvas').locator('canvas');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2') ?? element.getContext('webgl');
    const e = gl?.getExtension('WEBGL_lose_context');
    if (!e) throw new Error('No context-loss extension');
    e.loseContext();
    setTimeout(() => e.restoreContext(), 250);
  });
  await expect
    .poll(() => page.getByTestId('game-canvas').getAttribute('data-renderer'))
    .toMatch(/WebGL|Canvas/);
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          !(element.getContext('webgl2') ?? element.getContext('webgl'))?.isContextLost(),
      ),
    )
    .toBe(true);
  await expect(page.getByRole('button', { name: '原图预览', exact: true })).toBeEnabled();
  const restored = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.snapshot(),
  );
  expect(restored.state.groups).toEqual(saved.state.groups);
  expect(restored.historyHash).toBe(saved.historyHash);
  await page.getByRole('button', { name: '原图预览', exact: true }).click();
  await expect(page.getByLabel('原图预览窗口')).toBeVisible();
  await page.getByRole('button', { name: '关闭原图预览', exact: true }).click();
  for (const id of [2, 3, 4]) await drag(page, id);
  await expect(page.getByTestId('game-status')).toHaveText('COMPLETED');
  await page.waitForTimeout(150); // Allow the 120ms snap feedback to finish before checking compositor pixels.
  const box = await canvas.boundingBox();
  const point = await page.evaluate(() =>
    (window as unknown as { puzzleDebug: Debug3 }).puzzleDebug.project({
      x: (1160 / 1600) * 1048576,
      y: (820 / 1000) * 655360,
    }),
  );
  if (!box || !point) throw new Error('Missing texture projection');
  const png = await canvas.screenshot();
  const rgba = await page.evaluate(
    async ({ url, x, y, width, height }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const copy = document.createElement('canvas');
      copy.width = image.naturalWidth;
      copy.height = image.naturalHeight;
      const context = copy.getContext('2d');
      if (!context) throw new Error('No pixel reader');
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
  for (const [i, expected] of [245, 223, 165, 255].entries())
    expect(Math.abs((rgba[i] ?? 0) - expected)).toBeLessThanOrEqual(4);
  await page.screenshot({
    path: `../output/playwright/m3-complete-${info.project.name}.png`,
    fullPage: false,
  });
});

test('challenge exit keeps counting while the renderer is unmounted', async ({ page }) => {
  await ready(page, '&rule=challenge&seconds=60');
  await page.evaluate(() => {
    (window as unknown as { advanceAttempt: (ms: number) => void }).advanceAttempt = (
      window as unknown as { puzzleDebug: Debug3 }
    ).puzzleDebug.advanceTime;
  });
  await page.getByRole('button', { name: '暂停', exact: true }).click();
  await page.getByRole('button', { name: '退出', exact: true }).click();
  await expect(page.getByTestId('game-canvas')).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { advanceAttempt: (ms: number) => void }).advanceAttempt(60000),
  );
  await expect(page.getByTestId('game-status')).toHaveText('TIMED_OUT');
  await expect(page.getByRole('button', { name: '返回本局', exact: true })).toHaveCount(0);
});
