import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, platform, arch, release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { chromium, devices } from '@playwright/test';

const port = 4183;
const origin = `http://127.0.0.1:${port}`;
const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
const vite = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
const server = spawn(
  process.execPath,
  [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { cwd: web, stdio: ['ignore', 'pipe', 'pipe'] },
);
let serverLog = '';
server.stdout.on('data', (data) => {
  serverLog = (serverLog + String(data)).slice(-2000);
});
server.stderr.on('data', (data) => {
  serverLog = (serverLog + String(data)).slice(-2000);
});
let browser;
const results = [];
const summary = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    samples: sorted.length,
    p50Ms: sorted[Math.ceil(sorted.length * 0.5) - 1] ?? null,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
    maxMs: sorted.at(-1) ?? null,
  };
};
try {
  let started = false;
  for (let i = 0; i < 100; i += 1) {
    if (server.exitCode !== null) throw new Error(`Preview failed: ${serverLog}`);
    try {
      if ((await globalThis.fetch(origin)).ok) {
        started = true;
        break;
      }
    } catch {
      /* Wait for local listener. */
    }
    await delay(100);
  }
  assert(started, 'Local benchmark preview did not start');
  browser = await chromium.launch({
    headless: true,
    args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  });
  for (const profile of [
    { name: 'desktop', options: { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 } },
    { name: 'emulated-mobile', options: { ...devices['Pixel 7'] } },
  ]) {
    for (const scenario of ['desktop', 'overlap', 'group', 'tray']) {
      const context = await browser.newContext(profile.options);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const bootStart = performance.now();
      await page.goto(`${origin}/?legacy=1&benchmark=1&pieces=1000&fixture=${scenario}`);
      await page.getByTestId('game-canvas').locator('canvas').waitFor();
      await page.waitForFunction(() => Boolean(window.puzzleDebug?.diagnostics()), undefined, {
        timeout: 30000,
      });
      await page.waitForFunction(
        () => document.querySelector('[data-testid="game-canvas"]')?.dataset.renderer === 'WebGL',
      );
      const initializationMs = performance.now() - bootStart;
      assert.equal(
        await page.getByTestId('game-canvas').getAttribute('data-renderer'),
        'WebGL',
        'Benchmark must identify its real renderer',
      );
      if (scenario === 'group') {
        const result = await page.evaluate(() =>
          window.puzzleDebug.command({
            type: 'MOVE_GROUP',
            groupId: 1,
            targetOffset: { x: 0, y: 0 },
          }),
        );
        assert.equal(result.status, 'APPLIED');
        assert.equal(
          await page.evaluate(() => window.puzzleDebug.state().groups[0].pieceIds.length),
          999,
        );
      }
      await page.evaluate(() => window.puzzleDebug.fit());
      await page.waitForTimeout(1000);
      const before = await page.evaluate(() => ({
        state: window.puzzleDebug.state(),
        diagnostics: window.puzzleDebug.diagnostics(),
      }));
      assert.equal(before.state.groups.flatMap((group) => group.pieceIds).length, 1000);
      assert(before.diagnostics.atlasBytes <= 96 * 1024 * 1024);
      if (scenario !== 'tray')
        assert.equal(
          before.diagnostics.visibleImages,
          1000,
          'All 1000 actual textures must be visible before sampling',
        );
      else {
        assert.equal(before.diagnostics.worldImages, 0);
        assert(before.diagnostics.trayPool < 60);
      }
      const gpu = await page
        .getByTestId('game-canvas')
        .locator('canvas')
        .evaluate((canvas) => {
          const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
          const extension = gl?.getExtension('WEBGL_debug_renderer_info');
          return {
            vendor: extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : null,
            renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : null,
            maxTextureSize: gl?.getParameter(gl.MAX_TEXTURE_SIZE),
          };
        });
      const start =
        scenario === 'group' ? await page.evaluate(() => window.puzzleDebug.point(1)) : null;
      if (start) {
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
      }
      await page.evaluate(() => window.puzzleDebug.resetFrames());
      let finished = false;
      const actor = (async () => {
        let index = 0;
        while (!finished) {
          if (start)
            await page.mouse.move(
              start.x + Math.sin(index / 12) * 16,
              start.y + Math.cos(index / 15) * 12,
            );
          else if (scenario === 'tray') {
            const canvas = await page.getByTestId('game-canvas').locator('canvas').boundingBox();
            const point = await page.evaluate(() => {
              const d = window.puzzleDebug.diagnostics();
              return {
                x: d.layout.tray.x + d.layout.tray.width / 2,
                y: d.layout.tray.y + d.layout.tray.height / 2,
                width: d.layout.width,
                height: d.layout.height,
              };
            });
            await page.mouse.move(
              canvas.x + (point.x / point.width) * canvas.width,
              canvas.y + (point.y / point.height) * canvas.height,
            );
            await page.mouse.wheel(0, index % 120 < 60 ? 36 : -36);
          }
          index += 1;
          await delay(8);
        }
      })();
      let measured;
      try {
        measured = await page.evaluate(async () => {
          const begin = performance.now();
          while (window.puzzleDebug.frames().length < 300 && performance.now() - begin < 20000)
            await new Promise(requestAnimationFrame);
          return {
            frames: window.puzzleDebug.frames(),
            input: window.puzzleDebug.inputFrames(),
            state: window.puzzleDebug.state(),
            diagnostics: window.puzzleDebug.diagnostics(),
            elapsedMs: performance.now() - begin,
          };
        });
      } finally {
        finished = true;
        await actor;
      }
      assert(measured.frames.length >= 300, 'Insufficient real Phaser update samples');
      assert.deepEqual(
        measured.state,
        before.state,
        'Preview/scroll sampling must never mutate authority',
      );
      if (start) await page.mouse.up();
      assert.deepEqual(errors, []);
      const row = {
        profile: profile.name,
        scenario,
        browser: browser.version(),
        initializationMs,
        gpu,
        actualPieceCount: 1000,
        frameTime: summary(measured.frames),
        averageFps: 1000 / (measured.frames.reduce((a, b) => a + b, 0) / measured.frames.length),
        pointerHandlerToSceneUpdate: summary(measured.input),
        before: before.diagnostics,
        after: measured.diagnostics,
        frameIntervalsMs: measured.frames,
        inputIntervalsMs: measured.input,
      };
      results.push(row);
      console.log(
        JSON.stringify({
          profile: row.profile,
          scenario: row.scenario,
          initializationMs,
          averageFps: row.averageFps,
          p95FrameMs: row.frameTime.p95Ms,
          images: row.after.worldImages,
          visible: row.after.visibleImages,
          trayPool: row.after.trayPool,
        }),
      );
      await page.screenshot({
        path: fileURLToPath(
          new URL(
            `../../output/playwright/m2-benchmark-${profile.name}-${scenario}.png`,
            import.meta.url,
          ),
        ),
        fullPage: true,
      });
      await context.close();
    }
  }
  const report = {
    machine: { cpu: cpus()[0]?.model, platform: platform(), arch: arch(), release: release() },
    headless: true,
    profiles: ['desktop 1440×1000 DPR1', 'Pixel7 emulation; renderer DPR capped at1.5'],
    samplesPerCase: 300,
    warmupMs: 1000,
    results,
    scope:
      'Real browser Phaser update intervals, real 1000-piece definitions and images. Emulation is not a physical mobile device. Pointer latency ends at Scene.update, not compositor presentation. GPU/CPU total memory and M11 leak/FPS gates are not certified.',
  };
  const output = new URL('../../.cache/benchmarks/game-m2.json', import.meta.url);
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
