const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require.resolve('../'+name+'.js'), 'utf8');
const core = require('../search-core.js');
const journey = require('../desktop-journey-core.js');

// Exercise the actual phone controller without calling AI, maps or browser storage.
function phone(lang = 'de'){
  const elements = new Map(), calls = [];
  function field(id){
    if(!elements.has(id))elements.set(id,{
      id, value:'', textContent:'', dataset:{}, hidden:false, parentElement:{},
      setAttribute(name,value){this[name]=value;}, querySelectorAll(){return [];},
      getClientRects(){return [1];}, focus(){calls.push('focus:'+id);}, scrollIntoView(){},
      querySelector(){return null;}, click(){calls.push('click:'+id);}, after(){}, prepend(){}
    });
    return elements.get(id);
  }
  const advanced = {
    busy:false, activeTab:'request', hasSearched:false,
    run(){calls.push('interpret');}, runManual(spec){calls.push(spec);},
    setTab(name){calls.push('tab:'+name);}
  };
  const window = {
    addEventListener(){}, PlanViewJourneyCore:journey, PlanViewSearchCore:core,
    planviewAdvanced:advanced
  };
  const document = {documentElement:{lang},getElementById:field,createElement:name=>field('new:'+name)};
  const context = vm.createContext({window, document, structuredClone, matchMedia:()=>({matches:false}),
    MutationObserver:class {observe(){}}, geometryContains:()=>false,
    esc:value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')});
  vm.runInContext(source('search-criteria-ui'),context);
  vm.runInContext(source('desktop-journey').replace(/\}\)\(\);\s*$/, `
    window.phone={ui,run,syncMobile,mobileCriterion,describe,mobileSearch};
  })();`),context);
  const api=window.phone;
  api.mobileSearch(field('advanced-panel'));
  window.PlanViewCriteriaUI.readSpec=()=>structuredClone(api.ui.draft);
  function paint(query='',draft={},dirty=false){
    api.ui.draft=draft;api.ui.dirty=dirty;field('advanced-query').value=query;
    api.syncMobile(query,api.describe().length>0);
  }
  return {field,advanced,calls,paint,...api};
}

test('empty phone search opens the picker and a new description asks for review before any scan',()=>{
  const {paint,field,run,calls} = phone();
  paint();assert.equal(field('advanced-run').textContent,'Kriterien auswählen');run();
  paint('Unbebautes Grundstück',{},true);assert.equal(field('advanced-run').textContent,'Kriterien prüfen');run();
  assert.deepEqual(calls,['click:journey-add-criterion','interpret']);
});

test('one visible draft submits both zero building coverage and the water bound, preserving open questions',()=>{
  const {paint,run,calls,field}=phone();
  const draft={siteCriteria:{maxBuildingCoveragePercent:0},distanceRules:{surface_water:{maxKm:.3}},unsupported:['Eigentümer']};
  paint('Maastricht',draft);assert.equal(field('advanced-run').textContent,'Flächen suchen');run();
  assert.equal(field('journey-stage').textContent,'1 Bedingung gesondert prüfen');
  assert.deepEqual(calls,[{...draft,queryText:'Maastricht'}]);
  paint('Maastricht am Bahnhof',draft,true);assert.equal(field('journey-revert-query').hidden,false);run();
  assert.equal(calls[1],'interpret');
});

test('point, parcel and open questions stay visually distinct and user labels are escaped',()=>{
  const {describe,mobileCriterion}=phone();
  const rows=describe({requireUnbuilt:true,siteCriteria:{maxBuildingCoveragePercent:0},distanceRules:{surface_water:{maxKm:.3}},unsupported:['<img src=x>']});
  const htmlFor=key=>mobileCriterion(rows.find(row=>row.key===key),key!=='unsupported');
  assert.match(htmlFor('requireUnbuilt'),/Prüfpunkt/);
  assert.match(htmlFor('maxBuildingCoveragePercent'),/Ganzes Grundstück.*≤ 0 %/);
  assert.match(htmlFor('surface_water'),/Ganzes Grundstück.*≤ 300 m/);
  assert.match(htmlFor('unsupported'),/Gesondert prüfen.*&lt;img/);
  assert.doesNotMatch(htmlFor('unsupported'),/<img |data-criterion-edit/);
});

test('loading locks edits, prevents a duplicate scan, then unlocks even when cancelled',()=>{
  const {paint,advanced,run,calls,field}=phone();
  advanced.busy=true;paint('Wonen',{groups:['wonen']});run();
  assert.deepEqual(calls,[]);assert.equal(field('advanced-current-view').inert,true);
  advanced.busy=false;paint('Wonen',{groups:['wonen']});
  assert.equal(field('advanced-current-view').inert,false);
});

test('zero results offer direct links back to the area and criteria in all three languages',()=>{
  for(const [lang,label] of [['de','Gebiet ändern'],['nl','Gebied wijzigen'],['en','Change area']]){
    const {paint,advanced,calls,field}=phone(lang);
    advanced.activeTab='results';advanced.hasSearched=true;paint();
    assert.equal(field('journey-adjust').hidden,false);
    assert.equal(field('journey-adjust-area').textContent,label);
    const details=field('area');field('journey-choose-area').parentElement=details;
    field('journey-adjust-area').onclick();
    assert.equal(details.open,true);
    field('journey-adjust-criteria').onclick();
    assert.deepEqual(calls,['tab:request','focus:journey-scope-picker','tab:request','focus:journey-add-criterion']);
  }
});
