import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { PuzzleEngine } from '../packages/puzzle-core/dist/index.js';

const protocol = new URL('../../protocol/', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, protocol), 'utf8'));
const schema = await readJson('json-schema/bootstrap/health-response.v1.schema.json');
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(schema);
assert(
  validate(await readJson('fixtures/bootstrap/health-up.json')),
  JSON.stringify(validate.errors),
);
const cases = await readJson('fixtures/bootstrap/health-cases.json');
for (const fixture of cases) {
  assert.equal(validate(fixture.value), fixture.valid, fixture.name);
}
const health = parse(await readFile(new URL('openapi/health-api.yaml', protocol), 'utf8'));
assert.deepEqual(Object.keys(health.paths).sort(), [
  '/health/live',
  '/health/ready',
  '/health/startup',
]);
for (const name of ['player', 'admin']) {
  const api = parse(await readFile(new URL(`openapi/${name}-api.yaml`, protocol), 'utf8'));
  assert.equal(api.openapi, '3.1.0');
  assert.equal(api.servers[0].url, name === 'player' ? '/api/v1' : '/api/admin/v1');
}
const coreSchema = await readJson('json-schema/core/game-core.v1.schema.json');
const coreAjv = new Ajv2020({ strict: true, allErrors: true });
coreAjv.addSchema(coreSchema);
const validators = Object.fromEntries(
  ['config', 'definition', 'command', 'snapshot', 'statePatch'].map((name) => [
    name,
    coreAjv.getSchema(`${coreSchema.$id}#/$defs/${name}`),
  ]),
);
const golden = await readJson('fixtures/core-v1/golden.json');
for (const name of ['config', 'definition'])
  assert(validators[name](golden[name]), JSON.stringify(validators[name].errors));
const engine = new PuzzleEngine(golden.config, golden.definition, golden.initial);
for (const frame of golden.trace) {
  assert(validators.snapshot(frame.snapshot), JSON.stringify(validators.snapshot.errors));
  if (frame.command) {
    assert(validators.command(frame.command), JSON.stringify(validators.command.errors));
    const result = engine.execute(frame.command);
    assert.equal(result.status, 'APPLIED');
    assert(validators.statePatch(result.patch), JSON.stringify(validators.statePatch.errors));
  }
}
const bad = [
  ['config', { ...golden.config, protocolVersion: 2 }],
  ['config', { ...golden.config, rotationEnabled: true }],
  ['config', { ...golden.config, cutSeed: '0'.repeat(32) }],
  ['config', { ...golden.config, ruleMode: 'challenge' }],
  ['definition', { ...golden.definition, actualPieceCount: 3 }],
  ['command', { type: 'UNDO', extra: 1 }],
  ['command', { type: 'REDO' }],
  ['command', { type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0.5, y: 0 } }],
  ['snapshot', { ...golden.trace[0].snapshot, snapshotVersion: 2 }],
  [
    'snapshot',
    { ...golden.trace[0].snapshot, history: Array(51).fill(golden.trace[1].snapshot.history[0]) },
  ],
];
for (const [name, value] of bad)
  assert.equal(
    validators[name](value),
    false,
    `Schema must reject ${name}: ${JSON.stringify(value).slice(0, 100)}`,
  );
console.log(
  `Protocol checks passed: OpenAPI, bootstrap + Core v1 Schema, ${cases.length} bootstrap and ${bad.length} negative Core cases, 8 Golden snapshots and 7 StatePatches.`,
);
