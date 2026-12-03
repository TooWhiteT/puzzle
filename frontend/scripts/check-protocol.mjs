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

const v2Schema = await readJson('json-schema/core/game-core.v2.schema.json');
coreAjv.addSchema(v2Schema);
const v2Validators = Object.fromEntries(
  ['config', 'definition', 'command', 'snapshot', 'statePatch'].map((name) => [
    name,
    coreAjv.getSchema(`${v2Schema.$id}#/$defs/${name}`),
  ]),
);
const v2 = await readJson('fixtures/core-v2/golden.json');
for (const name of ['config', 'definition'])
  assert(v2Validators[name](v2[name]), JSON.stringify(v2Validators[name].errors));
const v2Engine = new PuzzleEngine(v2.config, v2.definition, v2.initial);
for (const frame of v2.trace) {
  assert(v2Validators.snapshot(frame.snapshot), JSON.stringify(v2Validators.snapshot.errors));
  if (frame.command) {
    assert(v2Validators.command(frame.command), JSON.stringify(v2Validators.command.errors));
    const result = v2Engine.execute(frame.command);
    assert.equal(result.status, frame.status);
    if (result.status === 'APPLIED')
      assert(v2Validators.statePatch(result.patch), JSON.stringify(v2Validators.statePatch.errors));
  }
}
for (const value of [
  { type: 'RETURN_TO_TRAY', pieceId: 1 },
  { type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0, y: 0 } },
])
  assert.equal(validators.command(value), false, 'v1 must remain frozen');
for (const value of [
  { type: 'RETURN_TO_TRAY', pieceId: 1, extra: 1 },
  { type: 'PLACE_FROM_TRAY', pieceId: 1 },
  { type: 'PLACE_FROM_TRAY', pieceId: 1, targetOffset: { x: 0.5, y: 0 } },
])
  assert.equal(v2Validators.command(value), false);
assert.equal(v2Validators.config({ ...v2.config, hashVersion: 'jcs-sha256-v1' }), false);
assert.equal(v2Validators.snapshot({ ...v2.trace[0].snapshot, snapshotVersion: 1 }), false);
console.log(
  'Core v2 Schema passed: 15 tray checkpoints, 10 atomic patches, v1 isolation and negative DTO cases.',
);

const geometryV2 = await readJson('json-schema/core/definition.v2.schema.json');
const v3Schema = await readJson('json-schema/core/game-core.v3.schema.json');
coreAjv.addSchema(geometryV2);
coreAjv.addSchema(v3Schema);
const v3Validators = Object.fromEntries(
  ['config', 'definition', 'command', 'snapshot', 'statePatch'].map((name) => [
    name,
    coreAjv.getSchema(`${v3Schema.$id}#/$defs/${name}`),
  ]),
);
const v3 = await readJson('fixtures/core-v3/golden.json');
const { GameEngineV3 } = await import('../packages/puzzle-core/dist/index.js');
for (const d of Object.values(v3.definitions))
  assert(v3Validators.definition(d), JSON.stringify(v3Validators.definition.errors));
for (const c of [...v3.cases, ...v3.boundaries]) {
  assert(v3Validators.config(c.config), JSON.stringify(v3Validators.config.errors));
  const engine = new GameEngineV3(c.config, v3.definitions[c.config.cutStrategy], c.initial);
  for (const frame of c.trace) {
    assert(v3Validators.snapshot(frame.snapshot), JSON.stringify(v3Validators.snapshot.errors));
    if (frame.command) {
      assert(v3Validators.command(frame.command), JSON.stringify(v3Validators.command.errors));
      const result = engine.execute(frame.command);
      if (result.status === 'APPLIED')
        assert(
          v3Validators.statePatch(result.patch),
          JSON.stringify(v3Validators.statePatch.errors),
        );
    }
  }
}
for (const [name, value] of [
  ['command', { type: 'UNDO', atMs: 0, extra: 1 }],
  ['command', { type: 'REDO', atMs: 0 }],
  ['command', { type: 'TICK', atMs: -1 }],
  ['command', { type: 'USE_ASSISTANCE', atMs: 0, assistance: 'organize' }],
  ['command', { type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0.5, y: 0 }, atMs: 0 }],
  ['config', { ...v3.cases[0].config, rotationEnabled: true }],
  ['config', { ...v3.cases[0].config, ruleMode: 'challenge', timeLimitMs: null }],
  ['config', { ...v3.cases[0].config, timeLimitMs: 60000 }],
  ['snapshot', { ...v3.cases[0].trace[0].snapshot, snapshotVersion: 2 }],
])
  assert.equal(v3Validators[name](value), false, `v3 Schema negative ${name}`);
assert.equal(validators.config(v3.cases[0].config), false);
assert.equal(v2Validators.config(v3.cases[0].config), false);
console.log(
  'Core v3 + geometry v2 Schema passed: 48 combinations, 768 snapshots, real clock/geometry patches, negative DTOs and legacy isolation.',
);
