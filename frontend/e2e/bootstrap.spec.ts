import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

async function waitForScene(page: Page, query = ''): Promise<Locator> {
  await page.goto(`/?poc=1${query ? '&' + query.replace(/^\?/, '') : ''}`);
  await expect(page.getByTestId('renderer')).toHaveText(/^(WebGL|Canvas)$/);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByTestId('camera-count')).toHaveText('2');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveCount(1);
  return canvas;
}

async function expectTexturePixels(canvas: Locator): Promise<void> {
  // Copy the actual rendered canvas to a 2D surface; this also catches blank GPU frames.
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const copy = document.createElement('canvas');
        copy.width = 640;
        copy.height = 360;
        const context = copy.getContext('2d');
        if (!context) throw new Error('2D context missing');
        context.drawImage(element, 0, 0, 640, 360);
        return [...context.getImageData(180, 140, 1, 1).data];
      }),
    )
    .toEqual([36, 133, 126, 255]);
}

test('independent admin entry starts without the API', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174');
  await expect(page.getByRole('heading', { name: '管理端工程入口' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('worker atlas renders and the cameras receive separate pointer input', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const canvas = await waitForScene(page);
  await expect(page.getByTestId('texture-mode')).toHaveText(/^worker-(bitmap|pixels)$/);
  await expectTexturePixels(canvas);
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas is not visible');
  await canvas.click({ position: { x: (180 / 640) * box.width, y: box.height / 2 } });
  await expect(page.getByTestId('click-count')).toHaveText('1');
  await canvas.click({ position: { x: (544 / 640) * box.width, y: box.height / 2 } });
  await expect(page.getByTestId('tray-click-count')).toHaveText('1');
  await expect(page.getByTestId('click-count')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('drag release and repeated teardown leave a single usable scene', async ({
  page,
  isMobile,
}) => {
  const canvas = await waitForScene(page);
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas is not visible');
  if (!isMobile) {
    await page.mouse.move(box.x + (box.width * 180) / 640, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + (box.width * 260) / 640, box.y + (box.height * 220) / 360, {
      steps: 8,
    });
    await page.mouse.up();
    await expect(page.getByTestId('drag-count')).toHaveText('1');
  } else {
    await canvas.tap({ position: { x: (box.width * 180) / 640, y: box.height / 2 } });
    await expect(page.getByTestId('click-count')).toHaveText('1');
  }
  for (let index = 0; index < 3; index += 1) {
    await page.getByRole('button', { name: '卸载检查场景' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('button', { name: '挂载检查场景' }).click();
    await expect(page.getByTestId('renderer')).toHaveText(/^(WebGL|Canvas)$/);
    await expect(page.locator('canvas')).toHaveCount(1);
  }
});

test('Canvas fallback renders the same dynamic frames', async ({ page }) => {
  const canvas = await waitForScene(page, '?renderer=canvas');
  await expect(page.getByTestId('renderer')).toHaveText('Canvas');
  await expectTexturePixels(canvas);
});

test('main-thread and transferable pixel paths remain usable', async ({ page }) => {
  let canvas = await waitForScene(page, '?worker=main');
  await expect(page.getByTestId('texture-mode')).toHaveText('main-thread');
  await expectTexturePixels(canvas);
  canvas = await waitForScene(page, '?texture=pixels');
  await expect(page.getByTestId('texture-mode')).toHaveText('worker-pixels');
  await expectTexturePixels(canvas);
});

test('failed worker falls back locally', async ({ page }) => {
  await page.route('**/*texture.worker*', (route) => route.abort());
  const canvas = await waitForScene(page);
  await expect(page.getByTestId('texture-mode')).toHaveText('main-thread');
  await expectTexturePixels(canvas);
});

test('WebGL context loss restores the dynamic texture', async ({ page, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'Chromium exposes the deterministic GPU-loss extension in this test environment.',
  );
  const canvas = await waitForScene(page);
  await expect(page.getByTestId('renderer')).toHaveText('WebGL');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('webgl2') ?? element.getContext('webgl');
    const extension = context?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('WEBGL_lose_context unavailable');
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 200);
  });
  await expect(page.getByTestId('context-state')).toHaveText('restored');
  await expectTexturePixels(canvas);
});
