const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../search-core.js');

function interpret(query,overrides={}){
  const spec={groups:[],nearFeatures:[],avoidIndustry:false,...overrides};
  core.applyFeatureProximity(spec,query);
  spec.distanceRules=core.resolveRules(spec.distanceRules,query,spec);
  return spec;
}
const near=maxKm=>({minKm:null,maxKm});
const away=minKm=>({minKm,maxKm:null});
const off={minKm:null,maxKm:null};

test('one coordinated request activates two independent editable maxima in DE, EN and NL',()=>{
  for(const query of [
    'Grundstück in der Nähe von Industrie und von Wasser',
    'A plot near industry and water',
    'Een perceel in de buurt van industrie en water'
  ]){
    const spec=interpret(query,{groups:['water','bedrijventerrein'],avoidIndustry:true,distanceRules:{industry:away(1.2)}});
    assert.deepEqual(spec.groups,[],query);
    assert.deepEqual(spec.nearFeatures,['industry','surface_water'],query);
    assert.equal(spec.avoidIndustry,false,query);
    assert.deepEqual(spec.distanceRules.industry,near(.5),query);
    assert.deepEqual(spec.distanceRules.surface_water,near(.5),query);
    assert.equal(core.hasExplicitVacancy(query),false,query);
  }
});

test('distance direction, shared bounds and independent operators survive interpretation',()=>{
  for(const [query,industry,water] of [
    ['Binnen 750 meter van industrie en water',near(.75),near(.75)],
    ['Mindestens 2 km von der Industrie und höchstens 300 m vom Wasser',away(2),near(.3)],
    ['Within 200 metres of industrial land and at least 1 km from water',near(.2),away(1)],
    ['No more than 500 m from both industry and water',near(.5),near(.5)],
    ['Not within 750 m of industry and water',away(.75),away(.75)],
    ['Ein Grundstück nahe dem Wasser und fern von Industrie',away(1.2),near(.5)],
    ['A plot far from water and near industry',near(.5),away(.5)],
    ['No industry within 1200 m',away(1.2),off],
    ['Industrie vermeiden, Wasser in der Nähe',away(1.2),near(.5)]
  ]){
    const spec=interpret(query);
    assert.deepEqual(spec.distanceRules.industry,industry,query);
    assert.deepEqual(spec.distanceRules.surface_water,water,query);
  }
  assert.deepEqual(interpret('near industry',{distanceRules:{industry:{minKm:.2,maxKm:.8}}}).distanceRules.industry,{minKm:.2,maxKm:.8});
  assert.deepEqual(core.resolveRules({},'',{nearFeatures:['industry'],distanceKm:{industry:.75}}).industry,near(.75));
});

test('a water designation, explicit vacancy, water subtypes and POIs keep separate meanings',()=>{
  assert.deepEqual(interpret('Flächen mit Widmung Wasser').distanceRules.surface_water,off);
  assert.deepEqual(interpret('Flächen mit Wasserwidmung nahe Industrie').groups,['water']);
  assert.deepEqual(interpret('Flächen mit Wasserwidmung, aber keine Industrie in der Nähe').groups,['water']);
  assert.deepEqual(interpret('Keine Wasserwidmung, aber nahe einem Gewässer').excludeGroups,['water']);
  assert.deepEqual(interpret('water zoning near industry and water',{groups:['water']}).groups,['water']);
  assert.deepEqual(interpret('residential zoning near surface water',{groups:['wonen','water']}).groups,['wonen']);
  assert.deepEqual(interpret('Gewerbegebiet nahe Wasser',{groups:['bedrijventerrein','water']}).groups,['bedrijventerrein']);
  for(const query of ['unbebautes Grundstück am Wasser','onbebouwde percelen aan het water','undeveloped plots near water'])assert.equal(core.hasExplicitVacancy(query),true,query);
  for(const query of ['kein unbebautes Grundstück','not vacant plots','geen onbebouwde percelen'])assert.equal(core.hasExplicitVacancy(query),false,query);
  for(const query of ['near the Maas','neben einem Fluss','nabij een kanaal'])assert.equal(core.requestsSpecificWater(query),true,query);
  for(const query of ['I want to see plots near water','A plot near drinking water','low groundwater near industry','water zoning'])assert.equal(core.requestsSpecificWater(query),false,query);
  const stale={nearCamping:true,insideCamping:true,nearFeatures:['marina','swimming_pool'],distanceRules:{camping:near(.3),marina:near(.1)}};
  const corrected=interpret('a plot near water',stale);
  assert.deepEqual(corrected.nearFeatures,['surface_water']);
  assert.equal(corrected.nearCamping,false);
  assert.deepEqual(corrected.distanceRules.marina,off);
  assert.deepEqual(corrected.distanceRules.camping,off);
  assert.deepEqual(interpret('a plot near water and a marina',{nearFeatures:['marina']}).nearFeatures,['marina','surface_water']);
});
