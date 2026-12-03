import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, platform, arch, release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { chromium, devices } from '@playwright/test';
const port = 4186,
  origin = `http://127.0.0.1:${port}`;
const vite = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
const server = spawn(
  process.execPath,
  [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { cwd: fileURLToPath(new URL('../apps/web/', import.meta.url)), stdio: 'ignore' },
);
let browser;
const results = [];
const summary = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return {
    samples: s.length,
    p50Ms: s[Math.ceil(s.length * 0.5) - 1] ?? null,
    p95Ms: s[Math.ceil(s.length * 0.95) - 1] ?? null,
    maxMs: s.at(-1) ?? null,
  };
};
try {
  let started = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('Preview failed');
    try {
      if ((await globalThis.fetch(origin)).ok) {
        started = true;
        break;
      }
    } catch {
      /* Await local preview readiness. */
    }
    await delay(100);
  }
  assert(started);
  browser = await chromium.launch({
    headless: true,
    args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  });
  for (const profile of [
    { name: 'desktop', options: { viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 } },
    { name: 'emulated-mobile', options: { ...devices['Pixel 7'] } },
  ])
    for (const cut of ['square', 'classic', 'geometric-template', 'voronoi']) {
      const context = await browser.newContext(profile.options);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const begin = performance.now();
      await page.goto(`${origin}/?benchmark=1&pieces=1000&scatter=grid&cut=${cut}`);
      await page.getByRole('button', { name: '开始', exact: true }).waitFor({ timeout: 60000 });
      const initializationMs = performance.now() - begin;
      await page.getByRole('button', { name: '开始', exact: true }).click();
      await page.evaluate(() => window.puzzleDebug.fit());
      await page.waitForTimeout(1000);
      const before = await page.evaluate(() => ({
        state: window.puzzleDebug.state(),
        snapshot: window.puzzleDebug.snapshot(),
        diagnostics: window.puzzleDebug.diagnostics(),
      }));
      assert.equal(before.state.status, 'RUNNING');
      assert.equal(before.state.groups.flatMap((g) => g.pieceIds).length, 1000);
      assert.equal(before.diagnostics.visibleImages, 1000);
      assert.equal(before.diagnostics.worldImages, 1000);
      assert(before.diagnostics.atlasBytes <= 96 * 1024 * 1024);
      const gpu = await page
        .getByTestId('game-canvas')
        .locator('canvas')
        .evaluate((canvas) => {
          const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
          const e = gl?.getExtension('WEBGL_debug_renderer_info');
          return {
            vendor: e ? gl.getParameter(e.UNMASKED_VENDOR_WEBGL) : null,
            renderer: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null,
            maxTextureSize: gl?.getParameter(gl.MAX_TEXTURE_SIZE),
          };
        });
      await page.evaluate(() => window.puzzleDebug.resetFrames());
      const measured = await page.evaluate(async () => {
        const begin = performance.now();
        while (window.puzzleDebug.frames().length < 300 && performance.now() - begin < 30000)
          await new Promise(requestAnimationFrame);
        return {
          frames: window.puzzleDebug.frames(),
          snapshot: window.puzzleDebug.snapshot(),
          diagnostics: window.puzzleDebug.diagnostics(),
        };
      });
      assert(measured.frames.length >= 300);
      assert.deepEqual(measured.snapshot.state.groups, before.state.groups);
      assert.deepEqual(measured.snapshot.state.tray, before.state.tray);
      assert.equal(measured.snapshot.historyHash, before.snapshot.historyHash);
      assert.deepEqual(measured.snapshot.statistics, before.snapshot.statistics);
      assert.deepEqual(errors, []);
      const row = {
        profile: profile.name,
        cut,
        actualPieceCount: 1000,
        browser: browser.version(),
        renderer: await page.getByTestId('game-canvas').getAttribute('data-renderer'),
        initializationMs,
        gpu,
        frameTime: summary(measured.frames),
        averageFps: 1000 / (measured.frames.reduce((a, b) => a + b, 0) / measured.frames.length),
        diagnostics: measured.diagnostics,
        frameIntervalsMs: measured.frames,
      };
      results.push(row);
      console.log(JSON.stringify({ ...row, diagnostics: undefined, frameIntervalsMs: undefined }));
      await page.screenshot({
        path: fileURLToPath(
          new URL(
            `../../output/playwright/m3-benchmark-${profile.name}-${cut}.png`,
            import.meta.url,
          ),
        ),
        fullPage: true,
      });
      await context.close();
    }
  const report = {
    machine: { cpu: cpus()[0]?.model, platform: platform(), arch: arch(), release: release() },
    headless: true,
    samplesPerCase: 300,
    warmupMs: 1000,
    results,
    scope:
      'Four cuts, actual 1000 rendered desktop pieces, seeded v3 grid, running clock and visible minimap on desktop. Stationary Scene.update intervals. Pixel7 is emulation; SwiftShader is software. Not physical-device/compositor or M4/M11 performance certification.',
  };
  const output = new URL('../../.cache/benchmarks/game-m3.json', import.meta.url);
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
