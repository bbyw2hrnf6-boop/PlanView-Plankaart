const {test}=require('node:test');
const assert=require('node:assert/strict');
const screen=require('../parcel-screen.js');
const rect=(w,s,e,n)=>({type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]});
const point={lng:5.002,lat:52.002};
const parcel={type:'Feature',id:'parcel-a',properties:{},geometry:rect(5,52,5.01,52.01)};
const building=(id,status,geometry=rect(5.001,52.001,5.003,52.003))=>({type:'Feature',id,geometry,properties:{identificatie:id,status,tijdstip_registratie:'2026-11-20T12:00:00Z'}});
function client(buildings){
 const calls=[];
 const api=screen.createClient({now:()=>Date.parse('2026-12-08T12:00:00Z'),fetch:async(url)=>{
  calls.push(url);const isParcel=url.startsWith(screen.endpoints.parcel),features=isParcel?[parcel]:buildings;
  return Response.json(url.includes('/items?')?{features,numberMatched:features.length,links:[]}:{updated:'2026-12-08T10:00:00Z'});
 }});
 return {...api,calls};
}
test('planned-building evidence is requested explicitly, clipped to the candidate parcel and dated',async()=>{
 const id='0935100000000001',api=client([
  building(id,'Bouwvergunning verleend'),building('0935100000000002','Pand in gebruik'),
  building('0935100000000003','Bouwvergunning verleend',rect(5.02,52.02,5.03,52.03)),
  building('0935100000000004','Bouwvergunning verleend',rect(5.01,52,5.02,52.01))
 ]);
 await api.inspect(point,{criteria:{}});assert.equal(api.calls.some(url=>url.startsWith(screen.endpoints.buildings)),false);
 const result=await api.inspect(point,{criteria:{},includePlannedBuildings:true});
 assert.equal(result.buildings.plannedBuildingsComplete,true);assert.equal(result.buildings.plannedBuildings.length,1);
 const observed=result.buildings.plannedBuildings[0];
 assert.equal(observed.bagId,id);assert.equal(observed.status,'Bouwvergunning verleend');assert.ok(observed.overlapAreaM2>0);
 assert.equal(observed.registeredAt,'2026-11-20T12:00:00Z');assert.equal(observed.checkedAt,'2026-12-08T12:00:00.000Z');
 assert.equal(observed.sourceUpdatedAt,'2026-12-08T10:00:00Z');assert.match(observed.sourceUrl,/\/items\/0935100000000001\?f=json$/);
 assert.equal(result.buildings.count,1,'planned footprint does not change the existing footprint metric');
});
test('malformed proposed footprints cannot establish complete planned-building coverage',async()=>{
 const invalid=building('0935100000000001','Bouwvergunning verleend',null);
 const result=await client([invalid]).inspect(point,{criteria:{},includePlannedBuildings:true});
 assert.deepEqual(result.buildings.plannedBuildings,[]);assert.equal(result.buildings.plannedBuildingsComplete,false);
});
