const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readPlans,readModel,parseMeasures,currentToLimit,inspect,measurementUrl,enrich}=require('../height-screen');
const id='0935100000040634', key='NL.IMBAG.Pand.'+id;
const plan='NL.IMRO.0935.bpAmby-oh01';
const zone=(p=plan,changes={})=>({properties:{plangebied:p,identificatie:'a',historisch:'0',planstatus:'vastgesteld',...changes}});
const dim=(measure,p=plan,extra={})=>({properties:{identificatie:'dim-a',historisch:'0',planstatus:'vastgesteld',plangebied:p,bestemmingsvlak:'Enkelbestemming=a',maatvoering:measure,...extra}});
const f2='"maximum aantal bouwlagen"="2"',f3='"maximum aantal bouwlagen"="3"';
function model(attrs,id=key){return {feature:{id,CityObjects:{[id]:{type:'Building',attributes:attrs}}}};}
const attrs={b3_h_dak_50p:56.868,b3_h_maaiveld:51.642,b3_kwaliteitsindicator:true,b3_pw_datum:2024};
const place={bagId:id,point:{lat:50.86595643,lng:5.73297079}};
test('PDOK hstore reads the legal kind and its numeric field, without mistaking eaves, percentages, alternatives or literal references for building height',()=>{
 assert.deepEqual(parseMeasures('"maximum bebouwingspercentage terrein (%)"="80", "maximum bouwhoogte (m)"="15", "maximum goothoogte (m)"="3,5"'),[{kind:'height',value:15},{kind:'eaves',value:3.5}]);
 for(const value of [null,'"minimum bouwhoogte (m)"="5"','"maximum aantal bouwlagen"="2.4"','"maximum bouwhoogte (m)"="as existing"','"maximum bouwhoogte (m)"="8–12"','"maximum bebouwingspercentage (%)"="70"'])assert.deepEqual(parseMeasures(value),[]);
});
test('only a spatially matched designated and linked plan yields a recorded floor ceiling',()=>{
 let p=readPlans([zone()],[dim(f2)],plan);assert.equal(p.state,'mapped');assert.equal(p.maxStoreys,2);
 assert.equal(readPlans([], [dim(f2)],plan).state,'missing');
 assert.equal(readPlans([zone()], [dim(f2,'NL.IMRO.other')],plan).maxStoreys,null);
 assert.equal(readPlans([zone()], [dim(f2,plan,{bestemmingsvlak:'Enkelbestemming=other'})],plan).rows.length,0);
 assert.equal(readPlans([zone()], [dim(f2,plan,{historisch:'1'})],plan).state,'historical');
 assert.equal(readPlans([zone()], [dim(f2,plan,{historisch:null})],plan).state,'missing');
 for (const extra of [{planstatus:'ontwerp'},{planstatus:''},{dossierstatus:'geheel vernietigd'}])assert.equal(readPlans([zone()], [dim(f2,plan,extra)],plan).maxStoreys,null);
});
test('several overlapping plans or conflicting notes do not produce an unconditional comparison',()=>{
 const other='NL.IMRO.other';let p=readPlans([zone(),zone(other)],[dim(f2),dim(f2,other)],plan);
 assert.equal(p.state,'multiple');assert.equal(p.rows.length,2);assert.equal(currentToLimit(p,1),null);
 p=readPlans([zone()],[dim(f2),dim(f3)],plan);
 assert.equal(p.state,'conflict');assert.equal(currentToLimit(p,1),null);
});
test('storey comparison requires an explicit verified positive whole count and exactly one unambiguous limit',()=>{
 const p=readPlans([zone()],[dim(f2)],plan);
 for(const n of [null,undefined,0,-1,1.2,'1',NaN])assert.equal(currentToLimit(p,n),null);
 assert.equal(currentToLimit(p,1),1);assert.equal(currentToLimit(p,2),0);assert.equal(currentToLimit(p,3),-1);
 assert.equal(currentToLimit(readPlans([zone()],[dim('"maximum bouwhoogte (m)"="10"')],plan),2),null);
});
test('3DBAG requires the same BAG identifier and positive numeric roof-minus-ground inputs, with explicit quality and year',()=>{
 const m=readModel(model(attrs),id);
 assert.equal(m.state,'modelled');assert.ok(Math.abs(m.height-5.226)<1e-8);assert.equal(m.year,2024);
 assert.equal(readModel(model({...attrs,b3_kwaliteitsindicator:false}),id).state,'low-quality');
 assert.equal(readModel(model({...attrs,b3_kwaliteitsindicator:null}),id).state,'quality-unknown');
 for(const a of [{...attrs,b3_h_maaiveld:null},{...attrs,b3_h_dak_50p:''},{...attrs,b3_h_maaiveld:80}])assert.equal(readModel(model(a),id).state,'missing');
 assert.equal(readModel(model(attrs), '0935100000017579').state,'missing');
});
test('failed dimensions do not suppress the matched roof model; a missing 3D model is different from a source error',async()=>{
 const features=async(_p,layer)=>layer==='enkelbestemming'?[zone()]:[dim(f2)];
 const ok=await inspect(place,plan,{features,request:async()=>({ok:true,json:async()=>model(attrs)})});
 assert.equal(ok.plans.maxStoreys,2);assert.equal(ok.model.state,'modelled');
 const failed=await inspect(place,plan,{features:async()=>{throw Error('503')},request:async()=>({ok:true,json:async()=>model(attrs)})});
 assert.equal(failed.plans.state,'unavailable');assert.equal(failed.model.state,'modelled');
 const missing=await inspect(place,plan,{features,request:async()=>({ok:false,status:404})});
 assert.equal(missing.model.state,'missing');assert.equal(missing.plans.maxStoreys,2);
 const error=await inspect(place,plan,{features,request:async()=>({ok:false,status:503})});
 assert.equal(error.model.state,'unavailable');assert.equal(error.plans.state,'mapped');
});
test('invalid building identity triggers no lookups; cancelled or replaced checks do not return stale results',async()=>{
 const error=()=>{throw Error('unexpected network')};
 assert.deepEqual(await inspect({bagId:'foo',point:place.point},plan,{features:error,request:error}),{state:'no-building'});
 const controller=new AbortController();
 const features=async()=>{controller.abort();return []};const request=async()=>({status:404});
 await assert.rejects(inspect(place,plan,{signal:controller.signal,features,request}),{name:'AbortError'});
 assert.equal(new URL(measurementUrl(place.point,'maatvoering')).searchParams.get('query_layers'),'maatvoering');
});

test('automatic public screening caps eligible candidates at three and ignores ordinary searches',async()=>{
 global.PlanViewSearchCore=require('../search-core');
 const results=[{},...Array.from({length:5},(_,i)=>({sourceId:plan,parcelEvidence:{buildings:{representativeBuilding:{...place,index:i}}}}))];
 const visits=[];const load=async building=>{visits.push(building.index);return {state:'checked'};};
 await enrich(results,{unsupported:['soil data']},undefined,load);
 assert.deepEqual(visits,[]);
 await enrich(results,{unsupported:['Check the building height']},undefined,load);
 assert.deepEqual(visits,[0,1,2]);assert.deepEqual(results.map(r=>!!r.heightEvidence),[false,true,true,true,false,false]);
});

test('3DBAG reports an optional estimated count of one to five storeys, independent of the plan definition',()=>{
 for(const n of [1,3,5])assert.equal(readModel(model({...attrs,b3_bouwlagen:n}),id).estimatedStoreys,n);
 for(const n of [null,0,-1,1.5,'3',6])assert.equal(readModel(model({...attrs,b3_bouwlagen:n}),id).estimatedStoreys,null);
});
test('bulk checks reuse good sources, bound concurrency and expose incomplete and indicative counts',async()=>{
 const {coverage,checkCandidates}=require('../height-screen');global.PlanViewSearchCore=require('../search-core');
 const spec={unsupported:['Check the building height']}, results=Array.from({length:7},()=>({sourceId:plan,parcelEvidence:{buildings:{representativeBuilding:place}}}));
 const ok={state:'checked',bagId:id,point:place.point,plans:{state:'mapped',maxStoreys:2},model:{state:'modelled',estimatedStoreys:1}};
 results[0].heightEvidence=ok;results[1].heightEvidence={...ok,plans:{state:'unavailable'}};
 let active=0,maximum=0,progress=0,visits=0;
 await checkCandidates(results,spec,new AbortController().signal,{onProgress:()=>progress++,inspectBuilding:async()=>{visits++;maximum=Math.max(++active,maximum);await new Promise(r=>setImmediate(r));active--;return ok;}});
 assert.equal(maximum,2);assert.equal(visits,6);assert.equal(progress,6);assert.deepEqual(coverage(results),{total:7,checked:7,failed:0,comparable:7,indicativeRoom:7});
 const bad={...ok,plans:{state:'unavailable'}};
 const actual=await inspect(place,plan,{previous:bad,features:async(_p,layer)=>layer==='enkelbestemming'?[zone()]:[dim(f2)],request:async()=>{assert.fail('good roof source was re-requested');}});
 assert.equal(actual.model,ok.model);assert.equal(actual.plans.maxStoreys,2);
 results[1].heightEvidence={...ok,model:{state:'low-quality',estimatedStoreys:1}};results[2].heightEvidence=bad;
 assert.deepEqual(coverage(results),{total:7,checked:7,failed:1,comparable:5,indicativeRoom:5});
});
test('a zero below the mapped limit retains the number of comparable buildings',()=>{
 const {coverage}=require('../height-screen');
 const row=(p,n)=>({parcelEvidence:{buildings:{representativeBuilding:place}},heightEvidence:{state:'checked',plans:p,model:{state:'modelled',estimatedStoreys:n}}});
 const plan={state:'mapped',maxStoreys:2};
 assert.deepEqual(coverage([row(plan,2),row(plan,3),row(plan,null),row({state:'multiple'},1)]),
   {total:4,checked:4,failed:0,comparable:2,indicativeRoom:0});
});

test('cancelling a bulk run stops the queue and discards its late successes',async()=>{
 const {checkCandidates}=require('../height-screen');global.PlanViewSearchCore=require('../search-core');
 const spec={unsupported:['Check the building height']};const results=Array.from({length:6},()=>({parcelEvidence:{buildings:{representativeBuilding:place}}}));
 const abort=new AbortController();let called=0;
 await assert.rejects(checkCandidates(results,spec,abort.signal,{inspectBuilding:async()=>{called++;await new Promise(r=>setImmediate(r));abort.abort();return {state:'checked'};}}),{name:'AbortError'});
 assert.ok(called<=2);assert.ok(results.every(result=>!result.heightEvidence));
});

test('list retry refreshes a failed rules source and the detail view reuses the updated limit',async t=>{
  const {checkCandidates,assessment}=require('../height-screen');
  const spec={planningIntent:{project:'additional_storey',checks:['building_height'],targetStoreys:2}};
  const row={sourceId:plan,parcelEvidence:{buildings:{representativeBuilding:place}},
    heightEvidence:{state:'checked',bagId:id,planId:plan,point:place.point,
      plans:{state:'mapped',maxStoreys:2,rows:[]},model:{state:'modelled',estimatedStoreys:1},
      rules:{state:'not-checked',rows:[],complete:false}}};
  const previous=global.wgs84ToRd;
  global.wgs84ToRd=()=>[176000,318000];
  t.after(()=>{if(previous===undefined)delete global.wgs84ToRd;else global.wgs84ToRd=previous;});
  let calls=0;
  t.mock.method(global,'fetch',async url=>{
    assert.equal(url,'/api/rules/evidence');
    if(++calls===1)return new Response('Unavailable',{status:503});
    return Response.json({sources:[{id:'A',text:'Maximaal 1 bouwlaag toegestaan.',applicability:'point',
      scope:'specific-area',legalRuleKinds:['regelsVoorIedereen']}],coverage:{complete:false}});
  });
  const signal=new AbortController().signal;
  await checkCandidates([row],spec,signal);
  assert.equal(calls,1);assert.equal(row.heightEvidence.rules.state,'unavailable');
  await checkCandidates([row],spec,signal);
  assert.equal(calls,2);assert.equal(row.heightEvidence.rules.maxStoreys,1);
  assert.equal(row.heightAssessment.status,'unknown');
  const detail=await inspect(place,plan,{signal,previous:row.heightEvidence,includeRules:true});
  assert.equal(calls,2);assert.equal(assessment(detail,spec.planningIntent).status,row.heightAssessment.status);
});
