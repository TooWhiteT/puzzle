import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, platform, arch } from 'node:os';
import { generateDefinitionV3, createConfigV3, GameEngineV3 } from '../dist/index.js';
const seed = '00000001000000020000000300000004',
  results = [];
const summary = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return {
    p50Ms: s[Math.ceil(s.length * 0.5) - 1],
    p95Ms: s[Math.ceil(s.length * 0.95) - 1],
    maxMs: s.at(-1),
  };
};
for (const cut of ['square', 'classic', 'geometric-template', 'voronoi']) {
  const samples = [],
    operations = [],
    restore = [];
  let actual = 0,
    definitionHash = '';
  for (let i = 0; i < 5; i++) {
    const begin = performance.now(),
      d = generateDefinitionV3(cut, 8, 5, 1000, seed);
    samples.push(performance.now() - begin);
    actual = d.actualPieceCount;
    assert.equal(actual, 1000);
    if (definitionHash) assert.equal(d.definitionHash, definitionHash);
    definitionHash = d.definitionHash;
    const config = createConfigV3(
        {
          imageId: 'bench',
          imageVersion: '3',
          cutSeed: seed,
          scatterSeed: seed,
          scatterMode: 'tray',
        },
        d,
      ),
      engine = new GameEngineV3(config, d);
    engine.execute({ type: 'START', atMs: 0 });
    engine.execute({
      type: 'PLACE_FROM_TRAY',
      pieceId: 1,
      targetOffset: { x: -100000, y: -100000 },
      atMs: 1,
    });
    for (let j = 2; j < 22; j++) {
      const start = performance.now();
      assert.equal(
        engine.execute({
          type: 'MOVE_GROUP',
          groupId: 1,
          targetOffset: { x: -100000 + ((j + 1) % 2) * 5000, y: -100000 },
          atMs: j,
        }).status,
        'APPLIED',
      );
      operations.push(performance.now() - start);
    }
    const serialized = engine.serialize(),
      other = new GameEngineV3(config, d),
      start = performance.now();
    other.restore(serialized);
    restore.push(performance.now() - start);
    assert.equal(other.serialize(), serialized);
    engine.dispose();
    other.dispose();
  }
  const row = {
    cut,
    actualPieceCount: actual,
    definitionHash,
    generation: { ...summary(samples), samplesMs: samples },
    move: { ...summary(operations), samplesMs: operations },
    restore: { ...summary(restore), samplesMs: restore },
  };
  results.push(row);
  console.log(
    JSON.stringify({
      cut,
      actual,
      generation: summary(samples),
      move: summary(operations),
      restore: summary(restore),
    }),
  );
}
const report = {
  machine: { cpu: cpus()[0]?.model, platform: platform(), arch: arch() },
  node: process.version,
  samplesPerGenerator: 5,
  scope:
    'Isolated actual1000 geometry generation, 100 applied moves/cut, retained21-step restore. No rendering FPS or M7 replay certification.',
  results,
};
const output = new URL('../../../../.cache/benchmarks/core-m3.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
