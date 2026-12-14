const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../smart-search.js'),'utf8');
const section=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to));
const key='planview-search-history';

function harness(){
  const nodes=new Map(),storage=new Map(),repeatCalls=[],events=[];
  function get(id){
    if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',innerHTML:'',focus(){},querySelector(){return null;},querySelectorAll(){return [];}});
    return nodes.get(id);
  }
  const bounds={getSouth:()=>51,getWest:()=>5,getNorth:()=>52,getEast:()=>6};
  const criteria={distanceRules:{industry:{minKm:null,maxKm:.4},surface_water:{minKm:null,maxKm:.7}},siteCriteria:{requireExistingBuilding:false,excludeMappedCamping:false}};
  const advanced={history:[],results:[],lastSpec:criteria};
  const scope={name:'Map view',bounds};
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const context=vm.createContext({advanced,localStorage,$:get,tr:(en,nl,de)=>de,safe:value=>String(value),state:{map:{fitBounds(){}}},
    window:{dispatchEvent:event=>events.push(event)},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},
    selectedScope:()=>({name:'Map view',bounds:{}}),L:{latLngBounds:(sw,ne)=>({sw,ne})},setSearchTab(){},setOpen(){},runSearch:(...args)=>repeatCalls.push(args)});
  vm.runInContext(section('  function loadSearchHistory()','  function setSearchTab(')
    +section('  function clearHistory()','  function resultSummary(')
    +section('  function historyCriteria(','  function exitDrawing(')
    +'globalThis.api={rememberSearch,restoreHistory,loadSearchHistory,clearHistory,renderHistory};',context);
  get('advanced-scope-select').value='view';
  return {api:context.api,advanced,criteria,scope,storage,repeatCalls,events,get};
}

test('completed empty samples survive reload and repeat with original bounds and edited criteria',()=>{
  const h=harness(),query='Grundstück in der Nähe von Industrie und von Wasser';
  h.api.rememberSearch(query,h.scope,{phase:'complete',reason:'sample-empty'});
  const stored=JSON.parse(h.storage.get(key));assert.equal(stored.length,1);assert.equal(stored[0].count,0);
  assert.equal(stored[0].outcome,'complete');assert.deepEqual(stored[0].criteria,h.criteria);
  h.advanced.history=h.api.loadSearchHistory();assert.match(h.get('advanced-history-view').innerHTML,/0 Treffer in der Stichprobe/);
  h.api.restoreHistory(0,true);
  assert.equal(h.repeatCalls.length,1);
  const [manual,replay]=h.repeatCalls[0];assert.equal(manual.queryText,query);
  assert.deepEqual(JSON.parse(JSON.stringify(manual.distanceRules)),h.criteria.distanceRules);
  assert.deepEqual(JSON.parse(JSON.stringify(replay.scope.bounds)),{sw:[51,5],ne:[52,6]});
  assert.equal(h.events.at(-1).detail.restored,true);
  h.api.clearHistory();assert.equal(h.storage.has(key),false);assert.equal(h.api.loadSearchHistory().length,0);
});

test('technical unavailability keeps the count open, and retry updates its entry with current results',()=>{
  const h=harness(),query='test request';
  for(const progress of [{phase:'prepared'},{phase:'stopped'},{phase:'failed',reason:'unexpected'},{phase:'complete',reason:'criteria'}])h.api.rememberSearch(query,h.scope,progress);
  assert.equal(h.storage.has(key),false);
  for(const progress of [{phase:'failed',reason:'sources'},{phase:'complete',reason:'point-errors'},{phase:'complete',reason:'sample-empty',proximityCoverage:{complete:false}}]){
    h.api.rememberSearch(query,h.scope,progress);
    assert.equal(h.advanced.history.length,1);assert.equal(h.advanced.history[0].count,null);
    assert.match(h.get('advanced-history-view').innerHTML,/Quellen unvollständig/);assert.doesNotMatch(h.get('advanced-history-view').innerHTML,/0 Treffer/);
  }
  h.advanced.results=[{someMapEvidence:'not persisted'}];
  h.api.rememberSearch(query,h.scope,{phase:'complete',reason:'sources'});
  assert.match(h.get('advanced-history-view').innerHTML,/1 Treffer · Quellen unvollständig/);
  h.api.rememberSearch(query,h.scope,{phase:'complete',reason:'results'});
  assert.equal(h.advanced.history.length,1);assert.equal(h.advanced.history[0].outcome,'complete');assert.equal(h.advanced.history[0].count,1);
  assert.doesNotMatch(h.storage.get(key),/someMapEvidence/);
  assert.doesNotMatch(h.get('advanced-history-view').innerHTML,/Quellen unvollständig/);
});

test('legacy history counts remain readable and local storage stays capped at 20',()=>{
  const h=harness();
  h.storage.set(key,JSON.stringify([{query:'legacy',count:3}]));
  h.advanced.history=h.api.loadSearchHistory();h.api.renderHistory(h.get('advanced-history-view'));
  assert.match(h.get('advanced-history-view').innerHTML,/3 Treffer/);
  for(let i=0;i<22;i++)h.api.rememberSearch('query '+i,h.scope,{phase:'complete',reason:'no-match'});
  assert.equal(h.api.loadSearchHistory().length,20);assert.equal(h.advanced.history.at(-1).query,'query 2');
});
