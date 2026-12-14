const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../ai-settings.js'), 'utf8');
const models = [
  {id: 'gpt-6-luna', label: 'GPT-6 Luna', reasoning: ['low', 'medium', 'high']},
  {id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', reasoning: ['low', 'medium', 'high']},
  {id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', reasoning: ['low', 'medium', 'high']},
];
const settings = (overrides = {}) => ({
  configured: true, available: true, credentialScope: 'shared', canManageKeys: true,
  model: 'gpt-6-luna', reasoning: 'high', ...overrides,
});
const modelSettings = (overrides = {}) => ({
  model: 'gpt-6-luna', reasoning: 'high', models, canManageModel: true, ...overrides,
});

function harness({local = false} = {}) {
  const nodes = new Map(), listeners = {}, calls = [], events = [];
  function element(tag = 'div') {
    return {
      tagName: tag.toUpperCase(), value: '', textContent: '', hidden: false, disabled: false,
      children: [], dataset: {}, attributes: {}, listeners: {},
      classList: {toggle() {}},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      replaceChildren(...children) { this.children = children; },
      get options() { return this.children; },
      before() {},
    };
  }
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const document = {
    documentElement: {lang: 'en'}, getElementById: node, createElement: element,
    addEventListener() {},
  };
  const window = {
    planviewRuntime: {isLocal: local},
    addEventListener(name, callback) { listeners[name] = callback; },
    dispatchEvent(event) { events.push(event.type); },
  };
  const fetch = (path, options) => new Promise((resolve, reject) => calls.push({path, options, resolve, reject}));
  vm.runInNewContext(source, {document, window, fetch, AbortSignal, Event});
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  return {
    node, document, window, calls, events,
    async respond(index, data, status = 200) {
      calls[index].resolve({ok: status < 400, json: async () => data});
      await settle();
    },
    async ready(data = settings(), model = modelSettings()) {
      await this.respond(0, data);
      if (calls[1]) await this.respond(1, model);
    },
    change(id, value) { node(id).value = value; node(id).listeners.change(); },
    language(value) { document.documentElement.lang = value; listeners['planview-language-change'](); },
    async save(data = modelSettings({model: 'gpt-6.1-sol', reasoning: 'low'}), status = 200) {
      const request = node('ai-save-model').onclick();
      await this.respond(calls.length - 1, data, status);
      await request;
    },
  };
}

test('Firebase owner sees server options and saves only model settings after explicit submission', async () => {
  const h = harness();
  await h.ready();
  assert.equal(h.node('ai-model-settings').hidden, false);
  assert.deepEqual(Array.from(h.node('ai-search-model').options, option => option.value), models.map(option => option.id));
  assert.match(h.node('ai-model-saved').textContent, /Saved and active: GPT-6 Luna · High/);
  assert.equal(h.node('ai-save-model').disabled, true);
  h.node('ai-api-key').value = 'a-key-draft-that-must-stay-local';
  h.change('ai-search-model', 'gpt-6.1-sol');
  h.change('ai-search-reasoning', 'low');
  assert.equal(h.calls.length, 2);
  assert.match(h.node('ai-model-draft').textContent, /Unsaved selection: GPT-6.1 Sol · Low/);
  assert.match(h.node('ai-model-saved').textContent, /GPT-6 Luna · High/);
  await h.save();
  assert.equal(h.calls[2].path, '/api/ai/model');
  assert.deepEqual(JSON.parse(h.calls[2].options.body), {model: 'gpt-6.1-sol', reasoning: 'low'});
  assert.equal(h.node('ai-api-key').value, 'a-key-draft-that-must-stay-local');
  assert.match(h.node('ai-model-saved').textContent, /GPT-6.1 Sol · Low/);
  assert.equal(h.node('ai-model-draft').textContent, '');
  assert.match(h.node('ai-model-message').textContent, /settings saved/);
  assert.equal(h.node('ai-save-model').disabled, true);
  assert.deepEqual(h.events, ['planview-ai-change']);
});

test('non-admin and other runtimes retain key behavior and never request an admin selector', async () => {
  for (const [options, data] of [
    [{}, settings({canManageKeys: false, model: 'gpt-6.2-sol', reasoning: 'medium'})],
    [{}, settings({credentialScope: undefined, canManageKeys: undefined})],
    [{local: true}, settings()],
  ]) {
    const h = harness(options);
    await h.respond(0, data);
    assert.equal(h.node('ai-model-settings').hidden, true);
    assert.equal(h.calls.length, 1);
    if (data.model === 'gpt-6.2-sol') assert.match(h.node('ai-active-model').textContent, /GPT-6.2 Sol · Medium/);
  }
  const denied = harness();
  await denied.ready(settings(), modelSettings({canManageModel: false}));
  assert.equal(denied.node('ai-model-settings').hidden, true);
  await denied.node('ai-save-model').onclick();
  assert.equal(denied.calls.length, 2);
});

test('failed save preserves unsaved choices, active value and editable retry in three languages', async () => {
  const h = harness();
  await h.ready();
  h.change('ai-search-model', 'gpt-6.1-sol');
  h.change('ai-search-reasoning', 'low');
  await h.save({error: 'model_settings_unavailable'}, 503);
  assert.match(h.node('ai-model-saved').textContent, /GPT-6 Luna · High/);
  assert.match(h.node('ai-model-draft').textContent, /GPT-6.1 Sol · Low/);
  assert.match(h.node('ai-model-message').textContent, /Could not confirm/);
  assert.match(h.node('ai-model-saved').textContent, /Last confirmed setting/);
  assert.equal(h.node('ai-save-model').disabled, false);
  h.language('de');
  assert.match(h.node('ai-model-saved').textContent, /Zuletzt bestätigte Einstellung/);
  assert.match(h.node('ai-model-draft').textContent, /Ungespeicherte Auswahl.*Niedrig/);
  assert.match(h.node('ai-model-message').textContent, /nicht bestätigt/);
  h.language('nl');
  assert.match(h.node('ai-model-saved').textContent, /Laatst bevestigde instelling/);
  assert.match(h.node('ai-model-draft').textContent, /Niet-opgeslagen selectie.*Laag/);
  assert.equal(h.node('ai-search-model').value, 'gpt-6.1-sol');
  h.node('ai-reset-model').onclick();
  assert.equal(h.node('ai-search-model').value, 'gpt-6-luna');
  assert.equal(h.node('ai-model-draft').textContent, '');
  assert.equal(h.calls.length, 3);
});

test('a late refresh cannot overwrite the confirmed model save', async () => {
  const h = harness();
  await h.ready();
  h.node('services-settings').listeners.click();
  await h.respond(2, settings());
  assert.equal(h.calls[3].path, '/api/ai/model');
  h.change('ai-search-model', 'gpt-6.1-sol');
  h.change('ai-search-reasoning', 'low');
  await h.save();
  await h.respond(3, modelSettings());
  assert.match(h.node('ai-model-saved').textContent, /GPT-6.1 Sol · Low/);
  assert.match(h.node('ai-active-model').textContent, /GPT-6.1 Sol · Low/);
});

test('connection verification reports its returned model while an unsaved draft remains separate', async () => {
  const h = harness();
  await h.ready(settings({model: 'gpt-6.2-sol', reasoning: 'medium'}), modelSettings({model: 'gpt-6.2-sol', reasoning: 'medium'}));
  h.change('ai-search-model', 'gpt-6.1-sol');
  const request = h.node('ai-test-key').onclick();
  assert.equal(h.calls[2].path, '/api/ai/test');
  await h.respond(2, {ok: true, model: 'gpt-6.2-sol', reasoning: 'medium'});
  await request;
  assert.match(h.node('ai-key-message').textContent, /Connection verified · GPT-6.2 Sol · Medium/);
  assert.match(h.node('ai-model-draft').textContent, /Unsaved selection: GPT-6.1 Sol/);
});
