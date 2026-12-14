const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const bytes=name=>fs.readFileSync(path.join(root,name));
const compressed=name=>JSON.parse(gunzipSync(bytes(name)));
const manifest='data/context/spatial-index.json.gz';
const index=compressed(manifest);
const journey=require('../desktop-journey-core.js');
const source=bytes('smart-search.js').toString();
function runtime(load=compressed){
  const advanced={contextCache:new Map()},reads=[];
  const ctx=vm.createContext({advanced,nearbyTypes:{industry:{},station:{}},tr:en=>en,distanceDefaults:{town:1},
    fetchDataJSON:async file=>{reads.push(file);return load(file);}});
  const loadContext=vm.runInContext(source.slice(source.indexOf('  function parcelDistanceKinds('),source.indexOf('  function offsetPoint('))+'\nloadContext',ctx);
  const search=(kind='town',west=5.68,limit=1)=>loadContext({bounds:{getWest:()=>west,getEast:()=>west+.02,getSouth:()=>50.84,getNorth:()=>50.86}},
    {nearTown:kind==='town',nearFeatures:kind==='town'?[]:[kind],distanceRules:{[kind]:{maxKm:limit,minKm:null}}},{});
  return {search,reads,advanced};
}

test('spatial tiles reproduce every indexed object and include boundary-crossing outlines',()=>{
  const national=compressed('data/netherlands_context.json.gz');
  assert.equal(index.retrieved,national.retrieved);
  assert.deepEqual(index.geometryFiles,national.geometryFiles);
  for(const [kind,tiles] of Object.entries(index.tiles)){
    const full=compressed(index.geometryFiles[kind]);
    const positions=new Set();
    for(const {bbox,path,count} of tiles){
      const payload=bytes(path);
      assert.ok(path.endsWith(createHash('sha256').update(payload).digest('hex').slice(0,16)+'.json.gz'));
      const rows=JSON.parse(gunzipSync(payload));
      assert.equal(rows.length,count);
      for(const [i,row] of rows){
        assert.ok(!positions.has(i));positions.add(i);
        assert.equal(JSON.stringify(row),JSON.stringify(full[i]),row.id);
        const b=row.extent;
        assert.ok(b[0]>=bbox[0]&&b[1]>=bbox[1]&&b[2]<=bbox[2]&&b[3]<=bbox[3],row.id);
      }
    }
    assert.equal(positions.size,full.length);
    assert.equal(positions.size,index.counts[kind]);
  }
});

test('Maastricht 1 km loads a small subset, reuses it and bounds both caches', async()=>{
  const {search,reads,advanced}=runtime();
  const first=await search();
  assert.ok(first.towns.length);
  assert.equal(reads[0],manifest);
  assert.ok(reads.some(name=>name.includes('town-tile-')));
  assert.ok(reads.reduce((sum,file)=>sum+bytes(file).length,0)<1500000);
  assert.equal(await search(),first);
  const national=compressed(index.geometryFiles.town);
  const expected=national.filter(({extent:b})=>b[2]>=5.68-.12&&b[0]<=5.68+.02+.12&&b[3]>=50.84-.12&&b[1]<=50.86+.12);
  assert.deepEqual(Array.from(first.towns,t=>t.id),expected.map(t=>t.id));
  const wide=await search('town',5.68,40);
  assert.ok(wide.towns.length>first.towns.length);
  const industry=await search('industry');
  assert.ok(industry.industryDataset.tiles[0].complete);
  assert.ok(industry.industryDataset.tiles[0].bbox[2]<6,'only the searched area can be certified');
  for(let i=0;i<100;i++)await search('town',3.3+i*.038);
  assert.ok(advanced.contextCache.size<=4);
  assert.ok(advanced.contextGeometryCache.size<=16);
});

test('missing tiles fall back to the full verified layer, and loss of both sources fails explicitly',async()=>{
  const {search,reads}=runtime(file=>file.includes('-tile-')?[]:compressed(file));
  assert.ok((await search()).towns.length);
  assert.ok(reads.includes(index.geometryFiles.town));
  const bad=runtime(file=>file===manifest?index:[]);
  await assert.rejects(bad.search(),/Incomplete context geometry/);
  const legacy=runtime(file=>{if(file===manifest)throw Error('Missing index');return compressed(file);});
  assert.ok((await legacy.search()).towns.length);
});

function overlay(lang='en'){
  const ctx=vm.createContext({window:{addEventListener(){}},layerDefs:[],updateLayers(){},initPerspective(){},togglePerspective(){},
    document:{documentElement:{lang}},esc:s=>String(s).replaceAll('<','&lt;')});
  const script=bytes('context-layers.js').toString().replace('const context={data:cache,load,sourceEvidence}', 'const context={data:cache,load,sourceEvidence,layerCoverage}');
  vm.runInContext(script,ctx);
  return ctx.window.planviewContext;
}
test('source dates, unknown observations, close thresholds and safe cross-check links survive a saved search',()=>{
  const display=overlay();
  const item={name:'Station',source:'PDOK',sourceUrl:'javascript:alert(1)'};
  const spec={distanceRules:{station:{maxKm:1,minKm:null}}};
  const result={nearFeatures:{station:{km:.99,item,importedAt:index.retrieved}}};
  const saved=journey.snapshotDistances(result);
  assert.equal(saved.station.importedAt,index.retrieved);
  const html=display.sourceEvidence(journey.evidence(spec,{distances:saved}));
  assert.match(html,/Observation date unknown/);
  assert.ok(html.includes('Imported '+index.retrieved.slice(0,10)));
  assert.match(html,/Within 25 m/);
  assert.doesNotMatch(html,/javascript:/);
  const sourceUrl='https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/plaats_vlak/items/abc?f=html';
  const town={km:.1,importedAt:index.retrieved,item:{sourceDate:'2019-01-01',sourceUrl}};
  const rows=journey.evidence({distanceRules:{town:{maxKm:2,minKm:null}}},{distances:journey.snapshotDistances({town})});
  const evidence=display.sourceEvidence(rows);
  assert.match(evidence,/Observation date 2019-01-01/);
  assert.ok(evidence.includes(sourceUrl));assert.doesNotMatch(evidence,/Within 25 m/);
});
test('coverage distinguishes zero published projects from an empty view and separates regional overlays',()=>{
  const display=overlay(),metadata=compressed('data/development_projects.geojson.gz').metadata;
  const report=display.layerCoverage('projects',metadata).lines.join('\n');
  for(const [name,count] of Object.entries(metadata.provinceCounts))assert.ok(report.includes(name+' · '+(count||'No published data in this source')));
  assert.match(report,/Missing points do not rule out projects/);
  assert.match(display.layerCoverage('provincial',{}).lines.join(' '),/only in Limburg/);
  assert.match(display.layerCoverage('camping',{}).title,/All 12 provinces/);
});
