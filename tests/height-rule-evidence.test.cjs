const {test}=require('node:test');
const assert=require('node:assert/strict');
const screen=require('../height-screen');
const point={lat:50.85,lng:5.69},bagId='0935100000040634',plan='NL.IMRO.fixture';
const source=(text,extra={})=>({id:'/akn/nl/act/gm0001/2026/test#article',text,article:'Bouwregels',documentId:'/akn/nl/act/gm0001/2026/test',documentTitle:'Omgevingsplan',url:'https://omgevingswet.overheid.nl/regels-op-de-kaart/',applicability:'point',scope:'specific-area',legalRuleKinds:['regelsVoorIedereen'],conditions:[],...extra});
const rules=(sources,coverage={complete:true,warnings:[]})=>screen.readRules({sources,coverage});
const evidence=(limit,extra={})=>({state:'checked',plans:{state:'mapped',maxStoreys:limit},rules:{state:'missing',maxStoreys:null,complete:false,rows:[]},model:{state:'modelled',estimatedStoreys:1},...extra});

test('dimensional evidence preserves exact official quotes, separate kinds and decimal values',()=>{
  const text='Het maximum aantal bouwlagen is twee.\nDe goothoogte bedraagt ten hoogste 4 m boven peil en de bouwhoogte maximaal 10.5 m boven maaiveld.';
  const result=rules([source(text)]);
  assert.equal(result.maxStoreys,2);
  assert.deepEqual(result.rows.map(r=>[r.kind,r.value,r.reference]),[['floors',2,'count'],['height',10.5,'ground'],['eaves',4,'peil']]);
  assert.ok(result.rows.every(row=>text.includes(row.quote)&&row.sourceId&&row.documentId));
  assert.equal(result.rows.find(row=>row.kind==='eaves').comparable,false,'legal peil is not assumed to be surveyed ground');
  assert.equal(rules([source('Er is maximaal één bouwlaag toegestaan.')]).maxStoreys,1);
});

test('minima, percentages, combined alternatives and unrelated distances never become unconditional height maxima',()=>{
  for(const text of ['De bouwhoogte bedraagt minimaal 5 m.','De afstand is maximaal 3 m.','Het maximale bebouwingspercentage is 70%.','De maximale goot- en bouwhoogte bedragen 4 en 10 m.'])assert.equal(rules([source(text)]).rows.length,0,text);
  const range=rules([source('De bouwhoogte bedraagt maximaal 6 of 10 m.')]);
  assert.ok(range.rows.every(row=>!row.comparable));
  const increase=rules([source('De bouwhoogte mag met maximaal 3 m worden verhoogd.')]);
  assert.ok(increase.rows.every(row=>row.limitType==='increase'&&!row.comparable));
});

test('exceptions, inherited conditions, references and unverified building types retain evidence without a comparable ceiling',()=>{
  for(const extra of [{conditions:['Alleen binnen het aangeduide bouwvlak.']},{internalReferences:['art_4']},{title:'Bijgebouwen'},{excerpt:true}]){
    const result=rules([source('Er zijn maximaal 2 bouwlagen toegestaan.',extra)]);
    assert.equal(result.maxStoreys,null);assert.equal(result.rows[0].conditional,true);assert.equal(result.rows[0].comparable,false);
  }
  const exception=rules([source('Er zijn maximaal 2 bouwlagen toegestaan. In afwijking hiervan kan een extra bouwlaag worden toegestaan.')]);
  assert.equal(exception.maxStoreys,null);assert.equal(exception.state,'conditional');
  const annex=rules([source('De bouwhoogte van bijbehorende bouwwerken bedraagt maximaal 4 m.')]);
  assert.equal(annex.rows[0].comparable,false);
  assert.equal(rules([source('Er zijn maximaal 2 bouwlagen toegestaan voor studentenhuisvesting.')]).maxStoreys,null);
});

test('unmatched context and authority instructions cannot establish a building count ceiling',()=>{
  for(const extra of [{applicability:'document-context'},{legalRuleKinds:['instructieregels']},{scope:'unverified-context'}]){
    const result=rules([source('Er zijn maximaal 2 bouwlagen toegestaan.',extra)]);
    assert.equal(result.rows.length,1);assert.equal(result.rows[0].comparable,false);assert.equal(result.maxStoreys,null);
  }
  const conflict=rules([source('Er zijn maximaal 2 bouwlagen toegestaan.'),source('Er zijn maximaal 3 bouwlagen toegestaan.',{id:'other'})]);
  assert.equal(conflict.state,'conflict');assert.equal(conflict.maxStoreys,null);
  assert.equal(rules([source('Er zijn maximaal 2 verdiepingen toegestaan.')]).maxStoreys,null,'verdiepingen may exclude the ground floor');
});

test('NAP height remains an absolute elevation and is never divided into a storey allowance',()=>{
  const result=rules([source('De bouwhoogte bedraagt maximaal 58 m NAP.')]);
  assert.equal(result.rows[0].reference,'NAP');assert.equal(result.rows[0].value,58);assert.equal(result.maxStoreys,null);
  assert.equal(screen.assessment(evidence(null,{plans:{state:'missing'},rules:result}),{targetStoreys:2}).status,'unknown');
});

test('extraction bounds source count, total text and rows without certifying truncated passages',()=>{
  const text='Er zijn maximaal 2 bouwlagen toegestaan. '+'Andere tekst. '.repeat(2000);
  const result=rules([source(text)]);
  assert.equal(result.maxStoreys,null);assert.ok(result.warnings.includes('source_text_bounded'));
  const many=rules(Array.from({length:80},(_,i)=>source(`Er zijn maximaal ${i%5+1} bouwlagen toegestaan.`,{id:'source'+i})));
  assert.ok(many.rows.length<=32);assert.ok(many.warnings.includes('rule_extraction_bounded'));
});

test('targeting a second total storey is different from adding one to two estimated storeys',()=>{
  const e=evidence(2,{model:{state:'modelled',estimatedStoreys:2}});
  const target=screen.assessment(e,{project:'additional_storey',targetStoreys:2,addedStoreys:null});
  assert.equal(target.status,'blocked');assert.equal(target.requiredStoreys,2);assert.equal(target.basis,'estimated');assert.ok(target.reasons.includes('estimated_target_already_reached'));
  const extra=screen.assessment(e,{project:'additional_storey',targetStoreys:null,addedStoreys:1});
  assert.equal(extra.status,'blocked');assert.equal(extra.requiredStoreys,3);assert.equal(extra.basis,'estimated');assert.ok(extra.uncertainties.includes('current_storeys_estimated'));
  assert.equal(screen.assessment(e,{targetStoreys:2,addedStoreys:1}).status,'unknown');
  assert.equal(screen.assessment(e,{targetStoreys:3}).status,'blocked');
  const alreadyThree=screen.assessment(evidence(2,{model:{state:'modelled',estimatedStoreys:3}}),{project:'additional_storey',targetStoreys:2});
  assert.equal(alreadyThree.status,'blocked');assert.equal(alreadyThree.basis,'estimated');assert.ok(alreadyThree.reasons.includes('estimated_existing_exceeds_limit'));
  const existingOne=screen.assessment(evidence(2),{project:'additional_storey',targetStoreys:2});
  assert.equal(existingOne.status,'supported');assert.equal(existingOne.basis,'estimated');
});

test('conflicts, conditions and low-quality or absent existing counts remain unknown',()=>{
  assert.equal(screen.assessment(evidence(2,{rules:rules([source('Er zijn maximaal 3 bouwlagen toegestaan.')])}),{targetStoreys:2}).status,'unknown');
  assert.equal(screen.assessment(evidence(2,{rules:rules([source('Er zijn maximaal 2 bouwlagen toegestaan, tenzij anders aangeduid.')])}),{targetStoreys:2}).status,'unknown');
  for(const model of [{state:'low-quality',estimatedStoreys:1},{state:'quality-unknown',estimatedStoreys:1},{state:'missing'}])assert.equal(screen.assessment(evidence(2,{model}),{addedStoreys:1}).status,'unknown');
});

test('point lookup sends only the bounded evidence request and uses the existing same-origin transport',async()=>{
  const oldFetch=global.fetch,oldRD=global.wgs84ToRd;
  try{
    global.wgs84ToRd=()=>[176000.123456,318000.987654];
    global.fetch=async(url,options)=>{
      assert.equal(url,'/api/rules/evidence');assert.equal(options.method,'POST');assert.equal(options.credentials,'same-origin');assert.ok(options.signal);
      assert.deepEqual(JSON.parse(options.body),{topic:'height',point:{x:176000.123,y:318000.988},planId:plan});
      return Response.json({sources:[source('Er zijn maximaal 2 bouwlagen toegestaan.')],coverage:{complete:false,warnings:['bounded']}});
    };
    const result=await screen.pointRules(point,plan,new AbortController().signal);
    assert.equal(result.maxStoreys,2);assert.equal(result.state,'partial');assert.ok(result.warnings.includes('bounded'));
  }finally{global.fetch=oldFetch;if(oldRD===undefined)delete global.wgs84ToRd;else global.wgs84ToRd=oldRD;}
});

test('cheap building checks continue beyond the legal lookup budget and respect cancellation',async()=>{
  const results=Array.from({length:12},(_,i)=>({sourceId:plan,parcelEvidence:{buildings:{representativeBuilding:{bagId,point:{lat:point.lat+i*.00001,lng:point.lng}}}}}));
  const allow=[],spec={planningIntent:{project:'additional_storey',checks:['building_height'],targetStoreys:2}};
  await screen.checkCandidates(results,spec,new AbortController().signal,{rulesLimit:3,inspectBuilding:async(_building,_plan,options)=>{allow.push(options.includeRules);return evidence(2,{rules:{state:options.includeRules?'evidence':'not-checked',rows:[],complete:false}});}});
  assert.equal(allow.filter(Boolean).length,3);assert.equal(allow.length,15);assert.ok(allow.slice(0,12).every(value=>value===false));assert.ok(results.every(r=>r.heightAssessment.status==='supported'));
  assert.deepEqual(screen.ruleCoverage(results),{total:12,checked:3,unavailable:0,notChecked:9});
  const skipped=await screen.inspect({bagId,point},plan,{includeRules:false,features:async()=>[],request:async()=>({status:404}),rules:async()=>assert.fail('Budget must prevent rule lookup')});
  assert.equal(skipped.rules.state,'not-checked');assert.ok(skipped.rules.warnings.includes('candidate-budget'));
});
