const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(require.resolve('../' + name), 'utf8');
const part = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start) + start.length));
const CustomEvent = class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } };
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

class Element {
  constructor(tag, doc) { this.tagName = tag; this.doc = doc; this.children = []; this.listeners = {}; this.dataset = {}; this.attrs = {}; this.className = ''; this._text = ''; this.value = ''; this.classList = { toggle() {} }; }
  get isConnected() { return this.root || !!this.parentNode?.isConnected; }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this._text = String(value); this.replaceChildren(); }
  append(...nodes) { for (const node of nodes) { node.remove(); this.children.push(node); node.parentNode = this; } }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(node => node !== this); this.parentNode = null; }
  before(node) { const parent = this.parentNode; node.remove(); parent.children.splice(parent.children.indexOf(this), 0, node); node.parentNode = parent; }
  replaceChildren() { for (const node of this.children) node.parentNode = null; this.children = []; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  dispatch(name) { for (const fn of this.listeners[name] || []) fn({ preventDefault() {} }); }
  focus() { this.doc.activeElement = this; }
  matches(selector) {
    if (selector === '[type="submit"]') return this.type === 'submit';
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    return this.tagName === selector;
  }
  querySelectorAll(selector) { if (selector.startsWith(':scope')) return []; return this.children.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
function rules() {
  const document = { documentElement: { lang: 'en' } }; document.createElement = tag => new Element(tag, document); document.createDocumentFragment = () => document.createElement('fragment'); document.getElementById = () => null;
  const root = document.createElement('div'); root.root = true; document.querySelector = selector => selector === '#detail-content .detail-inner' ? root : root.querySelector(selector);
  const state = { selected: { point: { lat: 52, lng: 5 } } }, calls = [], events = [], timers = [], listeners = {}; let id = 0;
  const window = { crypto: { randomUUID: () => `10000000-0000-4000-8000-${String(++id).padStart(12, '0')}` }, dispatchEvent: event => events.push(event.detail), addEventListener: (type, fn) => listeners[type] = fn, planviewUI: { inspectorTab: 'rules', setInspectorTab() {} } };
  vm.runInNewContext(read('rules-search.js'), { document, state, window, CustomEvent, URL, AbortController, setTimeout: fn => { timers.push(fn); return timers.length; }, wgs84ToRd: () => [150000, 450000], fetch: (...args) => new Promise((resolve, reject) => calls.push({ args, resolve, reject })) });
  const api = window.planviewRulesSearch; api.render();
  return { api, document, root, state, window, events, calls, timers, get: selector => root.querySelector(selector), submit(query = 'Private question at Teststraat 8') { const input = root.querySelector('textarea'); input.value = query; input.dispatch('input'); root.querySelector('form').dispatch('submit'); }, async respond(index, data, status = 200) { calls[index].resolve({ ok: status === 200, status, json: async () => data }); await settle(); }, translate(lang) { document.documentElement.lang = lang; listeners['planview-language-change'](); } };
}
test('height shortcut opens the rules for the selected point and waits for an explicit submission', async () => {
  const h=rules(), spec={unsupported:['Adding one storey requires checking the building height.']};
  h.window.PlanViewSearchCore=require('../search-core.js');
  h.window.planviewUI.setInspectorTab=function(tab){this.inspectorTab=tab;};
  h.state.selected.point.searchEvidence={searchCriteria:spec};
  h.window.planviewUI.inspectorTab='summary';
  assert.equal(h.api.resultHeightReviewButton({searchCriteria:{unsupported:['Recent sale price']}}),null);
  let chosen=null;
  h.window.planviewAdvanced={openResult:(result,options)=>{chosen={result,options};}};
  const result={point:h.state.selected.point,searchCriteria:spec};
  h.api.resultHeightReviewButton(result).dispatch('click');
  assert.equal(chosen.result,result);
  assert.equal(chosen.options.reviewHeight,true);
  h.translate('de');
  h.api.selectedHeightReviewButton(h.state.selected).dispatch('click');
  assert.equal(h.window.planviewUI.inspectorTab,'rules');
  assert.match(h.get('textarea').value,/Gebäudehöhe und Geschosszahl/);
  assert.equal(h.document.activeElement,h.get('textarea'));
  assert.equal(h.calls.length,0);
  h.submit(h.get('textarea').value+' Mein Entwurf.');
  assert.equal(h.calls.length,1);
  assert.match(JSON.parse(h.calls[0].args[1].body).query,/Mein Entwurf/);
  await h.respond(0,{state:'matches',sources:[]});
  const oldPoint=h.state.selected.point;
  h.state.selected={point:{lat:53,lng:6}};
  h.api.selectionChanged(h.state.selected.point);h.api.render();
  h.api.prepareHeightReview(oldPoint);
  assert.equal(h.get('textarea').value,'');
  assert.equal(h.calls.length,1);
});

test('height review opened while cadastral details load is editable on mount and discarded on a newer selection',()=>{
  const h=rules();
  h.window.planviewUI.setInspectorTab=function(tab){this.inspectorTab=tab;};
  const first={lat:52.1,lng:5.1},second={lat:52.2,lng:5.2};
  h.api.selectionChanged(first);h.state.selected=null;h.state.selectedPoint=first;
  h.api.prepareHeightReview(first);
  h.state.selected={point:first};h.api.render();
  assert.match(h.get('textarea').value,/add a storey/);
  assert.equal(h.document.activeElement,h.get('textarea'));
  h.api.selectionChanged(second);h.state.selected=null;h.state.selectedPoint=second;
  h.api.prepareHeightReview(second);
  h.state.selected={point:first};h.state.selectedPoint=first;
  h.api.selectionChanged(first);h.api.render();
  assert.equal(h.get('textarea').value,'');
  assert.equal(h.calls.length,0);
});
const ruleResponse = (extra = {}) => ({ state: 'matches', sources: [{ id: 'source-1', title: 'Teststraat 8', text: 'Building rule.' }], coverage: { complete: true, partial: false, warnings: [] }, ...extra });

test('rule rating starts only after explicit submit, follows current painted results and rebinds on language change', async () => {
  const h = rules(); h.api.render(); h.get('textarea').value = 'Draft'; h.get('textarea').dispatch('input'); assert.equal(h.events.length, 0); assert.equal(h.calls.length, 0);
  h.submit(); assert.equal(h.events[0].phase, 'started'); assert.equal(h.events[0].kind, 'rules');
  await h.respond(0, ruleResponse()); const event = h.events.at(-1);
  assert.equal(event.phase, 'completed'); assert.equal(event.searchId, h.events[0].searchId); assert.equal(event.resultCount, 1); assert.equal(event.outcome, 'complete');
  assert.equal(event.container, h.get('.pv-rules-results')); assert.match(event.container.textContent, /Building rule/); assert.equal(event.container.isConnected, true);
  assert.deepEqual(Object.keys(event).sort(), ['container', 'kind', 'outcome', 'phase', 'resultCount', 'searchId']); assert.doesNotMatch(JSON.stringify({ ...event, container: null }), /Private|Teststraat|Building rule/);
  h.api.render(); assert.equal(h.events.length, 2, 'unrelated render does not repeat completion');
  h.translate('nl'); assert.equal(h.events.length, 3); assert.equal(h.events.at(-1).searchId, event.searchId); assert.notEqual(h.events.at(-1).container, event.container); assert.equal(h.events.at(-1).container.isConnected, true); assert.equal(h.calls.length, 1);
});

test('rule cancellation and selection changes suppress even an abort-ignoring stale success', async () => {
  for (const selectionChange of [false, true]) {
    const h = rules(); h.submit();
    if (selectionChange) { h.state.selected = { point: { lat: 53, lng: 6 } }; h.api.selectionChanged(h.state.selected.point); h.api.render(); } else h.api.cancel();
    await h.respond(0, ruleResponse()); assert.equal(h.events.some(event => event.phase === 'completed'), false); assert.equal(h.events.at(-1).phase, 'cleared'); assert.equal(h.calls[0].args[1].signal.aborted, true);
  }
});

test('rule empty, partial and failed requests complete with accurate rating metadata', async () => {
  for (const [data, status, outcome, resultCount] of [[ruleResponse({ sources: [] }), 200, 'empty', 0], [ruleResponse({ coverage: { partial: true } }), 200, 'partial', 1], [{}, 503, 'error', null]]) {
    const h = rules(); h.submit(); await h.respond(0, data, status); assert.equal(h.events.at(-1).phase, 'completed'); assert.equal(h.events.at(-1).outcome, outcome); assert.equal(h.events.at(-1).resultCount, resultCount);
  }
});

test('rule timeout emits one failure and a late transport response never changes its rating target', async () => {
  const h = rules(); h.submit(); h.timers[0](); assert.match(h.get('.pv-rules-status').textContent, /timed out/);
  assert.equal(h.events.at(-1).outcome, 'error'); await h.respond(0, ruleResponse()); assert.equal(h.events.filter(event => event.phase === 'completed').length, 1); assert.doesNotMatch(h.get('.pv-rules-results').textContent, /Building rule/);
});

function sites({ candidates = [], contextError = false, deferred = false, needsContext = false } = {}) {
  const fields = new Map(), get = id => { if (!fields.has(id)) fields.set(id, { isConnected: true, value: '', textContent: '', innerHTML: '', querySelectorAll: () => [], querySelector: () => null }); return fields.get(id); };
  get('advanced-query').value = 'Private site search'; get('advanced-scope-select').value = 'view';
  const advanced = { results: [], history: [], ticket: 0, overlay: { clearLayers() {} }, markers: { clearLayers() {} } }, events = [], requests = [], calls={interpret:0,context:0}; let id = 0;
  const window = { crypto: { randomUUID: () => `20000000-0000-4000-8000-${String(++id).padStart(12, '0')}` }, dispatchEvent: event => { if (event.type === 'planview-search-feedback') events.push(event.detail); }, PlanViewDesktop: { enabled: true } };
  const spec = { queryText: 'Private site search', groups: ['wonen'], statuses: [], excludeGroups: [], excludeStatuses: [], unsupported: [], nearFeatures: [], siteCriteria: {}, environmentCriteria: { maxSlopeDeg: null }, distanceRules: {}, distanceKm: {} };
  const scope = { name: 'Test region', bounds: { toBBoxString: () => '5,52,6,53',getSouth:()=>52,getWest:()=>5,getNorth:()=>53,getEast:()=>6 } };
  const context = vm.createContext({ advanced, window, document: { documentElement: { lang: 'en' } }, CustomEvent, AbortController, $: get, console: { warn() {} }, selectedScope: () => scope, wantsMarkedArea: () => false, normalize: input => ({ ...spec, ...input }), localInterpret: () => spec, previewMap: async () => [], contextNeeds: () => needsContext, criteriaErrors: () => [], siteNeeds: () => false, environmentNeeds: () => false, activateDistances() {}, applyPlanningIntent: value => value, planningActive: () => false, discoverPlanningLeads: async () => [], renderInterpretation() {}, completeInterpretation: value => value, interpret: async () => {calls.interpret++;return spec;}, searchCore: { kinds: [], resolveRules: () => ({}) }, distanceDefaults: {}, setSearchTab() {}, setSearchBusy: busy => advanced.busy = busy, searchProgress: update => advanced.progress = { ...advanced.progress, ...update }, loadContext: async () => { calls.context++; if (contextError) throw new Error('unavailable'); if (deferred) return new Promise(resolve => requests.push(resolve)); return {}; }, candidatePoints: () => candidates, tr: en => en, showResults() {}, checkNearbyHomes: async () => {}, checkDsoLeads: async () => {}, rememberSearch() {}, updateResearchState() {}, finishSearchFeedback: null });
  Object.assign(context,{needsPlanAtPoint:()=>true,parcelDistanceKinds:()=>[],loadWaterContext:async(scope,spec,base)=>base,localStorage:{setItem(){}},renderHistory(){}});
  context.PLAN_WMS = '/official-map'; context.intersects = () => true; context.choosePrimary = features => features[0]; context.fetchFeatures = async () => [{ properties: { naam: 'Wonen', bestemmingshoofdgroep: 'wonen', planstatus: 'vastgesteld', plangebied: 'plan-id' } }]; context.municipalityAt = () => null; context.scoreResult = () => 50; context.searchCore.resultKey = result => result.point.lat + ',' + result.point.lng;
  context.L = { latLngBounds: () => ({ pad() { return this; } }) }; context.state = { map: { fitBounds() {} } };
  const source = read('smart-search.js'); vm.runInContext(part(source,'  function rememberSearch(','  function exitDrawing(') + part(source, '  function resultSummary(', '  function updateHeightBatch(') + part(source, '  function searchFeedback(', '  const aliases =') + part(source, '  async function runSearch(', '  Object.assign(advanced,') + ';globalThis.api={runSearch,clearSearchFeedback};', context);
  return { advanced, events, requests, calls, spec, run: manual => context.api.runSearch(manual ? spec : null), cancel() { context.api.clearSearchFeedback(); advanced.abortController.abort(); advanced.ticket++; }, get };
}

test('site AI interpretation preview offers no rating until confirmed screening actually finishes', async () => {
  const h = sites(); await h.run(false); assert.equal(h.events.length, 0); assert.ok(h.advanced.pending);assert.equal(h.advanced.history.length,0);
  await h.run(false); assert.equal(h.events.length, 2); assert.equal(h.events[0].phase, 'started'); assert.equal(h.events[1].phase, 'completed'); assert.equal(h.events[1].kind, 'sites'); assert.equal(h.events[1].outcome, 'empty'); assert.equal(h.events[1].resultCount, 0); assert.equal(h.events[1].container, h.get('advanced-results-view'));
  assert.equal(h.advanced.history[0].count,0);assert.equal(h.advanced.history[0].outcome,'complete');
});

test('site screening errors can be rated but cancelled or replaced request completions cannot', async () => {
  const error = sites({ contextError: true }); await error.run(true); assert.equal(error.events.at(-1).outcome, 'error'); assert.equal(error.events.at(-1).resultCount, null);assert.equal(error.advanced.history[0].outcome,'incomplete');assert.equal(error.advanced.history[0].count,null);
  const cancelled = sites({ deferred: true }), running = cancelled.run(true); await settle(); assert.equal(cancelled.events[0].phase, 'started'); cancelled.cancel(); cancelled.requests[0]({}); await running;
  assert.equal(cancelled.events.at(-1).phase, 'cleared'); assert.equal(cancelled.events.filter(event => event.phase === 'completed').length, 0);assert.equal(cancelled.advanced.history.length,0);
  const replaced = sites({ deferred: true }), first = replaced.run(true); await settle(); const second = replaced.run(true); await settle();
  replaced.requests[0]({}); await first; assert.equal(replaced.events.filter(event => event.phase === 'completed').length, 0);
  replaced.requests[1]({}); await second; const completion = replaced.events.filter(event => event.phase === 'completed'); assert.equal(completion.length, 1); assert.equal(completion[0].searchId, replaced.events.filter(event => event.phase === 'started').at(-1).searchId);
});

test('successful site screening emits its final full candidate count after map evidence completes', async () => {
  const h = sites({ candidates: [{ point: { lat: 52.1, lng: 5.1 }, distanceMissing: [] }, { point: { lat: 52.2, lng: 5.2 }, distanceMissing: [] }] });
  await h.run(true); assert.equal(h.advanced.results.length, 2); assert.equal(h.advanced.busy, false); assert.equal(h.advanced.progress.phase, 'complete');
  assert.equal(h.events.at(-1).phase, 'completed'); assert.equal(h.events.at(-1).outcome, 'complete'); assert.equal(h.events.at(-1).resultCount, 2);
});

test('an unavailable optional map preview still prepares criteria once and only the confirmed source scan fails',async()=>{
  const h=sites({contextError:true,needsContext:true});
  await h.run(false);
  assert.ok(h.advanced.pending);
  assert.equal(h.advanced.progress.phase,'prepared');
  assert.equal(h.calls.interpret,1);
  assert.equal(h.calls.context,1);
  await h.run(false);
  assert.equal(h.advanced.progress.reason,'sources');
  assert.deepEqual(Array.from(h.advanced.progress.sources),['PDOK TOP10NL / ProRail']);
  assert.ok(h.advanced.retryPlan);
  assert.equal(h.calls.context,2);
  assert.equal(h.calls.interpret,1);
});
