import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as core from '../packages/puzzle-core/dist/index.js';

const fixture = JSON.parse(
  await readFile(new URL('../../protocol/fixtures/core-v2/golden.json', import.meta.url), 'utf8'),
);
const engine = new core.PuzzleEngine(fixture.config, fixture.definition, fixture.initial);
const snapshots = [];
let replica = engine.getState();
for (const frame of fixture.trace) {
  if (frame.command) {
    const result = engine.execute(frame.command);
    assert.equal(result.status, frame.status);
    if (frame.code) assert.equal(result.code, frame.code);
    if (result.status === 'APPLIED') replica = core.applyStatePatch(replica, result.patch);
  }
  assert.deepEqual(replica, engine.getState());
  assert.deepEqual(
    JSON.parse(engine.serialize()),
    frame.snapshot,
    `v2 state ${frame.snapshot.state.sequence}`,
  );
  const snapshot = core.readSnapshot(frame.snapshot, fixture.config, fixture.definition);
  snapshots.push({
    stateHash: snapshot.stateHash,
    historyHash: snapshot.historyHash,
    progress: engine.getSummary().progress,
  });
}
const report = {
  configHash: core.domainHash('config', fixture.config, 2),
  definitionHash: core.readDefinition(fixture.definition).definitionHash,
  snapshots,
};
assert.deepEqual(report, fixture.expected, 'TS v2 must equal independent Expected');
const output = new URL('../../.cache/fixtures/typescript-v2.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(
  `TS v2 = Expected: ${fixture.trace.length} tray/undo/no-op/rejection/completion checkpoints; v1 geometry unchanged.`,
);
