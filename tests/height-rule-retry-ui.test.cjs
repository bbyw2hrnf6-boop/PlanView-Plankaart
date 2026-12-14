const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const point={lat:50.85,lng:5.69},bagId='0935100000040634',plan='NL.IMRO.fixture';

function fixture(inspect){
  const window={PlanViewHeightScreen:{inspect},addEventListener(){}};
  const state={selected:{point,primary:{properties:{plangebied:plan}}},selectedPoint:point};
  const sandbox={window,state,AbortController,document:{documentElement:{lang:'en'}},console:{warn(){}}};
  const marker='window.planviewRulesSearch = { render,';
  const source=readFileSync(require.resolve('../rules-search.js'),'utf8');
  assert.ok(source.includes(marker));
  vm.runInNewContext(source.replace(marker,'window.planviewRulesSearch = { __loadHeightEvidence:loadHeightEvidence,__heightModel:model,render,'),sandbox);
  window.planviewRulesSearch.selectionChanged(point);
  return {api:window.planviewRulesSearch,state};
}
const previous=state=>({state:'checked',bagId,planId:plan,point,plans:{state:'mapped',maxStoreys:2},model:{state:'modelled',estimatedStoreys:1},rules:{state}});

test('opening a budget-skipped or failed candidate retries legal passages while preserving previous building sources',async()=>{
  for(const status of ['not-checked','unavailable','not-configured']){
    const old=previous(status),target={...point,heightEvidence:old};let calls=0,loaded=0;
    const fresh={...old,rules:{state:'evidence',rows:[]}};
    const {api}=fixture(async(building,selectedPlan,options)=>{
      calls++;assert.equal(building.bagId,bagId);assert.equal(selectedPlan,plan);assert.equal(options.previous,old);assert.equal(options.includeRules,true);assert.ok(options.signal);
      return fresh;
    });
    await api.__loadHeightEvidence(target,()=>loaded++);
    assert.equal(calls,1);assert.equal(loaded,1);assert.equal(target.heightEvidence,fresh);assert.equal(api.__heightModel.heightPending,false);
  }
});

test('a completed legal lookup is reused and changing selection discards a late retry',async()=>{
  const complete=previous('missing');let calls=0;
  const good=fixture(async()=>{calls++;});
  await good.api.__loadHeightEvidence({...point,heightEvidence:complete});assert.equal(calls,0);
  let resolve;
  const old=previous('not-checked'),target={...point,heightEvidence:old};
  const next=fixture(()=>new Promise(r=>resolve=r));
  const pending=next.api.__loadHeightEvidence(target);
  const other={lat:50.86,lng:5.7};next.state.selected={point:other};next.state.selectedPoint=other;next.api.selectionChanged(other);
  resolve({...old,rules:{state:'evidence'}});await pending;
  assert.equal(target.heightEvidence,old);assert.equal(next.api.__heightModel.heightRecord,null);
});
