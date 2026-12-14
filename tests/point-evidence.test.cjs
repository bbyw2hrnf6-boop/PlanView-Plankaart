const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const searchCore=require('../search-core.js');
const p={lng:5,lat:52};
const polygon=(x1,y1,x2,y2)=>({type:'Polygon',coordinates:[[[x1,y1],[x2,y1],[x2,y2],[x1,y2],[x1,y1]]]});
const zone=(name,geometry)=>({type:'Feature',properties:{naam:name,plangebied:'NL.IMRO.Test'},geometry});
function section(file,from,to){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const start=source.indexOf(from),end=source.indexOf(to,start+1);
  assert.ok(start>=0&&end>start);
  return source.slice(start,end);
}
function inspector(){
  const nodes={},context=vm.createContext({
    AbortController,URLSearchParams,setTimeout,clearTimeout,
    L:{CRS:{EPSG3857:{unproject:([lng,lat])=>({lng,lat})}},point:(x,y)=>[x,y]},
    document:{documentElement:{lang:'en'},getElementById:id=>nodes[id]??={}},
    esc:s=>String(s??'').replaceAll('<','&lt;'),icon:()=>'',pointLabel:()=>'Point',wireCaseActions(){},
    officialPlanLink:()=>'/plan',OFFICIAL:'/official',state:{saved:[]}
  });
  const app=(a,b)=>section('app.js',a,b);
  vm.runInContext(app('function polygonContains','function municipalityAt')+
    app('function mercator','async function fetchPlanRecords')+
    app('function planTitle','function drawSelection')+
    app('function valueRow','function parseWkt'),context);
  context.details=(zoning,documents)=>{
    context.state.selected={point:p,primary:context.choosePrimary(zoning,p),layers:{zoning,documents}};
    context.renderDetails();
    return nodes['detail-content'].innerHTML;
  };
  return context;
}

test('interior selects a designation, outside and shared edges (including holes) do not',()=>{
  const api=inspector(),a=zone('Wonen',polygon(5,51.9,5.1,52.1)),b=zone('Werk',polygon(4.9,51.9,5,52.1));
  assert.equal(api.choosePrimary([a],{...p,lng:4.999999}),undefined);
  assert.equal(api.choosePrimary([a,b],{...p,lng:5.000001}),a);
  assert.equal(api.choosePrimary([a,b],p),undefined);
  assert.equal(api.parcelAtPoint([a,b],p),undefined);
  const holed=polygon(4.8,51.8,5.2,52.2);holed.coordinates.push(a.geometry.coordinates[0]);
  assert.equal(api.choosePrimary([zone('Park',holed)],p),undefined);
  assert.equal(api.choosePrimary([zone('Park',holed)],{...p,lng:5.01}),undefined);
});

test('nearby zones are separate and only a matching document can confirm the point source',()=>{
  const api=inspector(),a=zone('Wonen',polygon(4.99,51.99,5.01,52.01)),b=zone('<Werk>',polygon(5.000001,51.9,5.1,52.1));
  const alone=api.details([b],[]);
  assert.match(alone,/Nearby or on the boundary[^<]+&lt;Werk>/);
  assert.doesNotMatch(alone,/Primary designation|GEOMETRY \+ DOCUMENT MATCH/);
  const geometry=api.details([a,b],[{identificatie:'NL.IMRO.Other'}]);
  assert.match(geometry,/Geometry matched · document unconfirmed/);
  assert.match(geometry,/Nearby or on the boundary[^<]+&lt;Werk>/);
  assert.doesNotMatch(geometry,/GEOMETRY \+ DOCUMENT MATCH/);
  assert.match(api.details([a],[{identificatie:'NL.IMRO.Test'}]),/GEOMETRY \+ DOCUMENT MATCH/);
});

test('empty WMS evidence requires complete GeoJSON including all concatenated collections',async()=>{
  const api=inspector();
  const response=body=>{api.fetch=async()=>({ok:true,text:async()=>body});return api.fetchFeatures('/map','Bebouwingvlak',p);};
  const empty='{"type":"FeatureCollection","features":[]}';
  const full=JSON.stringify({type:'FeatureCollection',features:[zone('Braces { } and " quotes',polygon(4.99,51.99,5.01,52.01))]});
  assert.equal((await response(empty)).length,0);
  assert.equal((await response(empty+'\n'+full)).length,1);
  for(const body of ['',empty.slice(0,-2),empty+full.slice(0,-1),empty+' garbage','{"features":[]}',
    '{"type":"FeatureCollection","features":null}', '{"type":"FeatureCollection","features":[null]}',
    '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":null}]}',
    '{"type":"FeatureCollection","numberMatched":4,"features":[]}',
    '{"type":"FeatureCollection","features":[],"links":[{"rel":"next"}]}'])
    await assert.rejects(response(body));
});

const home=(id,meters)=>({id,properties:{identificatie:id,gebruiksdoel:'woonfunctie',status:'Pand in gebruik'},
  geometry:polygon(4.99995,52+meters/111200,5.00005,52+meters/111200+.0001)});
async function nearby(data,points=[p]){
  const advanced={bagCache:new Map(),ticket:1,results:points.map(point=>({point,missing:['nearbyHomes'],review:true}))};
  const leads=[...advanced.results];
  const check=vm.runInNewContext(section('smart-search.js','async function nearbyResidentialBuildings','function dsoEvidence')+'checkNearbyHomes',{
    advanced,searchCore,AbortSignal,fetch:async()=>({ok:true,json:async()=>data}),tr:x=>x,scoreResult:()=>1,showResults(){}
  });
  await check(1,{nearbyHomes:true,homeRadiusM:250},{});
  return {leads,retained:advanced.results.length};
}

test('BAG counts homes at 5 and 9 metres and excludes only a matching building identity',async()=>{
  const features=[home('a',5),home('b',9)];
  const {leads}=await nearby({features,numberMatched:2},[p,{...p,bagSeedId:'a'}]);
  assert.deepEqual(leads.map(row=>row.bag.count),[2,1]);
  assert.ok(leads.every(row=>!row.review&&!row.bag.partial));
  const same=await nearby({features:[home('a',0)],numberMatched:1},[{...p,bagSeedId:'a'},{...p,bagSeedId:'b'}]);
  assert.equal(same.retained,1);
  assert.deepEqual(same.leads.map(row=>row.bag.count),[0,1]);
});

test('missing BAG geometry and incomplete pages preserve unresolved candidates',async()=>{
  for(const data of [
    {features:[{...home('a',9),geometry:null}],numberMatched:1},
    {features:[{...home('a',9),geometry:{type:'Polygon',coordinates:[]}}],numberMatched:1},
    {features:[],numberMatched:1},{features:[],numberReturned:1},{features:[],links:[{rel:'next'}]},
    {features:[home('a',0)],numberMatched:1}
  ]){
    const {leads,retained}=await nearby(data);
    assert.equal(retained,1);assert.equal(leads[0].bag.partial,true);assert.equal(leads[0].review,true);
  }
  assert.equal((await nearby({features:[],links:[],numberMatched:0})).retained,0);
});
