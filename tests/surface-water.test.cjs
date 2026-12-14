const test=require('node:test');
const assert=require('node:assert/strict');
const water=require('../surface-water.js');
const geo=require('../parcel-screen.js').geometry;
const rect=(w,s,e,n)=>({type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]});
const parcel=rect(5,51,5.001,51.0005),near=rect(5.00175,51,5.002,51.001);
const all=[4.97,50.98,5.03,51.02];
const feature=(id,geometry=near,properties={})=>({type:'Feature',id,geometry,properties:{typewater:'waterloop',functie:'overig',bronactualiteit:'2024-01-02',naamnl:'Water A',...properties}});
const response=(features,links=[])=>Response.json({type:'FeatureCollection',features,links});
const dataset=(features,tiles=[{bbox:all,complete:true}])=>({features:features.map(f=>({...f,name:f.id,bbox:geo.bbox(f)})),tiles,coverage:{checkedAt:'2026-12-08'}});
test('browser loads the surface-water adapter between the parcel geometry and search engine', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script\s+src="\.\/([^"?]+)(?:\?[^"]*)?"[^>]*\bdefer\b/g), match => match[1]);
  const dependencies = ['parcel-screen.js', 'surface-water.js', 'smart-search.js'];
  assert.deepEqual(scripts.filter(name => dependencies.includes(name)), dependencies);
});

test('parcel distance measures the closest boundary rather than a centroid; witness resolves on both polygons',()=>{
  const r=water.assess(dataset([feature('near')]),parcel,{maxKm:.1});
  assert.equal(r.status,'pass');assert.equal(r.accuracy,'parcel-edge');assert.ok(r.distanceM>50&&r.distanceM<54);
  assert.equal(r.from.lng,5.001);assert.equal(r.to.lng,5.00175);
  assert.equal(geo.distance(parcel,near),r.distanceM);assert.equal(r.item.id,'near');
});
test('overlap, crossing without vertices inside, containment, holes, multipolygons and contact',()=>{
  const horizontal=rect(5,51,5.01,51.001),vertical=rect(5.005,50.995,5.006,51.01);
  for(const [a,b] of [[horizontal,vertical],[rect(5.003,51.0001,5.004,51.0006),horizontal],[rect(5,51,5.001,51.001),rect(5.001,51,5.002,51.001)]]){
    const d=water.closestEdges(a,b);assert.equal(d.distanceM,0);assert.deepEqual(d.from,d.to);
  }
  const lakeWithIsland=rect(4.99,50.99,5.03,51.03);
  lakeWithIsland.coordinates.push(rect(4.999,50.999,5.004,51.004).coordinates[0].reverse());
  assert.ok(water.closestEdges(parcel,lakeWithIsland).distanceM>60);
  const multi={type:'MultiPolygon',coordinates:[rect(5.08,51,5.10,51.02).coordinates,near.coordinates]};
  assert.equal(water.closestEdges(parcel,multi).distanceM,water.closestEdges(parcel,near).distanceM);
});
test('partial coverage still proves a positive max or contradicts a min but cannot prove a negative max or positive min',()=>{
  const partial=dataset([feature('near')],[{bbox:all,complete:false}]);
  const inRange=water.assess(partial,parcel,{maxKm:.1});
  assert.equal(inRange.status,'pass');assert.equal(inRange.accuracy,'upper-bound');assert.equal(inRange.coverageComplete,false);
  assert.equal(water.assess(partial,parcel,{minKm:.1}).status,'fail');
  assert.equal(water.assess(partial,parcel,{maxKm:.025}).status,'unknown');
  assert.equal(water.assess(partial,parcel,{minKm:.025}).status,'unknown');
  assert.equal(water.assess(partial,parcel,{minKm:.025,maxKm:.1}).status,'unknown');
  const overlap=water.assess(dataset([feature('both',parcel)],partial.tiles),parcel,{maxKm:0});
  assert.equal(overlap.distanceM,0);assert.equal(overlap.status,'pass');assert.equal(overlap.accuracy,'parcel-edge');
  assert.equal(water.assess(dataset([],partial.tiles),parcel,{maxKm:0}).status,'unknown');
});
test('a complete padded neighbourhood split between tiles can justify no water within threshold, while coverage gaps cannot',()=>{
  const adjacent=[{bbox:[4.98,50.98,5.0005,51.02],complete:true},{bbox:[5.0005,50.98,5.02,51.02],complete:true}];
  const r=water.assess(dataset([],adjacent),parcel,{maxKm:.1});assert.equal(r.status,'fail');assert.equal(r.distanceM,null);
  assert.equal(water.assess(dataset([],adjacent),parcel,{minKm:.1}).status,'pass');
  assert.equal(water.assess(dataset([],adjacent.slice(0,1)),parcel,{maxKm:.1}).status,'unknown');
  assert.equal(water.assess(dataset([feature('near')]),null,{maxKm:.1}).status,'unknown');
  assert.equal(water.assessMappedPolygons(dataset([feature('estate')]),parcel,{maxKm:.1},{kind:'industry'}).reason,'mapped-industry-within-rule');
});
test('scope fetch selects mapped open polygons, follows safe pagination, deduplicates, records source dates and caches complete tiles',async()=>{
  let called=0;
  const client=water.createClient({fetcher:async(url,options)=>{
    called++;assert.ok(options.signal);assert.equal(new URL(url).pathname,new URL(water.endpoint).pathname+'/items');
    return called===1?response([feature('lake'),feature('dry',near,{typewater:'greppel, droge sloot'}),feature('indoor',near,{functie:'zwembad'}),feature('covered',near,{fysiekvoorkomen:['in duiker']})],[{rel:'next',href:water.endpoint+'/items?cursor=abc'}]):
      response([feature('lake'),feature('coast',near,{typewater:'zee'}),feature('tidal',near,{typewater:'droogvallend'})]);
  }});
  const scope={west:5,south:51,east:5.004,north:51.002};
  const r=await client.load(scope,{maxKm:.1});
  assert.equal(r.coverage.complete,true);assert.equal(r.coverage.pages,2);assert.equal(r.features.length,2);
  assert.equal(r.features[0].date,'2024-01-02');assert.equal(r.features[0].url,water.endpoint+'/items/lake?f=html');
  assert.ok(r.seeds.length);const fromCache=await client.load(scope,{maxKm:.1});assert.equal(called,2);assert.equal(fromCache.features.length,2);
});
test('provider errors, bad feature geometries, and malicious next links keep coverage incomplete',async()=>{
  const scope=[5,51,5.001,51.001];
  for(const kind of ['failed','bad','link','loop']){
    let calls=0;
    const client=water.createClient({fetcher:async url=>{
      calls++;if(kind==='failed')return new Response('',{status:503});
      if(kind==='bad')return response([feature('good'),feature('bad',{type:'Point',coordinates:[5,51]})]);
      return response([feature('good')],[{rel:'next',href:kind==='link'?'https://example.org/items':url}]);
    }});
    const r=await client.load(scope,{maxKm:.1});
    assert.equal(r.coverage.complete,false,kind);assert.equal(calls,1,kind);
    if(kind!=='failed'){assert.equal(r.features.length,1);assert.equal(r.coverage.available,true);}
    else assert.equal(r.coverage.available,false);
  }
});
test('tile, page and cancellation limits; huge bounds never claim a nationwide inventory',async()=>{
  let n=0;
  const client=water.createClient({fetcher:async()=>response([],[{rel:'next',href:water.endpoint+'/items?cursor='+ ++n}])});
  const r=await client.load([3.2,50.75,7.2,53.6],{anchors:[{lat:50.88,lng:5.71}],maxKm:50});
  assert.equal(r.coverage.sampled,true);assert.equal(r.coverage.requestedTiles,water.limits.tiles);
  assert.equal(n,water.limits.tiles*water.limits.pagesPerTile);assert.equal(r.coverage.complete,false);
  const controller=new AbortController();controller.abort();await assert.rejects(client.load(all,{signal:controller.signal}),/abort/i);
});

test('declared water totals cover all raw pages and incomplete tiles keep measured witnesses',async()=>{
  async function load(...pages){
    const fetcher=async()=>Response.json({type:'FeatureCollection',links:[],...pages.shift()});
    return water.createClient({fetcher}).load([4.999,50.999,5.002,51.002],{maxKm:.1});
  }
  const empty={numberReturned:0,features:[]};
  const clear=await load({...empty,numberMatched:0});
  assert.equal(water.assess(clear,parcel,{minKm:.1}).status,'pass');
  const missing=await load({...empty,numberMatched:2});
  assert.equal(missing.coverage.complete,false);
  assert.equal(water.assess(missing,parcel,{minKm:.1}).status,'unknown');
  const first={features:[feature('wet')],numberReturned:1,numberMatched:2,
    links:[{rel:'next',href:water.endpoint+'/items?cursor=next'}]};
  const last={features:[feature('dry',near,{typewater:'greppel, droge sloot'})],numberReturned:1,numberMatched:2};
  assert.equal((await load(first,last)).coverage.complete,true);
  for(const partial of [await load(first,{...empty,numberMatched:2}),await load(first,{...last,numberMatched:1}),
    await load(first,{...last,features:[feature('wet')]}),await load({...first,numberReturned:2,links:[]})]){
    assert.equal(partial.coverage.complete,false);
    assert.equal(water.assess(partial,parcel,{maxKm:.1}).status,'pass');
    assert.equal(water.assess(partial,parcel,{minKm:.04}).status,'unknown');
  }
});
