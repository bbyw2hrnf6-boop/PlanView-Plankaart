/* Whole-parcel screening against PDOK BRK, BAG, TOP10NL and Natura 2000.
 * WGS84 GeoJSON in/out. Areas and distances are screening measurements, not
 * cadastral boundary surveys. Topology: vendored polygon-clipping 0.15.7 (MIT).
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./vendor/polygon-clipping.umd.min.js') : root.polygonClipping);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlanViewParcelScreen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (clip) {
  'use strict';
  const endpoints = Object.freeze({
    parcel: 'https://api.pdok.nl/kadaster/brk-kadastrale-kaart/ogc/v1/collections/perceel',
    buildings: 'https://api.pdok.nl/kadaster/bag/ogc/v2/collections/pand',
    natura2000: 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000'
  });
  const rad = Math.PI / 180, earth = 6371008.8;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const aborted = signal => { if (signal?.aborted) { const error = new Error('Screening cancelled'); error.name = 'AbortError'; throw error; } };
  const geometryOf = feature => feature?.type === 'Feature' ? feature.geometry : feature;
  function polygons(input) {
    const g = geometryOf(input), value = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null;
    if (!Array.isArray(value) || !value.length || !value.every(polygon => Array.isArray(polygon) && polygon.length && polygon.every(ring => Array.isArray(ring) && ring.length >= 4 && ring.every(p => Array.isArray(p) && finite(p[0]) && finite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)))) throw new Error('Invalid WGS84 polygon geometry');
    return value;
  }
  function bbox(input) {
    const result = [Infinity, Infinity, -Infinity, -Infinity];
    for (const polygon of polygons(input)) for (const ring of polygon) for (const p of ring) {
      result[0] = Math.min(result[0], p[0]); result[1] = Math.min(result[1], p[1]);
      result[2] = Math.max(result[2], p[0]); result[3] = Math.max(result[3], p[1]);
    }
    return result;
  }
  function onSegment(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    if (!length) return Math.hypot(p[0] - a[0], p[1] - a[1]) < 1e-10;
    return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length < 1e-10 && p[0] >= Math.min(a[0], b[0]) - 1e-10 && p[0] <= Math.max(a[0], b[0]) + 1e-10 && p[1] >= Math.min(a[1], b[1]) - 1e-10 && p[1] <= Math.max(a[1], b[1]) + 1e-10;
  }
  // 0 outside, 1 strict interior, 2 boundary. Holes never count as parcel land.
  function ringRelation(p, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i]; if (onSegment(p, a, b)) return 2;
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside ? 1 : 0;
  }
  function pointRelation(point, input) {
    const p = Array.isArray(point) ? point : [point.lng, point.lat]; let boundary = false;
    for (const polygon of polygons(input)) {
      const outer = ringRelation(p, polygon[0]); if (outer === 2) { boundary = true; continue; } if (!outer) continue;
      let inHole = false;
      for (const hole of polygon.slice(1)) { const relation = ringRelation(p, hole); if (relation === 2) boundary = true; if (relation) inHole = true; }
      if (!inHole) return 1;
    }
    return boundary ? 2 : 0;
  }
  function areaCoordinates(coords) {
    let result = 0;
    for (const polygon of coords) for (let r = 0; r < polygon.length; r++) {
      const ring = polygon[r]; let sum = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[i][0] - ring[j][0]) * rad * (2 + Math.sin(ring[j][1] * rad) + Math.sin(ring[i][1] * rad));
      result += (r ? -1 : 1) * Math.abs(sum * earth * earth / 2);
    }
    return Math.max(0, result);
  }
  const area = input => areaCoordinates(polygons(input));
  function intersectionArea(a, b) { return areaCoordinates(clip.intersection(polygons(a), polygons(b))); }
  function overlap(parcel, features, onIntersection) {
    let merged = [], complete = true; const ids = []; let count = 0;
    for (const feature of features || []) {
      try {
        const intersection = clip.intersection(polygons(parcel), polygons(feature));
        if (intersection.length) {
          const areaM2=areaCoordinates(intersection);
          if (areaM2<=0) continue;
          merged = merged.length ? clip.union(merged, intersection) : intersection;
          ids.push(feature.id || feature.properties?.identificatie || feature.properties?.identificatie_lokaal_id || ''); count++;
          if (onIntersection) onIntersection(feature,intersection,areaM2);
        }
      } catch { complete = false; }
    }
    const areaM2 = areaCoordinates(merged), denominator = area(parcel);
    return { areaM2, coveragePct: denominator > 0 ? Math.min(100, areaM2 / denominator * 100) : null, count, ids, valid: complete };
  }
  function project(p, center) { return [(p[0] - center[0]) * rad * earth * Math.cos(center[1] * rad), (p[1] - center[1]) * rad * earth]; }
  function segments(input, center) {
    const out = [];
    for (const polygon of polygons(input)) for (const ring of polygon) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = project(ring[j], center), b = project(ring[i], center); if (a[0] !== b[0] || a[1] !== b[1]) out.push([a, b]); }
    return out;
  }
  function pointSegmentSquared(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = dx || dy ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) : 0; return (p[0] - a[0] - t * dx) ** 2 + (p[1] - a[1] - t * dy) ** 2; }
  function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function segmentSquared(a, b, c, d) {
    if (Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) <= Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) && Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) <= Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1])) && cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return 0;
    return Math.min(pointSegmentSquared(a, c, d), pointSegmentSquared(b, c, d), pointSegmentSquared(c, a, b), pointSegmentSquared(d, a, b));
  }
  // Closest points on two projected segments, including a real crossing or
  // collinear endpoint. Called only for the winning segment pair.
  function witness(a,b,c,d) {
    const u=[b[0]-a[0],b[1]-a[1]],v=[d[0]-c[0],d[1]-c[1]],det=u[0]*v[1]-u[1]*v[0];
    if(det!==0){
      const offset=[c[0]-a[0],c[1]-a[1]],t=(offset[0]*v[1]-offset[1]*v[0])/det,r=(offset[0]*u[1]-offset[1]*u[0])/det;
      if(t>=0&&t<=1&&r>=0&&r<=1){const p=[a[0]+t*u[0],a[1]+t*u[1]];return [p,p];}
    }
    const foot=(p,x,y)=>{
      const dx=y[0]-x[0],dy=y[1]-x[1],t=Math.max(0,Math.min(1,((p[0]-x[0])*dx+(p[1]-x[1])*dy)/(dx*dx+dy*dy)));
      return [x[0]+t*dx,x[1]+t*dy];
    };
    const pairs=[[a,foot(a,c,d)],[b,foot(b,c,d)],[foot(c,a,b),c],[foot(d,a,b),d]];
    const squared=([p,q])=>(p[0]-q[0])**2+(p[1]-q[1])**2;
    return pairs.reduce((best,pair)=>squared(pair)<squared(best)?pair:best);
  }
  function closestEdges(a, b, withWitness=true) {
    const pa=polygons(a),pb=polygons(b),method='local-metric-polygon-distance';
    // Containment covers disjoint boundaries with overlapping interiors.
    const inside=pa.find(p=>pointRelation(p[0][0],b))||pb.find(p=>pointRelation(p[0][0],a));
    if(inside){
      if(!withWitness)return 0;
      const [lng,lat]=inside[0][0];return {distanceM:0,from:{lat,lng},to:{lat,lng},method};
    }
    const bounds=bbox(a),center=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2],aa=segments(a,center),bb=segments(b,center);
    let minimum=Infinity,winning=null;
    search:for(const [u,v] of aa)for(const [w,x] of bb){
      const dx=Math.max(0,Math.min(u[0],v[0])-Math.max(w[0],x[0]),Math.min(w[0],x[0])-Math.max(u[0],v[0]));
      const dy=Math.max(0,Math.min(u[1],v[1])-Math.max(w[1],x[1]),Math.min(w[1],x[1])-Math.max(u[1],v[1]));
      if(dx*dx+dy*dy>=minimum)continue;
      const squared=segmentSquared(u,v,w,x);
      if(squared<minimum){minimum=squared;if(withWitness)winning=[u,v,w,x];}
      if(minimum===0)break search;
    }
    if(!withWitness)return Math.sqrt(minimum);
    if(!winning)throw new Error('Empty polygon boundary');
    const geographic=p=>({lat:center[1]+p[1]/(rad*earth),lng:center[0]+p[0]/(rad*earth*Math.cos(center[1]*rad))});
    const [from,to]=witness(...winning);
    return {distanceM:Math.sqrt(minimum),from:geographic(from),to:geographic(to),method};
  }
  function distance(a,b){return closestEdges(a,b,false);}
  function expand(bounds, meters) {
    // Conservative pads throughout the Netherlands, including 50 km buffers.
    const dy = meters / 110000, maxLatitude = Math.max(Math.abs(bounds[1] - dy), Math.abs(bounds[3] + dy));
    const dx = meters / (110000 * Math.cos(maxLatitude * rad));
    return [bounds[0] - dx, bounds[1] - dy, bounds[2] + dx, bounds[3] + dy];
  }
  const sourceId = feature => String(feature.id ?? feature.properties?.identificatie ?? feature.properties?.identificatie_lokaal_id ?? '');
  const campingUrl = 'https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections';
  const boxesMeet = (a, b) => a[0] <= b[2] && a[1] <= b[3] && a[2] >= b[0] && a[3] >= b[1];
  function isExistingBuildingStatus(value) {
    const status = String(value || '').trim();
    if (/^(Pand in gebruik(?: \(niet ingemeten\))?|Pand buiten gebruik|Verbouwing pand)$/i.test(status)) return true;
    if (/^(Pand gesloopt|Niet gerealiseerd pand|Bouwvergunning verleend|Pand ten onrechte opgevoerd)$/i.test(status)) return false;
    return null;
  }
  // Pick a point on a horizontal interior interval. A centroid can fall into a
  // courtyard, and a footprint's first vertex may lie on the adjacent parcel.
  function interiorPoint(input) {
    const parts = [...polygons(input)].sort((a, b) => areaCoordinates([b]) - areaCoordinates([a]));
    for (const coordinates of parts) {
      const shape = {type:'Polygon', coordinates};
      const ys = [...new Set(coordinates.flat().map(p => p[1]))].sort((a,b) => a-b);
      const mid = (ys[0] + ys[ys.length-1]) / 2;
      const slices = ys.slice(1).map((y,i) => (y+ys[i])/2).sort((a,b) => Math.abs(a-mid)-Math.abs(b-mid));
      for (const lat of slices) {
        const crossings = [];
        for (const ring of coordinates) for (let i=1; i<ring.length; i++) {
          const a=ring[i-1], b=ring[i];
          if ((a[1]>lat)!==(b[1]>lat)) crossings.push(a[0]+(lat-a[1])*(b[0]-a[0])/(b[1]-a[1]));
        }
        crossings.sort((a,b) => a-b);
        let width=0, point=null;
        for (let i=0; i+1<crossings.length; i+=2) {
          const span=crossings[i+1]-crossings[i], candidate={lng:(crossings[i]+crossings[i+1])/2,lat};
          if (span>width && pointRelation(candidate,shape)===1) {point=candidate; width=span;}
        }
        if (point) return point;
      }
    }
    return null;
  }
  function closedGeometry(input) {
    return polygons(input).every(polygon=>polygon.every(ring=>ring[0][0]===ring[ring.length-1][0] && ring[0][1]===ring[ring.length-1][1])) && area(input)>0;
  }
  function campingIndex(manifest, records) {
    if (!Array.isArray(manifest.camping) || !Array.isArray(records)) throw new Error('Invalid TOP10NL camping snapshot');
    const expected = new Set(manifest.camping.map(record=>record.id));
    const seen = new Set(), regions = [];
    const bounds = String(manifest.bbox||'').split(',').map(Number);
    let complete = manifest.coverage==='European Netherlands' && bounds.length===4 && bounds.every(finite) &&
      bounds[0]<bounds[2] && bounds[1]<bounds[3] && Number.isFinite(Date.parse(manifest.retrieved)) &&
      manifest.sourceCounts?.functioneel_gebied_vlak>0 && manifest.sourceCounts?.functioneel_gebied_multivlak>0 &&
      expected.size>0 && expected.size===manifest.camping.length && expected.size===records.length;
    for (const record of records) {
      try {
        if (!record.id || !expected.has(record.id) || seen.has(record.id)) complete=false;
        seen.add(record.id);
        if (!closedGeometry(record.geometry)) {complete=false; continue;}
        regions.push({record, bounds:bbox(record.geometry)});
      } catch {complete=false;}
    }
    return {regions, bounds, complete, retrieved:manifest.retrieved || null};
  }
  function campingOverlap(parcel, index, checkedAt) {
    const parcelBox=bbox(parcel), [w,s,e,n]=index.bounds;
    const inCoverage = parcelBox[0]>=w && parcelBox[1]>=s && parcelBox[2]<=e && parcelBox[3]<=n;
    const candidates=index.regions.filter(region=>boxesMeet(region.bounds,parcelBox)).map(({record})=>({type:'Feature',id:record.id,geometry:record.geometry,properties:record}));
    const areas=[];
    const measured=overlap(parcel,candidates,(feature,intersection,areaM2)=>{
      const record=feature.properties;
      areas.push({id:record.id,name:record.name,kind:record.type,areaM2,sourceUrl:record.sourceUrl,sourceDate:record.sourceDate});
    });
    const complete=index.complete && inCoverage && measured.valid;
    return {state:complete?'checked':'partial',complete,intersects:areas.length?true:complete?false:null,
      areaM2:measured.areaM2,count:areas.length,areas,reason:!inCoverage?'outside-camping-snapshot-coverage':!complete?'incomplete-camping-snapshot':'',
      source:{dataset:'PDOK TOP10NL',url:campingUrl,collectionUrl:campingUrl,snapshotRetrievedAt:index.retrieved,checkedAt}};
  }
  function unknown(reason, source) { return { state: 'unknown', complete: false, reason, source }; }
  function createClient(settings = {}) {
    const requestFetch = settings.fetch || ((...args) => fetch(...args)), now = settings.now || (() => Date.now()), cache = new Map();
    const maxPages = settings.maxPages ?? 4, pageSize = settings.pageSize ?? 1000, timeoutMs = settings.timeoutMs ?? 15000, ttl = settings.cacheTtlMs ?? 600000;
    const loadData=settings.loadData || ((url,options)=>fetchDataJSON(url,options));
    let campingSnapshot=null;
    function loadCamping(signal) {
      aborted(signal);
      if (!campingSnapshot) {
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeoutMs);
        const load=async()=>{
          const manifest=await loadData('data/netherlands_context.json.gz',{signal:controller.signal});
          const path=manifest.geometryFiles?.camping;
          if (!/^data\/context\/camping-[a-f0-9]{16}\.json\.gz$/.test(path)) throw new Error('TOP10NL camping geometry unavailable');
          return campingIndex(manifest,await loadData(path,{signal:controller.signal}));
        };
        const pending=load().finally(()=>clearTimeout(timer));
        campingSnapshot=pending;
        pending.catch(()=>{if(campingSnapshot===pending)campingSnapshot=null;});
      }
      if (!signal) return campingSnapshot;
      // One cancelled parcel must not abort the shared download for all peers.
      const pending=campingSnapshot;
      return new Promise((resolve,reject)=>{
        const cancel=()=>reject(new DOMException('Screening cancelled','AbortError'));
        signal.addEventListener('abort',cancel,{once:true});
        pending.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
      });
    }
    async function json(url, signal) {
      aborted(signal);
      const cached = cache.get(url); if (cached && now() - cached.time < ttl) return cached.value;
      const controller = new AbortController(), cancel = () => controller.abort(signal.reason), timer = setTimeout(() => controller.abort(), timeoutMs);
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        const response = await requestFetch(url, { signal: controller.signal, headers: { Accept: 'application/geo+json, application/json' } });
        if (!response.ok) throw new Error(`PDOK HTTP ${response.status}`);
        const length = Number(response.headers?.get?.('content-length') || 0); if (length > 40000000) throw new Error('PDOK response exceeds screening limit');
        const value = await response.json(); aborted(signal);
        cache.set(url, { time: now(), value }); if (cache.size > 100) cache.delete(cache.keys().next().value);
        return value;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
    }
    async function collection(kind, signal) { try { const data = await json(endpoints[kind] + '?f=json', signal); return data.updated || null; } catch { return null; } }
    async function features(kind, bounds, signal) {
      const limit = kind === 'parcel' ? Math.min(pageSize, 100) : pageSize;
      const first = `${endpoints[kind]}/items?bbox=${bounds.join(',')}&limit=${limit}&f=json`, urls = [], out = [], seen = new Set();
      let next = first, complete = false, reason = '', responseTimestamp = null, expectedTotal = null, anonymousCount = 0;
      const featureIds = new Set();
      const updateTask = collection(kind, signal);
      for (let page = 0; next && page < maxPages; page++) {
        aborted(signal); if (seen.has(next)) { reason = 'repeated-page'; break; } seen.add(next); urls.push(next);
        let data;
        try { data = await json(next, signal); } catch (error) { aborted(signal); reason = error.message; break; }
        if (!Array.isArray(data.features)) { reason = 'invalid-response'; break; }
        out.push(...data.features); responseTimestamp = data.timeStamp || data.timestamp || responseTimestamp;
        for (const feature of data.features) { const id = sourceId(feature); if (id) featureIds.add(id); else anonymousCount++; }
        if (finite(data.numberMatched) && data.numberMatched >= 0) expectedTotal = Math.max(expectedTotal ?? 0, data.numberMatched);
        const link = data.links?.find(link => link.rel === 'next');
        if (link) {
          try { const url = new URL(link.href, next), allowed = new URL(endpoints[kind] + '/items'); if (url.origin !== allowed.origin || url.pathname !== allowed.pathname) throw new Error('invalid-next-link'); next = url.href; } catch { reason = 'invalid-next-link'; break; }
        } else {
          // An explicit total takes precedence over a short final page. Count
          // distinct features: repeated IDs across pages cannot fill a gap.
          complete = expectedTotal !== null ? featureIds.size + anonymousCount >= expectedTotal : data.features.length < limit;
          if (!complete) reason = expectedTotal !== null ? 'matched-count-incomplete' : 'page-limit-without-total'; next = null;
        }
      }
      if (next && !reason) reason = 'page-budget';
      const source = { dataset: kind === 'parcel' ? 'BRK Kadastrale Kaart' : kind === 'buildings' ? 'BAG pand' : 'Natura 2000 (RVO)', collectionUrl: endpoints[kind], url: first, urls, checkedAt: new Date(now()).toISOString(), updatedAt: await updateTask, responseTimestamp };
      const unique = [...new Map(out.map((feature, i) => [sourceId(feature) || `row:${i}`, feature])).values()];
      return { features: unique, complete, reason, source };
    }
    async function inspect(point, options = {}) {
      const signal = options.signal, evidence = { checkedAt: new Date(now()).toISOString(), parcel: unknown('not-checked'), buildings: unknown('parcel-unresolved'), envelope: unknown('parcel-unresolved'), natura2000: unknown('parcel-unresolved'), camping:unknown('parcel-unresolved') };
      if (!finite(point?.lng) || !finite(point?.lat) || point.lng < 2 || point.lng > 9 || point.lat < 49 || point.lat > 55) { evidence.parcel = unknown('location-outside-screening-extent'); return evidence; }
      aborted(signal);
      let data;
      try { data = await features('parcel', expand([point.lng, point.lat, point.lng, point.lat], 1), signal); } catch (error) { aborted(signal); evidence.parcel = unknown(error.message); return evidence; }
      let invalid = false; const containing = [], boundary = [];
      for (const feature of data.features) { try { const relation = pointRelation(point, feature); if (relation === 1) containing.push(feature); if (relation === 2) boundary.push(feature); } catch { invalid = true; } }
      if (!data.complete || invalid || containing.length !== 1 || boundary.length) { evidence.parcel = unknown(!data.complete ? data.reason : invalid ? 'invalid-parcel-geometry' : boundary.length ? 'point-on-parcel-boundary' : containing.length > 1 ? 'ambiguous-parcel' : 'no-parcel-at-point', data.source); return evidence; }
      const feature = containing[0], p = feature.properties || {}, geometryAreaM2 = area(feature), registered = p.kadastrale_grootte_waarde;
      if (!(geometryAreaM2 > 0)) { evidence.parcel = unknown('zero-area-parcel', data.source); return evidence; }
      const parcel = evidence.parcel = { state: 'checked', complete: true, id: sourceId(feature), localId: p.identificatie_lokaal_id || null, label: [p.akr_kadastrale_gemeente_code_waarde, p.sectie, p.perceelnummer].filter(v => v != null).join(' '), geometry: feature.geometry, bbox: bbox(feature), areaM2: finite(registered) && registered > 0 ? registered : geometryAreaM2, geometryAreaM2, areaMethod: finite(registered) && registered > 0 ? 'registered' : 'geometry', registeredAt: p.tijdstip_registratie || p.begin_geldigheid || null, source: { ...data.source, featureId: sourceId(feature), featureUrl: `${endpoints.parcel}/items/${encodeURIComponent(sourceId(feature))}?f=json` } };
      const bounds = parcel.bbox, requested = options.criteria;
      const needExisting = !requested || requested.requireExistingBuilding === true;
      const needBuildings = needExisting || finite(requested.maxBuildingCoveragePercent) || options.includePlannedBuildings === true;
      const needEnvelope = !requested || finite(requested.minEnvelopeAreaM2) || finite(requested.minEnvelopePercent);
      const needNatura = !requested || requested.excludeNatura2000 === true || finite(requested.minNaturaDistanceKm);
      const buildingTask = (async () => {
        if (!needBuildings) return unknown('not-requested');
        const result = await features('buildings', bounds, signal), eligible = [], planned = [];
        let statusUnknown = false, invalidGeometry=false, existingUncertain=false, plannedInvalid=false;
        for (const item of result.features) {
          const status = String(item.properties?.status || '').trim();
          const existing=isExistingBuildingStatus(status);
          if (options.includePlannedBuildings === true && /^Bouwvergunning verleend$/i.test(status)) {
            try {
              if (!closedGeometry(item)) throw Error('Invalid planned building geometry');
              const overlapAreaM2=intersectionArea(feature,item),id=sourceId(item),identifier=String(item.properties.identificatie||id);
              if (overlapAreaM2>0) planned.push({id,bagId:/^\d{16}$/.test(identifier)?identifier:null,status,overlapAreaM2,
                registeredAt:item.properties.tijdstip_registratie||item.properties.begin_geldigheid||null,
                checkedAt:result.source.checkedAt,sourceUpdatedAt:result.source.updatedAt,
                sourceUrl:id?`${endpoints.buildings}/items/${encodeURIComponent(id)}?f=json`:result.source.url});
            } catch {plannedInvalid=true;}
          }
          if (existing===true || /^Bouw gestart$/i.test(status)) {
            try {if (closedGeometry(item)) eligible.push(item); else invalidGeometry=true;}
            catch {invalidGeometry=true;}
          }
          else if (existing===null) {
            try {if (!closedGeometry(item) || intersectionArea(feature,item)>0) statusUnknown=true;}
            catch {statusUnknown=true;}
          }
        }
        let best=null, existingUnion=[];
        const existingIds=[];
        const measured=overlap(feature,eligible,(item,intersection,overlapAreaM2)=>{
          if (!needExisting) return;
          const status=item.properties.status;
          if (isExistingBuildingStatus(status)!==true) {existingUncertain=true;return;}
          const id=sourceId(item),identifier=String(item.properties.identificatie||id);
          existingIds.push(id);
          existingUnion=existingUnion.length?clip.union(existingUnion,intersection):intersection;
          const containsPoint=pointRelation(point,item)===1;
          if (!best || containsPoint&&!best.containsPoint ||
              containsPoint===best.containsPoint && (overlapAreaM2>best.overlapAreaM2 || overlapAreaM2===best.overlapAreaM2 && id<best.id)) {
            best={id,bagId:/^\d{16}$/.test(identifier)?identifier:null,status,overlapAreaM2,containsPoint,intersection,geometry:item.geometry,
              sourceUrl:id?`${endpoints.buildings}/items/${encodeURIComponent(id)}?f=json`:result.source.url};
          }
        });
        const complete=result.complete && measured.valid && !invalidGeometry && !statusUnknown;
        const record={state:complete?'checked':'partial',complete,areaM2:measured.areaM2,coveragePct:measured.coveragePct,count:measured.count,ids:measured.ids,
          reason:result.reason || (invalidGeometry||!measured.valid?'invalid-building-geometry':statusUnknown?'unknown-building-status':''),source:result.source};
        if (options.includePlannedBuildings === true) {
          record.plannedBuildings=planned.slice(0,100);
          record.plannedBuildingsComplete=result.complete&&!plannedInvalid&&planned.length<=100;
        }
        if (needExisting) {
          const certain=complete&&!existingUncertain;
          record.existing={present:existingIds.length?true:certain?false:null,complete:certain,ids:existingIds,count:existingIds.length,areaM2:areaCoordinates(existingUnion),
            reason:record.reason||(existingUncertain?'construction-in-progress':'')};
          record.representativeBuilding=null;
          if (best) {
            const {containsPoint,intersection,...building}=best;
            const inside=containsPoint?{lat:point.lat,lng:point.lng}:interiorPoint({type:'MultiPolygon',coordinates:intersection});
            if (inside && pointRelation(inside,feature)===1 && pointRelation(inside,best.geometry)===1) record.representativeBuilding={...building,point:inside};
          }
        }
        return record;
      })();
      const envelopeTask = (async () => {
        if (!needEnvelope) return unknown('not-requested');
        const result = options.getEnvelopeFeatures ? await options.getEnvelopeFeatures(parcel) : { features: options.envelopeFeatures || [], complete: options.envelopeComplete === true, sourceUpdated: options.envelopeSourceUpdated };
        aborted(signal); const measured = overlap(feature, result?.features || []), complete = result?.complete === true && measured.valid;
        return { state: complete ? 'checked' : 'partial', complete, areaM2: measured.areaM2, coveragePct: measured.coveragePct, count: measured.count, sourceIds: measured.ids, reason: complete ? '' : 'incomplete-envelope-coverage', source: { dataset: 'PDOK Ruimtelijke plannen bouwvlak', url: result?.sourceUrl || 'https://service.pdok.nl/kadaster/ruimtelijke-plannen/wms/v1_0', updatedAt: result?.sourceUpdated || null, checkedAt: new Date(now()).toISOString(), planId: result?.sourceId || null } };
      })();
      const naturaTask = (async () => {
        if (!needNatura) return unknown('not-requested');
        const requested = options.criteria?.minNaturaDistanceKm;
        const radiusM = Math.max(1000, finite(requested) ? Math.min(50000, Math.max(0, requested) * 1000) : 0);
        // 1% plus one metre ensures complete data can establish the requested
        // minimum despite the local metric approximation at large distances.
        const guaranteedRadiusM = radiusM * 1.01 + 1, queryRadiusM = radiusM * 1.02 + 2, result = await features('natura2000', expand(bounds, queryRadiusM), signal);
        let minimum = Infinity, invalid = false; const areas = [];
        for (const item of result.features) {
          aborted(signal);
          try { const meters = distance(feature, item); if (!finite(meters)) throw new Error('Invalid distance'); minimum = Math.min(minimum, meters); areas.push({ id: sourceId(item), name: item.properties?.naam_n2k || 'Natura 2000', protection: item.properties?.beschermin || '', status: item.properties?.status || '', distanceM: meters, intersects: meters === 0, url: `${endpoints.natura2000}/items/${encodeURIComponent(sourceId(item))}?f=json` }); } catch { invalid = true; }
        }
        const complete = result.complete && !invalid, intersects = minimum === 0 ? true : complete ? false : null;
        // A returned area's distance is globally nearest only within the
        // completely queried radius. Otherwise record a lower bound.
        const exactWithinSearch = complete && minimum <= guaranteedRadiusM;
        return { state: complete ? 'checked' : 'partial', complete, coverage: 'Netherlands', intersects, minDistanceM: exactWithinSearch || minimum === 0 ? minimum : null, observedDistanceM: finite(minimum) ? minimum : null, distanceLowerBoundM: complete ? Math.min(guaranteedRadiusM, minimum) : null, searchRadiusM: guaranteedRadiusM, areas: areas.sort((a, b) => a.distanceM - b.distanceM), reason: result.reason || (invalid ? 'invalid-natura-geometry' : ''), source: result.source };
      })();
      const campingTask=(async()=>{
        if (!requested?.excludeMappedCamping) return unknown('not-requested');
        try {
          const index=await loadCamping(signal); aborted(signal);
          return campingOverlap(feature,index,evidence.checkedAt);
        } catch(error) {
          aborted(signal);
          return unknown('PDOK TOP10NL camping snapshot unavailable: '+error.message,{dataset:'PDOK TOP10NL',url:campingUrl,checkedAt:evidence.checkedAt});
        }
      })();
      const results = await Promise.allSettled([buildingTask, envelopeTask, naturaTask, campingTask]); aborted(signal);
      for (let i = 0; i < results.length; i++) { const key = ['buildings', 'envelope', 'natura2000', 'camping'][i], result = results[i]; evidence[key] = result.status === 'fulfilled' ? result.value : unknown(result.reason?.message || 'service-unavailable'); }
      return evidence;
    }
    return { inspect, clearCache: () => {cache.clear();campingSnapshot=null;} };
  }
  function evaluate(evidence, criteria = {}) {
    const checks = [], add = (key, status, actual, expected) => checks.push({ key, status, actual: actual ?? null, expected });
    const metric = (key, record, name, operator) => {
      const expected = criteria[key]; if (!finite(expected)) return;
      const actual = record?.[name], known = finite(actual), passed = known && (operator === 'min' ? actual >= expected : actual <= expected);
      // Incomplete intersection lists yield lower bounds: useful to pass a
      // minimum or fail a maximum, never the reverse.
      const status = !known ? 'unknown' : passed ? record.complete || operator === 'min' ? 'pass' : 'unknown' : record.complete || operator === 'max' ? 'fail' : 'unknown';
      add(key, status, actual, expected);
    };
    metric('parcelMinAreaM2', evidence?.parcel, 'areaM2', 'min'); metric('parcelMaxAreaM2', evidence?.parcel, 'areaM2', 'max');
    metric('minEnvelopeAreaM2', evidence?.envelope, 'areaM2', 'min'); metric('minEnvelopePercent', evidence?.envelope, 'coveragePct', 'min'); metric('maxBuildingCoveragePercent', evidence?.buildings, 'coveragePct', 'max');
    const existing=evidence?.buildings?.existing, camping=evidence?.camping;
    if (criteria.requireExistingBuilding) add('requireExistingBuilding',existing?.present===true?'pass':existing?.present===false&&existing.complete?'fail':'unknown',existing?.present,true);
    if (criteria.excludeMappedCamping) add('excludeMappedCamping',camping?.intersects===true?'fail':camping?.intersects===false&&camping.complete?'pass':'unknown',camping?.intersects,false);
    const nature = evidence?.natura2000;
    if (criteria.excludeNatura2000) add('excludeNatura2000', nature?.intersects === true ? 'fail' : nature?.intersects === false && nature.complete ? 'pass' : 'unknown', nature?.intersects, false);
    if (finite(criteria.minNaturaDistanceKm)) {
      const minimum = criteria.minNaturaDistanceKm * 1000, observed = nature?.observedDistanceM ?? nature?.minDistanceM, lower = nature?.distanceLowerBoundM;
      // Distances use a local projection. Keep a narrow uncertainty band near
      // non-zero thresholds instead of claiming survey-grade precision.
      const margin = Math.max(1, minimum * .005);
      const fail = finite(observed) && observed < minimum - margin || minimum > 0 && nature?.intersects === true;
      const pass = finite(lower) && lower >= minimum + margin || minimum === 0 && nature?.complete;
      add('minNaturaDistanceKm', fail ? 'fail' : pass ? 'pass' : 'unknown', finite(observed) ? observed / 1000 : finite(lower) ? lower / 1000 : null, criteria.minNaturaDistanceKm);
    }
    const failed = checks.filter(c => c.status === 'fail').map(c => c.key), missing = checks.filter(c => c.status === 'unknown').map(c => c.key);
    return { pass: !failed.length, status: failed.length ? 'fail' : missing.length ? 'unknown' : 'pass', failed, missing, unknown: missing, checks };
  }
  const client = createClient();
  return { inspect: client.inspect, clearCache: client.clearCache, evaluate, createClient, endpoints, isExistingBuildingStatus, geometry: { area, bbox, overlap, intersectionArea, distance, closestEdges, pointRelation, interiorPoint } };
});
