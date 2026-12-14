const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const core=require('../search-core.js'),environment=require('../environment-screen.js');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const feature={type:'Feature',geometry:{type:'Polygon',coordinates:[[[5,52],[5.01,52],[5.01,52.01],[5,52.01],[5,52]]]},properties:{plangebied:'NL.IMRO.test',naam:'Wonen',planstatus:'vastgesteld'}};
const provenance={label:'Official model',url:'https://service.pdok.nl/test',dataDate:'2020, 2021, 2022',retrievedAt:'2026-10-17T12:00:00Z',resolutionM:.5,datasetVersion:'AHN4'};
function result(){return {point:{lat:52.005,lng:5.005},name:'Example area',municipality:'Test municipality',sourceId:'NL.IMRO.test',status:'vastgesteld',feature,envelope:true,review:true,
 parcelEvidence:{parcel:{id:'parcel-123',complete:true,areaM2:1637,geometry:feature.geometry,source:provenance},buildings:{complete:true,coveragePct:0,source:provenance},envelope:{complete:true,areaM2:500,source:provenance},natura2000:{complete:true,intersects:false,minDistanceM:2345,source:provenance}},
 environmentEvidence:{noise:{state:'complete',metric:'Lden',valueDb:45.125,source:provenance},slope:{state:'unknown',metric:'slope_degrees',maxSlopeDeg:12.125,coverage:{scope:'parcel',complete:false,ratio:.85},source:provenance,reason:'no-data-in-slope-neighborhood'},soil:{state:'complete',classes:[{id:'zeekleigronden',label:'Marine clay'}],source:provenance},groundwater:{state:'complete',highWaterDepthCm:80.7,source:provenance}},
 searchCriteria:{query:'quiet clay soil',environmentCriteria:{maxNoiseDb:50,maxSlopeDeg:15,soilClasses:['zeekleigronden'],minGroundwaterDepthCm:50},siteCriteria:{parcelMinAreaM2:1000,maxBuildingCoveragePercent:0},nearby:{station:1}},
 nearFeatures:{station:{km:.123456789,accuracy:'geometry',item:{name:'Station Exact',source:'PDOK TOP10NL'}},park:{km:0,accuracy:'geometry',item:{name:'Park Exact',source:'PDOK TOP10NL'}}},
 industry:{km:.987654321,accuracy:'geometry',item:{name:'Industry Exact',source:'PDOK TOP10NL'}},
 camping:{km:.234567891,accuracy:'geometry',item:{name:'Camping Exact',source:'PDOK TOP10NL'}},
 town:{km:.345678912,accuracy:'geometry',item:{name:'Town Exact',source:'PDOK TOP10NL'}},
 road:{km:.456789123,accuracy:'geometry',item:{name:'Road Exact',source:'PDOK TOP10NL'}}};}
function between(source,start,end){const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,`function boundary exists: ${start}`);return source.slice(a,b);}
function harness({events,accountStorage}={}){
 const nodes=new Map(),storage=new Map(),downloads=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='advanced-query'?'quiet clay soil':'',innerHTML:'',textContent:'',dataset:{},style:{},hidden:false,scrollTop:0,classList:{add(){},remove(){},toggle(){},contains(){return false;}},getAttribute(){return null;},setAttribute(){},querySelector(){return null;},querySelectorAll(){return [];},scrollTo(){},scrollIntoView(){},focus(){},contains(){return false;}});return nodes.get(id);};
 const context=vm.createContext({console,Event,CustomEvent,AbortController,Map,Set,URLSearchParams,Date,Promise,setTimeout,clearTimeout,setInterval,clearInterval,innerWidth:1200,downloads,
  document:{documentElement:{lang:'en'},body:node('body'),getElementById:node,querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>node('new')},
  window:{addEventListener:events?.addEventListener.bind(events)||(()=>{}),dispatchEvent:events?.dispatchEvent.bind(events)||(()=>{}),
    PlanViewAccountStorage:accountStorage,PlanViewSearchCore:core,PlanViewJourneyCore:require('../desktop-journey-core.js'),PlanViewEnvironmentScreen:environment,innerWidth:1200},
  localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  state:{request:0,saved:[],selected:null,map:{fitBounds(){}}},crypto:{randomUUID:()=> 'saved-id'},
  L:{latLngBounds:()=>({pad:()=>({})}),latLng:()=>({distanceTo:()=>9000})},
  PLAN_WMS:'plans',CAD_WMS:'cadaster',OFFICIAL:'https://omgevingswet.overheid.nl/',layerDefs:[],
  esc:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),icon:()=>'',
  planTitle:id=>'Plan '+id,officialPlanLink:id=>'https://omgevingswet.overheid.nl/'+id,
  pointLabel:p=>p.address||'Selected area',samePoint:(a,b)=>Math.abs(a.lat-b.lat)<.00001&&Math.abs(a.lng-b.lng)<.00001,
  geoToLatLng:f=>f,geometryContains:()=>true,featuresAtPoint:features=>features,
  inNetherlands:()=>true,municipalityAt:()=>({name:'Test municipality'}),setMunicipalitySelection(){},
  fetchZoning:async()=>[feature],fetchFeatures:async()=>[],fetchPlanRecords:async()=>[{identificatie:'NL.IMRO.test',naam:'Actual plan',dossierstatus:'vastgesteld',datum:'2024-01-01'}],choosePrimary:features=>features[0],
  fetchDataJSON:async()=>({features:{station:[{point:{lat:51,lng:4},name:'Approximate station'}],park:[{point:{lat:51,lng:4},name:'Approximate park'}]},industry:[{point:{lat:51,lng:4},name:'Approximate industry'}]}),
  fetch:async url=>({ok:true,json:async()=>url==='/api/settings'?{configured:{dso:false}}:{features:[]}}),
  matchMedia:()=>({matches:true}),drawSelection(){},navigateToPoint(){},renderDetails(){},renderLegend(){},renderSaved(){},updateLayers(){},loadRegion:async()=>{},showToast(){},
  persistSaved(records=context.state.saved){storage.set('saved-test',JSON.stringify(records));return true;}
 });
 const app=read('app.js');
 vm.runInContext(between(app,'function saveCurrent(){','function buildCaseBrief(){')+between(app,'function buildCaseBrief(){','function wireCaseActions(')+between(app,'function parcelAtPoint(','// Selection marks')+between(app,'async function selectPoint(p){','async function loadOverlayForSelection('),context);
 const smart=read('smart-search.js');
 vm.runInContext(smart.replace(/\}\)\(\);\s*$/,`globalThis.searchHarness={openResult,rememberSearch,clearHistory};setOpen=()=>{};setSearchTab=()=>{};})();`),context);
 const ui=read('interface.js');
 vm.runInContext(ui.replace(/\}\)\(\);\s*$/,`globalThis.interfaceHarness={snapshot,resultSnapshot,openSnapshot,siteBriefText,addCompare,enrichCompare,renderWorkbench,ui};setView=view=>{ui.view=view;};updateNav=()=>{};download=(...args)=>downloads.push(args);})();`),context);
 return {context,api:context.interfaceHarness,search:context.searchHarness,node,storage,downloads,settle:async()=>{await new Promise(setImmediate);await new Promise(setImmediate);}};
}
function distances(r){return Object.fromEntries(Object.entries({...r.nearFeatures,camping:r.camping,town:r.town,road:r.road}).map(([key,v])=>[key,{km:v.km,name:v.item.name,source:v.item.source,accuracy:v.accuracy}]));}
function assertEvidence(actual,r){assert.deepEqual(plain(actual.environmentEvidence),r.environmentEvidence);assert.deepEqual(plain(actual.parcelEvidence),r.parcelEvidence);assert.deepEqual(plain(actual.searchCriteria),r.searchCriteria);assert.deepEqual(plain(actual.distances),distances(r));assert.equal(actual.industry.km,r.industry.km);assert.equal(actual.industry.accuracy,'geometry');}

test('direct result→comparison retains environmental evidence, criteria and exact geometry distances',async()=>{
 const h=harness(),r=result(),snapshot=h.api.resultSnapshot(r);assertEvidence(snapshot,r);
 h.api.addCompare(snapshot);await h.settle();assertEvidence(h.api.ui.compare[0],r);
 const stored=JSON.parse(h.storage.get('planview-compare-v2'))[0];assertEvidence(stored,r);
 assert.equal(stored.distances.park.km,0,'zero geometric distance is not replaced by approximate context');
});
test('parcel-distance evidence survives result → comparison / inspector → local save → reopen',async()=>{
 const h=harness(),r=result(),updated='2026-12-08T12:00:00Z',url='https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/waterdeel_vlak/items/w1?f=html';
 r.searchCriteria.distanceRules={surface_water:{maxKm:.1}};
 r.distances={surface_water:{km:.06,distanceM:60,status:'pass',accuracy:'upper-bound',coverageComplete:false,checkedAt:updated,reason:'mapped-water-within-rule',method:'local-metric-polygon-distance',
   from:{lat:52,lng:5},to:{lat:52.0005,lng:5},bounds:{maxKm:{limitKm:.1,status:'pass'}},
   item:{id:'w1',name:'Meer',source:'PDOK TOP10NL',url,date:'2003-01-01',geometry:feature.geometry}}};
 const cmp=require('../comparison-core.js'),check=saved=>{
   const evidence=saved.distances.surface_water;
   assert.equal(evidence.checkedAt,updated);assert.equal(evidence.item.url,url);
   assert.equal(evidence.item.geometry,undefined);assert.equal(evidence.item.date,'2003-01-01');
   assert.equal(evidence.from.lat,52);assert.equal(evidence.to.lat,52.0005);
   const cell=cmp.evaluate([saved],saved.searchCriteria).rows.find(row=>row.key==='surface_water').cells[0];
   assert.equal(cell.status,'pass');assert.equal(cell.upperBound,true);assert.equal(cell.source.url,url);
   assert.equal(cell.source.dataDate,'2003-01-01');assert.equal(cell.checkedAt,updated);
 };
 const snapshot=h.api.resultSnapshot(r);check(snapshot);h.api.addCompare(snapshot);await h.settle();
 check(JSON.parse(h.storage.get('planview-compare-v2'))[0]);
 h.search.openResult(r);await h.settle();check(h.api.snapshot());
 h.context.saveCurrent();const saved=JSON.parse(h.storage.get('saved-test'))[0];check(saved);
 h.api.openSnapshot(saved);await h.settle();check(h.api.snapshot());
});
test('result→real detail selection→save→comparison preserves criteria, source provenance and precise distances',async()=>{
 const h=harness(),r=result();h.search.openResult(r);await h.settle();
 assert.equal(h.context.state.selected.point.searchEvidence.review,true);
 const detail=h.api.snapshot();assertEvidence(detail,r);assert.equal(detail.partial,true);
 h.context.saveCurrent();assert.equal(h.context.state.saved.length,1);const saved=h.context.state.saved[0];assertEvidence(saved,r);
 saved.notes='Check access with municipality';h.context.saveCurrent();assert.equal(h.context.state.saved.length,1);assert.equal(saved.notes,'Check access with municipality');
 const persisted=JSON.parse(h.storage.get('saved-test'))[0];assertEvidence(persisted,r);
 h.api.addCompare(saved);await h.settle();assertEvidence(h.api.ui.compare[0],r);
});
test('reopening a persisted case keeps evidence through detail and a second save',async()=>{
 const h=harness(),r=result(),persisted=plain(h.api.resultSnapshot(r));persisted.notes='Original notes';
 h.api.openSnapshot(persisted);await h.settle();
 assertEvidence(h.api.snapshot(),r);h.context.saveCurrent();assertEvidence(h.context.state.saved[0],r);
 assert.equal(h.context.state.saved[0].environmentEvidence.noise.source.retrievedAt,provenance.retrievedAt,'reopening must not turn old source retrieval into a fresh measurement');
});
test('comparison JSON export retains numeric precision, criteria, coverage and source timestamps',async()=>{
 const h=harness(),r=result();h.api.ui.compare.push(h.api.resultSnapshot(r));await h.api.enrichCompare(h.api.ui.compare[0]);
 h.api.renderWorkbench('compare');h.node('pv-export-comparison').onclick();
 const [name,body,type]=h.downloads.at(-1);assert.equal(name,'PlanView-comparison.json');assert.equal(type,'application/json');
 const exported=JSON.parse(body);assertEvidence(exported.sites[0],r);assert.equal(exported.sites[0].environmentEvidence.slope.coverage.ratio,.85);
 assert.match(h.node('pv-workbench-body').innerHTML,/85% raster coverage/);assert.match(h.node('pv-workbench-body').innerHTML,/≥ 12\.1°/);
});
test('text brief retains search thresholds, distances, model scope, partial status and source period',()=>{
 const h=harness(),r=result(),snapshot=h.api.resultSnapshot(r);snapshot.notes='Access still open';
 const text=h.api.siteBriefText(snapshot);
 assert.match(text,/45\.1 dB Lden/);assert.match(text,/≥ 12\.1°/);assert.match(text,/whole parcel/);assert.match(text,/85% raster coverage/);assert.match(text,/Needs review/);
 assert.match(text,/2020, 2021, 2022/);assert.match(text,/2026-10-17T12:00:00Z/);assert.match(text,/https:\/\/service\.pdok\.nl\/test/);assert.match(text,/Access still open/);
 assert.match(text,/maxNoiseDb/);assert.match(text,/maxSlopeDeg/);assert.match(text,/parcelMinAreaM2/);assert.match(text,/zeekleigronden/);
 assert.match(text,/Station Exact/);assert.match(text,/Industry Exact/);assert.match(text,/geometry/);
 assert.match(text,/Camping Exact/);assert.match(text,/Town Exact/);assert.match(text,/Road Exact/);
});
test('environment rows never present a partial maximum or point neighborhood as complete parcel evidence',()=>{
 const r=result(),partial=environment.rows(r.environmentEvidence).find(row=>row.kind==='slope');
 assert.equal(partial.complete,false);assert.equal(partial.value,'≥ 12.1°');assert.match(partial.scope,/85% raster coverage/);
 const point={state:'complete',metric:'slope_degrees',maxSlopeDeg:3,coverage:{scope:'point-neighborhood',complete:true,ratio:1}};
 const row=environment.rows({slope:point})[0];assert.equal(row.complete,false);assert.match(row.scope,/not whole-parcel evidence/);
 const markup=environment.render(r.environmentEvidence);assert.match(markup,/Resolution 0\.5 m/);assert.match(markup,/AHN4/);
});
test('refreshing environmental models preserves earlier parcel checks only for the same parcel and exact geometry',async()=>{
 for(const change of ['none','id','geometry']){
  const h=harness(),r=result();h.search.openResult(r);await h.settle();
  const newParcel=plain(r.parcelEvidence.parcel);newParcel.source.retrievedAt='2026-10-17T13:00:00Z';
  if(change==='id')newParcel.id='different-parcel';
  if(change==='geometry')newParcel.geometry.coordinates[0][1][0]+=.001;
  const fresh={parcel:newParcel,buildings:{state:'unknown',reason:'not-requested'},envelope:{state:'unknown',reason:'not-requested'},natura2000:{state:'unknown',reason:'not-requested'}};
  const refreshed=plain(r.environmentEvidence);refreshed.noise.valueDb=46.5;
  h.context.window.PlanViewParcelScreen={inspect:async()=>fresh};
  h.context.window.PlanViewEnvironmentScreen={...environment,inspect:async()=>refreshed};
  vm.runInContext(read('environment-insights.js'),h.context);
  await h.context.window.PlanViewEnvironmentInsights.load(h.context.state.selected);
  const snapshot=h.api.snapshot();assert.equal(snapshot.environmentEvidence.noise.valueDb,46.5);
  assert.equal(snapshot.parcelEvidence.parcel.source.retrievedAt,'2026-10-17T13:00:00Z');
  for(const key of ['buildings','envelope','natura2000']){
   assert.deepEqual(plain(snapshot.parcelEvidence[key]),change==='none'?r.parcelEvidence[key]:fresh[key],`${key} must not be lost on unchanged parcel or reused on changed geometry`);
  }
  h.context.saveCurrent();assert.deepEqual(plain(h.context.state.saved[0].parcelEvidence),plain(snapshot.parcelEvidence));
 }
});

function persistenceHarness({events=new EventTarget(),accountStorage}={}){
 const h=harness({events,accountStorage}),c=h.context;
 c.window.PlanViewCompareCore=require('../comparison-core.js');
 c.matchMedia=()=>({matches:true,addEventListener(){}});
 c.localStorage.removeItem=key=>h.storage.delete(key);
 c.document.body.append=()=>{};
 c.document.createElement=()=>h.dialog=Object.assign(new EventTarget(),{dataset:{},remove(){},showModal(){},setAttribute(){}});
 h.close=value=>{h.dialog.returnValue=value;h.dialog.dispatchEvent(new Event('close'));};
 h.node('pv-case-delete-dialog').remove=()=>{};
 vm.runInContext(between(read('app.js'),'function loadSaved(){','function renderSaved(){'),c);
 events.addEventListener('planview-storage-change',c.loadSaved);
 vm.runInContext(read('comparison-ui.js'),c);
 return h;
}

test('direct site brief includes the rejected target, actual evidence, open checks and rule source',()=>{
 const h=harness(),r=result();
 r.searchCriteria.planningIntent={project:'additional_storey',checks:['building_height'],targetStoreys:3};
 r.heightEvidence={state:'checked',plans:{state:'mapped',maxStoreys:2},model:{state:'modelled',estimatedStoreys:1},checkedAt:'2026-11-12T10:00:00Z'};
 r.heightAssessment=require('../height-screen.js').assessment(r.heightEvidence,r.searchCriteria.planningIntent);
 r.planningStatus='negative';r.planningConflict='height';
 r.planningRuleEvidence={sources:[{url:'https://example.test/plan#article-7',article:'Article 7',text:'Maximaal 2 bouwlagen'}]};
 const text=h.api.siteBriefText(h.api.resultSnapshot(r));
 for(const expected of ['Target storeys: 3','Maximum storeys: 2','Existing storeys (model estimate): 1','Height check: blocked',
   'The requested total exceeds','Conflict: height','Article 7','https://example.test/plan#article-7','2026-11-12T10:00:00Z',
   '52.005','5.005','parcel-123','NL.IMRO.test','Checks still open'])assert.ok(text.includes(expected),expected);
});

test('both save actions preserve all thirty cases on cancel, and offer an export of the new one',async()=>{
 const h=persistenceHarness(),c=h.context,ui=c.window.planviewUI;
 const saved=Array.from({length:30},(_,index)=>({id:String(index),lat:51+index*.001,lng:5,label:'Other '+index,notes:'Keep '+index}));
 c.state.saved=plain(saved);c.persistSaved();
 const before=h.storage.get('planview-saved-v1'),r=result();
 assert.equal(ui.saveResult(r),false);assert.match(h.dialog.innerHTML,/30 places/);h.close('cancel');
 assert.deepEqual(plain(c.state.saved),saved);assert.equal(h.storage.get('planview-saved-v1'),before);
 h.api.openSnapshot(h.api.resultSnapshot(r));await h.settle();
 assert.equal(c.saveCurrent(),false);h.close('export');
 assert.match(h.downloads.at(-1)[1],/NL.IMRO.test/);
 assert.deepEqual(plain(c.state.saved),saved);assert.equal(h.storage.get('planview-saved-v1'),before);
});

test('a refused write never creates a bookmark in either save path and the unsaved case can be exported',async()=>{
 const h=persistenceHarness(),c=h.context,ui=c.window.planviewUI,r=result(),toasts=[];
 c.showToast=value=>toasts.push(value);
 c.localStorage.setItem=()=>{throw Error('quota');};
 assert.equal(ui.saveResult(r),false);assert.equal(ui.savedCount,0);h.close('export');
 assert.match(h.downloads.at(-1)[1],/parcel-123/);
 h.api.openSnapshot(h.api.resultSnapshot(r));await h.settle();
 assert.equal(c.saveCurrent(),false);assert.equal(ui.savedCount,0);h.close('cancel');
 assert.equal(toasts.includes('Area saved on this device.'),false);
 c.loadSaved();assert.equal(ui.savedCount,0);
});

test('full deletion removes notes and their history even after comparison removal, reload and re-add',async()=>{
 for(const removeFirst of [true,false]){
  const h=persistenceHarness(),c=h.context,ui=c.window.planviewUI,r=result();
  ui.saveResult(r);const item=ui.saved[0];
  h.api.addCompare(item);await h.settle();
  ui.setSharedNote(item,'first-private-note');ui.setSharedNote(item,'second-private-note',{source:'comparison'});
  if(removeFirst)ui.removeCompare(0);
  ui.confirmRemoveCase(item);h.close('cancel');assert.equal(ui.savedCount,1);
  ui.confirmRemoveCase(item);assert.match(h.dialog.innerHTML,/comparison entry/);h.close('delete');
  assert.equal(ui.compareCount,0);assert.equal(ui.savedCount,0);
  for(const raw of h.storage.values())assert.doesNotMatch(raw,/private-note/);
  const reopened=persistenceHarness();
  for(const [key,value] of h.storage)reopened.storage.set(key,value);
  reopened.context.window.dispatchEvent(new Event('planview-storage-change'));
  reopened.api.addCompare(reopened.api.resultSnapshot(r));await reopened.settle();
  assert.equal(reopened.context.window.planviewUI.getSharedNote(r.point),'');
  for(const raw of reopened.storage.values())assert.doesNotMatch(raw,/private-note/);
 }
});

test('a partial delete failure restores previous saved and comparison entries',async()=>{
 const h=persistenceHarness(),c=h.context,ui=c.window.planviewUI;
 ui.saveResult(result());const item=ui.saved[0];
 h.api.addCompare(item);await h.settle();ui.setSharedNote(item,'preserve me');
 const before=Array.from(h.storage),write=c.localStorage.setItem;
 c.localStorage.setItem=(key,value)=>{if(key==='planview-comparison-workspace-v1')throw Error('write refused');write(key,value);};
 ui.confirmRemoveCase(item);h.close('delete');assert.deepEqual(Array.from(h.storage),before);
 assert.equal(ui.savedCount,1);assert.equal(ui.compareCount,1);assert.equal(ui.getSharedNote(item),'preserve me');
});

test('one browser switches accounts without exposing cases, comparison details, search text or bounds',async()=>{
 const {createAccountStorage}=await import('../firebase/browser/account-storage.mjs');
 let uid,storage;
 const events=new EventTarget();
 const gate=createAccountStorage({currentUid:()=>uid,storage:()=>storage,onChange:()=>events.dispatchEvent(new Event('planview-storage-change'))});
 const h=persistenceHarness({events,accountStorage:gate.store}),c=h.context,ui=c.window.planviewUI;
 storage=c.localStorage;
 const history=()=>plain(c.window.planviewAdvanced.history);
 c.loadSaved();assert.equal(ui.savedCount,0);assert.deepEqual(history(),[]);
 uid='first-user';await gate.activate('project',uid);
 ui.saveResult(result());const item=ui.saved[0];h.api.addCompare(item);await h.settle();
 ui.setSharedNote(item,'first private note');
 h.search.rememberSearch('first search',{name:'View',bounds:{getWest:()=>5,getSouth:()=>51,getNorth:()=>52,getEast:()=>6}},{phase:'complete',reason:'results'});
 assert.deepEqual(history()[0].bounds,[51,5,52,6]);
 assert.ok(gate.store.getItem('planview-comparison-workspace-v1').includes('first private note'));
 assert.ok([...h.storage.keys()].every(k=>/^planview-account-[0-9a-f]{64}:/.test(k)));
 gate.lock();assert.equal(ui.savedCount,0);assert.equal(ui.compareCount,0);assert.deepEqual(history(),[]);
 uid='second-user';await gate.activate('project',uid);
 assert.equal(ui.savedCount,0);assert.equal(ui.compareCount,0);assert.deepEqual(history(),[]);
 assert.equal(gate.store.getItem('planview-comparison-workspace-v1'),null);
 h.search.clearHistory();ui.saveResult(result());ui.setSharedNote(ui.saved[0],'second private note');
 uid='first-user';await gate.activate('project',uid);await h.settle();
 assert.equal(ui.savedCount,1);assert.equal(ui.compareCount,1);assert.equal(ui.getSharedNote(item),'first private note');
 assert.equal(history()[0].query,'first search');assert.deepEqual(history()[0].bounds,[51,5,52,6]);
});

test('failed notes remain available for export, with a warning until a successful retry',()=>{
 const h=persistenceHarness(),c=h.context,ui=c.window.planviewUI;
 ui.saveResult(result());ui.setSharedNote(ui.saved[0],'last saved text');
 const write=c.localStorage.setItem;
 c.localStorage.setItem=()=>{throw Error('quota');};
 h.api.renderWorkbench('cases');
 const edit=text=>h.node('pv-case-note').oninput({target:{value:text}});
 edit('new draft');
 assert.equal(ui.saved[0].notes,'last saved text');
 assert.match(h.node('pv-case-note-storage').textContent,/not fully saved/);
 h.api.renderWorkbench('cases');
 assert.match(h.node('pv-workbench-body').innerHTML,/new draft/);
 h.node('pv-case-export').onclick();assert.match(h.downloads.at(-1)[1],/new draft/);
 c.localStorage.setItem=write;edit('saved retry');
 assert.equal(JSON.parse(h.storage.get('planview-saved-v1'))[0].notes,'saved retry');
 assert.doesNotMatch(h.node('pv-case-note-storage').textContent,/not fully saved/);
});
test('brief preserves the source date, import time and reference of mapped distances',()=>{
 const h=harness(),r=result(),station=r.nearFeatures.station;
 station.item.sourceDate='2025-02-01';station.item.sourceUrl='https://service.pdok.nl/fixture';
 station.importedAt='2026-12-01T10:00:00Z';
 const text=h.api.siteBriefText(h.api.resultSnapshot(r));
 for(const value of [station.item.sourceDate,station.item.sourceUrl,station.importedAt])assert.ok(text.includes(value));
});
