const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../desktop-journey-core.js');
const script=fs.readFileSync(require.resolve('../desktop-journey.js'),'utf8');
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function desktop(){
  const window={PlanViewJourneyCore:core,PlanViewCriteriaUI:{text:value=>value||''},
    PlanViewEnvironmentScreen:{evaluate:()=>({checks:[]}),render:()=>''},addEventListener(){}};
  vm.runInNewContext(script,{window,document:{documentElement:{lang:'de'}},matchMedia:()=>({matches:true}),
    URL,esc:escape,geometryContains:()=>false,officialPlanLink:()=> 'https://omgevingswet.overheid.nl/'});
  return window.PlanViewDesktop;
}
const roots={
  parcel:'https://api.pdok.nl/kadaster/brk-kadastrale-kaart/ogc/v1/collections/perceel/items/',
  industry:'https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/functioneel_gebied_multivlak/items/',
  water:'https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/waterdeel_vlak/items/'
};
const spec={distanceRules:{industry:{maxKm:.5},surface_water:{maxKm:.1}}};
function observation(km,name,url){
  return {km,accuracy:'parcel-edge',status:'pass',coverageComplete:true,checkedAt:'2026-12-08T15:00:00Z',
    item:{name,url,date:'2025-11-12',type:'fixture'}};
}
function parcel(){
  return {group:'',municipality:'Maastricht',pointFindings:{},sourceId:'do-not-display-in-distance-mode',
    parcelEvidence:{parcel:{label:'MTT00 I 3934',source:{featureUrl:roots.parcel+'ba0dd018-a81a-5d1b-985c-5079c2117f13?f=json'}}},
    distances:{industry:observation(0,'Maastricht',roots.industry+'ba16f14e-fe41-5f5f-8d2a-54e53e583c86?f=json'),
      surface_water:observation(.06054,'meer, plas',roots.water+'f2c27489-72f1-5726-ac0d-840c2e25f95e?f=json')}};
}
test('distance cards show the two requested radii, boundary distances, three exact sources and distinct dates',()=>{
  const html=desktop().resultCard(parcel(),0,spec);
  assert.match(html,/Gesucht ≤ 500 m/);
  assert.match(html,/Gesucht ≤ 100 m/);
  assert.match(html,/0 m · Kontakt oder Überschneidung/);
  assert.match(html,/ca\. 61 m/);
  assert.match(html,/Datenstand 12\.11\.2025 · Quelldaten abgerufen 08\.12\.2026/);
  assert.match(html,/BRK · MTT00 I 3934/);
  assert.equal((html.match(/<a href="https:\/\/api\.pdok\.nl/g)||[]).length,3);
  assert.doesNotMatch(html,/Baurecht|Amtlicher Plan|surface_water|do-not-display/);
});
test('single-part industrial areas keep their official item link and upper bounds round outwards',()=>{
  const r=parcel();
  r.distances.industry.item.url=r.distances.industry.item.url.replace('_multivlak/','_vlak/');
  Object.assign(r.distances.surface_water,{accuracy:'upper-bound',km:.02004,status:'unknown',coverageComplete:false});
  const html=desktop().resultCard(r,0,spec);
  assert.match(html,/functioneel_gebied_vlak\/items\//);
  assert.match(html,/≤ 21 m/);
  assert.match(html,/Ein näher gelegenes Objekt ist möglich/);
  assert.match(html,/journey-verdict" data-state="unknown">\?/);
});
test('unavailable distances show as open and the proof accepts only the corresponding official collection',()=>{
  const r=parcel();
  delete r.distances.surface_water;
  r.distances.industry.item.url=roots.water+'not-an-industry-object';
  r.parcelEvidence.parcel.source.featureUrl='https://example.com/parcel';
  const html=desktop().resultCard(r,0,spec);
  assert.match(html,/Abstand offen/);
  assert.doesNotMatch(html,/<a href|not-an-industry-object|example\.com/);
});
test('a concurrent zoning requirement keeps its evidence and its official plan link',()=>{
  const r=parcel();r.group='wonen';
  const html=desktop().resultCard(r,0,{...spec,groups:['wonen']});
  assert.match(html,/Amtlicher Plan/);
  assert.match(html,/wonen/);
});
