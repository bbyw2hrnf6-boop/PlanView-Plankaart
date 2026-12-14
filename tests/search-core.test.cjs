const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../search-core.js');

test('distance grammar keeps units, min/max/range and independent EN/NL/DE criteria',()=>{
  for(const [query,kind,minKm,maxKm] of [
    ['Within 500 m of a train station','station',null,.5],
    ['Mindestens 2 km vom Bahnhof','station',2,null],
    ['Hoogstens 750 meter van een zwembad','swimming_pool',null,.75],
    ['Zwischen 500 m und 2 km vom Campingplatz','camping',.5,2],
    ['Between 1 and 3 km of a cemetery','cemetery',1,3],
    ['Tussen 250 meter en 1,5 km van een sportterrein','sports',.25,1.5],
    ['Park within 1 km; marina at least 2 km away','marina',2,null],
    ['Bahnhof 300 m und Park 2 km','park',null,2],
    ['Within 1 km of a holiday park','camping',null,1]
  ])assert.deepEqual(core.parseDistanceRules(query)[kind],{minKm,maxKm},query);
  const separate=core.parseDistanceRules('Within 300 m of a train station and 2 km of a park');
  assert.deepEqual(separate.station,{minKm:null,maxKm:.3});assert.deepEqual(separate.park,{minKm:null,maxKm:2});
  assert.deepEqual(core.parseDistanceRules('Within 1 km of a holiday park').park,{minKm:null,maxKm:null});
});

test('AI distance survives when grammar cannot confidently associate a term; defaults only fill missing active criteria',()=>{
  const rules=core.resolveRules({station:{minKm:1,maxKm:4}},'I want rail access nearby',{nearFeatures:['station']});
  assert.deepEqual(rules.station,{minKm:1,maxKm:4});
  assert.deepEqual(rules.camping,{minKm:null,maxKm:null});
  assert.deepEqual(core.resolveRules({},'near a station',{nearFeatures:['station']}).station,{minKm:null,maxKm:3});
  assert.deepEqual(core.resolveRules({station:{minKm:.5,maxKm:3}},'not closer than 500 m and at most 3 km from a train station',{nearFeatures:['station']}).station,{minKm:.5,maxKm:3});
  assert.deepEqual(core.resolveRules({},'No industry within 1200 m',{avoidIndustry:true}).industry,{minKm:1.2,maxKm:null});
  const manual=core.resolveRules({},'',{nearFeatures:['station'],avoidIndustry:true,distanceKm:{station:.4,industry:2}});
  assert.deepEqual(manual.station,{minKm:null,maxKm:.4});assert.deepEqual(manual.industry,{minKm:2,maxKm:null});
});

test('polygon distance respects concavity, holes and multipolygon parts',()=>{
  const outer=[[5,52],[5.02,52],[5.02,52.02],[5,52.02],[5,52]],hole=[[5.005,52.005],[5.015,52.005],[5.015,52.015],[5.005,52.015],[5.005,52.005]];
  const geometry={type:'Polygon',coordinates:[outer,hole]};
  assert.equal(core.geometryDistance({lat:52.002,lng:5.002},geometry),0);
  assert.ok(core.geometryDistance({lat:52.01,lng:5.01},geometry)>.3,'point in hole is not inside site');
  const triangle={type:'Polygon',coordinates:[[[5,52],[5.02,52],[5,52.02],[5,52]]]};
  assert.ok(core.geometryDistance({lat:52.018,lng:5.018},triangle)>.5,'bbox corner is outside triangle');
  assert.equal(core.geometryDistance({lat:52.002,lng:5.002},{type:'MultiPolygon',coordinates:[[[[6,53],[6.01,53],[6,53.01],[6,53]]],geometry.coordinates]}),0);
});

test('extent-only distance cannot certify precise matching or falsely fail a minimum',()=>{
  const near=core.nearest({lat:52.01,lng:5.01},[{extent:[5,52,5.02,52.02],point:{lat:52.01,lng:5.01}}]);
  assert.equal(near.accuracy,'extent');
  assert.deepEqual(core.checkDistance(near,{minKm:1,maxKm:null}),{pass:true,uncertain:true});
  assert.deepEqual(core.checkDistance(near,{minKm:null,maxKm:.1}),{pass:true,uncertain:true});
  assert.deepEqual(core.checkDistance(null,{minKm:1,maxKm:null}),{pass:true,uncertain:true});
  assert.deepEqual(core.checkDistance({km:2,accuracy:'geometry'},{minKm:null,maxKm:1}),{pass:false,uncertain:false});
  assert.deepEqual(core.checkDistance({km:.5,accuracy:'point'},{minKm:1,maxKm:2}),{pass:false,uncertain:false});
});

test('result keys preserve distinct building envelopes and plan versions',()=>{
  const a={sourceId:'NL.IMRO.A',envelopeId:'a',feature:{properties:{identificatie:'one-designation'}}};
  const b={...a,envelopeId:'b'},c={...a,sourceId:'NL.IMRO.B'};
  assert.notEqual(core.resultKey(a),core.resultKey(b));assert.notEqual(core.resultKey(a),core.resultKey(c));
});

test('planning intent recognizes extensions in EN, NL and DE without claiming permission',()=>{
  for(const [query,targetStoreys,addedStoreys] of [
    ['I need living spots in Maastricht that I am allowed to build a second level onto',2,null],
    ['Can I add a second storey to this house?',2,null],
    ['Find houses for an additional storey',null,1],
    ['Ik zoek woningen in Maastricht waar ik een extra verdieping mag bouwen',null,1],
    ['Ik wil twee extra bouwlagen toevoegen',null,2],
    ['Een tweede bouwlaag bouwen in Maastricht',2,null],
    ['Ich suche Wohnhäuser in Maastricht, die ich aufstocken darf',null,null],
    ['Ich möchte ein zweites Geschoss bauen',2,null],
    ['Ein weiteres Geschoss aufsetzen',null,1]
  ]) {
    const intent=core.parsePlanningIntent(query);
    assert.equal(intent.project,'additional_storey',query);
    assert.ok(intent.checks.includes('building_height'),query);
    assert.equal(intent.targetStoreys,targetStoreys,query);
    assert.equal(intent.addedStoreys,addedStoreys,query);
    assert.equal(core.parseSiteCriteria(query).siteCriteria.requireExistingBuilding,true,query);
  }
});

test('planning grammar preserves negations, apartment floors and nearby-only precedents',()=>{
  for(const query of [
    'Find a second floor apartment in Maastricht',
    'Build a second floor apartment',
    'Appartement op de tweede verdieping',
    'Eine Wohnung im zweiten Geschoss',
    'I do not want to add an additional storey',
    'No additional storey',
    'Geen extra verdieping, wel een appartement op de tweede verdieping',
    'Keine Aufstockung, nur eine Wohnung in der zweiten Etage'
  ])assert.deepEqual(core.parsePlanningIntent(query),core.emptyPlanningIntent(),query);
  const nearby=core.parsePlanningIntent('Find nearby precedents for adding another floor');
  assert.equal(nearby.project,'none');
  assert.deepEqual(new Set(nearby.checks),new Set(['nearby_precedents','permit']));
  assert.equal(core.asksForExistingBuilding('Find nearby precedents for adding another floor'),false);
});

test('planning research distinguishes new building plots and granted-but-unbuilt publications',()=>{
  for(const query of ['Vacant developable plots in Maastricht','Onbebouwde bouwkavels in Maastricht','Unbebaute bebaubare Grundstücke in Maastricht'])assert.equal(core.parsePlanningIntent(query).project,'new_build',query);
  for(const query of ['Find granted permits for projects still unbuilt','Approved but not yet built','Verleende vergunningen voor projecten die nog niet gebouwd zijn','Vergunning verleend maar nog niet gebouwd','Genehmigte Vorhaben, die noch nicht gebaut sind','Bereits genehmigt aber noch nicht gebaut']) {
    const intent=core.parsePlanningIntent(query);
    assert.equal(intent.project,'none',query);
    assert.ok(intent.checks.includes('permit'),query);
    assert.ok(intent.checks.includes('granted_unbuilt'),query);
  }
  assert.equal(core.parsePlanningIntent('Not approved permits for projects still unbuilt').checks.includes('granted_unbuilt'),false);
  assert.equal(core.parsePlanningIntent('Approved permits that are not unbuilt').checks.includes('granted_unbuilt'),false);
});

test('planning resolution preserves valid model counts and fills neutral legacy intent',()=>{
  const resolved=core.resolvePlanningIntent({project:'additional_storey',checks:['building_height'],targetStoreys:5,addedStoreys:null},'I want to add another floor');
  assert.equal(resolved.targetStoreys,5);
  assert.equal(resolved.addedStoreys,null);
  assert.deepEqual(core.resolvePlanningIntent(undefined,'ordinary residential land'),core.emptyPlanningIntent());
  assert.equal(core.resolvePlanningIntent(undefined,'add one floor').addedStoreys,1);
  assert.deepEqual(core.cleanPlanningIntent({project:'new_build',checks:['bogus','permit','permit'],targetStoreys:3,addedStoreys:1}),{project:'new_build',checks:['permit'],targetStoreys:null,addedStoreys:null});
});

test('multilingual housing requests retain rooftop permits, total counts and vacant grant research',()=>{
  for(const [query,project,checks] of [
    ['Find homes in Maastricht with a rooftop extension permit on the same plot. A permit next door does not count.','additional_storey',['building_height','permit']],
    ['Toon huizen in Maastricht waar een extra verdieping is vergund. Een ingediende aanvraag is onvoldoende.','additional_storey',['building_height','permit']],
    ['Find Maastricht houses with similar granted rooftop extensions in the surrounding neighborhood.','additional_storey',['building_height','permit','nearby_precedents']],
    ['Find undeveloped plots in Eindhoven where new housing was granted but never built.','new_build',['granted_unbuilt','permit']],
    ['Onbebouwde percelen in Eindhoven met een verleende bouwvergunning voor woningbouw, geen aanvragen.','new_build',['granted_unbuilt','permit']],
    ['Suche in Eindhoven unbebaute Wohngrundstücke mit erteilter, noch nicht umgesetzter Baugenehmigung.','new_build',['granted_unbuilt','permit']],
    ['Find vacant plots in Eindhoven with a site-specific grant. A decision that only names the street is insufficient.','new_build',['granted_unbuilt','permit']],
    ['Zoek in Eindhoven onbebouwde woonpercelen met vergelijkbare verleende woningbouwvergunningen in de buurt.','new_build',['nearby_precedents','permit']],
    ['Find Eindhoven housing plots with a granted, unbuilt project. Exclude revoked permits and work already started.','new_build',['granted_unbuilt','permit']]
  ]) {
    const intent=core.parsePlanningIntent(query);
    assert.equal(intent.project,project,query);
    assert.deepEqual(new Set(intent.checks),new Set(checks),query);
  }
  const total=core.parsePlanningIntent('Find Maastricht houses where I may build up to a total of two storeys.');
  assert.equal(total.project,'additional_storey');assert.equal(total.targetStoreys,2);assert.equal(total.addedStoreys,null);
  assert.ok(total.checks.includes('building_height'));assert.ok(total.checks.includes('permit'));
});

test('exclusions of neighboring permits or vacant projects never turn into positive research criteria',()=>{
  for(const query of [
    'No rooftop extensions, only ground-floor apartments',
    'Find residential sites. Exclude vacant plots with permits.',
    'No granted but unbuilt projects'
  ])assert.deepEqual(core.parsePlanningIntent(query),core.emptyPlanningIntent(),query);
  const direct=core.parsePlanningIntent('Find homes for rooftop extension. Ignore nearby precedents.');
  assert.equal(direct.project,'additional_storey');assert.equal(direct.checks.includes('nearby_precedents'),false);
  const nearbyOnly=core.parsePlanningIntent('Find nearby precedents for rooftop extensions');
  assert.equal(nearbyOnly.project,'none');assert.equal(nearbyOnly.checks.includes('nearby_precedents'),true);
});

test('new-house grants with construction not started keep execution research in EN, NL and DE',()=>{
  for(const query of [
    'Find residential plots in Eindhoven where a new house has a granted building permit but construction has not started.',
    'Zoek woonpercelen in Eindhoven waar een nieuwe woning een verleende bouwvergunning heeft maar de bouw is nog niet gestart.',
    'Suche Wohngrundstücke in Eindhoven mit erteilter Baugenehmigung für ein neues Haus, aber der Bau hat noch nicht begonnen.',
    "Find housing plots with a granted new house where construction hasn't started.",
    'Find new-house projects with a granted permit. Exclude work already started.'
  ]) {
    const intent=core.parsePlanningIntent(query);
    assert.equal(intent.project,'new_build',query);
    assert.ok(intent.checks.includes('permit'),query);
    assert.ok(intent.checks.includes('granted_unbuilt'),query);
    assert.equal(core.parsePlanningExecutionState(query),'not_started',query);
  }
  for(const query of [
    'Find undeveloped land where a new house may be built',
    'Zoek grond waar een nieuwe woning mag worden gebouwd',
    'Suche Grundstücke auf denen ein neues Haus errichtet werden darf'
  ])assert.equal(core.parsePlanningIntent(query).project,'new_build',query);
});

test('started work and exclusions of not-started work cannot become granted-unbuilt matches',()=>{
  for(const query of [
    'A new house has a granted permit and construction has already started.',
    'Een nieuwe woning heeft een verleende vergunning en de bouw is al gestart.',
    'Ein neues Haus ist genehmigt und der Bau hat bereits begonnen.',
    'Find housing grants. Exclude projects where construction has not started.',
    'A granted new housing project is unbuilt. Construction has already started.'
  ]) {
    assert.equal(core.parsePlanningExecutionState(query),'started',query);
    assert.equal(core.parsePlanningIntent(query).checks.includes('granted_unbuilt'),false,query);
  }
  assert.equal(core.parsePlanningExecutionState('Ignore whether construction has not started'),null);
});
