const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const core=require('../search-core.js');
const fields=new Map(),element=id=>{if(!fields.has(id))fields.set(id,{value:'',innerHTML:'',textContent:'',querySelector:()=>null});return fields.get(id);};
const ctx=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[],documentElement:{lang:'de'}},window:{addEventListener:()=>{},PlanViewSearchCore:core,PlanViewParcelScreen:require('../parcel-screen.js')},L:{latLngBounds:corners=>({corners})},console,Map,Set,URLSearchParams,AbortSignal,AbortController});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../app.js'),'utf8')+'\nglobalThis.mapState=state;',ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../smart-search.js'),'utf8').replace(/\}\)\(\);\s*$/,'globalThis.search={resultSummary,completeInterpretation,criteriaErrors,historyCriteria,localInterpret,normalize,sampleExistingBuildings,locateBuildingCandidate,candidatePoints,scoreResult,evidenceText,loadContext,discoverPlanningLeads,selectedScope,checkNearbyHomes,advanced};})();'),ctx);
ctx.mapState.region=JSON.parse(fs.readFileSync(path.join(__dirname,'../netherlands.json'),'utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
const bounds={getWest:()=>5.1,getEast:()=>5.12,getSouth:()=>52.08,getNorth:()=>52.1,contains:p=>{const lat=p.lat??p[0],lng=p.lng??p[1];return lat>=52.08&&lat<=52.1&&lng>=5.1&&lng<=5.12;}};

test('browser fallback and normalization preserve a realistic whole-parcel German request',()=>{
  const query='Grundstücke zwischen 500 und 2000 m², mindestens 100 m² Baufenster, maximal 10 % bebaut, mindestens 500 m Abstand zu Natura 2000';
  const spec=ctx.search.completeInterpretation(ctx.search.localInterpret(query),query);
  assert.deepEqual(plain(spec.siteCriteria),{...core.emptySiteCriteria(),parcelMinAreaM2:500,parcelMaxAreaM2:2000,minEnvelopeAreaM2:100,maxBuildingCoveragePercent:10,minNaturaDistanceKm:.5});
  assert.deepEqual(plain(spec.unsupported),[]);assert.equal(spec.requireEnvelope,true);
  assert.deepEqual(plain(spec.nearFeatures),[]);
});

test('browser fallback supports new geographic types and retains unsupported legal thresholds',()=>{
  const query='Grundstück mindestens 1000 m²; Krankenhaus höchstens 1 km; Kleingarten maximal 500 m; Erholungsgebiet mindestens 2 km; Gebäudehöhe maximal 8 m';
  const spec=ctx.search.completeInterpretation(ctx.search.localInterpret(query),query);
  assert.deepEqual(plain(spec.nearFeatures).sort(),['hospital','allotments','recreation_area'].sort());
  assert.equal(spec.siteCriteria.parcelMinAreaM2,1000);
  assert.deepEqual(plain(spec.distanceRules.hospital),{minKm:null,maxKm:1});
  assert.deepEqual(plain(spec.distanceRules.allotments),{minKm:null,maxKm:.5});
  assert.deepEqual(plain(spec.distanceRules.recreation_area),{minKm:2,maxKm:null});
  assert.ok(spec.unsupported.some(s=>/8 m/.test(s)),'unconnected height requirement remains visible');
});

test('height review becomes an explicit executable planning criterion without a duplicate manual paragraph',()=>{
  const queries=['Find sites where the plan allows an additional building layer/storey','Gebäude, die sich aufstocken lassen','Gebouwen waar een extra verdieping mogelijk is'];
  for(const query of queries){
    for(const raw of [ctx.search.localInterpret(query),{model:'remote',unsupported:[]}]){
      const spec=ctx.search.completeInterpretation(raw,query);
      assert.equal(spec.unsupported.filter(core.requestsBuildingHeightReview).length,0,query);
      assert.ok(spec.planningIntent.checks.includes('building_height'),query);
      assert.equal(spec.siteCriteria.requireExistingBuilding,true);
    }
  }
  const existing='Whether the plan allows an additional storey must be checked.';
  const spec=ctx.search.completeInterpretation({model:'remote',unsupported:[existing]},queries[0]);
  assert.deepEqual(plain(spec.unsupported),[]);
  assert.ok(spec.planningIntent.checks.includes('building_height'));
  for(const text of ['Keep the ground floor shop','Distance to a hill','Floor area at least 500 m²','Indoor ceiling height for a shop']){
    assert.equal(core.requestsBuildingHeightReview(text),false,text);
  }
});

test('semantic AI criteria survive browser normalization without replacement by regex defaults',()=>{
  const spec=ctx.search.completeInterpretation({siteCriteria:{parcelMinAreaM2:1250,minEnvelopePercent:40,excludeNatura2000:true},excludeGroups:['agrarisch'],excludeStatuses:['vastgesteld'],unsupported:['Groundwater restriction requires separate evidence.']},'Find a parcel suitable for my project');
  assert.equal(spec.siteCriteria.parcelMinAreaM2,1250);assert.equal(spec.siteCriteria.minEnvelopePercent,40);assert.equal(spec.siteCriteria.excludeNatura2000,true);
  assert.deepEqual(plain(spec.excludeGroups),['agrarisch']);assert.deepEqual(plain(spec.excludeStatuses),['vastgesteld']);assert.equal(spec.unsupported.length,1);
});
test('the opposite execution-status request stays visible instead of becoming granted-but-unbuilt',()=>{const query='Find new-build permits where construction has already started',spec=ctx.search.completeInterpretation({planningIntent:{project:'new_build',checks:['permit'],targetStoreys:null,addedStoreys:null}},query);assert.ok(!spec.planningIntent.checks.includes('granted_unbuilt'));assert.ok(spec.unsupported.some(note=>/Baubeginn/.test(note)));});

test('explicit distance rules activate every matching criterion even when AI omitted its nearby flag',()=>{
  const spec=ctx.search.completeInterpretation({distanceRules:{hospital:{minKm:1,maxKm:null},town:{minKm:null,maxKm:2},camping:{minKm:3,maxKm:null},industry:{minKm:null,maxKm:1}}},'');
  assert.ok(spec.nearFeatures.includes('hospital'));assert.equal(spec.nearTown,true);assert.equal(spec.nearCamping,true);assert.equal(spec.avoidIndustry,false);assert.ok(spec.nearFeatures.includes('industry'));
  assert.equal(spec.distanceRules.hospital.minKm,1);assert.equal(spec.distanceRules.industry.maxKm,1);
});

test('missing source features for a minimum distance remain usable review leads without crashing',()=>{
  const spec=ctx.search.completeInterpretation({nearFeatures:['hospital'],distanceRules:{hospital:{minKm:1,maxKm:null}}},'');
  const context={camping:[],towns:[],industry:[],roads:[],features:{hospital:[]}};
  const candidates=ctx.search.candidatePoints({bounds},spec,context);
  assert.ok(candidates.length);assert.ok(candidates.every(candidate=>candidate.distanceMissing.includes('distance:hospital')));
  const lead={...candidates[0],status:'vastgesteld',review:true,missing:candidates[0].distanceMissing};
  assert.ok(Number.isFinite(ctx.search.scoreResult(lead,spec)));assert.doesNotThrow(()=>ctx.search.evidenceText(lead,spec));
});

test('a zero maximum distance includes a station anchor instead of sampling only nonzero rings',()=>{
  const spec=ctx.search.completeInterpretation({distanceRules:{station:{minKm:null,maxKm:0}}},'');
  const station={id:'test-station',point:{lat:52.09,lng:5.11},extent:[5.11,52.09,5.11,52.09],geometry:{type:'Point',coordinates:[5.11,52.09]}};
  const candidates=ctx.search.candidatePoints({bounds},spec,{camping:[],towns:[],industry:[],roads:[],features:{station:[station]}});
  assert.ok(candidates.some(candidate=>candidate.nearFeatures.station.km===0));
  assert.ok(candidates.every(candidate=>candidate.nearFeatures.station.km===0));
});

test('context cache handles boolean flags and feature names and separates active feature sets',async()=>{
  const item={id:'test',point:{lat:52.09,lng:5.11},extent:[5.11,52.09,5.11,52.09]};
  ctx.search.advanced.contextCache.clear();
  ctx.search.advanced.contextData={camping:[],towns:[],industry:[],features:{hospital:[item],station:[item]}};
  const hospital=ctx.search.completeInterpretation({nearFeatures:['hospital']},'');
  const station=ctx.search.completeInterpretation({nearFeatures:['station']},'');
  assert.equal((await ctx.search.loadContext({bounds},hospital,{})).features.hospital.length,1);
  assert.equal((await ctx.search.loadContext({bounds},station,{})).features.station.length,1);
  assert.equal(ctx.search.advanced.contextCache.size,2);
});

test('cross-criterion OR stays unverified and excluded plan status does not become a required status',()=>{
  const query='Within 1 km of a hospital or within 2 km of a park';
  const alternative=ctx.search.completeInterpretation(ctx.search.localInterpret(query),query);
  assert.ok(alternative.unsupported.length,'OR must never become a verified AND match');
  const excluded=ctx.search.completeInterpretation(ctx.search.localInterpret('Nicht rechtskräftig'),'Nicht rechtskräftig');
  assert.deepEqual(plain(excluded.statuses),[]);assert.deepEqual(plain(excluded.excludeStatuses),['onherroepelijk']);
});

test('whole-parcel campsite exclusions become executable parcel checks in the local and AI paths',()=>{
  const examples=[
    ['en','Exclude locations that already contain a campsite','overlaps this parcel'],
    ['de','Grundstücke ohne bestehenden Campingplatz','Grundstück'],
    ['nl','Zoek percelen zonder bestaande camping','dit perceel'],
    ['de','Grundstücke ausschließen, auf denen bereits ein Campingplatz ist','Grundstück'],
    ['en','Exclude parcels on an existing campsite','overlaps this parcel']
  ];
  try{
    for(const [language,query] of examples){
      ctx.document.documentElement.lang=language;
      const local=ctx.search.localInterpret(query);
      assert.equal(local.nearCamping,false,'preflight avoids a positive proximity lookup');
      const ai={model:'example-model',nearCamping:true,insideCamping:true,
        distanceRules:{camping:{maxKm:3}},unsupported:['campsite-parcel-overlap']};
      for(const raw of [local,ai]){
        const spec=ctx.search.completeInterpretation(ctx.search.normalize(raw),query);
        assert.equal(spec.insideCamping,false);assert.equal(spec.nearCamping,false);
        assert.deepEqual(plain(spec.distanceRules.camping),{minKm:null,maxKm:null});
        assert.equal(spec.siteCriteria.excludeMappedCamping,true);
        assert.deepEqual(plain(spec.unsupported),[]);
      }
    }
  }finally{ctx.document.documentElement.lang='de';}
});

test('excluded camping radii enforce a minimum at the search point in all three languages',()=>{
  for(const query of ['Find sites with no campsite within 500 m','Kein Campingplatz im Umkreis von 500 m','Geen camping binnen 500 meter','Not within 500 m of a campsite','Exclude plots within 500 m of a campsite','No campsite or holiday park within 500 m']){
    const local=ctx.search.localInterpret(query);
    for(const raw of [local,{model:'example-model',nearCamping:true,distanceRules:{camping:{maxKm:.5}}}]){
      const spec=ctx.search.completeInterpretation(raw,query);
      assert.ok(spec.nearCamping,query);assert.equal(spec.insideCamping,false);assert.equal(spec.siteCriteria.excludeMappedCamping,false);
      assert.deepEqual(plain(spec.distanceRules.camping),{minKm:.5,maxKm:null},query);
      assert.deepEqual(plain(spec.unsupported),[]);
    }
  }
  const range='No campsite within 500 m and within 2 km of a campsite; hospital within 1 km';
  const spec=ctx.search.completeInterpretation(ctx.search.localInterpret(range),range);
  assert.deepEqual(plain(spec.distanceRules.camping),{minKm:.5,maxKm:2});
  assert.deepEqual(plain(spec.distanceRules.hospital),{minKm:null,maxKm:1});
});

test('campsite parcel exclusion preserves independent distances, zoning and open questions',()=>{
  const query='Residential plots without a holiday park; at least 2 km from a campsite; within 750 m of a park';
  const spec=ctx.search.completeInterpretation({...ctx.search.localInterpret(query),unsupported:['Sale listing']},query);
  assert.ok(spec.groups.includes('wonen'));
  assert.deepEqual(plain(spec.distanceRules.camping),{minKm:2,maxKm:null});
  assert.deepEqual(plain(spec.distanceRules.park),{minKm:null,maxKm:.75});
  assert.deepEqual(plain(spec.unsupported),['Sale listing']);assert.equal(spec.siteCriteria.excludeMappedCamping,true);
  const absent='No holiday park on the parcel';
  const open=ctx.search.completeInterpretation({nearFeatures:['park'],distanceRules:{park:{maxKm:2}}},absent);
  assert.deepEqual(plain(open.nearFeatures),[]);assert.deepEqual(plain(open.distanceRules.park),{minKm:null,maxKm:null});
  for(const q of ['Within 500 m of a campsite','Find sites inside a campsite','No industry nearby and within 500 m of a campsite']){
    const positive=ctx.search.completeInterpretation(ctx.search.localInterpret(q),q);
    assert.deepEqual(plain(positive.unsupported),[],q);
    if(q.includes('inside'))assert.ok(positive.insideCamping);
    else assert.deepEqual(plain(positive.distanceRules.camping),{minKm:null,maxKm:.5});
  }
});

test('Maastricht request upgrades stale model notes to specific executable checks and keeps lawfulness separate',()=>{
  const query='Find residential sites in Maastricht where I could add another storey to an existing building. Exclude plots that already contain a campsite.';
  const height='Ob ein zusätzliches Stockwerk zulässig ist, muss anhand der Planregeln geprüft werden; eine Genehmigung oder zulässige Gebäudehöhe lässt sich hier nicht feststellen.';
  const remote={model:'example-model',groups:['wonen'],nearCamping:true,insideCamping:true,distanceRules:{camping:{maxKm:3}},unsupported:[
    'Prüfung, ob ein Grundstück ein bestehendes Gebäude enthält, ist nicht als Suchfilter verfügbar.',height,
    'Ob sich auf dem Grundstück ein kartierter Camping- oder Ferienpark befindet, bleibt offen.','campsite-parcel-overlap'
  ]};
  for(const input of [ctx.search.localInterpret(query),remote]){
    const spec=ctx.search.completeInterpretation(input,query);
    assert.deepEqual(plain(spec.groups),['wonen']);assert.equal(spec.siteCriteria.requireExistingBuilding,true);
    assert.equal(spec.siteCriteria.excludeMappedCamping,true);assert.deepEqual(plain(spec.distanceRules.camping),{minKm:null,maxKm:null});
    assert.equal(spec.unsupported.length,0);assert.ok(spec.planningIntent.checks.includes('building_height'));
    assert.equal(spec.planningIntent.project,'additional_storey');
  }
});

test('parcel buildings are distinct from vacancies, buildings nearby, and unconnected building details',()=>{
  for(const query of ['Plots with a building','Grundstücke mit bestehenden Gebäuden','Kavels met een bestaand gebouw']){
    assert.equal(core.parseSiteCriteria(query).siteCriteria.requireExistingBuilding,true,query);
  }
  for(const query of ['Exclude plots with buildings','Exclude plots containing existing buildings','Sites near an existing building','Grundstücke ohne bestehende Gebäude','Percelen zonder een bestaand pand']){
    assert.equal(core.parseSiteCriteria(query).siteCriteria.requireExistingBuilding,false,query);
  }
  assert.ok(core.siteCriteriaErrors({requireExistingBuilding:true,maxBuildingCoveragePercent:0}).length);
  assert.deepEqual(core.siteCriteriaErrors({requireExistingBuilding:true,maxBuildingCoveragePercent:10}),[]);
  const conflicting=ctx.search.completeInterpretation({insideCamping:true,siteCriteria:{excludeMappedCamping:true}},'');
  assert.ok(ctx.search.criteriaErrors(conflicting).length);conflicting.insideCamping=false;
  assert.deepEqual(plain(ctx.search.criteriaErrors(conflicting)),[]);
  const notes=['How many existing buildings does this parcel contain?','Whether the existing building on the parcel is for sale'];
  const spec=ctx.search.completeInterpretation({model:'example-model',unsupported:notes},'Plots with existing buildings');
  assert.deepEqual(plain(spec.unsupported),notes);
});

test('historical text searches upgrade missing parcel flags, retain independent checks and preserve subsequent manual edits',()=>{
  const query='Residential plots with an existing building but without a campsite on the parcel';
  const old={query,criteria:{groups:['wonen'],siteCriteria:{parcelMinAreaM2:750},unsupported:[
    'Whether this parcel contains an existing building cannot be checked.','campsite-parcel-overlap','Height in metres must be checked.'
  ]}};
  const upgraded=ctx.search.historyCriteria(old);
  assert.equal(upgraded.siteCriteria.requireExistingBuilding,true);assert.equal(upgraded.siteCriteria.excludeMappedCamping,true);
  assert.equal(upgraded.siteCriteria.parcelMinAreaM2,750);assert.deepEqual(plain(upgraded.unsupported),['Height in metres must be checked.']);
  assert.equal(old.criteria.siteCriteria.requireExistingBuilding,undefined);
  const edited={...upgraded,siteCriteria:{...upgraded.siteCriteria,requireExistingBuilding:false}};
  assert.equal(ctx.search.historyCriteria({query,criteria:edited}),edited);
  assert.equal(ctx.search.historyCriteria({...old,query:'Manual criteria'}),old.criteria);
});

test('BAG samples spread eligible building-footprint points across the area and keep the grid available during partial outages',async()=>{
  const group={bounds},request=new AbortController(),addresses=[];let failedCell=4;
  ctx.fetch=async url=>{
    const bbox=new URL(url).searchParams.get('bbox').split(',').map(Number),cell=addresses.length;
    addresses.push(bbox);if(cell===failedCell)return {ok:false};
    const [west,south,east,north]=bbox;
    const features=Array.from({length:10},(_,i)=>{
      const x=west+(east-west)*(i+1)/12,y=south+(north-south)*(i+1)/12,d=.00002;
      return {type:'Feature',properties:{identificatie:cell+'-'+i,status:i?'Pand in gebruik':'Pand gesloopt'},geometry:{type:'Polygon',coordinates:[[[x,y],[x+d,y],[x+d,y+d],[x,y+d],[x,y]]]}};
    });
    return {ok:true,json:async()=>({features,numberMatched:2000,links:[{rel:'next'}]})};
  };
  try{
    const sample=await ctx.search.sampleExistingBuildings(group,request.signal);
    assert.equal(addresses.length,16);assert.equal(sample.unavailable,true);assert.equal(sample.seeds.length,60);
    assert.equal(new Set(sample.seeds.map(p=>p.bagSeedId)).size,60);assert.ok(sample.seeds.every(p=>!p.bagSeedId.endsWith('-0')));
    const spec=ctx.search.completeInterpretation({siteCriteria:{requireExistingBuilding:true}},'');
    const candidates=ctx.search.candidatePoints(group,spec,{camping:[],towns:[],industry:[],features:{}},[],sample.seeds);
    assert.equal(candidates.length,80);assert.equal(candidates.filter(p=>p.point.bagSeedId).length,56);
    failedCell=-1;addresses.length=0;
    const complete=await ctx.search.sampleExistingBuildings(group,request.signal);
    assert.equal(complete.unavailable,false,'a successful limited BAG sample is not a source failure');
    assert.equal(complete.seeds.length,64);
    request.abort();await assert.rejects(ctx.search.sampleExistingBuildings(group,request.signal),{name:'AbortError'});
  }finally{delete ctx.fetch;}
});

test('a transient BAG sampling timeout recovers once at the same extent',async()=>{
  const calls=[];
  ctx.fetch=async url=>{
    calls.push(url);
    if(calls.length===1)throw Object.assign(new Error('timed out'),{name:'TimeoutError'});
    return {ok:true,json:async()=>({features:[]})};
  };
  try{
    const sample=await ctx.search.sampleExistingBuildings({bounds},new AbortController().signal);
    assert.equal(sample.unavailable,false);
    assert.equal(calls.filter(url=>url===calls[0]).length,2);
    assert.equal(calls.length,17);
  }finally{delete ctx.fetch;}
});

test('off-building parcel seeds move zoning and distance checks to the actual building and discard stale envelope geometry',()=>{
  const scope={bounds},spec=ctx.search.completeInterpretation({groups:['wonen'],siteCriteria:{requireExistingBuilding:true}},'');
  const context={camping:[],towns:[],industry:[],features:{}},seed={lat:52.085,lng:5.101},point={lat:52.096,lng:5.115};
  const candidate={point:seed,envelopeSource:{id:'old-envelope'},distanceMissing:[]};
  const evidence={buildings:{existing:{present:true,complete:true},representativeBuilding:{point}}};
  const shifted=ctx.search.locateBuildingCandidate(candidate,evidence,scope,spec,context);
  assert.deepEqual(shifted.point,point);assert.equal(shifted.envelopeSource,null);
  const station={id:'station',point:seed,geometry:{type:'Point',coordinates:[seed.lng,seed.lat]}};
  const nearStation=ctx.search.completeInterpretation({...spec,nearFeatures:['station'],distanceRules:{station:{maxKm:.1}}},'');
  assert.equal(ctx.search.locateBuildingCandidate(candidate,evidence,scope,nearStation,{...context,features:{station:[station]}}),null);
  assert.equal(ctx.search.locateBuildingCandidate(candidate,{buildings:{existing:{present:false,complete:true}}},scope,spec,context),null);
  const incomplete=ctx.search.locateBuildingCandidate(candidate,{buildings:{}},scope,spec,context);
  assert.equal(incomplete.buildingLocationUnknown,true);
  const journey=require('../desktop-journey-core.js');
  assert.equal(journey.evidence(spec,{...incomplete,group:'wonen'}).find(row=>row.key==='groups').status,'unknown');
  const outside={buildings:{existing:{present:true},representativeBuilding:{point:{lat:51.5,lng:4.5}}}};
  assert.equal(ctx.search.locateBuildingCandidate(candidate,outside,scope,spec,context),null);
});

test('summary counts verified parcel filters even while the building-rights question stays open',()=>{
  const checks=['requireExistingBuilding','excludeMappedCamping'].map(key=>({key,status:'pass'}));
  const hits=[{review:true,parcelAssessment:{checks}},{review:true,parcelAssessment:{checks:checks.slice(0,1)}}];
  const spec={siteCriteria:{requireExistingBuilding:true,excludeMappedCamping:true}};
  assert.match(ctx.search.resultSummary(hits,spec),/^1 mit Bestandsgebäude.*2 mit offenen Prüfungen$/);
  assert.equal(ctx.search.resultSummary([],spec),'');
});

test('120 EN, NL and DE distance requests keep the operator through model, fallback and re-run',()=>{
  const variants=[
    ['Find plots','from water','from industry',['at least','no less than','not less than','a minimum of','no closer than'],['at most','no more than','within','a maximum of','not further than']],
    ['Een perceel','van water','van industrie',['op minstens','minimaal','op niet minder dan','op ten minste','op tenminste'],['op maximaal','op niet meer dan','op hoogstens','binnen','op ten hoogste']],
    ['Grundstücke','vom Wasser','von der Industrie',['mindestens','nicht weniger als','nicht unter','wenigstens','nicht näher als'],['höchstens','maximal','nicht mehr als','nicht weiter als','bis zu']]
  ];
  const journey=require('../desktop-journey-core.js');
  for(const [lead,water,industry,minimums,maximums] of variants)for(const [bound,prefixes] of Object.entries({minKm:minimums,maxKm:maximums})){
    for(const prefix of prefixes)for(const [kind,target] of Object.entries({surface_water:water,industry}))for(const m of [300,800]){
      const query=[lead,prefix,m,'m',target].join(' ');
      const rule={minKm:null,maxKm:null,[bound]:m/1000};
      for(const input of [ctx.search.localInterpret(query),{model:'remote',distanceRules:{[kind]:rule}}]){
        const spec=ctx.search.completeInterpretation(input,query);
        assert.deepEqual(plain(spec.distanceRules[kind]),rule,query);
        assert.deepEqual(plain(ctx.search.criteriaErrors(spec)),[],query);
        const confirmed={...ctx.search.normalize(spec),distanceRules:core.resolveRules(spec.distanceRules,'',spec)};
        const row=journey.describe(confirmed).find(row=>row.key===kind);
        assert.equal(row.operator,bound==='minKm'?'≥':'≤',query);
        assert.equal(row.value,m/1000,query);
      }
    }
  }
});

test('a contradictory numeric direction blocks the scan until the distance is reviewed or removed',()=>{
  const spec=ctx.search.completeInterpretation({model:'remote',distanceRules:{surface_water:{minKm:.8,maxKm:null}}},'Find land within 800 m of water');
  assert.deepEqual(plain(spec.distanceConflicts),['surface_water']);
  assert.ok(ctx.search.criteriaErrors(ctx.search.normalize(spec)).length);
  const journey=require('../desktop-journey-core.js');
  assert.match(journey.describe(spec).find(row=>row.key==='surface_water').label,/confirmDistance/);
  const removed=journey.remove(spec,'distance:surface_water:minKm');
  assert.equal(ctx.search.criteriaErrors(removed).length,0);
  assert.deepEqual(plain(core.resolveRules(removed.distanceRules,'',removed).surface_water),{minKm:null,maxKm:null});
});

test('nearby housing exclusions remain open without filtering out empty surroundings',async()=>{
  const {advanced}=ctx.search;
  for(const [negative,positive] of [
    ['Find residential land with no houses nearby','Find residential land with houses nearby'],
    ['Wohngrundstücke ohne Wohnhäuser in der Nähe','Wohngrundstücke mit Wohnhäusern in der Nähe'],
    ['Woonkavels zonder woningen in de buurt','Woonkavels met woningen in de buurt']
  ]){
    for(const input of [ctx.search.localInterpret(negative),{model:'remote',groups:['wonen'],unsupported:['check exclusion']}]){
      const spec=ctx.search.completeInterpretation(input,negative);
      assert.equal(spec.nearbyHomes,false,negative);
      assert.ok(spec.unsupported.some(note=>note.includes('BAG')),negative);
      advanced.results=[{point:{lng:5.7,lat:50.8}},{point:{lng:5.6,lat:50.8}}];
      advanced.bagCache.set('50.80000:5.70000:250',{state:'checked',count:0,partial:false});
      advanced.bagCache.set('50.80000:5.60000:250',{state:'checked',count:1,partial:false});
      await ctx.search.checkNearbyHomes(advanced.ticket,spec,{});
      assert.equal(advanced.results.length,2);
    }
    assert.equal(ctx.search.completeInterpretation({},positive).nearbyHomes,true,positive);
  }
  advanced.results=[];advanced.bagCache.clear();
  assert.equal(ctx.search.completeInterpretation({},'Find a new house near a hospital').nearbyHomes,false);
});

test('excluded, approximate and unresolved places stop before falling back to another map area',()=>{
  element('advanced-scope-select').value='view';
  const region=ctx.mapState.region;
  for(const [queries,error] of [
    [['Land not in Maastricht','Woningen niet in Maastricht','Grundstücke nicht in Maastricht'],'excluded'],
    [['Land around Maastricht','Woningen in de buurt van Maastricht','Wohngrundstücke rund um Maastricht'],'radius'],
    [['Land in Borgharen'],'unresolved']
  ])for(const query of queries){
    assert.equal(core.queryLocation(query,region).error,error,query);
    const scope=ctx.search.selectedScope(query);
    assert.ok(scope.error,query);assert.equal(scope.bounds,undefined);assert.equal(scope.municipality,undefined);
  }
  for(const query of ['Grundstücke in Maastricht','Wonen in Maastricht','Land in Maastricht','Maastricht: Baugrundstücke']){
    assert.equal(ctx.search.selectedScope(query).municipality,region.municipalities.find(place=>place.name==='Maastricht').code);
  }
  for(const query of ['Grundstück in der Nähe von Industrie','Woningen in de buurt van een park','Land near a train station'])assert.equal(core.queryLocation(query,region),null);
});

test('a new dwelling with three storeys conflicts with two permitted storeys through the full interpretation',()=>{
  const journey=require('../desktop-journey-core.js'),rules=require('../new-build-rules.js');
  const source={id:'/akn/nl/act/gm0001/2026/test#article',documentId:'/akn/nl/act/gm0001/2026/test',article:'Bouwregels',title:'Woningen',documentTitle:'Omgevingsplan',applicability:'point',scope:'specific-area',legalRuleKinds:['regelsVoorIedereen'],text:'Nieuwe woningen mogen worden gebouwd. Er zijn maximaal 2 bouwlagen toegestaan.'};
  for(const query of ['Find land to build a new house with 3 storeys','Baugrundstücke für ein neues Wohnhaus mit drei Geschossen','Ik zoek bouwgrond voor een nieuwe woning met drie bouwlagen','Find unbuilt building plots where I can build a new house with a total of 3 storeys']){
    for(const raw of [ctx.search.localInterpret(query),{model:'remote',planningIntent:{project:'new_build',checks:[],targetStoreys:3,addedStoreys:null}}]){
      const draft=ctx.search.completeInterpretation(raw,query);
      const spec=ctx.search.normalize(draft),{planningIntent}=spec;
      assert.equal(planningIntent.project,'new_build',query);
      assert.equal(planningIntent.targetStoreys,3,query);
      assert.equal(planningIntent.addedStoreys,null,query);
      const newBuildAssessment=rules.assess({sources:[source]},{point:{lat:50.85,lng:5.69}},{query,planningIntent});
      const row=journey.evidence(spec,{newBuildAssessment}).find(row=>row.key==='new_build_rules');
      assert.equal(row.value,3,query);assert.equal(row.status,'fail',query);
      assert.equal(newBuildAssessment.dimensions.maxStoreys,2,query);
    }
  }
});

test('municipal housing discovery treats nearby uses separately from the project',async()=>{
  const {advanced,discoverPlanningLeads}=ctx.search;
  const scope={municipality:ctx.mapState.region.municipalities.find(place=>place.name==='Maastricht').code};
  const calls=[],oldFetch=ctx.fetch;
  ctx.fetch=async(url,request)=>{calls.push(JSON.parse(request.body));return {ok:true,json:async()=>({leads:[],coverage:{available:true}})};};
  try{
    for(const phrase of ['near a park','near a hospital','away from industrial areas','within 300 m of a hospital']){
      const queryText='Find plots with a permit for a new house '+phrase;
      const spec=ctx.search.completeInterpretation({planningIntent:{project:'new_build',checks:['permit']}},queryText);
      await discoverPlanningLeads(advanced.ticket,{...spec,queryText},scope,new AbortController().signal);
    }
    assert.equal(calls.length,4);for(const request of calls)assert.deepEqual(request,calls[0]);
    for(const queryText of ['Construct a new hospital near a park','Neue Gewerbehalle bauen','Nieuw kantoor bouwen']){
      await discoverPlanningLeads(advanced.ticket,{planningIntent:{project:'new_build',checks:['permit']},queryText},scope,new AbortController().signal);
      assert.equal(advanced.planningDiscovery.coverage.unsupportedUse,true);
    }
    assert.equal(calls.length,4);
  }finally{ctx.fetch=oldFetch;advanced.planningDiscovery=null;}
});

test('explicit guarantees and conditions survive de-duplication, while ordinary requests add no guarantee',()=>{
  const planningIntent={project:'additional_storey',checks:['permit','building_height']};
  for(const [guarantee,ordinary] of [
    ['Guaranteed permission to add a second floor','Permission to add a second floor'],
    ['Suche Häuser mit Garantie, dass ich ein drittes Geschoss aufsetzen darf','Suche Häuser, auf die ich ein drittes Geschoss aufsetzen darf'],
    ['Ik zoek huizen met garantie dat ik mag optoppen','Ik zoek huizen die ik mag optoppen']
  ]){
    for(const note of [guarantee,ordinary+' subject to unknown exceptions']){
      const spec=ctx.search.completeInterpretation({model:'remote',planningIntent,unsupported:[note]},note);
      assert.ok(spec.unsupported.includes(note));
    }
    assert.ok(ctx.search.completeInterpretation({planningIntent},guarantee).unsupported.length);
    assert.equal(ctx.search.completeInterpretation({planningIntent},ordinary).unsupported.length,0);
  }
});
