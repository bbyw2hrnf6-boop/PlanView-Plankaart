const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),core=require('../search-core.js');
function form(){const nodes=new Map(),all=[];function add(selector,type,dataset={}){const node={value:type==='number'?'':'',checked:false,type,dataset};nodes.set(selector,node);all.push(node);return node;}
for(const key of ['parcelMinAreaM2','parcelMaxAreaM2','minEnvelopeAreaM2','minEnvelopePercent','maxBuildingCoveragePercent','minNaturaDistanceKm'])add(`[data-site-criterion="${key}"]`,'number',{siteCriterion:key});
for(const key of ['excludeNatura2000','excludeMappedCamping','requireExistingBuilding'])add(`[data-site-criterion="${key}"]`,'checkbox',{siteCriterion:key});
for(const key of ['maxNoiseDb','maxSlopeDeg','minGroundwaterDepthCm'])add(`[data-environment-criterion="${key}"]`,'number',{environmentCriterion:key});for(const key of core.soilClasses)add(`[data-environment-soil="${key}"]`,'checkbox',{environmentSoil:key});
for(const key of ['wonen','gemengd','bedrijf'])add(`[data-exclude-group="${key}"]`,'checkbox',{excludeGroup:key});for(const kind of core.kinds)for(const bound of ['minKm','maxKm'])add(kind+bound,'number',{manualDistance:kind,bound});
for(const id of ['pv-group','pv-plan-status','pv-home-radius'])add('#'+id,id==='pv-home-radius'?'number':'select');for(const id of ['pv-envelope','pv-unbuilt','pv-inside-camping','pv-nearby-homes'])add('#'+id,'checkbox');
add('[data-planning-project]','select');for(const key of ['targetStoreys','addedStoreys'])add(`[data-planning-count="${key}"]`,'number',{planningCount:key});for(const key of ['building_height','permit','nearby_precedents','granted_unbuilt'])add(`[data-planning-check="${key}"]`,'checkbox',{planningCheck:key});
return {nodes,querySelector:selector=>nodes.get(selector),querySelectorAll:selector=>all.filter(node=>{const m=/\[data-([\w-]+)\]/.exec(selector);if(!m)return false;const key=m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());return key in node.dataset&&(!selector.includes(':checked')||node.checked);})};}
function harness(lang='de'){const root=form(),ctx=vm.createContext({window:{PlanViewSearchCore:core},document:{documentElement:{lang},getElementById:()=>root},structuredClone});vm.runInContext(fs.readFileSync(require.resolve('../search-criteria-ui.js'),'utf8'),ctx);return {root,api:ctx.window.PlanViewCriteriaUI};}
test('shared desktop editor preserves alternatives, exclusions and unimplemented requirements across a numeric edit',()=>{const {root,api}=harness(),spec={groups:['wonen','gemengd'],statuses:['vastgesteld','onherroepelijk'],excludeGroups:['bedrijf'],excludeStatuses:['draft'],siteCriteria:{...core.emptySiteCriteria(),maxBuildingCoveragePercent:0},environmentCriteria:core.emptyEnvironmentCriteria(),distanceRules:core.emptyRules(),nearFeatures:['station'],unsupported:['ownership'],preferQuiet:true};api.writeSpec(spec,root);root.nodes.get('[data-site-criterion="parcelMinAreaM2"]').value='1250';const actual=api.readSpec(root);assert.deepEqual([...actual.groups],spec.groups);assert.deepEqual([...actual.excludeStatuses],spec.excludeStatuses);assert.deepEqual([...actual.unsupported],spec.unsupported);assert.equal(actual.siteCriteria.maxBuildingCoveragePercent,0);assert.equal(actual.siteCriteria.parcelMinAreaM2,1250);assert.equal(actual.preferQuiet,true);});
test('clearing the last explicit distance disables its filter while a qualitative feature without an explicit limit survives',()=>{const {root,api}=harness(),spec={groups:[],statuses:[],distanceRules:{...core.emptyRules(),station:{minKm:null,maxKm:3}},nearFeatures:['station','park'],siteCriteria:core.emptySiteCriteria(),environmentCriteria:core.emptyEnvironmentCriteria()};api.writeSpec(spec,root);root.nodes.get('stationmaxKm').value='';assert.deepEqual([...api.readSpec(root).nearFeatures],['park']);});

test('both parcel flags round-trip independently and legacy drafts have them disabled',()=>{
  const {root,api}=harness();
  api.writeSpec({siteCriteria:{excludeNatura2000:true}},root);const legacy=api.readSpec(root);
  assert.equal(legacy.siteCriteria.requireExistingBuilding,false);assert.equal(legacy.siteCriteria.excludeMappedCamping,false);
  root.nodes.get('[data-site-criterion="requireExistingBuilding"]').checked=true;
  root.nodes.get('[data-site-criterion="excludeMappedCamping"]').checked=true;
  const updated=api.readSpec(root);assert.equal(updated.siteCriteria.requireExistingBuilding,true);assert.equal(updated.siteCriteria.excludeMappedCamping,true);
  updated.siteCriteria.excludeMappedCamping=false;api.writeSpec(updated,root);
  assert.equal(api.readSpec(root).siteCriteria.excludeMappedCamping,false);assert.equal(api.readSpec(root).siteCriteria.requireExistingBuilding,true);
  for(const key of ['excludeMappedCamping','requireExistingBuilding'])assert.ok(api.pickerCatalog().some(entry=>entry.id===key));
});
test('editing inferred building-land criteria makes the explicit controls authoritative',()=>{const {root,api}=harness();api.writeSpec({potentialBuildingLand:true,requireEnvelope:true,requireUnbuilt:true,siteCriteria:{...core.emptySiteCriteria(),maxBuildingCoveragePercent:0},environmentCriteria:core.emptyEnvironmentCriteria(),distanceRules:core.emptyRules()},root);root.nodes.get('#pv-envelope').checked=false;root.nodes.get('#pv-unbuilt').checked=false;root.nodes.get('[data-site-criterion="maxBuildingCoveragePercent"]').value='';const actual=api.readSpec(root);assert.equal(actual.potentialBuildingLand,false);assert.equal(actual.requireEnvelope,false);assert.equal(actual.requireUnbuilt,false);assert.equal(actual.siteCriteria.maxBuildingCoveragePercent,null);assert.equal(actual.includeReviewLeads,true);});

test('focused criteria picker keeps every manual field and distance reachable',()=>{const {api}=harness(),catalog=api.pickerCatalog(),ids=new Set(catalog.map(entry=>entry.id));assert.equal(ids.size,catalog.length);for(const key of [...core.kinds.map(k=>'distance:'+k),...api.siteFields,...api.environmentFields,'soilClasses','excludeGroups','group','status','envelope','unbuilt','insideCamping','nearbyHomes'])assert.ok(ids.has(key),key);assert.equal(api.entryForRow('distance:station:maxKm'),'distance:station');assert.equal(api.entryForRow('group:all'),'group');assert.equal(api.entryForRow('environment:soilClasses'),'soilClasses');});

test('explicit alternatives edit replaces only that field while unrelated numeric edits preserve OR alternatives',()=>{const {root,api}=harness(),spec={groups:['wonen','gemengd'],statuses:['vastgesteld','onherroepelijk'],excludeGroups:['bedrijf'],excludeStatuses:['draft'],siteCriteria:core.emptySiteCriteria(),environmentCriteria:core.emptyEnvironmentCriteria(),distanceRules:core.emptyRules()};api.writeSpec(spec,root);root.nodes.get('[data-site-criterion="parcelMinAreaM2"]').value='800';let current=api.readSpec(root);assert.deepEqual([...current.groups],['wonen','gemengd']);assert.deepEqual([...current.statuses],['vastgesteld','onherroepelijk']);api.setAlternatives('groups',['wonen'],root);current=api.readSpec(root);assert.deepEqual([...current.groups],['wonen']);assert.deepEqual([...current.statuses],['vastgesteld','onherroepelijk']);assert.equal(current.siteCriteria.parcelMinAreaM2,800);assert.deepEqual([...current.excludeGroups],['bedrijf']);api.setAlternatives('statuses',['onherroepelijk'],root);current=api.readSpec(root);assert.deepEqual([...current.statuses],['onherroepelijk']);assert.deepEqual([...current.groups],['wonen']);api.setAlternatives('groups',[],root);assert.deepEqual([...api.readSpec(root).groups],[]);});
test('planning proposal and count semantics survive unrelated edits and explicit removal',()=>{const {root,api}=harness(),planningIntent={project:'additional_storey',checks:['building_height','permit'],targetStoreys:2,addedStoreys:null};api.writeSpec({planningIntent,siteCriteria:core.emptySiteCriteria(),environmentCriteria:core.emptyEnvironmentCriteria(),distanceRules:core.emptyRules(),queryText:'Build a second level onto a house'},root);root.nodes.get('[data-site-criterion="parcelMinAreaM2"]').value='900';assert.deepEqual(JSON.parse(JSON.stringify(api.readSpec(root).planningIntent)),planningIntent);root.nodes.get('[data-planning-count="targetStoreys"]').value='';root.nodes.get('[data-planning-count="addedStoreys"]').value='1';assert.equal(api.readSpec(root).planningIntent.addedStoreys,1);assert.equal(api.readSpec(root).planningIntent.targetStoreys,null);root.nodes.get('[data-planning-project]').value='none';root.nodes.get('[data-planning-count="addedStoreys"]').value='';root.nodes.get('[data-planning-check="building_height"]').checked=false;assert.equal(api.readSpec(root).planningIntent.project,'none');assert.ok(!api.readSpec(root).planningIntent.checks.includes('building_height'));assert.equal(api.entryForRow('planning:building_height'),'planningIntent');});

test('the new-build proposal locks dependent controls in the editable draft and explains how to release them',()=>{
  const journey=require('../desktop-journey-core.js');
  for(const lang of ['en','nl','de']){
    const {root,api}=harness(lang);
    const note={};root.nodes.set('[data-proposal-lock]',note);
    const planningIntent={project:'new_build',targetStoreys:3,addedStoreys:null,checks:[]};
    api.writeSpec({planningIntent},root);
    api.bindProposal(root);
    const draft=api.readSpec(root);
    assert.equal(draft.planningIntent.targetStoreys,3);
    assert.equal(draft.requireUnbuilt,true);assert.equal(draft.requireEnvelope,true);
    assert.equal(draft.siteCriteria.maxBuildingCoveragePercent,0);
    assert.equal(draft.siteCriteria.requireExistingBuilding,false);
    assert.match(note.innerHTML,/0\s*%/);
    const locked=['#pv-envelope','#pv-unbuilt','[data-site-criterion="maxBuildingCoveragePercent"]','[data-site-criterion="requireExistingBuilding"]','[data-planning-count="addedStoreys"]'];
    for(const selector of locked)assert.equal(root.nodes.get(selector).disabled,true,selector);
    const rows=journey.describe(draft);
    for(const id of ['flag:requireEnvelope','flag:requireUnbuilt','site:maxBuildingCoveragePercent']){
      assert.equal(rows.find(row=>row.id===id).proposalLocked,true);
      assert.deepEqual(JSON.parse(JSON.stringify(journey.remove(draft,id))),JSON.parse(JSON.stringify(draft)));
    }
    const project=root.nodes.get('[data-planning-project]');
    project.value='none';project.onchange();
    assert.equal(note.hidden,true);
    for(const selector of locked.slice(0,4))assert.equal(root.nodes.get(selector).disabled,false,selector);
    root.nodes.get('#pv-envelope').checked=false;
    root.nodes.get('[data-site-criterion="maxBuildingCoveragePercent"]').value='10';
    const edited=api.readSpec(root);
    assert.equal(edited.planningIntent.project,'none');assert.equal(edited.planningIntent.targetStoreys,null);
    assert.equal(edited.requireEnvelope,false);assert.equal(edited.siteCriteria.maxBuildingCoveragePercent,10);
  }
});

test('confirming one conflicting direction commits only the chosen distance and leaves the other review pending',()=>{
  const root=form(),ctx=vm.createContext({window:{PlanViewSearchCore:core},document:{documentElement:{lang:'en'},getElementById:()=>root},structuredClone,Event,matchMedia:()=>({matches:false})});
  const source=fs.readFileSync(require.resolve('../search-criteria-ui.js'),'utf8');
  vm.runInContext(source.replace(/\}\)\(\);\s*$/,'window.commit=(id,sources)=>{picker={querySelector:()=>({}),close:()=>{}};pickerEntry={id};pickerSources=sources;applyPicker();};})();'),ctx);
  const api=ctx.window.PlanViewCriteriaUI;
  root.dispatchEvent=()=>{};
  api.writeSpec({distanceConflicts:['industry','surface_water'],distanceRules:{industry:{minKm:.8,maxKm:null},surface_water:{minKm:null,maxKm:.3}}},root);
  function apply(kind,min,max){
    const sources=['minKm','maxKm'].map((bound,index)=>{
      const input=root.nodes.get(kind+bound);
      return [input,{...input,value:[min,max][index],checkValidity:()=>true}];
    });
    ctx.window.commit('distance:'+kind,sources);
    return api.readSpec(root);
  }
  const invalid=apply('industry','1','.8');
  assert.deepEqual([...invalid.distanceConflicts],['industry','surface_water']);
  const edited=apply('industry','','.8');
  assert.deepEqual([...edited.distanceConflicts],['surface_water']);
  assert.deepEqual(edited.distanceRules.industry,{minKm:null,maxKm:.8});
  assert.equal(edited.avoidIndustry,false);
  const confirmed=apply('surface_water','.3','');
  assert.equal(confirmed.distanceConflicts.length,0);
  const executed=core.resolveRules(confirmed.distanceRules,'',confirmed);
  assert.deepEqual(executed.industry,{minKm:null,maxKm:.8});
  assert.deepEqual(executed.surface_water,{minKm:.3,maxKm:null});
});

test('interpreted parcel proximity can be edited and re-run with independent bounds including zero',()=>{
  const {root,api}=harness();
  const query='Grundstück in der Nähe von Industrie und von Wasser';
  const base={groups:[],nearFeatures:[],siteCriteria:core.emptySiteCriteria(),distanceRules:core.emptyRules()};
  core.applyFeatureProximity(base,query);
  base.distanceRules=core.resolveRules(base.distanceRules,query,base);
  api.writeSpec(base,root);
  const edit=(kind,bound,value)=>{root.nodes.get(kind+bound).value=value;};
  const rerun=()=>{
    const draft=api.readSpec(root);
    const rules=core.resolveRules(draft.distanceRules,'',draft);
    api.writeSpec({...draft,distanceRules:rules},root);
    return draft;
  };
  edit('industry','maxKm','0');edit('surface_water','minKm','0.15');edit('surface_water','maxKm','0.75');
  let draft=rerun();
  assert.deepEqual([...draft.nearFeatures].sort(),['industry','surface_water']);
  assert.equal(draft.avoidIndustry,false);assert.equal(draft.distanceRules.industry.maxKm,0);
  assert.equal(draft.distanceRules.surface_water.minKm,.15);assert.equal(draft.distanceRules.surface_water.maxKm,.75);
  edit('industry','minKm','0');edit('industry','maxKm','');
  edit('surface_water','minKm','');edit('surface_water','maxKm','0');
  draft=rerun();assert.deepEqual([...draft.nearFeatures],['surface_water']);assert.equal(draft.avoidIndustry,true);
  assert.equal(draft.distanceRules.industry.minKm,0);assert.equal(draft.distanceRules.industry.maxKm,null);
  assert.equal(draft.distanceRules.surface_water.maxKm,0);
  edit('industry','minKm','');edit('surface_water','maxKm','');
  draft=rerun();assert.deepEqual([...draft.nearFeatures],[]);assert.equal(draft.avoidIndustry,false);
  assert.equal(draft.distanceRules.industry.minKm,null);assert.equal(draft.distanceRules.surface_water.maxKm,null);
});
test('parcel distance pickers use translated source geometry descriptions and reject inverted ranges',()=>{
  for(const [lang,water,industry] of [['de','Oberflächengewässer','Industriegebiet'],['nl','oppervlaktewater','bedrijventerrein'],['en','surface water','industrial area']]){
    const {root,api}=harness(lang),catalog=api.pickerCatalog();
    assert.ok(api.text('surface_water').includes(water));assert.ok(api.text('industry').includes(industry));
    for(const kind of ['industry','surface_water']){
      const entry=catalog.find(row=>row.id==='distance:'+kind);
      assert.equal(entry.note,'physicalDistanceNote');assert.match(api.text(entry.note),/0 km/);
    }
    const maximum=root.nodes.get('surface_watermaxKm');
    maximum.setCustomValidity=message=>{maximum.validationMessage=message;};
    const setRange=(minKm,maxKm)=>api.writeSpec({distanceRules:{surface_water:{minKm,maxKm}}},root);
    setRange(1,0);assert.equal(maximum.validationMessage,api.text('distanceOrder'));
    setRange(0,0);assert.equal(maximum.validationMessage,'');
    setRange(1,null);assert.equal(maximum.validationMessage,'');
  }
});
