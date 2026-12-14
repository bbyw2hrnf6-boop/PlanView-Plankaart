import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFilters } from '../cloud/lib/ai.mjs';

const schema=JSON.parse(readFileSync(new URL('../search_filters.schema.json',import.meta.url)));
function fixture(part) {
  if(Array.isArray(part.type))return null;
  if(part.type==='object')return Object.fromEntries(Object.entries(part.properties).map(([key,value])=>[key,fixture(value)]));
  if(part.type==='array')return [];
  if(part.type==='boolean')return false;
  return part.enum?.[0]??'';
}
const extension=()=>({...fixture(schema),planningIntent:{project:'additional_storey',checks:[],targetStoreys:2,addedStoreys:null}});

test('planning schema is strict and migration of a legacy interpretation is neutral',()=>{
  assert.ok(schema.required.includes('planningIntent'));
  assert.deepEqual(schema.properties.planningIntent.required,['project','checks','targetStoreys','addedStoreys']);
  const legacy=fixture(schema);delete legacy.planningIntent;
  assert.deepEqual(validateFilters(legacy,schema).planningIntent,{project:'none',checks:[],targetStoreys:null,addedStoreys:null});
  assert.equal(legacy.planningIntent,undefined,'validation does not mutate an older stored input');
});

test('a validated storey project requires an existing building and retains the requested total',()=>{
  const result=validateFilters(extension(),schema);
  assert.equal(result.siteCriteria.requireExistingBuilding,true);
  assert.equal(result.planningIntent.targetStoreys,2);
  assert.equal(result.planningIntent.addedStoreys,null);
  assert.deepEqual(result.planningIntent.checks,['building_height']);
  assert.equal(result.potentialBuildingLand,false);
  assert.equal(result.requireUnbuilt,false);
});

test('surface-water and industrial proximity validate together and older stored results migrate neutrally',()=>{
  const current=fixture(schema);current.nearFeatures=['industry','surface_water'];
  current.distanceRules.industry={minKm:null,maxKm:.4};
  current.distanceRules.surface_water={minKm:null,maxKm:.3};
  assert.deepEqual(validateFilters(current,schema).distanceRules,current.distanceRules);
  delete current.distanceRules.surface_water;
  assert.deepEqual(validateFilters(current,schema).distanceRules.surface_water,{minKm:null,maxKm:null});
  assert.equal(current.distanceRules.surface_water,undefined);
  current.distanceRules.surface_water={minKm:2,maxKm:1};
  assert.throws(()=>validateFilters(current,schema));
});

test('storey counts cannot accept fractions, dual meanings, unknown fields or contradictory geometry',()=>{
  for(const change of [
    value=>value.planningIntent.targetStoreys=2.5,
    value=>value.planningIntent.addedStoreys=1,
    value=>value.planningIntent.targetStoreys=0,
    value=>value.planningIntent.targetStoreys=101,
    value=>value.planningIntent.project='none',
    value=>value.planningIntent.allowed=true,
    value=>value.requireUnbuilt=true,
    value=>value.potentialBuildingLand=true,
    value=>value.siteCriteria.maxBuildingCoveragePercent=0
  ]) {
    const value=extension();change(value);
    assert.throws(()=>validateFilters(value,schema));
  }
});

test('new building intent only enables geometry screening and rejects an existing-building conflict',()=>{
  const value=fixture(schema);value.planningIntent.project='new_build';
  const result=validateFilters(value,schema);
  assert.equal(result.potentialBuildingLand,true);
  assert.equal(result.requireEnvelope,true);
  assert.equal(result.requireUnbuilt,true);
  assert.deepEqual(result.planningIntent.checks,[]);
  value.siteCriteria.requireExistingBuilding=true;
  assert.throws(()=>validateFilters(value,schema));
});

test('new construction permits a total storey count and rejects extension counts',()=>{
  const value=fixture(schema);
  value.planningIntent={project:'new_build',checks:[],targetStoreys:3,addedStoreys:null};
  assert.deepEqual(validateFilters(value,schema).planningIntent,value.planningIntent);
  value.planningIntent.targetStoreys=null;
  value.planningIntent.addedStoreys=3;
  assert.throws(()=>validateFilters(value,schema));
});

test('the published page loads all planning evidence adapters in dependency order',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const scripts=Array.from(html.matchAll(/<script\b[^>]*\bsrc="\.\/([^"?]+)(?:\?[^"]*)?"[^>]*><\/script>/g),match=>match[1]);
  for(const name of ['parcel-screen.js','parcel-permit-screen.js','height-screen.js','new-build-rules.js','smart-search.js']){
    assert.equal(scripts.filter(src=>src===name).length,1,name+' must load exactly once');
  }
  assert.ok(scripts.indexOf('parcel-screen.js')<scripts.indexOf('parcel-permit-screen.js'));
  assert.ok(scripts.indexOf('height-screen.js')<scripts.indexOf('new-build-rules.js'));
});
