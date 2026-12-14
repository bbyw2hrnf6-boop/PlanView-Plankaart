import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleApi } from '../cloud/lib/ai.mjs';
import { callRuleOpenAI } from '../cloud/lib/rule-answer.mjs';
import { defaultSearchSettings, searchModels, validSearchSettings } from '../cloud/lib/ai-search-settings.mjs';

const origin = 'https://planview.test';
const schema = JSON.parse(readFileSync(new URL('../search_filters.schema.json', import.meta.url)));
const config = JSON.parse(readFileSync(new URL('../search_config.json', import.meta.url)));
const fixtureValue = s => {
  const type = Array.isArray(s.type) ? 'null' : s.type;
  return type === 'null' ? null : type === 'object' ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fixtureValue(v)]))
    : type === 'boolean' ? false : type === 'array' ? [] : type === 'number' ? 0 : s.enum ? s.enum[0] : 'Interpreted request.';
};
const completed = value => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
const never = () => assert.fail('Unexpected provider request');

function environment(initial = null) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE ai_credentials (user_id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, updated_at INTEGER NOT NULL); CREATE TABLE source_credentials (user_id TEXT NOT NULL, provider TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id,provider)); CREATE TABLE ai_usage (user_id TEXT PRIMARY KEY, window_start INTEGER NOT NULL, requests INTEGER NOT NULL, busy_until INTEGER NOT NULL);');
  const state = { value: initial, reads: 0, writes: 0 };
  return {
    sqlite, state, PLANVIEW_CREDENTIAL_OWNER_UID: 'owner',
    PLANVIEW_CREDENTIAL_KEY: btoa(String.fromCharCode(...new Uint8Array(32).fill(7))),
    DB: { prepare(sql) { return { bind(...args) { const statement = sqlite.prepare(sql); return {
      first: async () => statement.get(...args) || null,
      run: async () => ({ meta: { changes: Number(statement.run(...args).changes) } })
    }; } }; } },
    AI_SEARCH_SETTINGS: {
      async get() { state.reads++; return state.value; },
      async set(value) { state.writes++; state.value = { ...value }; }
    }
  };
}
function run(env, user, path, body, fetcher = never, headers = {}) {
  const request = new Request(origin + path, body === undefined ? {} : {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  return handleApi(request, env, user, config, schema, fetcher);
}
const saveKey = env => run(env, 'owner', '/api/ai/settings', { key: 'sk-test-value-not-a-real-credential' });

test('model settings offer bounded verified choices and preserve the original fallback', async () => {
  assert.deepEqual(defaultSearchSettings, { model: 'gpt-6-luna', reasoning: 'high' });
  assert.deepEqual(searchModels.map(x => x.id), ['gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6-luna']);
  const env = environment();
  const response = await run(env, 'owner', '/api/ai/model');
  assert.equal(response.status, 200);
  const settings = await response.json();
  assert.equal(settings.model, 'gpt-6-luna');
  assert.equal(settings.reasoning, 'high');
  assert.equal(settings.canManageModel, true);
  assert.deepEqual(settings.models, searchModels);
  assert.equal(env.state.reads, 1);
  for (const option of searchModels) for (const reasoning of option.reasoning) assert.ok(validSearchSettings({ model: option.id, reasoning }));
});

test('shared model persistence requires the configured owner, even when owner configuration is missing or malformed', async () => {
  const selected = { model: 'gpt-6.1-sol', reasoning: 'medium' };
  assert.equal((await run(environment(), null, '/api/ai/model', selected)).status, 401);
  for (const owner of [undefined, '', ' ', 'owner\n', 'x'.repeat(129), 42]) {
    const env = environment(); env.PLANVIEW_CREDENTIAL_OWNER_UID = owner;
    const denied = await run(env, 'owner', '/api/ai/model', selected);
    assert.equal(denied.status, 403);
    assert.deepEqual(await denied.json(), { error: 'model_managed_centrally' });
    assert.equal(env.state.writes, 0); assert.equal(env.state.reads, 0);
    assert.equal((await (await run(env, 'owner', '/api/ai/model')).json()).canManageModel, false);
    assert.equal(env.state.reads, 0);
  }
  const env = environment();
  assert.equal((await run(env, 'approved-user', '/api/ai/model', selected)).status, 403);
  assert.equal(env.state.writes, 0);
  assert.equal((await (await run(env, 'approved-user', '/api/ai/model')).json()).canManageModel, false);
});

test('model updates validate exact fields and origin before persisting, without touching saved credentials', async () => {
  const env = environment(); await saveKey(env);
  const keyBefore = env.sqlite.prepare('SELECT * FROM ai_credentials').get();
  const selected = { model: 'gpt-6.1-sol', reasoning: 'low' };
  for (const payload of [null, [], {}, { model: selected.model }, { ...selected, extra: true },
    { ...selected, model: 'arbitrary-model' }, { ...selected, reasoning: 'max' }, { ...selected, reasoning: ['low'] }]) {
    assert.equal((await run(env, 'owner', '/api/ai/model', payload)).status, 400);
  }
  assert.equal((await run(env, 'owner', '/api/ai/model', selected, never, { Origin: 'https://evil.test' })).status, 403);
  assert.equal((await run(env, 'owner', '/api/ai/model', selected, never, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal(env.state.writes, 0);
  const saved = await run(env, 'owner', '/api/ai/model', selected);
  assert.equal(saved.status, 200); assert.equal(env.state.writes, 1);
  const current = await (await run(env, 'approved-user', '/api/ai/model')).json();
  assert.equal(current.model, selected.model); assert.equal(current.reasoning, selected.reasoning);
  assert.deepEqual(env.sqlite.prepare('SELECT * FROM ai_credentials').get(), keyBefore);
});

test('filter search, connection test and status use persisted selection, with one preference read per request', async () => {
  const selected = { model: 'gpt-6.2-sol', reasoning: 'medium' }, env = environment(selected);
  await saveKey(env);
  const fetcher = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.equal(body.model, selected.model); assert.equal(body.reasoning.effort, selected.reasoning);
    assert.equal(body.store, false); assert.equal(body.text.format.strict, true);
    return completed(fixtureValue(schema));
  };
  for (const [path, body] of [['/api/interpret', { query: 'Residential land', model: 'ignored-client-model', reasoning: 'high' }], ['/api/ai/test', {}], ['/api/status', undefined]]) {
    const before = env.state.reads, response = await run(env, 'approved-user', path, body, fetcher);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.model, selected.model); assert.equal(result.reasoning, selected.reasoning);
    assert.equal(env.state.reads - before, 1);
  }
});

test('Sites and runtimes without a Firebase settings capability retain their default without new preference queries', async () => {
  const env = environment(); delete env.AI_SEARCH_SETTINGS; delete env.PLANVIEW_CREDENTIAL_OWNER_UID;
  await saveKey(env);
  const response = await run(env, 'owner', '/api/interpret', { query: 'Residential land' }, async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.model, defaultSearchSettings.model); assert.equal(body.reasoning.effort, defaultSearchSettings.reasoning);
    return completed(fixtureValue(schema));
  });
  assert.equal(response.status, 200); assert.equal(env.state.reads, 0);
  assert.equal((await run(env, 'owner', '/api/ai/model', { model: 'gpt-6.1-sol', reasoning: 'low' })).status, 403);
});

test('preference storage failures remain sanitized and never invoke the provider or alter a key', async () => {
  const env = environment(); await saveKey(env);
  const before = env.sqlite.prepare('SELECT * FROM ai_credentials').get();
  env.AI_SEARCH_SETTINGS.get = async () => { throw Error('private storage diagnostic'); };
  for (const [path, body] of [['/api/ai/model', undefined], ['/api/interpret', { query: 'Land' }]]) {
    const response = await run(env, 'owner', path, body);
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'model_settings_unavailable' });
  }
  env.AI_SEARCH_SETTINGS.set = async () => { throw Error('private storage diagnostic'); };
  const response = await run(env, 'owner', '/api/ai/model', { model: 'gpt-6.1-sol', reasoning: 'high' });
  assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'model_settings_unavailable' });
  assert.deepEqual(env.sqlite.prepare('SELECT * FROM ai_credentials').get(), before);
});

test('rule answer requests use the selected model and keep strict evidence validation', async () => {
  const selected = { model: 'gpt-6.1-sol', reasoning: 'low' };
  const source = { id: 'official#article', text: 'De bouwhoogte bedraagt ten hoogste 5 meter.' };
  const result = await callRuleOpenAI('test-key', { query: 'Bauhöhe?', language: 'de', point: { x: 180000, y: 330000 } }, [source], async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.model, selected.model); assert.equal(body.reasoning.effort, selected.reasoning);
    assert.equal(body.store, false); assert.equal(body.text.format.strict, true);
    return completed({ claims: [{ statement: '5 Meter Bauhöhe.', sourceId: source.id, quote: source.text }], missingInformation: [] });
  }, selected);
  assert.deepEqual(result.citations, [source.id]);
});

test('permit intent and answer share one persisted selection and report it accurately', async () => {
  const selected = { model: 'gpt-6.1-sol', reasoning: 'medium' }, env = environment(selected);
  await saveKey(env);
  const fixture = name => readFileSync(new URL('./fixtures/permits/' + name, import.meta.url), 'utf8');
  const sentence = 'De vergunning voor het bouwen van een zwembad is verleend.', calls = [];
  const fetcher = async (url, options) => {
    const u = new URL(url);
    if (u.hostname === 'api.openai.com') {
      const body = JSON.parse(options.body), intent = body.text.format.name === 'planview_permit_intent';
      calls.push(intent ? 'intent' : 'answer');
      assert.equal(body.model, selected.model); assert.equal(body.reasoning.effort, selected.reasoning);
      assert.equal(body.store, false); assert.equal(body.text.format.strict, true);
      return completed(intent
        ? { searchQuery: 'zwembad bouwen vergunning', terms: ['zwembad', 'bassin'], intent: 'project_details', category: 'pool', statuses: [], caseReferences: [] }
        : { claims: [{ statement: 'Die Genehmigung für den Bau eines Pools wurde erteilt.', sourceId: 'gmb-2023-288376', quote: sentence }], missingInformation: [] });
    }
    assert.ok(['api.pdok.nl', 'repository.overheid.nl'].includes(u.hostname));
    if (u.pathname.includes('/perceel/items')) return new Response(fixture('maastricht-parcels.json'));
    if (u.pathname.includes('/reverse')) return new Response(fixture('maastricht-addresses.json'));
    if (u.pathname === '/sru') return new Response(fixture('maastricht-history-sru.xml'));
    return new Response(`<officiele-publicatie><zakelijke-mededeling-tekst><al>${sentence}</al></zakelijke-mededeling-tekst></officiele-publicatie>`);
  };
  const response = await run(env, 'approved-user', '/api/permits/search', { point: { lat: 50.849683, lng: 5.68487 }, query: 'Gab es ein Schwimmbecken?', language: 'de' }, fetcher);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(calls, ['intent', 'answer']); assert.equal(env.state.reads, 1);
  assert.equal(result.state, 'answered'); assert.equal(result.model, selected.model); assert.equal(result.reasoning, selected.reasoning);
});
