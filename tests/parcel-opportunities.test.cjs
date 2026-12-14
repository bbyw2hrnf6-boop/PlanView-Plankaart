const {test}=require('node:test');
const assert=require('node:assert/strict');
const screen=require('../parcel-screen.js');
const {pointRelation,interiorPoint}=screen.geometry;
const rect=(w,s,e,n)=>({type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]});
const parcelGeometry=rect(5,52,5.01,52.01);
const feature=(id,geometry,properties={})=>({type:'Feature',id,geometry,properties});
const parcel=feature('parcel-a',parcelGeometry);
const point={lng:5.002,lat:52.002};
const campingPath='data/context/camping-0123456789abcdef.json.gz';
const region=(id,geometry)=>({id,geometry,sourceUrl:'https://api.pdok.nl/'+id,type:'camping, kampeerterrein',name:'Camp '+id,sourceDate:'2025-05-12'});
const remote=region('far',rect(5.3,52.3,5.31,52.31));
const sourceManifest=records=>({geometryFiles:{camping:campingPath},bbox:'3.1,50.7,7.3,53.7',coverage:'European Netherlands',retrieved:'2026-10-17T15:17:49Z',sourceCounts:{functioneel_gebied_vlak:100,functioneel_gebied_multivlak:14},camping:records.map(({id})=>({id}))});
function client({buildings=[],camps=[remote],manifest=sourceManifest(camps),complete=true,loadData,parcels=[parcel],timeoutMs=15000}={}) {
  let downloads=0;
  const loaded=[];
  const inspect=screen.createClient({
    timeoutMs,
    fetch:async url=>{
      const kind=Object.keys(screen.endpoints).find(k=>url.startsWith(screen.endpoints[k]));
      const collection=url.includes('/items?');
      let features=kind==='parcel'?parcels:kind==='buildings'?buildings:[];
      return {ok:true,json:async()=>collection?{features,numberMatched:features.length+(kind==='buildings'&&!complete?1:0),links:[]}:{updated:'2026-11-26'}};
    },
    loadData:async (url,options)=>{loaded.push(url);downloads++;return loadData?loadData(url,options):url===campingPath?camps:manifest;}
  }).inspect;
  return {inspect,loaded,get downloads(){return downloads;}};
}
const building=(id,g,status='Pand in gebruik')=>feature(id,g,{identificatie:id,status});
for(const [status,expect] of [
 ['Pand in gebruik',true],['Pand in gebruik (niet ingemeten)',true],['Pand buiten gebruik',true],['Verbouwing pand',true],
 ['Bouwvergunning verleend',false],['Niet gerealiseerd pand',false],['Pand gesloopt',false],['Pand ten onrechte opgevoerd',false],
 ['Bouw gestart',null],['Sloopvergunning verleend',null],['unrecognised status',null],['',null]
])test('existing building evidence respects BAG status '+(status||'(missing)'),async()=>{
  const b=building('0935100000000001',rect(5.008,52.008,5.011,52.011),status);
  assert.equal(screen.isExistingBuildingStatus(status),expect);
  const e=await client({buildings:[b]}).inspect(point,{criteria:{requireExistingBuilding:true}});
  assert.equal(e.buildings.existing.present,expect);
  assert.equal(screen.evaluate(e,{requireExistingBuilding:true}).checks[0].status,expect===null?'unknown':expect?'pass':'fail');
  if(expect) {
    const match=e.buildings.representativeBuilding;
    assert.ok(match.overlapAreaM2>0);
    assert.equal(match.bagId,b.properties.identificatie);
    assert.equal(pointRelation(match.point,b),1);assert.equal(pointRelation(match.point,parcel),1);
  }
});
test('partial positive, partial empty and invalid footprint are distinguished',async()=>{
 const good=building('b',rect(5,52,5.003,52.003));
 const e=await client({buildings:[good],complete:false}).inspect(point,{criteria:{requireExistingBuilding:true}});
 assert.equal(e.buildings.existing.complete,false);assert.equal(e.buildings.existing.present,true);
 assert.equal(screen.evaluate(e,{requireExistingBuilding:true}).status,'pass');
 for(const b of [[],[building('bad',null)],[building('open',{type:'Polygon',coordinates:[[[5,52],[5.01,52],[5.01,52.01],[5,52.01]]]})]]){
   const e=await client({buildings:b,complete:b.length>0}).inspect(point,{criteria:{requireExistingBuilding:true}});
   assert.equal(screen.evaluate(e,{requireExistingBuilding:true}).status,'unknown');
 }
});
test('candidate building preferred; equivalent fallback ranking is stable; obsolete evidence stays unknown',async()=>{
 const main=building('0935100000000003',rect(5.005,52,5.009,52.009));
 const small=building('0935100000000002',rect(5.001,52.001,5.003,52.003));
 const twin=building('0935100000000001',small.geometry);
 for(const buildings of [[main,small,twin],[twin,small,main]]){
   const c=client({buildings});
   const e=await c.inspect(point,{criteria:{requireExistingBuilding:true}});
   assert.equal(e.buildings.existing.count,3);
   assert.equal(e.buildings.representativeBuilding.bagId,twin.id);
   assert.deepEqual(e.buildings.representativeBuilding.point,point);
   const street=await c.inspect({lng:5.004,lat:52.004},{criteria:{requireExistingBuilding:true}});
   assert.equal(street.buildings.representativeBuilding.bagId,main.id);
 }
 assert.equal(screen.evaluate({buildings:{complete:true,count:1}},{requireExistingBuilding:true}).status,'unknown');
});
test('representative point lies in strict interior even with holes, concavity and separate parts',()=>{
 const donut={type:'Polygon',coordinates:[parcelGeometry.coordinates[0],rect(5.001,52.001,5.009,52.009).coordinates[0]]};
 const concave={type:'Polygon',coordinates:[[[5,52],[5.01,52],[5.01,52.001],[5.001,52.001],[5.001,52.01],[5,52.01],[5,52]]]};
 const multi={type:'MultiPolygon',coordinates:[donut.coordinates,concave.coordinates]};
 for(const p of [donut,concave,multi])assert.equal(pointRelation(interiorPoint(p),p),1);
});
test('mapped campground on remote edge of parcel excludes it, border and courtyard have zero overlap',async()=>{
 const edge=region('edge',rect(5.0095,52.0095,5.02,52.017));
 const choices=[
  {camps:[edge],overlap:true},
  {camps:[region('touch',rect(5.01,52,5.02,52.01))],overlap:false},
  {camps:[region('donut',{type:'Polygon',coordinates:[rect(4.98,51.98,5.03,52.03).coordinates[0],rect(4.999,51.999,5.011,52.011).coordinates[0]]})],overlap:false},
  {camps:[region('multi',{type:'MultiPolygon',coordinates:[remote.geometry.coordinates,edge.geometry.coordinates]})],overlap:true},
  {camps:[remote],overlap:false}
 ];
 for(const {camps,overlap} of choices) {
   const e=await client({camps}).inspect(point,{criteria:{excludeMappedCamping:true}});
   assert.equal(e.camping.complete,true);assert.equal(e.camping.intersects,overlap);
   assert.equal(e.camping.areaM2>0,overlap);assert.equal(e.camping.source.snapshotRetrievedAt,'2026-10-17T15:17:49Z');
   assert.equal(screen.evaluate(e,{excludeMappedCamping:true}).checks[0].status,overlap?'fail':'pass');
   if(overlap){assert.equal(e.camping.areas[0].sourceUrl,camps[0].sourceUrl);assert.equal(pointRelation(point,camps[0].geometry),0);}
 }
});
test('only complete, geographically covered, validated TOP10NL inventory can clear a parcel',async()=>{
 const base=sourceManifest([remote]);
 for(const [camps,manifest] of [
   [[],base],[[remote],{...base,bbox:'5.001,52.001,5.009,52.009'}],
   [[remote],{...base,coverage:'Unspecified'}],[[{...remote,geometry:null}],base],
   [[remote],{...base,sourceCounts:{functioneel_gebied_vlak:100}}],[[remote,remote],base]
 ]){
   const e=await client({camps,manifest}).inspect(point,{criteria:{excludeMappedCamping:true}});
   assert.equal(e.camping.intersects,null);assert.equal(screen.evaluate(e,{excludeMappedCamping:true}).status,'unknown');
 }
 const hit=region('hit',rect(5,52,5.005,52.005));
 const known=await client({camps:[hit],manifest:sourceManifest([hit,remote])}).inspect(point,{criteria:{excludeMappedCamping:true}});
 assert.equal(known.camping.complete,false);assert.equal(screen.evaluate(known,{excludeMappedCamping:true}).status,'fail');
});
test('covered snapshot is shared across concurrent parcels, downloaded only on demand and retried after failure',async()=>{
 const c=client();const options={criteria:{excludeMappedCamping:true}};
 await c.inspect(point,{criteria:{requireExistingBuilding:true}});assert.equal(c.downloads,0);
 const all=await Promise.all(Array.from({length:80},()=>c.inspect(point,options)));
 assert.equal(c.downloads,2);assert.ok(all.every(e=>e.camping.complete));
 let broken=true;
 const retry=client({loadData:async url=>{if(url===campingPath&&broken)throw Error('HTTP 503');return url===campingPath?[remote]:sourceManifest([remote]);}});
 const unavailable=await retry.inspect(point,options);
 assert.equal(screen.evaluate(unavailable,options.criteria).status,'unknown');assert.match(unavailable.camping.reason,/unavailable/);
 broken=false;
 const restored=await retry.inspect(point,options);
 assert.equal(screen.evaluate(restored,options.criteria).status,'pass');
});
test('the result needs a unique BRK parcel and never inherits a neighbour on a boundary',async()=>{
 const c=client();const e=await c.inspect({lng:5,lat:52.003},{criteria:{excludeMappedCamping:true,requireExistingBuilding:true}});
 assert.equal(c.downloads,0);assert.equal(e.parcel.reason,'point-on-parcel-boundary');
 assert.deepEqual(screen.evaluate(e,{excludeMappedCamping:true,requireExistingBuilding:true}).missing,['requireExistingBuilding','excludeMappedCamping']);
});
test('one aborted screening leaves its sibling and shared camping snapshot intact',async()=>{
 let release,started;const loading=new Promise(resolve=>{started=resolve;});
 const c=client({loadData:async url=>{
   if(url!==campingPath)return sourceManifest([remote]);
   started();return new Promise(resolve=>{release=()=>resolve([remote]);});
 }});
 const controller=new AbortController();const criteria={excludeMappedCamping:true};
 const a=c.inspect(point,{criteria,signal:controller.signal}), b=c.inspect(point,{criteria});
 await loading;controller.abort();
 await assert.rejects(a,{name:'AbortError'});
 release();assert.equal((await b).camping.intersects,false);assert.equal(c.downloads,2);
});
test('timed out national source stays unknown and a fresh scan can recover',async()=>{
 let stalled=true;
 const c=client({timeoutMs:30,loadData:async (url,{signal})=>{
   if(url!==campingPath)return sourceManifest([remote]);
   if(!stalled)return [remote];
   return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('timed out')),{once:true}));
 }});
 const criteria={excludeMappedCamping:true};
 assert.equal(screen.evaluate(await c.inspect(point,{criteria}),criteria).status,'unknown');
 stalled=false;assert.equal(screen.evaluate(await c.inspect(point,{criteria}),criteria).status,'pass');
});
