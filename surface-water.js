/* Bounded TOP10NL open surface-water screening. Source geometry is WGS84 GeoJSON.
 * A single observed water polygon proves an upper bound; an exclusion needs
 * complete coverage of the parcel plus the relevant search radius. */
(function(root,factory){
  const parcel=typeof module==='object'&&module.exports?require('./parcel-screen.js'):root.PlanViewParcelScreen;
  const api=factory(parcel.geometry);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PlanViewSurfaceWater=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(geo){
  'use strict';
  const base='https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/waterdeel_vlak';
  const source='PDOK / Kadaster · BRT TOP10NL waterdeel vlak';
  const limits=Object.freeze({tiles:6,pagesPerTile:3,featuresPerPage:100,bytesPerPage:4500000,
    verticesPerTile:90000,seedCount:120,timeoutMs:24000,cacheMs:300000});
  const nl=[3.1,50.7,7.3,53.7],tileWidth=.044,tileHeight=.028;
  const finite=Number.isFinite,rad=Math.PI/180;
  const allowedTypes=new Set(['waterloop','meer, plas','zee']);
  const excluded=/greppel|droge sloot|droogvallend|duiker|overkluisd|zwembad|waterzuivering|bezinkbassin|vloeiveld|ondergronds/i;
  const intersect=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
  const inBox=(p,b)=>p.lng>=b[0]&&p.lng<=b[2]&&p.lat>=b[1]&&p.lat<=b[3];
  function boundsOf(bounds){
    const value=Array.isArray(bounds)?bounds:typeof bounds?.getWest==='function'?[bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()]:[bounds?.west,bounds?.south,bounds?.east,bounds?.north];
    if(value.length!==4||!value.every(finite)||value[0]>=value[2]||value[1]>=value[3])return null;
    return value;
  }
  function expand(bounds,meters){
    const dy=meters/110000,dx=dy/Math.cos((Math.max(Math.abs(bounds[1]),Math.abs(bounds[3]))+dy)*rad);
    return [bounds[0]-dx,bounds[1]-dy,bounds[2]+dx,bounds[3]+dy];
  }
  function tilePlan(scope,anchors,radiusM){
    const box=[Math.max(nl[0],scope[0]),Math.max(nl[1],scope[1]),Math.min(nl[2],scope[2]),Math.min(nl[3],scope[3])];
    if(!boundsOf(box))return {boxes:[],sampled:true};
    const clipped=box.some((value,i)=>value!==scope[i]);
    const pad=expand(box,Math.max(100,Math.min(3000,radiusM))+Math.max(2,Math.min(20,radiusM*.006)));
    if(pad[2]-pad[0]<=tileWidth&&pad[3]-pad[1]<=tileHeight)return {boxes:[pad],sampled:clipped};
    const nx=Math.ceil((pad[2]-pad[0])/tileWidth),ny=Math.ceil((pad[3]-pad[1])/tileHeight);
    const xs=(pad[2]-pad[0])/nx,ys=(pad[3]-pad[1])/ny,choices=new Map();
    function add(x,y){
      if(x<0||x>=nx||y<0||y>=ny)return;
      choices.set(x+':'+y,[pad[0]+x*xs,pad[1]+y*ys,pad[0]+(x+1)*xs,pad[1]+(y+1)*ys]);
    }
    const cells=anchors.filter(p=>p&&finite(p.lat)&&finite(p.lng)&&inBox(p,box)).map(p=>[Math.floor((p.lng-pad[0])/xs),Math.floor((p.lat-pad[1])/ys)]);
    for(const [x,y] of cells){add(x,y);if(choices.size===limits.tiles)break;}
    if(choices.size<limits.tiles){
      // A wide scope is sampled across its extent; never enumerate an entire country.
      const grid=[[.5,.5],[.25,.25],[.75,.75],[.75,.25],[.25,.75],[.5,.15]];
      for(const [x,y] of grid){add(Math.floor(x*nx),Math.floor(y*ny));if(choices.size===limits.tiles)break;}
      for(let y=0;y<ny&&choices.size<limits.tiles;y++)for(let x=0;x<nx&&choices.size<limits.tiles;x++)add(x,y);
    }
    return {boxes:[...choices.values()],sampled:clipped||choices.size<nx*ny};
  }
  function coordinateCount(feature){
    const geom=feature?.geometry,polys=geom?.type==='Polygon'?[geom.coordinates]:geom?.type==='MultiPolygon'?geom.coordinates:null;
    if(!Array.isArray(polys)||!polys.length)return -1;
    let count=0;
    for(const polygon of polys){
      if(!Array.isArray(polygon)||!polygon.length)return -1;
      for(const ring of polygon){
        if(!Array.isArray(ring)||ring.length<4||ring[0]?.[0]!==ring.at(-1)?.[0]||ring[0]?.[1]!==ring.at(-1)?.[1])return -1;
        count+=ring.length;
      }
    }
    return count;
  }
  function record(feature){
    const p=feature?.properties||{},type=String(p.typewater||'').trim().toLowerCase();
    if(!type)throw Error('water-source-schema');
    if(!allowedTypes.has(type)||excluded.test([p.functie,p.fysiekvoorkomen,p.voorkomen].flat().join(' ')))return null;
    if(typeof feature.id!=='string'||!/^[a-zA-Z0-9._-]{1,120}$/.test(feature.id)||coordinateCount(feature)<=0)throw Error('water-invalid-feature');
    return {id:feature.id,name:String(p.naamofficieel||p.naamnl||p.naamfries||type).slice(0,200),type,source,
      date:p.bronactualiteit||null,registeredAt:p.tijdstipregistratie||null,url:base+'/items/'+encodeURIComponent(feature.id)+'?f=html',
      geometry:feature.geometry,bbox:geo.bbox(feature)};
  }
  async function fetchJSON(url,fetcher,signal){
    const response=await fetcher(url,{method:'GET',redirect:'error',headers:{Accept:'application/geo+json, application/json'},signal});
    if(!response.ok)throw Error('water-source-http');
    if(Number(response.headers?.get?.('Content-Length'))>limits.bytesPerPage)throw Error('water-page-too-large');
    if(!response.body?.getReader){const text=await response.text();if(text.length>limits.bytesPerPage)throw Error('water-page-too-large');return JSON.parse(text);}
    const reader=response.body.getReader(),decoder=new TextDecoder(),chunks=[];let size=0;
    try{
      for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;
        if(size>limits.bytesPerPage)throw Error('water-page-too-large');chunks.push(decoder.decode(value,{stream:true}));}
    }catch(error){await reader.cancel().catch(()=>{});throw error;}
    chunks.push(decoder.decode());return JSON.parse(chunks.join(''));
  }
  function safeNext(href){
    const url=new URL(href);
    if(url.origin!=='https://api.pdok.nl'||url.pathname!==new URL(base).pathname+'/items'||url.username||url.password)throw Error('water-invalid-next');
    return url.href;
  }
  async function tile(box,fetcher,signal){
    const values=[],visited=new Set(),ids=new Set();let vertices=0,pages=0,complete=false,reason=null,matched=null,received=0;
    let url=base+'/items?'+new URLSearchParams({bbox:box.join(','),limit:String(limits.featuresPerPage),f:'json'});
    try{
      while(url&&pages<limits.pagesPerTile){
        if(visited.has(url))throw Error('water-pagination-loop');visited.add(url);
        const page=await fetchJSON(url,fetcher,signal);pages++;
        if(page.type!=='FeatureCollection'||!Array.isArray(page.features)||!Array.isArray(page.links))throw Error('water-invalid-page');
        // Check the source's totals before filtering out dry or covered water.
        // Valid nearby objects remain evidence even when coverage is incomplete.
        received+=page.features.length;
        if('numberReturned' in page&&page.numberReturned!==page.features.length)reason='water-page-count-mismatch';
        if('numberMatched' in page){
          if(!Number.isSafeInteger(page.numberMatched)||page.numberMatched<0||matched!==null&&page.numberMatched!==matched)reason='water-total-mismatch';
          else matched=page.numberMatched;
        }
        if(page.features.length>limits.featuresPerPage)throw Error('water-page-limit');
        for(const feature of page.features){
          if(feature?.id!=null)ids.add(feature.id);
          let value;
          try{value=record(feature);}catch{reason='water-invalid-feature';continue;}
          if(!value)continue;
          vertices+=coordinateCount(feature);if(vertices>limits.verticesPerTile)throw Error('water-geometry-limit');values.push(value);
        }
        const next=page.links.find(l=>l.rel==='next');
        url=next?safeNext(next.href):null;
      }
      if(url)reason='water-page-limit';
      else if(matched!==null&&(received!==matched||ids.size!==matched))reason='water-total-mismatch';
      complete=!reason&&!url;
    }catch(error){reason=signal.aborted?'water-deadline':String(error.message||'water-unavailable');}
    return {bbox:box,features:values,complete,reason,pages};
  }

  // Verify coverage of a rectangle by the union of complete tile rectangles.
  function covers(rect,tiles){
    const boxes=tiles.filter(t=>t.complete&&intersect(t.bbox,rect)).map(t=>t.bbox);
    if(!boxes.length)return false;
    const xs=[...new Set([rect[0],rect[2],...boxes.flatMap(b=>[b[0],b[2]]).filter(x=>x>rect[0]&&x<rect[2])])].sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++){
      const mid=(xs[i]+xs[i-1])/2,spans=boxes.filter(b=>b[0]<=mid&&b[2]>=mid).sort((a,b)=>a[1]-b[1]);let covered=rect[1];
      for(const [,south,,north] of spans){if(south>covered+1e-10)break;covered=Math.max(covered,north);}
      if(covered<rect[3]-1e-10)return false;
    }
    return true;
  }
  function lower(box,other){
    const dx=Math.max(0,box[0]-other[2],other[0]-box[2])*109000*Math.cos(Math.max(box[3],other[3])*rad);
    const dy=Math.max(0,box[1]-other[3],other[1]-box[3])*109000;
    return Math.hypot(dx,dy);
  }
  function seedsFor(features,scope,anchors){
    const seeds=[],seen=new Set(),cells=new Map();
    for(const f of features){
      const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
      for(const poly of polygons){
        const ring=poly[0],stride=Math.max(1,Math.floor((ring.length-1)/80));
        for(let i=1;i<ring.length;i+=stride){
          const a=ring[i-1],b=ring[i],lat=(a[1]+b[1])/2,lng=(a[0]+b[0])/2,cos=Math.cos(lat*rad);
          const dx=(b[0]-a[0])*cos,dy=b[1]-a[1],len=Math.hypot(dx,dy);
          if(!len)continue;
          for(const direction of [-1,1]){
            const p={lat:lat+direction*dx/len*25/111000,lng:lng-direction*dy/len*25/(111000*cos)};
            if(!inBox(p,scope))continue;
            const key=Math.floor(p.lng*350)+':'+Math.floor(p.lat*550);
            if(seen.has(key))continue;seen.add(key);
            // Opposite shore probes are only candidate seeds. Parcel and water
            // evidence is collected afresh for any site retained by the caller.
            const priority=anchors.length?Math.min(...anchors.map(a=>((a.lng-p.lng)*cos)**2+(a.lat-p.lat)**2)):0;
            const bucket=cells.get(f.id)||[];bucket.push({p,priority});cells.set(f.id,bucket);
          }
        }
      }
    }
    const groups=[...cells.values()].map(g=>g.sort((a,b)=>a.priority-b.priority)).sort((a,b)=>a[0].priority-b[0].priority);
    for(let i=0;seeds.length<limits.seedCount;i++){
      let added=false;for(const g of groups){if(g[i]){seeds.push(g[i].p);added=true;}if(seeds.length===limits.seedCount)break;}if(!added)break;
    }
    return seeds;
  }
  function createClient({fetcher=(...args)=>fetch(...args),now=Date.now}={}){
    const cache=new Map();
    async function load(bounds,{signal,anchors=[],maxKm=1}={}){
      signal?.throwIfAborted();const scope=boundsOf(bounds);
      if(!scope)throw Error('invalid-water-bounds');
      const points=anchors.filter(p=>p&&finite(p.lat)&&finite(p.lng)).slice(0,100);
      const plan=tilePlan(scope,points,finite(maxKm)?Math.max(0,maxKm)*1000:1000);
      const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,limits.timeoutMs);
      signal?.addEventListener('abort',abort,{once:true});
      const tiles=[];let index=0;
      try{
        async function worker(){
          while(index<plan.boxes.length&&!controller.signal.aborted){
            const i=index++,box=plan.boxes[i],key=box.join(','),cached=cache.get(key);
            const value=cached&&now()-cached.at<limits.cacheMs?cached.tile:await tile(box,fetcher,controller.signal);
            tiles[i]=value;
            if(value.complete&&!cached){if(cache.size>=12)cache.delete(cache.keys().next().value);cache.set(key,{at:now(),tile:value});}
            else if(value.complete&&cached&&value!==cached.tile)cache.set(key,{at:now(),tile:value});
          }
        }
        await Promise.all(Array.from({length:Math.min(2,plan.boxes.length)},worker));signal?.throwIfAborted();
      }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
      const completed=tiles.filter(Boolean),features=[...new Map(completed.flatMap(t=>t.features).map(f=>[f.id,f])).values()];
      const reasons=[...new Set(completed.map(t=>t.reason).filter(Boolean))];
      if(completed.length<plan.boxes.length)reasons.push('water-deadline');
      if(plan.sampled)reasons.push('water-scope-sampled');
      return {features,tiles:completed.map(({features,...metadata})=>metadata),seeds:seedsFor(features,scope,points),
        coverage:{complete:plan.boxes.length>0&&!plan.sampled&&!reasons.length,available:completed.some(t=>t.pages>0),
          sampled:plan.sampled,requestedTiles:plan.boxes.length,completeTiles:completed.filter(t=>t.complete).length,
          pages:completed.reduce((sum,t)=>sum+t.pages,0),featureCount:features.length,reasons,checkedAt:new Date(now()).toISOString(),source,url:base}};
    }
    return {load,clearCache:()=>cache.clear()};
  }
  function candidatePointDistance(dataset,point){
    if(!finite(point?.lat)||!finite(point?.lng))return null;
    const center=[point.lng,point.lat,point.lng,point.lat],cos=Math.cos(point.lat*rad);
    let minimum=Infinity;
    const candidates=(dataset?.features||[]).map(f=>({f,bound:lower(center,f.bbox)})).sort((a,b)=>a.bound-b.bound);
    for(const {f,bound} of candidates){
      if(bound>=minimum)break;
      if(inBox(point,f.bbox)&&geo.pointRelation(point,f.geometry))return 0;
      const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
      for(const polygon of polygons)for(const ring of polygon)for(let i=1;i<ring.length;i++){
        const a=ring[i-1],b=ring[i],ax=(a[0]-point.lng)*cos,ay=a[1]-point.lat,dx=(b[0]-a[0])*cos,dy=b[1]-a[1];
        const len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/len)):0;
        minimum=Math.min(minimum,111195*Math.hypot(ax+t*dx,ay+t*dy));
      }
    }
    return finite(minimum)?minimum/1000:null;
  }
  // The same threshold rule is used by live GIS checks and comparisons of
  // saved measurements. Absence can only be used within a verified radius.
  function thresholdStatus(distanceM,bound,limitM,covered){
    if(!finite(limitM)||limitM<0)return 'unknown';
    const d=finite(distanceM)?distanceM:Infinity,margin=limitM?Math.max(.5,limitM*.005):0;
    if(bound==='minKm'){
      if(d<limitM-margin||limitM>0&&d===0)return 'fail';
      return limitM===0||d>=limitM+margin&&covered(limitM+margin)?'pass':'unknown';
    }
    if(d===0||d<=limitM-margin)return 'pass';
    return d>limitM+margin&&covered(limitM+margin)?'fail':'unknown';
  }
  function assessMappedPolygons(dataset,parcel,rule={}, {kind='surface_water'}={}){
    const layer=kind==='industry'?'industry':'water';
    const result={status:'unknown',km:null,distanceM:null,accuracy:'unavailable',coverageComplete:false,item:null,
      from:null,to:null,method:'local-metric-polygon-distance',reason:'parcel-geometry-unavailable',checkedAt:dataset?.coverage?.checkedAt||null};
    let box;try{box=geo.bbox(parcel);}catch{return result;}
    const tiles=dataset?.tiles||[],low=finite(rule.minKm)&&rule.minKm>=0?rule.minKm*1000:null,high=finite(rule.maxKm)&&rule.maxKm>=0?rule.maxKm*1000:null;
    const candidates=(dataset?.features||[]).map(f=>({f,bound:lower(box,f.bbox)})).sort((a,b)=>a.bound-b.bound);
    let nearest=null,item=null,invalid=false;
    for(const row of candidates){
      if(nearest&&row.bound>nearest.distanceM)break;
      try{const d=geo.closestEdges(parcel,row.f.geometry);
        if(!nearest||d.distanceM<nearest.distanceM){nearest=d;item=row.f;}
        if(nearest.distanceM===0)break;
      }catch{invalid=true;}
    }
    const thresholdCovered=m=>!invalid&&covers(expand(box,m),tiles);
    const d=nearest?.distanceM??Infinity;
    if(item){
      const {geometry,bbox,...identity}=item;result.item=identity;Object.assign(result,nearest);
      result.km=d/1000;result.accuracy=d===0||thresholdCovered(d+1)?'parcel-edge':'upper-bound';
    }
    const radius=Math.max(low||0,high||0)+1;
    result.coverageComplete=thresholdCovered(radius);
    if(result.coverageComplete)result.verifiedRadiusM=radius;
    if(low===null&&high===null||low!==null&&high!==null&&low>high){result.reason='distance-rule-unspecified';return result;}
    if(!item&&!tiles.some(t=>t.complete)){result.reason=layer+'-source-unavailable';return result;}
    result.bounds={};
    if(low!==null)result.bounds.minKm={limitKm:low/1000,status:thresholdStatus(d,'minKm',low,thresholdCovered)};
    if(high!==null)result.bounds.maxKm={limitKm:high/1000,status:thresholdStatus(d,'maxKm',high,thresholdCovered)};
    const statuses=Object.values(result.bounds).map(bound=>bound.status);
    result.status=statuses.includes('fail')?'fail':statuses.includes('unknown')?'unknown':'pass';
    result.reason=result.status==='unknown'?layer+'-distance-unresolved':result.status==='fail'?layer+'-distance-outside-rule':item?'mapped-'+layer+'-within-rule':'complete-radius-clear';
    return result;
  }
  const assess=(dataset,parcel,rule)=>assessMappedPolygons(dataset,parcel,rule,{kind:'surface_water'});
  return {...createClient(),createClient,assess,assessMappedPolygons,candidatePointDistance,thresholdStatus,closestEdges:geo.closestEdges,endpoint:base,limits};
});
