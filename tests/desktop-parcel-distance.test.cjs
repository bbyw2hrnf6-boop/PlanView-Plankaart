const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../desktop-journey-core.js');
const url='https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/waterdeel_vlak/items/w1?f=html';
const item={id:'w1',name:'meer',type:'meer, plas',source:'PDOK TOP10NL',url,date:'2003-01-01',registeredAt:'2014-01-24'};
const spec={distanceRules:{industry:{minKm:.05,maxKm:.5},surface_water:{minKm:null,maxKm:.1},station:{maxKm:2}},nearFeatures:['industry','surface_water','station'],avoidIndustry:true};
const rowFor=(kind,assessment)=>core.evidence(spec,{distances:{[kind]:assessment}}).find(row=>row.key===kind);

test('parcel-distance evidence exposes measured geometry, attribution and exact observation date',()=>{
  const observation={status:'pass',accuracy:'parcel-edge',km:.06,distanceM:60,coverageComplete:true,checkedAt:'2026-12-08T20:00:00Z',method:'local-metric-polygon-distance',item,
    from:{lat:50.9,lng:5.7},to:{lat:50.9,lng:5.701}};
  const row=rowFor('surface_water',observation);
  assert.equal(row.scope,'parcel');
  assert.equal(row.actual,.06);
  assert.equal(row.distanceM,60);
  assert.equal(row.status,'pass');
  assert.equal(row.checkedAt,observation.checkedAt);
  assert.equal(row.method,observation.method);
  assert.deepEqual(row.item,item);
  assert.deepEqual(row.from,observation.from);
  assert.deepEqual(row.to,observation.to);
  assert.equal(rowFor('industry',{...observation,km:0}).scope,'parcel');
  assert.equal(rowFor('station',{km:1,accuracy:'geometry'}).scope,'point');
});

test('threshold uncertainty survives a numerically favourable or unfavourable distance',()=>{
  for(const [km,accuracy] of [[.06,'upper-bound'],[.101,'parcel-edge']]){
    const row=rowFor('surface_water',{status:'unknown',accuracy,km,item});
    assert.equal(row.status,'unknown');
    assert.equal(row.accuracy,accuracy);
    assert.equal(row.actual,km);
  }
  assert.equal(rowFor('surface_water',{status:'pass',accuracy:'upper-bound',km:.06,item}).status,'pass');
  assert.equal(rowFor('industry',{status:'fail',accuracy:'upper-bound',km:0,item}).status,'fail');
  assert.equal(rowFor('surface_water',{status:'fail',accuracy:'unavailable',km:null,coverageComplete:true}).status,'fail');
  assert.equal(rowFor('industry',{status:'pass',accuracy:'unavailable',km:null,coverageComplete:true}).status,'pass');
});

test('missing source, old point-only records and untrusted links do not certify parcel distance',()=>{
  for(const near of [null,{km:.03,name:'old'}, {km:.03,accuracy:'geometry'}, {km:.03,accuracy:'extent'}]){
    const row=rowFor('industry',near);
    assert.equal(row.status,'unknown');
    assert.equal(row.actual,null);
    assert.equal(row.accuracy,'unavailable');
  }
  const near={status:'pass',km:.06,accuracy:'parcel-edge',to:{lng:2,lat:99},item:{...item,geometry:{},url:'https://api.pdok.nl.example.test/fake'}};
  const row=rowFor('surface_water',near);
  assert.equal(row.item.url,null);
  assert.equal(row.item.geometry,undefined);
  assert.equal(row.to,null);
});

test('removing a mapped distance independently synchronizes maximum proximity and minimum avoidance',()=>{
  const minOnly=core.remove(spec,'distance:industry:maxKm');
  assert.deepEqual(minOnly.nearFeatures,['surface_water','station']);
  assert.equal(minOnly.avoidIndustry,true);
  assert.deepEqual(minOnly.distanceRules.industry,{minKm:.05,maxKm:null});
  const maxOnly=core.remove(spec,'distance:industry:minKm');
  assert.equal(maxOnly.avoidIndustry,false);
  assert.ok(maxOnly.nearFeatures.includes('industry'));
  const cleared=core.remove(maxOnly,'distance:industry:maxKm');
  assert.ok(!cleared.nearFeatures.includes('industry'));
  assert.equal(cleared.avoidIndustry,false);
  assert.deepEqual(core.remove(spec,'distance:surface_water:maxKm').nearFeatures,['industry','station']);
  assert.equal(spec.distanceRules.industry.maxKm,.5);
});
