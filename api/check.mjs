import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const raw = parse(readFileSync(new URL('openapi.yaml', import.meta.url), 'utf8'));
const spec = await SwaggerParser.validate(raw, { resolve: { external: false } });
assert.equal(spec.openapi, '3.1.0');
assert.equal(spec.servers[0].url, '/api/v1');
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addFormat('binary', true);
const schemas = spec.components.schemas;
const ids = new Set();
let examples = 0;
function matches(schema, value, label) {
  const valid = ajv.compile(schema);
  assert(valid(value), label + ' ' + ajv.errorsText(valid.errors));
  examples++;
}
function checkMedia(content = {}) {
  for (const [type, item] of Object.entries(content)) {
    if (type === 'image/png') {
      assert.equal(item.schema.format, 'binary');
      continue;
    }
    const items = item.examples ? Object.values(item.examples).map(e => e.value) : [item.example];
    assert(items.length);
    for (const itemValue of items) matches(item.schema, itemValue, type);
  }
}
for (const schema of Object.values(schemas)) ajv.compile(schema);
for (const p of Object.values(spec.components.parameters)) matches(p.schema, p.example, p.name);
for (const h of Object.values(spec.components.headers)) matches(h.schema, h.example, h.description);
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    assert(!ids.has(op.operationId), op.operationId);
    ids.add(op.operationId);
    const params = op.parameters ?? [];
    const captures = [...path.matchAll(/\{([^}]+)\}/g)].map(m => m[1]).sort();
    assert.deepEqual(params.filter(p => p.in === 'path' && p.required).map(p => p.name).sort(), captures);
    const security = op.security ?? spec.security;
    if (path.startsWith('/p/') || path === '/auth/github/start') assert.deepEqual(security, []);
    else if (path === '/hooks/github') assert.deepEqual(security, [{ DeliverySignature: [] }]);
    else if (path.endsWith('/callback')) assert.deepEqual(security, [{ OAuthBinding: [] }]);
    else if (path === '/erasures/status') assert.deepEqual(security, [{ ErasureCookie: [] }]);
    else if (method === 'get') assert.deepEqual(security, [{ SessionCookie: [] }]);
    else {
      assert.deepEqual(security, [{ SessionCookie: [], CsrfToken: [] }]);
      assert(params.some(p => p.name === 'Origin' && p.required));
    }
    if (op.requestBody) checkMedia(op.requestBody.content);
    for (const [status, response] of Object.entries(op.responses)) {
      assert.equal(response.headers['Cache-Control'].example, 'no-store');
      assert(response.headers['X-Request-Id']);
      if (status === '429') assert(response.headers['Retry-After']);
      if (status === '204') assert(!response.content);
      if (Number(status) >= 400) {
        assert.equal(response.content['application/problem+json'].example.status, Number(status));
      }
      for (const h of Object.values(response.headers)) {
        if (!Object.values(spec.components.headers).includes(h)) matches(h.schema, h.example, status);
      }
      checkMedia(response.content);
    }
  }
}
assert.equal(ids.size, 34);
const body = path => spec.paths[path].get.responses['200'].content['application/json'];
const views = body('/me/overview').examples;
assert.equal(views.failed.value.settled, null);
assert.equal(views.empty.value.settled.player.xp, 0);
const snapshot = views.settled.value.settled;
const sum = obj => Object.values(obj).reduce((a, b) => a + b, 0);
assert.equal(snapshot.player.xp, sum(snapshot.allocation.skills) + snapshot.allocation.general);
assert.deepEqual(snapshot.characters.map(c => c.classId), schemas.ClassId.enum);
for (const c of snapshot.characters) assert.equal(c.progress.xp, snapshot.allocation.skills[c.skill]);
assert.deepEqual(body('/me/badges').example.map(b => b.id), schemas.BadgeId.enum);
const [after, before] = body('/me/rewards/{day}/{lane}/history').example.items;
assert.equal(after.amount - before.amount, after.adjustment.player);
assert.equal(sum(after.adjustment.skills) + after.adjustment.general, after.adjustment.player);
for (const skill of schemas.Skill.enum) {
  assert.equal(after.allocation.skills[skill] - before.allocation.skills[skill], after.adjustment.skills[skill]);
}
const profile = body('/p/{id}').example;
assert.equal(profile.classes.documentation, 20);
assert.equal(snapshot.allocation.skills.documentation, 10);
const invalid = [
  ['Equip', { tier: 'mythic', expectedRevision: '1', grant: true }],
  ['Equip', { tier: 'legendary', expectedRevision: '2' }],
  ['SelectSources', { repoIds: [1], expectedRevision: '0' }],
  ['SelectSources', { repoIds: ['1', '1'], expectedRevision: '0' }],
  ['AppealInput', { decisionId: 'bad', reason: 'classification' }],
  ['PublicProfile', { ...profile, repository: 'secret' }],
  ['PublicProfile', { ...profile, createdAt: '2026-12-21' }],
  ['PublicProfile', {}],
  ['PreviewInput', { fields: ['sources'], expectedRevision: '0' }],
  ['Provisional', { ...views.settled.value.today, estimatedXp: 46 }]
];
for (const [name, payload] of invalid) assert(!ajv.validate(schemas[name], payload), name);
console.log(ids.size, 'operations,', Object.keys(schemas).length, 'schemas,', examples,
  'example checks,', invalid.length, 'negative cases passed.');
