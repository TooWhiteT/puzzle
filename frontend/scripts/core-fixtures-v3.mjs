import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as core from '../packages/puzzle-core/dist/index.js';
const fixture = JSON.parse(
  await readFile(new URL('../../protocol/fixtures/core-v3/golden.json', import.meta.url), 'utf8'),
);
for (const [cut, expected] of Object.entries(fixture.definitions)) {
  assert.deepEqual(
    core.generateDefinitionV3(
      cut.startsWith('geometric-template')
        ? 'geometric-template'
        : cut.startsWith('classic')
          ? 'classic'
          : cut,
      1,
      1,
      expected.targetPieceCount,
      expected.generation?.cutSeed ?? '00000001000000020000000300000004',
    ),
    expected,
    `${cut} independent geometry`,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(core.readDefinitionV3(expected))), expected);
}
const cases = [];
for (const c of [...fixture.cases, ...fixture.boundaries]) {
  const d = fixture.definitions[c.config.cutStrategy];
  const engine = new core.GameEngineV3(c.config, d, c.initial);
  let replica = engine.getState();
  const snapshots = [];
  for (const frame of c.trace) {
    if (frame.command) {
      const result = engine.execute(frame.command);
      assert.equal(
        result.status,
        frame.status,
        JSON.stringify(c.config) + ' ' + JSON.stringify(frame.command),
      );
      if (frame.code) assert.equal(result.code, frame.code);
      if (result.status === 'APPLIED') replica = core.applyPatchV3(replica, result.patch);
    }
    assert.deepEqual(replica, engine.getState());
    assert.deepEqual(
      JSON.parse(engine.serialize()),
      frame.snapshot,
      `${c.config.cutStrategy}/${c.config.playMode}/${c.config.ruleMode} checkpoint ${JSON.stringify(frame.command)}`,
    );
    core.readSnapshotV3(frame.snapshot, c.config, d);
    snapshots.push({
      stateHash: frame.snapshot.stateHash,
      historyHash: frame.snapshot.historyHash,
      progress: engine.getSummary().progress,
      score: engine.getSummary().score,
    });
  }
  cases.push({
    configHash: engine.getSnapshot().configHash,
    definitionHash: d.definitionHash,
    snapshots,
  });
}
const scores = fixture.scoring.map((v) =>
  core.localScore(
    {
      ...fixture.cases[0].config,
      cutStrategy: v.cut,
      ruleMode: v.rule,
      referenceTimeMs: v.referenceTimeMs,
    },
    v.n,
    v.elapsedMs,
  ),
);
const report = {
  geometryHashes: Object.fromEntries(
    Object.entries(fixture.definitions).map(([key, d]) => [
      key,
      core.readDefinitionV3(d).definitionHash,
    ]),
  ),
  cases: cases.slice(0, 48),
  boundaries: cases.slice(48),
  scores,
};
assert.deepEqual(report, fixture.expected, 'TS v3 must equal independent Expected');
const output = new URL('../../.cache/fixtures/typescript-v3.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(
  `TS v3 = independent Expected: 48 combinations / ${cases.reduce((n, c) => n + c.snapshots.length, 0)} snapshots / ${scores.length} exact score vectors; legacy untouched.`,
);
