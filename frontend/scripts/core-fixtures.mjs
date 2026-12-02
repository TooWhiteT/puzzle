import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import * as core from '../packages/puzzle-core/dist/index.js';

const fixture = JSON.parse(
  await readFile(new URL('../../protocol/fixtures/core-v1/golden.json', import.meta.url), 'utf8'),
);
const engine = new core.PuzzleEngine(fixture.config, fixture.definition, fixture.initial);
const snapshots = [];
for (const frame of fixture.trace) {
  if (frame.command) assert.equal(engine.execute(frame.command).status, 'APPLIED');
  assert.deepEqual(
    JSON.parse(engine.serialize()),
    frame.snapshot,
    `Independent command outcome ${frame.snapshot.state.sequence}`,
  );
  const snapshot = core.readSnapshot(frame.snapshot, fixture.config, fixture.definition);
  snapshots.push({
    stateHash: snapshot.stateHash,
    historyHash: snapshot.historyHash,
    progress: engine.getSummary().progress,
  });
}
const report = {
  rounding: fixture.rounding.map(({ numerator, denominator }) =>
    core.roundRatio(BigInt(numerator), BigInt(denominator)).toString(),
  ),
  random: fixture.random.map(({ seed, outputs }) => {
    const random = new core.Xoshiro128(seed);
    return { outputs: outputs.map(() => random.nextUint32()), finalState: random.getState() };
  }),
  canonical: fixture.canonical.map(({ inputJson }) => {
    try {
      const value = core.parseCoreJson(inputJson);
      return { canonical: core.canonicalize(value), hash: core.domainHash('state', value) };
    } catch {
      return { rejected: true };
    }
  }),
  configHash: core.domainHash('config', fixture.config),
  definitionHash: core.readDefinition(fixture.definition).definitionHash,
  snapshots,
};
assert.deepEqual(report, fixture.expected, 'TypeScript must equal independent Expected');
const output = new URL('../../.cache/fixtures/typescript.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(
  `TS = Expected: ${fixture.trace.length} hand-derived states, ${report.rounding.length} rounding, ${report.canonical.length} JSON/JCS/hash and PRNG vectors.`,
);
