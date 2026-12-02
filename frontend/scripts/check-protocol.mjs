import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';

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
console.log(
  `Protocol checks passed: OpenAPI + JSON Schema + ${cases.length} independent bootstrap cases (no game fixtures yet).`,
);
