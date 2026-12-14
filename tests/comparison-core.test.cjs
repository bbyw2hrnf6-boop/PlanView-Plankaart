const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../comparison-core.js');
const profile={siteCriteria:{parcelMinAreaM2:1000,excludeNatura2000:true},environmentCriteria:{maxNoiseDb:50},distanceRules:{station:{maxKm:2},industry:{minKm:1}},groups:['wonen','gemengd'],unsupported:['Build permission']};
const sample=(lat,area,noise=45)=>({lat,lng:5,group:'wonen',parcelEvidence:{parcel:{complete:true,areaM2:area,source:{dataset:'BRK'}},natura2000:{complete:true,intersects:false}},environmentEvidence:{noise:{state:'complete',metric:'Lden',valueDb:noise,source:{title:'Noise model'}}},distances:{station:{km:1.5,accuracy:'geometry'}},industry:{km:1.8,distanceM:1800,accuracy:'parcel-edge',method:'local-metric-polygon-distance',status:'pass',coverageComplete:true},capturedAt:'2026-10-17T17:00:00Z'});
const row=(result,id)=>result.rows.find(row=>row.id===id);

test('building and camping parcel checks agree across search profiles, fact comparison and historical saves',()=>{
  const item=(existing,overlap,complete)=>({lat:52,lng:5,parcelEvidence:{
    buildings:{existing:{present:existing,complete},source:{dataset:'BAG'}},
    camping:{intersects:overlap,complete,source:{dataset:'TOP10NL'}}
  }});
  const selected={siteCriteria:{requireExistingBuilding:true,excludeMappedCamping:true}};
  const data=[item(true,false,true),item(false,true,true),item(false,false,false),{lat:53,lng:6}];
  const comparison=core.evaluate(data,selected),facts=core.facts(data);
  for(const key of Object.keys(selected.siteCriteria)){
    const checks=row(comparison,'site:'+key).cells;
    assert.deepEqual(checks.map(cell=>cell.status),['pass','fail','unknown','unknown']);
    assert.deepEqual(checks.map(cell=>cell.actual),[true,false,null,null]);
    assert.equal(checks[0].source.dataset,key==='requireExistingBuilding'?'BAG':'TOP10NL');
    const cells=facts.find(fact=>fact.id==='fact:'+key).cells;
    assert.deepEqual(cells.map(cell=>cell.actual),[true,false,null,null]);
    assert.deepEqual(cells.map(cell=>cell.status),['measured','measured','unknown','unknown']);
  }
});

test('coordinate keys align snapshots and search results without modifying them',()=>{assert.equal(core.key({lat:52.1234564,lng:5.1}),core.key({point:{lat:52.12345641,lng:5.10000001}}));assert.equal(core.key({lat:0,lng:0}),'0.000000,0.000000');assert.equal(core.key({label:'Missing point'}),'');});
test('empty default criteria cannot replace an actual saved profile',()=>{const saved={siteCriteria:{parcelMinAreaM2:0}},defaults={siteCriteria:{parcelMinAreaM2:null,excludeNatura2000:false},environmentCriteria:{soilClasses:[]},distanceRules:{station:{minKm:null,maxKm:null}},groups:[]};assert.equal(core.hasCriteria(defaults),false);assert.deepEqual(core.chooseProfile([{searchCriteria:saved}],defaults).siteCriteria,saved.siteCriteria);assert.equal(core.chooseProfile([],defaults),null);});
test('a valid current profile is copied and used in preference to saved profiles',()=>{const current={distanceRules:{station:{maxKm:0}}},saved={distanceRules:{station:{maxKm:10}}};const chosen=core.chooseProfile([{searchCriteria:saved}],current);assert.equal(chosen.distanceRules.station.maxKm,0);chosen.distanceRules.station.maxKm=7;assert.equal(current.distanceRules.station.maxKm,0);});
test('all candidates are assessed against one shared profile rather than their own snapshot',()=>{const a=sample(52,1200),b=sample(53,1200);a.searchCriteria={siteCriteria:{parcelMinAreaM2:2000}};b.searchCriteria={siteCriteria:{parcelMinAreaM2:500}};const result=core.evaluate([a,b],{siteCriteria:{parcelMinAreaM2:1500}});assert.deepEqual(result.rows[0].cells.map(cell=>cell.status),['fail','fail']);assert.equal(result.rows[0].value,1500);});
test('snapshot industry distances are compared alongside every other requested distance',()=>{const result=core.evaluate([sample(52,1500)],profile);assert.equal(row(result,'distance:industry:minKm').cells[0].status,'pass');assert.equal(row(result,'distance:industry:minKm').cells[0].actual,1.8);assert.equal(row(result,'distance:station:maxKm').unit,'km');assert.equal(row(result,'distance:station:maxKm').scope,'point');});
test('shared profiles apply new thresholds to exact or bounded parcel measurements and keep legacy point-only data open',()=>{
 const item=(accuracy,km)=>({searchCriteria:{distanceRules:{industry:{maxKm:.5}}},distances:{industry:{km,distanceM:km*1000,accuracy,status:'pass'}}});
 const items=[item('parcel-edge',.3),item('upper-bound',.3),item('geometry',.3)];
 const assess=rule=>core.evaluate(items,{distanceRules:{industry:rule}}).rows[0];
 assert.deepEqual(assess({maxKm:.2}).cells.map(cell=>cell.status),['fail','unknown','unknown']);
 assert.deepEqual(assess({maxKm:.4}).cells.map(cell=>cell.status),['pass','pass','unknown']);
 assert.deepEqual(assess({minKm:.2}).cells.map(cell=>cell.status),['pass','unknown','unknown']);
 assert.deepEqual(assess({minKm:.4}).cells.map(cell=>cell.status),['fail','fail','unknown']);
 assert.deepEqual(assess({maxKm:.3001}).cells.map(cell=>cell.status),['unknown','unknown','unknown']);
 const fact=core.facts(items).find(f=>f.id==='fact:distance:industry');
 assert.equal(fact.scope,'parcel');assert.deepEqual(fact.cells.map(cell=>cell.status),['measured','unknown','unknown']);
 assert.deepEqual(fact.cells.map(cell=>cell.actual),[.3,.3,null]);assert.equal(fact.cells[1].upperBound,true);
});
test('a saved empty scan only proves absence inside the radius actually checked',()=>{
 const item={distances:{surface_water:{status:'fail',km:null,accuracy:'unavailable',coverageComplete:true,verifiedRadiusM:501,bounds:{maxKm:{limitKm:.5,status:'fail'}}}},searchCriteria:{distanceRules:{surface_water:{maxKm:.5}}}};
 const check=rule=>core.evaluate([item],{distanceRules:{surface_water:rule}}).rows[0].cells[0].status;
 assert.equal(check({maxKm:.5}),'fail');assert.equal(check({maxKm:.4}),'fail');
 assert.equal(check({minKm:.4}),'pass');assert.equal(check({minKm:.6}),'unknown');assert.equal(check({maxKm:.6}),'unknown');
});
test('Natura exclusion uses absence of overlap as a positive finding without reversing the evidence',()=>{const result=core.evaluate([sample(52,1500)],profile),finding=row(result,'site:excludeNatura2000').cells[0];assert.equal(finding.actual,true);assert.equal(finding.status,'pass');assert.equal(result.rows[0].cells[0].source.dataset,'BRK');});
test('partial model observations remain unknown with values, bounds and coverage visible',()=>{const item=sample(52,1500);item.environmentEvidence.slope={state:'partial',metric:'slope_degrees',maxSlopeDeg:4,coverage:{complete:false,scope:'parcel',ratio:.4},source:{title:'AHN'},reason:'partial-raster'};const finding=core.evaluate([item],{environmentCriteria:{maxSlopeDeg:5}}).rows[0].cells[0];assert.equal(finding.actual,4);assert.equal(finding.status,'unknown');assert.equal(finding.lowerBound,true);assert.equal(finding.coverage.ratio,.4);assert.equal(finding.reason,'partial-raster');});
test('an extent estimate never confirms a distance requirement',()=>{const item=sample(52,1500);item.distances.station.accuracy='extent';const finding=core.evaluate([item],profile).rows.find(row=>row.key==='station').cells[0];assert.equal(finding.actual,1.5);assert.equal(finding.status,'unknown');assert.equal(finding.accuracy,'extent');});
test('legal and unsupported requirements stay open and count against evidence coverage',()=>{const result=core.evaluate([sample(52,1500)],profile);assert.equal(row(result,'unsupported:0').cells[0].status,'unknown');assert.equal(result.summaries[0].unknown,1);assert.equal(result.summaries[0].coverage,6/7);assert.equal(result.summaries[0].weightedScore,6/7*100);});
test('must failures and missing must evidence are explicit before weighted scores',()=>{const a=sample(52,900),b=sample(53,1500),c=sample(54,1500);delete b.parcelEvidence.parcel;const priorities={'site:parcelMinAreaM2':'must'};const result=core.evaluate([a,b,c],profile,priorities);assert.equal(result.summaries[0].mustFail,1);assert.equal(result.summaries[1].mustUnknown,1);assert.deepEqual(result.order,[2,1,0]);});
test('unknown earns no score and cannot increase score compared to a known failed finding',()=>{const result=core.evaluate([{lat:52,lng:5,distances:{station:{km:3}}},{lat:53,lng:5}],{distanceRules:{station:{maxKm:2}}});assert.equal(result.summaries[0].weightedScore,0);assert.equal(result.summaries[1].weightedScore,0);assert.equal(result.summaries[1].coverage,0);});
test('ignoring a criterion excludes it from scoring while retaining the evidence row',()=>{const result=core.evaluate([sample(52,1500)],profile,{'unsupported:0':'ignore'});assert.equal(row(result,'unsupported:0').priority,'ignore');assert.equal(result.summaries[0].unknown,0);assert.equal(result.summaries[0].weightedScore,100);assert.equal(result.summaries[0].coverage,1);});
test('important criteria have double score weight and ties remain stable without a winner claim',()=>{const a=sample(52,900,45),b=sample(53,1500,60),spec={siteCriteria:{parcelMinAreaM2:1000},environmentCriteria:{maxNoiseDb:50}};const normal=core.evaluate([a,b],spec),weighted=core.evaluate([a,b],spec,{'environment:maxNoiseDb':'important'});assert.equal(normal.summaries[0].weightedScore,50);assert.equal(weighted.summaries[0].weightedScore,2/3*100);assert.equal(weighted.summaries[1].weightedScore,1/3*100);assert.deepEqual(normal.order,[0,1]);assert.equal('winner' in normal,false);});
test('empty profiles yield no misleading zero-match result',()=>{const result=core.evaluate([sample(52,1500),sample(53,1500)],null);assert.deepEqual(result.rows,[]);assert.equal(result.summaries[0].weightedScore,null);assert.deepEqual(result.order,[0,1]);});
test('point findings survive saved nested search evidence and mapped-envelope snapshots',()=>{const items=[{lat:52,lng:5,envelope:'mapped',pointFindings:{unbuilt:true,insideCamping:true,bag:{state:'checked',count:2}}},{point:{lat:53,lng:5,searchEvidence:{pointFindings:{envelope:true,unbuilt:true,insideCamping:true,bag:{state:'checked',count:3}}}}}];const result=core.evaluate(items,{requireEnvelope:true,requireUnbuilt:true,insideCamping:true,nearbyHomes:true});assert.ok(result.rows.every(row=>row.cells.every(cell=>cell.status==='pass')));});
test('facts show all saved distance kinds, real parcel area, zero building cover and partial models',()=>{const a=sample(52,1500);a.distances.hospital={km:4.3,source:'OSM',accuracy:'geometry'};a.parcelEvidence.buildings={complete:true,coveragePct:0};a.environmentEvidence.slope={state:'partial',metric:'slope_degrees',maxSlopeDeg:3,coverage:{scope:'parcel',complete:false,ratio:.5}};const facts=core.facts([a,{}]);assert.equal(facts.find(row=>row.key==='parcelAreaM2').cells[0].actual,1500);assert.equal(facts.find(row=>row.key==='buildingCoveragePercent').cells[0].actual,0);assert.equal(facts.find(row=>row.id==='fact:distance:hospital').cells[0].actual,4.3);assert.equal(facts.find(row=>row.id==='fact:distance:industry').cells[0].actual,1.8);assert.equal(facts.find(row=>row.key==='maxSlopeDeg').cells[0].status,'unknown');assert.equal(facts.find(row=>row.key==='maxSlopeDeg').cells[0].lowerBound,true);assert.equal(facts.find(row=>row.key==='parcelAreaM2').cells[1].status,'unknown');});
test('Natura distance facts identify lower bounds rather than presenting them as exact measurements',()=>{const item={parcelEvidence:{natura2000:{complete:true,minDistanceM:null,distanceLowerBoundM:1011}}};const finding=core.facts([item]).find(row=>row.key==='naturaDistanceKm').cells[0];assert.equal(finding.actual,1.011);assert.equal(finding.lowerBound,true);assert.equal(finding.status,'unknown');});
test('only differences preserves fine numeric, quality and known-versus-unknown distinctions',()=>{assert.equal(core.different({cells:[{actual:1.001,status:'pass'},{actual:1.002,status:'pass'}]}),true);assert.equal(core.different({cells:[{actual:3,status:'unknown',lowerBound:true},{actual:3,status:'pass'}]}),true);assert.equal(core.different({cells:[{actual:null,status:'unknown'},{actual:null,status:'unknown'}]}),false);assert.equal(core.different({cells:[{actual:['wonen','gemengd'],status:'pass'},{actual:['gemengd','wonen'],status:'pass'}]}),false);});
test('comparison does not mutate saved evidence, profiles or priorities',()=>{const items=[sample(52,1500)],priorities={'site:parcelMinAreaM2':'must'},before=JSON.stringify({items,profile,priorities});core.evaluate(items,profile,priorities);core.facts(items);assert.equal(JSON.stringify({items,profile,priorities}),before);});
test('legacy localized placeholder text is missing evidence rather than a measured fact',()=>{const placeholders=['Not queried','Niet opgevraagd','Nicht abgefragt','Not returned','Niet gevonden','Nicht zurückgegeben','Unknown','Onbekend','Unbekannt','Unavailable','Niet beschikbaar','Nicht verfügbar'];for(const placeholder of placeholders){const facts=core.facts([{parcel:placeholder,status:placeholder,designation:placeholder}]);for(const key of ['parcel','status','designation']){const finding=facts.find(row=>row.key===key).cells[0];assert.equal(finding.actual,null,placeholder);assert.equal(finding.status,'unknown',placeholder);}}});
test('whole-value placeholder detection does not discard genuine text containing a placeholder word',()=>{const facts=core.facts([{parcel:'Niet gevonden 12',status:'Unknown provisional plan edition',designation:'Unknown Garden Development'}]);assert.equal(facts.find(row=>row.key==='designation').cells[0].actual,'Unknown Garden Development');assert.equal(facts.find(row=>row.key==='status').cells[0].status,'measured');assert.equal(facts.find(row=>row.key==='parcel').cells[0].actual,'Niet gevonden 12');});
test('missing plan-status placeholders cannot become confirmed criterion failures',()=>{const result=core.evaluate([{status:'Unbekannt'}],{statuses:['vastgesteld']});assert.equal(result.rows[0].cells[0].actual,null);assert.equal(result.rows[0].cells[0].status,'unknown');});
test('planning text facts retain the actual captured plan link and identifier without inventing a source',()=>{const item={designation:'Wonen',status:'vastgesteld',date:'2024-01-01',plan:'Centrum plan',sourceId:'NL.IMRO.1234',sourceUrl:'https://example.org/plan/1234',capturedAt:'2026-10-17T17:00:00Z'},facts=core.facts([item,{designation:'Wonen'}]);for(const key of ['designation','status','date']){const finding=facts.find(row=>row.key===key).cells[0];assert.equal(finding.source.url,item.sourceUrl);assert.equal(finding.source.title,item.plan);assert.equal(finding.source.featureId,item.sourceId);assert.equal(finding.checkedAt,item.capturedAt);}assert.equal(facts.find(row=>row.key==='designation').cells[1].source,null);const assessed=core.evaluate([item],{statuses:['vastgesteld']});assert.equal(assessed.rows[0].cells[0].source.url,item.sourceUrl);});
test('real saved null evidence containers remain unknown for shared environmental and parcel criteria',()=>{const item={lat:50.85,lng:5.69,environmentEvidence:null,parcelEvidence:null,searchCriteria:null},shared={environmentCriteria:{maxNoiseDb:55,maxSlopeDeg:8},siteCriteria:{parcelMinAreaM2:2000}};let result;assert.doesNotThrow(()=>{result=core.evaluate([item],shared);});assert.equal(result.rows.length,3);assert.ok(result.rows.every(row=>row.cells[0].actual===null&&row.cells[0].status==='unknown'));assert.equal(result.summaries[0].unknown,3);assert.equal(result.summaries[0].coverage,0);assert.equal(result.summaries[0].weightedScore,0);assert.doesNotThrow(()=>core.facts([item]));assert.equal(item.environmentEvidence,null);assert.equal(item.parcelEvidence,null);});

test('explicit note synchronization keeps a divergent note from the other workspace',()=>{
  const prior={note:'Ask seller about groundwater',price:225000,noteSource:'comparison'};
  const updated=core.updateNote(prior,'Municipality meeting on Tuesday','saved','2026-10-18T10:00:00Z');
  assert.equal(updated.note,'Municipality meeting on Tuesday');assert.equal(updated.price,225000);
  assert.deepEqual(updated.noteHistory,[{text:'Ask seller about groundwater',source:'comparison',savedAt:'2026-10-18T10:00:00Z'}]);
  assert.deepEqual(prior,{note:'Ask seller about groundwater',price:225000,noteSource:'comparison'});
});
test('typing in one workspace does not archive every keystroke or erase preserved notes',()=>{
  let record=core.updateNote({note:'Different comparison note'},'Saved note','saved');
  record=core.updateNote(record,'Saved note with an edit','saved');assert.equal(record.noteHistory.length,1);
  record=core.updateNote(record,'','comparison');assert.equal(record.noteHistory.length,2);
  assert.equal(record.noteHistory[1].text,'Saved note with an edit');assert.equal(record.note,'');
});
test('note synchronization preserves unique history and clamps the editable value',()=>{
  const existing={note:'Old note',noteSource:'saved',noteHistory:[{text:'Old note',source:'saved',savedAt:'2026-10-17'}]};
  const result=core.updateNote(existing,'x'.repeat(5000),'comparison');assert.equal(result.note.length,4000);assert.equal(result.noteHistory.length,1);
});

test('active storey target re-evaluates both directions, must failures and rank from captured limits',()=>{
  const height=require('../height-screen.js');
  const spec=targetStoreys=>({planningIntent:{project:'additional_storey',checks:['building_height'],targetStoreys}});
  const capture=(lat,maxStoreys,target)=>{
    const heightEvidence={state:'checked',plans:{state:'mapped',maxStoreys},model:{state:'modelled',estimatedStoreys:1}};
    return {lat,lng:5,heightEvidence,searchCriteria:spec(target),heightAssessment:height.assessment(heightEvidence,spec(target).planningIntent)};
  };
  const sites=[capture(51,2,2),capture(52,3,4),{...capture(53,3,2),heightEvidence:null}];
  const before=JSON.stringify(sites),priorities={'planning:building_height':'must'};
  const high=core.evaluate(sites,spec(3),priorities);
  assert.deepEqual(row(high,'planning:building_height').cells.map(c=>c.status),['fail','pass','unknown']);
  assert.deepEqual(high.summaries.map(s=>[s.mustFail,s.mustUnknown]),[[1,0],[0,0],[0,1]]);
  assert.deepEqual(high.order,[1,2,0]);
  const low=core.evaluate(sites,spec(2),priorities);
  assert.deepEqual(row(low,'planning:building_height').cells.map(c=>c.status),['pass','pass','unknown']);
  assert.deepEqual(low.order,[0,1,2]);
  assert.equal(JSON.stringify(sites),before);
});
test('new build comparison re-reads complete clauses and leaves missing or shortened sources open',()=>{
  const spec={queryText:'Build a new house',planningIntent:{project:'new_build',checks:[]}};
  const source={id:'article',documentId:'plan',applicability:'point',scope:'specific-area',legalRuleKinds:['regelsVoorIedereen'],text:'Nieuwbouw van woningen is verboden.'};
  const item={lat:52,lng:5,newBuildAssessment:{status:'supported'}};
  const result=core.evaluate([item,{...item,planningRuleEvidence:{sources:[source]}},
    {...item,planningRuleEvidence:{sources:[source],truncated:true}},{...item,planningRuleEvidence:{sources:[{...source,excerpt:true}]}}],spec);
  assert.deepEqual(row(result,'planning:new_build_rules').cells.map(c=>c.status),['unknown','fail','unknown','unknown']);
});
test('a new build profile with a higher target flags the dimension conflict before an otherwise supportive clause',()=>{
  const spec=targetStoreys=>({queryText:'Build a new house',planningIntent:{project:'new_build',targetStoreys,checks:[]}});
  const source={id:'article',documentId:'plan',applicability:'point',scope:'specific-area',legalRuleKinds:['regelsVoorIedereen'],title:'Woningen',
    text:'Nieuwe woningen mogen worden gebouwd.\nEr zijn maximaal 2 bouwlagen toegestaan.'};
  const item={lat:52,lng:5,newBuildAssessment:{status:'supported'},planningRuleEvidence:{sources:[source]}};
  const assess=count=>row(core.evaluate([item],spec(count)),'planning:new_build_rules').cells[0];
  assert.equal(assess(2).status,'pass');
  assert.equal(assess(3).status,'fail');
  assert.deepEqual(assess(3).actual,['storey-limit-conflict']);
});
