const iconPaths={settings:'<circle cx="12" cy="12" r="3"/><path d="M19 13v-2l-2-.5-.6-1.4 1.1-1.8-1.5-1.5-1.8 1.1L12.8 6 12.3 4h-2l-.5 2-1.4.6-1.8-1.1-1.5 1.5 1.1 1.8L5.6 10.2 3.6 10.7v2l2 .5.6 1.4-1.1 1.8 1.5 1.5 1.8-1.1 1.4.6.5 2h2l.5-2 1.4-.6 1.8 1.1 1.5-1.5-1.1-1.8.6-1.4Z"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',moon:'<path d="M20.5 14.5A8.7 8.7 0 0 1 9.5 3.5 8.8 8.8 0 1 0 20.5 14.5Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',layers:'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>','map-pin':'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>','chevron-down':'<path d="m6 9 6 6 6-6"/>',info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',maximize:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>','mouse-pointer':'<path d="m5 3 14 9-7 1-2 7-5-17Z"/>','arrow-right':'<path d="M5 12h14m-6-6 6 6-6 6"/>',external:'<path d="M13 4h7v7m0-7-9 9"/><path d="M20 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h6"/>',check:'<path d="m4 12 5 5L20 6"/>',building:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M8 15h2m4 0h2M10 21v-4h4v4"/>',ruler:'<path d="m3 17 14-14 4 4-14 14-4-4Zm5-5 2 2m2-6 2 2m2-6 2 2"/>',file:'<path d="M5 2h9l5 5v15H5zM14 2v5h5M8 12h8M8 16h8"/>',leaf:'<path d="M20 4c-9 0-16 3-16 11a5 5 0 0 0 5 5c8 0 11-7 11-16ZM5 19c3-4 7-7 12-9"/>',droplet:'<path d="M12 2c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13Z"/>',route:'<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h4a4 4 0 0 1 0 8h-2a4 4 0 0 0 0 8h6"/>',map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',history:'<path d="M3 12a9 9 0 1 0 3-7M3 4v5h5m4-2v5l3 2"/>',square:'<rect x="4" y="4" width="16" height="16" rx="2"/>',hash:'<path d="M9 3 7 21m10-18-2 18M4 9h17M3 15h17"/>',layers2:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m15 9-2 4-4 2 2-4 4-2Z"/>'};
const icon=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[n]||iconPaths.square}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
// Live public services; only these URLs need changing when swapping data providers.
const PLAN_WMS='https://service.pdok.nl/kadaster/ruimtelijke-plannen/wms/v1_0';
const CAD_WMS='https://service.pdok.nl/kadaster/kadastralekaart/wms/v5_0';
const NOVEX_WMS='https://service.pdok.nl/bzk/novexwoningbouwlocaties/wms/v1_0';
const BGT_BASE='https://service.pdok.nl/kadaster/bgt/wmts/v1_0/achtergrondvisualisatie/EPSG:3857/{z}/{x}/{y}.png';
const OFFICIAL='https://omgevingswet.overheid.nl/regels-op-de-kaart/';
const FOCUS={lat:50.853961,lng:5.686554,address:'Maagdendries 49, Maastricht',rd:'176080.7, 318279.8'};
const REGION_BOUNDS=[[50.72,3.3],[53.6,7.23]];
// Each toggle maps to the published WMS layer name used in both map views.
const layerDefs=[
 {id:'zoning',label:'Zoning / Bestemming',icon:'layers2',group:'OFFICIAL PLAN',wms:'enkelbestemming',on:true},
 {id:'double',label:'Dual designations',icon:'square',wms:'dubbelbestemming',on:false},
 {id:'building',label:'Building envelopes',icon:'building',wms:'bouwvlak',on:false},
 {id:'function',label:'Function designations',icon:'grid',wms:'functieaanduiding',on:false},
 {id:'area',label:'Area designations',icon:'map',wms:'gebiedsaanduiding',on:false},
 {id:'dimensions',label:'Dimensions',icon:'ruler',wms:'maatvoering',on:false},
 {id:'planBounds',label:'Plan boundaries',icon:'maximize',wms:'plangebied',on:false},
 {id:'parcels',label:'Cadastral parcels',icon:'hash',group:'GROUND DETAIL',wms:'Perceelvlak',on:true,cad:true},
 {id:'novex',label:'NOVEX major housing sites (limited)',icon:'building',group:'DEVELOPMENT CONTEXT',wms:'novex_woningbouwlocaties',on:false,novex:true}
];
const legendItems=[
 ['agrarisch','Agricultural','#ebf0d2'],['agrarisch met waarden','Agricultural values','#d2e1a5'],['bedrijf','Business','#b45fd2'],['bedrijventerrein','Industrial estate','#c8a0d7'],['bos','Forest','#64aa2d'],['centrum','Centre','#ffc8be'],['cultuur en ontspanning','Culture & leisure','#ff3c82'],['detailhandel','Retail','#ffa096'],['dienstverlening','Services','#f091be'],['gemengd','Mixed use','#ffbe87'],['groen','Green','#28c846'],['horeca','Hospitality','#ff6923'],['infrastructuur','Infrastructure','#cdcdcd'],['kantoor','Office','#ebc3d7'],['maatschappelijk','Civic','#dc9b78'],['natuur','Nature','#82a591'],['recreatie','Recreation','#b9d746'],['sport','Sport','#82c846'],['tuin','Garden','#c8d76e'],['verkeer','Traffic','#cdcdcd'],['ontspanning en vermaak','Leisure','#ff3c82'],['water','Water','#afcde1'],['wonen','Residential','#ffff00'],['woongebied','Residential area','#ffffb4'],['overig','Other','#ebe1eb']
];
const state={map:null,base:null,planLayers:{},detailLayers:{},selected:null,selectedPoint:null,baseMode:'street',request:0,searchResults:[],region:null,municipality:'all',province:'all',boundaryLayer:null,municipalityLayer:null,mapStyle:'clean',perspective:false,perspectiveMap:null,perspectiveReady:false,saved:[]};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function wgs84ToRd(p){const f=.36*(p.lat-52.1551744),l=.36*(p.lng-5.38720621);const x=[[0,1,190094.945],[1,1,-11832.228],[2,1,-114.221],[0,3,-32.391],[1,0,-.705],[3,1,-2.34],[1,3,-.608],[0,2,-.008],[2,3,.148]];const y=[[1,0,309056.544],[0,2,3638.893],[2,0,73.077],[1,2,-157.984],[3,0,59.788],[0,1,.433],[2,2,-6.439],[1,1,-.032],[0,4,.092],[1,4,-.054]];return [155000+x.reduce((sum,[a,b,c])=>sum+c*f**a*l**b,0),463000+y.reduce((sum,[a,b,c])=>sum+c*f**a*l**b,0)];}
function officialPlanLink(id,p){const rd=p?.rd||'';const match=/POINT\(([-0-9.]+) ([-0-9.]+)\)/.exec(rd)||/([-0-9.]+),\s*([-0-9.]+)/.exec(rd);const xy=match?[match[1],match[2]]:p?wgs84ToRd(p).map(value=>value.toFixed(1)):null;const location=xy?`?locatie-stelsel=RD&locatie-x=${encodeURIComponent(xy[0])}&locatie-y=${encodeURIComponent(xy[1])}`:'';return `${OFFICIAL}documenten/${encodeURIComponent(id)}/plekinfo${location}`;}
function infoButton(key,label){return `<button type="button" class="map-info-button" data-info="${esc(key)}" aria-label="About ${esc(label)}" aria-describedby="map-info-tooltip" aria-expanded="false">i</button>`;}
function renderLayers(){let group='';const list=document.getElementById('layer-list');list.innerHTML=layerDefs.map(d=>{let heading='';if(d.group&&d.group!==group){group=d.group;heading=`<div class="layer-group-label">${group}</div>`;}return heading+`<div class="layer-row"><label class="layer-toggle"><span class="layer-symbol">${icon(d.icon)}</span><span class="layer-label">${esc(d.label)}</span><input type="checkbox" data-layer="${d.id}" ${d.on?'checked':''}><span class="switch" aria-hidden="true"></span></label>${infoButton(`layer:${d.id}`,d.label)}</div>`;}).join('');list.querySelectorAll('input').forEach(el=>el.addEventListener('change',()=>{const d=layerDefs.find(x=>x.id===el.dataset.layer);d.on=el.checked;updateLayers();if(d.on&&state.selected?.skippedLayers?.includes(d.id))loadOverlayForSelection(d,state.selected);}));updateLayerCount();}
function updateLayerCount(){document.getElementById('layer-count').textContent=`${layerDefs.filter(x=>x.on).length} active`;}
function renderLegend(){const selected=(state.selected?.primary?.properties?.bestemmingshoofdgroep||'').toLowerCase().trim(),matching=legendItems.find(item=>item[0]===selected);document.getElementById('legend-active').innerHTML=matching?`<span class="legend-color" style="background:${matching[2]}"></span><span class="legend-active-copy"><strong>Selected: ${esc(matching[1])}</strong><small>${esc(matching[0])} · PDOK category</small></span>${infoButton(`legend:${matching[0]}`,matching[1])}`:'<span class="legend-active-empty">Select an area to match its official map category.</span>';document.getElementById('legend').innerHTML=legendItems.map(([dutch,english,color])=>`<div class="legend-item ${selected===dutch?'active':''}" title="${esc(dutch)} · ${esc(english)}"><span class="legend-color" style="background:${color}"></span><span class="legend-name">${esc(english)}<small>${esc(dutch)}</small></span>${infoButton(`legend:${dutch}`,english)}</div>`).join('');renderSymbolLegends();}
function renderSymbolLegends(){const target=document.getElementById('symbol-legends');if(!target)return;const labels={double:'Dual designations',building:'Building envelopes',function:'Function designations',area:'Area designations',dimensions:'Dimensions'};target.innerHTML=layerDefs.filter(d=>d.on&&labels[d.id]).map(d=>`<figure><figcaption>${labels[d.id]}</figcaption><img loading="lazy" src="./legend/legend-${d.wms}.png" alt="PDOK ${labels[d.id]} symbols"></figure>`).join('')||'<p class="section-help">Turn on a plan layer to see its symbols.</p>';}

// Default 2D map: raster plan tiles over a street or BGT background.
function initMap(){
  const map=L.map('map',{zoomControl:false,preferCanvas:true,maxZoom:19,zoomSnap:.5,zoomDelta:1,wheelPxPerZoomLevel:110,wheelDebounceTime:120,fadeAnimation:false,zoomAnimation:true,maxBounds:[[50.5,2.8],[54,7.7]],maxBoundsViscosity:.8}).fitBounds(REGION_BOUNDS,{padding:[24,24]});
  state.map=map;
  L.control.zoom({position:'bottomright'}).addTo(map);
  state.detailLayers.selection=L.layerGroup().addTo(map);
  state.detailLayers.pin=L.layerGroup().addTo(map);
  state.base={
    osm:L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19,updateWhenZooming:false,updateWhenIdle:true,keepBuffer:3}),
    bgt:L.tileLayer(BGT_BASE,{attribution:'© PDOK / Kadaster BGT',minZoom:15,maxZoom:19,updateWhenZooming:false,updateWhenIdle:true,keepBuffer:3}),
    aerial:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri',maxZoom:19,updateWhenZooming:false,updateWhenIdle:true,keepBuffer:3})
  };
  for(const d of layerDefs.filter(d=>d.wms))state.planLayers[d.id]=L.tileLayer.wms(d.novex?NOVEX_WMS:d.cad?CAD_WMS:PLAN_WMS,{layers:d.wms,format:'image/png',transparent:true,version:'1.3.0',opacity:d.id==='parcels'?.85:1,maxZoom:19,updateWhenZooming:false,updateWhenIdle:true,updateInterval:200,keepBuffer:2,attribution:d.novex?'© BZK / PDOK NOVEX':d.cad?'© PDOK / Kadaster':'© PDOK Ruimtelijke plannen'});
  updateBase();updateLayers();updateViewLabel();
  // Zoom changes visibility thresholds, not selection data or the entire sidebar.
  map.on('zoomend',()=>{updateBase();updateViewLabel();updateMapLayers();});
  map.on('click',e=>{if(!window.planviewAdvanced?.drawing&&!window.planviewAdvanced?.suppressClick&&!document.body.classList.contains('pv-measuring'))selectPoint(e.latlng);});
  map.on('mousemove',e=>document.getElementById('coordinates').textContent=`${e.latlng.lat.toFixed(5)}° N, ${e.latlng.lng.toFixed(5)}° E`);
  setTimeout(()=>map.invalidateSize(),50);
}
function updateViewLabel(){const map=state.perspective&&state.perspectiveReady?state.perspectiveMap:state.map;document.getElementById('view-label').textContent=map.getZoom()>=15?'Detailed plankaart':state.municipality!=='all'?'Municipality plan overview':state.province==='all'?'Netherlands plan overview':selectedProvince()?.name+' · PlanView';}
function polygonContains(ring,p,onBoundary){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j];
    if(onBoundary!==undefined){
      const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
      const t=length?Math.max(0,Math.min(1,((p.lng-a[0])*dx+(p.lat-a[1])*dy)/length)):0;
      if(Math.hypot(p.lng-a[0]-t*dx,p.lat-a[1]-t*dy)<1e-10)return onBoundary;
    }
    if((a[1]>p.lat)!==(b[1]>p.lat)&&p.lng<(b[0]-a[0])*(p.lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
function geometryContains(geometry,p,strict=false){
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  // A point on a shared edge (including a hole edge) cannot choose one parcel or designation.
  return polygons.some(rings=>polygonContains(rings[0],p,strict?false:undefined)&&!rings.slice(1).some(hole=>polygonContains(hole,p,strict?true:undefined)));
}
function municipalityAt(p){return state.region?.municipalities.find(m=>p.lat>=m.bounds[0]&&p.lat<=m.bounds[2]&&p.lng>=m.bounds[1]&&p.lng<=m.bounds[3]&&geometryContains(m.geometry,p));}
function inNetherlands(p){return state.region?state.region.provinces.some(province=>p.lat>=province.bounds[0]&&p.lat<=province.bounds[2]&&p.lng>=province.bounds[1]&&p.lng<=province.bounds[3]&&geometryContains(province.geometry,p)):p.lat>=50.7&&p.lat<=53.7&&p.lng>=3.1&&p.lng<=7.3;}
function selectedProvince(){return state.region?.provinces.find(p=>p.code===state.province);}
function selectedRegionBounds(){return selectedProvince()?.bounds||state.region?.country.bounds||[...REGION_BOUNDS[0],...REGION_BOUNDS[1]];}
function boundsOf(b){return [[b[0],b[1]],[b[2],b[3]]];}
function updateBoundaryVisibility(){if(!state.region)return;const overview=state.map.getZoom()>=8&&state.map.getZoom()<13;if(state.municipalityLayer){if(overview&&!state.map.hasLayer(state.municipalityLayer))state.municipalityLayer.addTo(state.map);if(!overview&&state.map.hasLayer(state.municipalityLayer))state.map.removeLayer(state.municipalityLayer);}state.municipalityLayer?.bringToFront();state.boundaryLayer?.bringToFront();state.detailLayers.selection.bringToFront?.();state.detailLayers.pin.bringToFront?.();}
function syncRegionSelectors(){
  const selector=document.getElementById('municipality');
  const municipalities=state.region.municipalities.filter(m=>state.province==='all'||m.province===state.province);
  selector.innerHTML=`<option value="all">${esc(selectedProvince()?.name||'Nederland')} · ${municipalities.length} municipalities</option>`+municipalities.map(m=>`<option value="${esc(m.code)}">${esc(m.name)}</option>`).join('');
  selector.value=state.municipality;document.getElementById('province').value=state.province;
  document.getElementById('region-title').textContent=selectedProvince()?.name||'Nederland';
}
function setMunicipalitySelection(m){
  if(!m)return;
  state.municipality=m.code;state.province=m.province;syncRegionSelectors();updateViewLabel();
}
async function loadRegion(){
  state.region=await fetchDataJSON('./netherlands.json.gz');
  document.getElementById('province').innerHTML='<option value="all">Nederland · 12 provinces</option>'+state.region.provinces.map(p=>`<option value="${esc(p.code)}">${esc(p.name)}</option>`).join('');
  syncRegionSelectors();
  state.municipalityLayer=L.geoJSON({type:'FeatureCollection',features:state.region.municipalities.map(m=>({type:'Feature',geometry:m.geometry,properties:{name:m.name}}))},{style:{color:'#9eead6',weight:1,opacity:.5,fillOpacity:0},interactive:false});
  state.boundaryLayer=L.geoJSON({type:'FeatureCollection',features:state.region.provinces.map(p=>({type:'Feature',geometry:p.geometry,properties:{name:p.name}}))},{style:{color:'#42e4b3',weight:1.5,opacity:.85,fillOpacity:0},interactive:false}).addTo(state.map);
  updateBoundaryVisibility();updatePerspectiveRegion();
}
function selectProvince(code){
  state.province=state.region?.provinces.some(p=>p.code===code)?code:'all';state.municipality='all';
  syncRegionSelectors();navigateToBounds(selectedRegionBounds());updateViewLabel();
  document.dispatchEvent(new Event('planview:regionchange'));
}
function selectMunicipality(code){
  const m=state.region?.municipalities.find(item=>item.code===code);
  if(m)setMunicipalitySelection(m);else{state.municipality='all';syncRegionSelectors();}
  navigateToBounds(m?m.bounds:selectedRegionBounds());updateViewLabel();
  document.dispatchEvent(new Event('planview:regionchange'));
}
function renderWelcome(){document.getElementById('detail-content').innerHTML=`<div class="empty-detail"><span class="empty-symbol">${icon('map')}</span><h2>Explore the Netherlands plankaart</h2><p>Choose a province or municipality, search an address or parcel, or click a plan area. Zoom in for building footprints, parcel lines and the exact planning geometry.</p><button class="source-link" type="button" id="example-button">Explore Maagdendries example ${icon('arrow-right')}</button></div>`;document.getElementById('example-button').onclick=()=>{selectMunicipality('0935');navigateToPoint(FOCUS,17);selectPoint(FOCUS);};}
// Firebase loads its storage gate synchronously in the head. Never fall
// through to the unscoped desktop data if that script failed to initialize.
if(!window.PlanViewAccountStorage&&document.querySelector?.('script[src^="/firebase-auth.js"]'))window.PlanViewAccountStorage=Object.freeze({});
function loadSaved(){
  try{
    const data=JSON.parse((window.PlanViewAccountStorage||localStorage).getItem('planview-saved-v1')||'[]');
    state.saved=Array.isArray(data)?data.filter(item=>Number.isFinite(item?.lat)&&Number.isFinite(item?.lng)):[];
  }catch{state.saved=[];}
  renderSaved();
}
function persistSaved(records=state.saved){
  try{(window.PlanViewAccountStorage||localStorage).setItem('planview-saved-v1',JSON.stringify(records));return true;}
  catch{showToast('This browser could not save the area.');return false;}
}
function samePoint(a,b){return Math.abs(a.lat-b.lat)<.00001&&Math.abs(a.lng-b.lng)<.00001;}
function renderSaved(){const list=document.getElementById('saved-areas');document.getElementById('saved-count').textContent=`${state.saved.length} area${state.saved.length===1?'':'s'}`;list.innerHTML=state.saved.length?state.saved.map(item=>`<div class="saved-area"><button type="button" class="saved-area-main" data-saved="${esc(item.id)}"><strong>${esc(item.label)}</strong><span>${esc(item.designation||'Planning location')} · ${esc(item.municipality||'Nederland')}</span></button><button type="button" class="saved-area-remove" data-remove="${esc(item.id)}" aria-label="Remove ${esc(item.label)}">${icon('x')}</button></div>`).join(''):'<p class="saved-empty">Select a plan area to save it for later review.</p>';list.querySelectorAll('[data-saved]').forEach(button=>button.onclick=()=>{const item=state.saved.find(x=>x.id===button.dataset.saved);if(!item)return;navigateToPoint(item,17);selectPoint({lat:item.lat,lng:item.lng,address:item.label,rd:item.rd});document.getElementById('sidebar').classList.remove('open');});list.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{const next=state.saved.filter(x=>x.id!==button.dataset.remove);if(persistSaved(next)===false)return;state.saved=next;renderSaved();if(state.selected)renderDetails();});}
function saveCurrent(){
  const selected=state.selected;
  if(!selected)return false;
  const p=selected.point;
  if(state.saved.some(item=>samePoint(item,p))){showToast('This area is already saved.');return false;}
  const record=(selected.layers.documents||[]).find(item=>item.identificatie===selected.primary?.properties?.plangebied);
  const snapshot=window.planviewUI?.snapshot?.()||{lat:p.lat,lng:p.lng,label:pointLabel(p),designation:selected.primary?.properties?.naam||'No designation polygon',municipality:selected.municipality?.name||'',plan:record?.naam||''};
  if(!saveCaseRecord({...snapshot,rd:p.rd||''}))return false;
  renderDetails();showToast('Area saved on this device.');return true;
}
function saveCaseRecord(snapshot){
  if(!snapshot||state.saved.some(item=>samePoint(item,snapshot)))return false;
  if(state.saved.length>=30){
    if(window.planviewUI?.offerCaseExport)window.planviewUI.offerCaseExport(snapshot,'limit');
    else showToast('30 cases saved. Export or remove a case before adding another.');
    return false;
  }
  const next=[{...snapshot,id:crypto.randomUUID()},...state.saved];
  if(persistSaved(next)===false){
    window.planviewUI?.offerCaseExport?.(snapshot,'storage');
    return false;
  }
  state.saved=next;renderSaved();
  window.dispatchEvent(new Event('planview-collection-change'));
  return true;
}
function buildCaseBrief(){const selected=state.selected;if(!selected)return '';const p=selected.point,pr=selected.primary?.properties||{},record=(selected.layers.documents||[]).find(item=>item.identificatie===pr.plangebied),pp=selected.parcel?.properties||{};const parcel=pp.perceelnummer?`${pp.AKRKadastraleGemeenteCodeWaarde||''} ${pp.sectie||''} ${pp.perceelnummer}`.trim():'Not returned';const names=([['Dual designations',selected.layers.double],['Function designations',selected.layers.function],['Area designations',selected.layers.area],['Building envelopes',selected.layers.building],['Dimensions',selected.layers.dimensions]]).map(([label,items])=>`${label}: ${[...new Set(featuresAtPoint(items||[],p).filter(item=>item.properties?.plangebied===pr.plangebied).map(item=>item.properties?.naam).filter(Boolean))].join('; ')||'None returned'}`);const rule=pr.verwijzingnaartekst?.split(',')[0]||'Not supplied';return ['PLANVIEW · SPATIAL PLAN RESEARCH BRIEF',`Prepared: ${new Date().toLocaleString('en-GB')}`,...(selected.loadingLayers?['Note: secondary plan overlay queries were still loading when this brief was copied.']:[]),...(selected.skippedLayers?.length?[`Not queried because layer was off: ${selected.skippedLayers.join(', ')}`]:[]),`Location: ${pointLabel(p)}`,`Municipality: ${selected.municipality?.name||'Check source'}`,`Coordinates: ${p.lat.toFixed(6)} N, ${p.lng.toFixed(6)} E`,`Cadastral parcel at point: ${parcel}`,'',`Designation: ${pr.naam||'No designation polygon returned'}`,`Plan: ${record?.naam||planTitle(pr.plangebied||'')}`,`Document type: ${record?.typeplan||pr.typeplan||'Check source'}`,`Legal status in PDOK: ${record?.dossierstatus||pr.planstatus||'Check source'}`,`Plan date: ${record?.datum||pr.datum||'Check source'}`,`IMRO ID: ${pr.plangebied||'No designation source ID returned'}`,...names,'',`Designation rule: ${rule}`,`Official document at this point: ${pr.plangebied?officialPlanLink(pr.plangebied,p):OFFICIAL}`,`Omgevingsloket legal check: ${OFFICIAL}`,'',`Source method: PDOK GetFeatureInfo designation polygon and plan-area document metadata; parcel from PDOK Kadastrale Kaart.`,`Research aid only. Check current Omgevingsplan, supplementary rules and legal effect in Omgevingsloket.`].join('\n');}
async function copyCaseBrief(){try{await navigator.clipboard.writeText(window.planviewUI?.selectedBrief?.()||buildCaseBrief());showToast('Research brief copied.');}catch{showToast('Clipboard unavailable in this browser.');}}
function wireCaseActions(){document.getElementById('save-area')?.addEventListener('click',saveCurrent);document.getElementById('copy-brief')?.addEventListener('click',copyCaseBrief);}
function showToast(message){const toast=document.getElementById('app-toast');toast.textContent=message;toast.hidden=false;clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.hidden=true,3500);}
function navigateToPoint(p,zoom=17){
  // An address/result also opens a pane. A flight can be interrupted by the
  // resulting resize/max-bounds correction, leaving the old national zoom.
  // Commit this explicit destination immediately; later resizes retain it.
  state.map.stop();state.map.setView([p.lat,p.lng],zoom,{animate:false});
  if(state.perspectiveMap){state.perspectiveMap.stop();state.perspectiveMap.jumpTo({center:[p.lng,p.lat],zoom});}
}
function navigateToBounds(bounds){
  // Region selection also resizes the workspace. Commit its bounds before
  // that resize can interrupt a flight, as with explicit point navigation.
  state.map.stop();state.map.fitBounds(boundsOf(bounds),{padding:[30,30],animate:false});
  if(state.perspectiveMap){state.perspectiveMap.stop();state.perspectiveMap.fitBounds([[bounds[1],bounds[0]],[bounds[3],bounds[2]]],{padding:30,duration:0});}
}
function mapOpacity(d,zoom){if(state.mapStyle==='official')return 1;return d.id==='zoning'?(zoom>=15?.34:zoom>=12?.49:.43):d.id==='building'?.48:d.id==='parcels'?.72:d.id==='novex'?.85:.34;}
function perspectiveStyle(){
  const sources={osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'},bgt:{type:'raster',tiles:[BGT_BASE],tileSize:256,attribution:'© PDOK / Kadaster BGT'},aerial:{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,attribution:'Tiles © Esri'},region:{type:'geojson',data:{type:'FeatureCollection',features:[]}},selection:{type:'geojson',data:{type:'FeatureCollection',features:[]}}};
  const layers=[{id:'base-osm',type:'raster',source:'osm'},{id:'base-bgt',type:'raster',source:'bgt',layout:{visibility:'none'}},{id:'base-aerial',type:'raster',source:'aerial',layout:{visibility:'none'}}];
  for(const d of layerDefs.filter(d=>d.wms)){const endpoint=d.novex?NOVEX_WMS:d.cad?CAD_WMS:PLAN_WMS;sources[`source-${d.id}`]={type:'raster',tiles:[`${endpoint}?service=WMS&request=GetMap&version=1.3.0&layers=${encodeURIComponent(d.wms)}&styles=&format=image/png&transparent=true&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256`],tileSize:256,attribution:d.novex?'© BZK / PDOK NOVEX':d.cad?'© PDOK / Kadaster':'© PDOK Ruimtelijke plannen'};layers.push({id:`plan-${d.id}`,type:'raster',source:`source-${d.id}`,layout:{visibility:d.on?'visible':'none'},paint:{'raster-opacity':mapOpacity(d,16),'raster-fade-duration':120}});}
  layers.push({id:'municipality-lines',type:'line',source:'region',filter:['==',['get','kind'],'municipality'],minzoom:8,maxzoom:13,paint:{'line-color':'#9eead6','line-width':1,'line-opacity':.55}},{id:'province-line',type:'line',source:'region',filter:['==',['get','kind'],'province'],paint:{'line-color':'#42e4b3','line-width':2.5,'line-dasharray':[3,2]}},{id:'selected-fill',type:'fill',source:'selection',filter:['==',['get','kind'],'parcel'],paint:{'fill-color':'#116d65','fill-opacity':.045}},{id:'selected-outline',type:'line',source:'selection',filter:['==',['get','kind'],'parcel'],paint:{'line-color':'#116d65','line-width':3}},{id:'selected-pin',type:'circle',source:'selection',filter:['==',['get','kind'],'pin'],paint:{'circle-radius':7,'circle-color':'#74e8c3','circle-stroke-color':'#0e2833','circle-stroke-width':3}});
  return {version:8,sources,layers};
}
// Tilted visualization of the same 2D legal plan data; no height model is invented.
async function initPerspective(){
  const module=await import('./vendor/maplibre-gl.mjs');
  const center=state.map.getCenter();
  const map=new module.Map({container:'perspective-map',style:perspectiveStyle(),center:[center.lng,center.lat],zoom:state.map.getZoom(),pitch:56,bearing:-18,maxBounds:[[2.8,50.5],[7.7,54]],maxPitch:70,canvasContextAttributes:{antialias:true}});
  state.perspectiveMap=map;
  map.addControl(new module.NavigationControl({showCompass:true,visualizePitch:true}),'bottom-right');
  map.on('click',event=>selectPoint({lat:event.lngLat.lat,lng:event.lngLat.lng}));
  map.on('mousemove',event=>document.getElementById('coordinates').textContent=`${event.lngLat.lat.toFixed(5)}° N, ${event.lngLat.lng.toFixed(5)}° E`);
  map.on('zoomend',()=>{updatePerspectiveLayers();updateViewLabel();});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Perspective map style timed out')),20000);map.once('style.load',()=>{clearTimeout(timer);resolve();});});
  state.perspectiveReady=true;updatePerspectiveRegion();updatePerspectiveSelection();updatePerspectiveLayers();map.resize();
}
function updatePerspectiveRegion(){if(!state.perspectiveReady||!state.region)return;const features=state.region.municipalities.map(m=>({type:'Feature',geometry:m.geometry,properties:{kind:'municipality',name:m.name}}));features.push(...state.region.provinces.map(p=>({type:'Feature',geometry:p.geometry,properties:{kind:'province',name:p.name}})));state.perspectiveMap.getSource('region').setData({type:'FeatureCollection',features});}
function updatePerspectiveSelection(){if(!state.perspectiveReady)return;const selected=state.selected,p=selected?.point||state.selectedPoint;const features=[];if(selected?.parcel?.geometry){const f=geoToLatLng(selected.parcel);f.properties={...f.properties,kind:'parcel'};features.push(f);}if(p)features.push({type:'Feature',geometry:{type:'Point',coordinates:[p.lng,p.lat]},properties:{kind:'pin'}});state.perspectiveMap.getSource('selection').setData({type:'FeatureCollection',features});}
function setPerspectiveProperty(map,id,key,value,paint=false){const current=paint?map.getPaintProperty(id,key):map.getLayoutProperty(id,key);if(current!==value){if(paint)map.setPaintProperty(id,key,value);else map.setLayoutProperty(id,key,value);}}
function updatePerspectiveLayers(){if(!state.perspectiveReady||!state.perspective)return;const map=state.perspectiveMap,zoom=map.getZoom(),detailed=zoom>=12,base=state.baseMode==='aerial'?'aerial':state.baseMode==='bgt'&&zoom>=15?'bgt':'osm';for(const name of ['osm','bgt','aerial'])setPerspectiveProperty(map,`base-${name}`,'visibility',name===base?'visible':'none');for(const d of layerDefs.filter(d=>d.wms)){setPerspectiveProperty(map,`plan-${d.id}`,'visibility',d.on&&(d.id==='zoning'||d.id==='novex'||detailed)?'visible':'none');setPerspectiveProperty(map,`plan-${d.id}`,'raster-opacity',mapOpacity(d,zoom),true);}setPerspectiveProperty(map,'municipality-lines','visibility',zoom>=8&&zoom<13?'visible':'none');if(state.perspective){document.getElementById('area-count').textContent=detailed?'PDOK plan layers':'Zoom for fine layers';document.getElementById('basemap-name').textContent=state.baseMode==='aerial'?'Aerial':state.baseMode==='bgt'?'BGT detail':'Street map';}}
async function togglePerspective(){
  if(!state.perspective){
    window.planviewAdvanced?.cancelDrawing?.();
    if(document.body.classList.contains('pv-measuring'))window.planviewUI?.stopMeasure?.();
  }
  const button=document.getElementById('perspective-toggle'),label=document.getElementById('perspective-label'),container=document.getElementById('perspective-map');if(state.perspective){state.perspective=false;const center=state.perspectiveMap.getCenter();state.map.setView([center.lat,center.lng],state.perspectiveMap.getZoom(),{animate:false});container.hidden=true;button.setAttribute('aria-pressed','false');label.textContent='Perspective';state.map.invalidateSize();updateBase();updateLayers();updateViewLabel();return;}button.disabled=true;label.textContent='Loading…';container.hidden=false;try{if(!state.perspectiveMap)await initPerspective();else{const center=state.map.getCenter();state.perspectiveMap.jumpTo({center:[center.lng,center.lat],zoom:state.map.getZoom(),pitch:56,bearing:-18});state.perspectiveMap.resize();}state.perspective=true;button.setAttribute('aria-pressed','true');label.textContent='Top-down';updatePerspectiveLayers();updateViewLabel();showToast(document.documentElement.lang==='de'?'3D-Gebäude erscheinen automatisch. Für Gebäudedetails hineinzoomen.':document.documentElement.lang==='nl'?'3D-gebouwen verschijnen automatisch. Zoom in voor gebouwdetails.':'3D buildings appear automatically. Zoom in for building detail.');}catch(error){container.hidden=true;label.textContent='Perspective';showToast('Perspective view is unavailable here.');console.error(error);}finally{button.disabled=false;}}
function updateBase(){const map=state.map;if(!map)return;const chosen=state.baseMode==='aerial'?state.base.aerial:state.baseMode==='bgt'&&map.getZoom()>=15?state.base.bgt:state.base.osm;for(const base of Object.values(state.base))if(map.hasLayer(base)&&base!==chosen)map.removeLayer(base);if(!map.hasLayer(chosen))chosen.addTo(map);chosen.bringToBack();document.getElementById('basemap-name').textContent=state.baseMode==='aerial'?'Aerial':state.baseMode==='bgt'?'BGT detail':'Street map';updatePerspectiveLayers();}
function updateLayers(){updateLayerCount();renderSymbolLegends();updateMapLayers();}
function updateMapLayers(){const map=state.map;if(!map)return;const detailed=map.getZoom()>=12;for(const d of layerDefs.filter(d=>d.wms)){const layer=state.planLayers[d.id],visible=d.on&&(d.id==='zoning'||d.id==='novex'||detailed);if(visible&&!map.hasLayer(layer))layer.addTo(map);if(!visible&&map.hasLayer(layer))map.removeLayer(layer);const opacity=mapOpacity(d,map.getZoom());if(layer.options.opacity!==opacity)layer.setOpacity(opacity);}updateBoundaryVisibility();document.getElementById('area-count').textContent=detailed?'PDOK plan layers':'Zoom for fine layers';updatePerspectiveLayers();}
function mercator(p){const r=6378137;return [r*p.lng*Math.PI/180,r*Math.log(Math.tan(Math.PI/4+p.lat*Math.PI/360))];}
function featureUrl(endpoint,layer,p,format='application/json; subtype=geojson',count=30){const [x,y]=mercator(p);const half=95;const params=new URLSearchParams({service:'WMS',version:'1.3.0',request:'GetFeatureInfo',layers:layer,query_layers:layer,CRS:'EPSG:3857',bbox:`${x-half},${y-half},${x+half},${y+half}`,width:'512',height:'512',i:'256',j:'256',feature_count:String(count),info_format:format});return `${endpoint}?${params}`;}
function parseCollections(raw,layer){
  // PDOK can concatenate collections. Every object must parse, including the last one.
  const all=[];let start=-1,depth=0,inString=false,slash=false,collections=0;
  const invalid=()=>{throw new Error('Invalid or incomplete PDOK feature collection');};
  function buildingGeometry(geometry){
    const polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:null;
    return Array.isArray(polygons)&&polygons.length&&polygons.every(rings=>Array.isArray(rings)&&rings.length&&rings.every(ring=>
      Array.isArray(ring)&&ring.length>=4&&ring.every(xy=>Array.isArray(xy)&&Number.isFinite(xy[0])&&Number.isFinite(xy[1]))&&
      ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1]));
  }
  for(let i=0;i<raw.length;i++){
    const c=raw[i];
    if(start<0){if(/\s/.test(c))continue;if(c!=='{')invalid();start=i;depth=1;continue;}
    if(inString){if(slash)slash=false;else if(c==='\\')slash=true;else if(c==='"')inString=false;continue;}
    if(c==='"'){inString=true;continue;}
    if(c==='{')depth++;
    else if(c==='}'&&--depth===0){
      const data=JSON.parse(raw.slice(start,i+1)),features=data.features;
      if(data.type!=='FeatureCollection'||!Array.isArray(features)||
         ['numberReturned','numberMatched','totalFeatures'].some(k=>k in data&&data[k]!==features.length)||
         (data.links!=null&&(!Array.isArray(data.links)||data.links.some(link=>link?.rel==='next'))))invalid();
      for(const feature of features){
        if(feature?.type!=='Feature'||(layer==='Bebouwingvlak'&&!buildingGeometry(feature.geometry)))invalid();
        all.push(feature);
      }
      collections++;start=-1;
    }
  }
  if(start>=0||!collections)invalid();
  return all;
}
// A point query asks PDOK which official geometries and documents intersect the click.
function linkedRequest(signal){const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timeout=setTimeout(abort,12000);return {signal:controller.signal,done(){clearTimeout(timeout);signal?.removeEventListener('abort',abort);}};}
async function fetchFeatures(endpoint,layer,p,signal){const request=linkedRequest(signal);try{const res=await fetch(featureUrl(endpoint,layer,p),{signal:request.signal});if(!res.ok)throw new Error(`PDOK ${res.status}`);return parseCollections(await res.text(),layer);}finally{request.done();}}
async function fetchPlanRecords(p,signal){const request=linkedRequest(signal);let raw;try{const res=await fetch(featureUrl(PLAN_WMS,'plangebied',p,'text/plain',100),{signal:request.signal});if(!res.ok)throw new Error(`PDOK ${res.status}`);raw=await res.text();}finally{request.done();}return raw.split(/\n  Feature \d+:\s*\n/).slice(1).map(block=>{const record={};for(const line of block.split('\n')){const m=/^    ([a-zA-Z0-9_]+) = '(.*)'$/.exec(line);if(m)record[m[1]]=m[2];}return record;}).filter(x=>x.identificatie);}
function shortPause(signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(new DOMException('Aborted','AbortError'));const abort=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},350);signal.addEventListener('abort',abort,{once:true});});}
async function fetchZoning(p,signal){let first;try{first=await fetchFeatures(PLAN_WMS,'enkelbestemming',p,signal);}catch(error){if(signal.aborted)throw error;}if(first?.length)return first;await shortPause(signal);return fetchFeatures(PLAN_WMS,'enkelbestemming',p,signal);}
function pointLabel(p){return p.address||`${p.lat.toFixed(5)}° N, ${p.lng.toFixed(5)}° E`;}
function planTitle(id){if(id==='NL.IMRO.0935.bpNutsbedrijven-oh01')return 'Nutsbedrijven';if(id==='NL.IMRO.0935.bpMtrichtNoordwest-vg01')return 'Maastricht Noordwest';const tail=(id||'').split('.').pop().replace(/-(vg|oh|ow|va|vs)\d+$/i,'').replace(/^bp/i,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Za-z])([0-9])/g,'$1 $2');return tail||'Local spatial plan';}
function choosePrimary(features,p){return [...featuresAtPoint(features,p)].sort((a,b)=>{const score=p=>(p.historisch==='0'?100:0)+(p.planstatus==='onherroepelijk'?30:p.planstatus==='vastgesteld'?20:0)+(p.typeplan==='bestemmingsplan'?10:0)+(p.plangebied?5:0);return score(b.properties||{})-score(a.properties||{});})[0];}
function geoToLatLng(feature){if(!feature?.geometry)return null;const unproject=coords=>{const p=L.CRS.EPSG3857.unproject(L.point(coords[0],coords[1]));return [p.lng,p.lat];};const geometry=feature.geometry;const mapCoords=c=>typeof c[0]==='number'?unproject(c):c.map(mapCoords);return {type:'Feature',properties:feature.properties||{},geometry:{type:geometry.type,coordinates:mapCoords(geometry.coordinates)}};}
function featuresAtPoint(features,p){return features.filter(feature=>{const geo=geoToLatLng(feature);return geo&&['Polygon','MultiPolygon'].includes(geo.geometry.type)&&geometryContains(geo.geometry,p,true);});}
function parcelAtPoint(features,p){return features.find(feature=>{const geo=geoToLatLng(feature);return geo&&['Polygon','MultiPolygon'].includes(geo.geometry.type)&&geometryContains(geo.geometry,p,true);});}
// Selection marks the cadastral parcel. The full designation remains source context in selected.primary/layers.
function drawSelection(primary,parcel,p){const group=state.detailLayers.selection;group.clearLayers();if(parcel?.geometry){const geo=geoToLatLng(parcel);if(geo)L.geoJSON(geo,{interactive:false,style:{color:'#116d65',weight:3,fillColor:'#116d65',fillOpacity:.045}}).addTo(group);}const pin=state.detailLayers.pin;pin.clearLayers();if(p)L.circleMarker([p.lat,p.lng],{radius:7,color:'#0e2833',weight:3,fillColor:'#74e8c3',fillOpacity:1}).addTo(pin);updatePerspectiveSelection();}
async function selectPoint(p){
  window.planviewRulesSearch?.selectionChanged(p);
  state.selectionAbort?.abort();
  const selectionAbort=new AbortController();state.selectionAbort=selectionAbort;
  const ticket=++state.request;
  state.selected=null;state.selectedPoint=inNetherlands(p)?p:null;
  window.PlanViewDesktop?.clearSelection?.();drawSelection(null,null,state.selectedPoint);
  if(!inNetherlands(p)){
    const [title,description]=({
      nl:['Buiten Nederland','Kies een locatie binnen Nederland.'],
      de:['Außerhalb der Niederlande','Wähle einen Ort innerhalb der Niederlande.']
    })[document.documentElement.lang]||['Outside the Netherlands','Choose a location inside the Netherlands boundary.'];
    document.getElementById('detail-content').innerHTML=`<div class="empty-detail"><span class="empty-symbol">${icon('map')}</span><h2>${title}</h2><p>${description}</p></div>`;
    return;
  }
  const inspectionLayers=layerDefs.filter(d=>d.id==='zoning'||d.id==='parcels');
  if(inspectionLayers.some(d=>!d.on)){
    inspectionLayers.forEach(d=>{d.on=true;});
    document.querySelectorAll('[data-layer="zoning"],[data-layer="parcels"]').forEach(el=>{el.checked=true;});
    updateLayers();
  }
  const municipality=municipalityAt(p);
  if(municipality)setMunicipalitySelection(municipality);
  state.selectedPoint=p;
  const loadingText=({de:['Standort wird geprüft…','Festsetzung, Flurstück und amtliche Quellen werden geladen.'],nl:['Locatie wordt gecontroleerd…','Bestemming, perceel en officiële bronnen worden geladen.']})[document.documentElement.lang]||['Checking this location…','Loading designation, parcel and official sources.'];
  document.getElementById('detail-content').innerHTML=`<div class="empty-detail pv-location-loading" role="status"><span class="empty-symbol">${icon('compass')}</span><h2>${esc(loadingText[0])}</h2><p>${esc(loadingText[1])}</p><div class="pv-progress" role="progressbar" aria-label="${esc(loadingText[0])}"><span></span></div></div>`;
  // Resolve the clicked designation, its plan record and parcel before optional rule overlays.
  const coreRequests=[['zoning',PLAN_WMS,'enkelbestemming'],['parcel',CAD_WMS,'Perceelvlak']];
  const coreResults=await Promise.allSettled([
    ...coreRequests.map(async([key,url,layer])=>[key,await (key==='zoning'?fetchZoning(p,selectionAbort.signal):fetchFeatures(url,layer,p,selectionAbort.signal))]),
    fetchPlanRecords(p,selectionAbort.signal).then(records=>['documents',records])
  ]);
  if(ticket!==state.request)return;
  const layers={};
  for(const result of coreResults)if(result.status==='fulfilled')layers[result.value[0]]=result.value[1];
  const primary=choosePrimary(layers.zoning||[],p);
  const parcel=parcelAtPoint(layers.parcel||[],p);
  const overlayIds=['double','building','function','area','dimensions'];
  const overlayDefs=layerDefs.filter(d=>overlayIds.includes(d.id));
  const activeOverlays=overlayDefs.filter(d=>d.on);
  const skippedLayers=overlayDefs.filter(d=>!d.on).map(d=>d.id);
  const selected={point:p,primary,parcel,layers,municipality,signal:selectionAbort.signal,zoningFailed:coreResults[0].status==='rejected',failed:coreResults.filter(result=>result.status==='rejected').length,loadingLayers:true,pendingLayers:activeOverlays.map(d=>d.id),skippedLayers};
  state.selected=selected;
  drawSelection(primary,parcel,p);
  renderDetails();renderLegend();
  document.getElementById('detail-panel').scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  // A slow response must not reopen an inspector the user has left.
  if(window.innerWidth<=900&&(!window.planviewUI||window.planviewUI.view==='inspect'))document.getElementById('detail-panel').classList.add('open');
  // Load enabled secondary rule layers after the primary source is already visible.
  const overlayResults=await Promise.allSettled(activeOverlays.map(async d=>[d.id,await fetchFeatures(PLAN_WMS,d.wms,p,selectionAbort.signal)]));
  if(ticket!==state.request||state.selected!==selected)return;
  for(const result of overlayResults){if(result.status==='fulfilled')selected.layers[result.value[0]]=result.value[1];else selected.failed++;}
  const completedIds=new Set(activeOverlays.map(d=>d.id));
  selected.pendingLayers=selected.pendingLayers.filter(id=>!completedIds.has(id));
  selected.skippedLayers=overlayDefs.filter(d=>!d.on&&!selected.layers[d.id]).map(d=>d.id);
  selected.loadingLayers=selected.pendingLayers.length>0;
  const scrollTop=document.getElementById('detail-panel').scrollTop;
  renderDetails();document.getElementById('detail-panel').scrollTop=scrollTop;
}

async function loadOverlayForSelection(layer,selected){
  if(!selected||selected.layers[layer.id]||selected.pendingLayers.includes(layer.id))return;
  selected.pendingLayers.push(layer.id);selected.loadingLayers=true;
  const ticket=state.request;renderDetails();
  try{selected.layers[layer.id]=await fetchFeatures(PLAN_WMS,layer.wms,selected.point,selected.signal);}catch{selected.failed++;}
  if(ticket!==state.request||state.selected!==selected)return;
  selected.pendingLayers=selected.pendingLayers.filter(id=>id!==layer.id);
  selected.skippedLayers=layerDefs.filter(d=>['double','building','function','area','dimensions'].includes(d.id)&&!d.on&&!selected.layers[d.id]).map(d=>d.id);
  selected.loadingLayers=selected.pendingLayers.length>0;
  const scrollTop=document.getElementById('detail-panel').scrollTop;
  renderDetails();document.getElementById('detail-panel').scrollTop=scrollTop;
}

function valueRow(label,value){return `<div class="metric"><div class="metric-label">${esc(label)}</div><div class="metric-value">${esc(value||'—')}</div></div>`;}
function uniqueFeatures(arr){const seen=new Set();return (arr||[]).filter(f=>{const k=`${f.properties?.plangebied}|${f.properties?.naam}`;if(seen.has(k))return false;seen.add(k);return true;});}
// The detail panel presents the geometry-linked plan first and other documents separately.
function renderDetails(){const s=state.selected;if(!s)return;const p=s.point,pr=s.primary?.properties||{},sourceId=pr.plangebied||'',planRecord=(s.layers.documents||[]).find(d=>d.identificatie===sourceId),title=planRecord?.naam||planTitle(sourceId),pp=s.parcel?.properties||{},parcelName=pp.perceelnummer?`${pp.AKRKadastraleGemeenteCodeWaarde||''} ${pp.sectie||''} ${pp.perceelnummer}`.trim():'No parcel returned';const status=planRecord?.dossierstatus||pr.dossierstatus||pr.planstatus||'Check official source';const sourceDate=planRecord?.datum||pr.datum;const date=sourceDate?new Date(`${sourceDate}T00:00:00`).toLocaleDateString(({de:'de-DE',nl:'nl-NL'}[document.documentElement.lang]||'en-GB'),{day:'numeric',month:'short',year:'numeric'}):'Check official source';const url=sourceId?officialPlanLink(sourceId,p):OFFICIAL;const parcelMatch=/\(([A-Z0-9]+)\)\s+([A-Z])\s+(\d+)/.exec(p.name||'');const searchedParcel=parcelMatch?`${parcelMatch[1]} ${parcelMatch[2]} ${parcelMatch[3]}`:null;const parcelConflict=searchedParcel&&parcelName!==searchedParcel;const txt=pr.verwijzingnaartekst?.split(',')[0];const d=featuresAtPoint(s.layers.double||[],p).filter(f=>f.properties?.plangebied===sourceId);const f=featuresAtPoint(s.layers.function||[],p).filter(f=>f.properties?.plangebied===sourceId);const a=featuresAtPoint(s.layers.area||[],p).filter(f=>f.properties?.plangebied===sourceId);const m=featuresAtPoint(s.layers.dimensions||[],p).filter(f=>f.properties?.plangebied===sourceId);const b=featuresAtPoint(s.layers.building||[],p).filter(f=>f.properties?.plangebied===sourceId);const ruleParts=[['Dual designations',d],['Function designations',f],['Area designations',a],['Dimensions',m],['Building envelopes',b]].filter(([,v])=>v.length);const overlayNames=({de:{double:'Zusatzfestsetzungen',building:'Baufenster',function:'Funktionsfestsetzungen',area:'Gebietsfestsetzungen',dimensions:'Maßangaben'},nl:{double:'Dubbelbestemmingen',building:'Bouwvlakken',function:'Functieaanduidingen',area:'Gebiedsaanduidingen',dimensions:'Maatvoeringen'}})[document.documentElement.lang]||{double:'Dual designations',building:'Building envelopes',function:'Function designations',area:'Area designations',dimensions:'Dimensions'};const overlayText=({de:['Zusätzliche Planregeln werden geladen…','Ausgeschaltete Ebenen nicht abgefragt: ','Aktiviere die jeweilige Ebene, um ihre Daten einzubeziehen.'],nl:['Aanvullende planregels laden…','Niet opgevraagd omdat de lagen uitstaan: ','Schakel de betreffende laag in om de gegevens mee te nemen.']})[document.documentElement.lang]||['Loading additional plan rules…','Not queried while switched off: ','Turn on the relevant layer to include its data.'];const featureStatus=s.loadingLayers?`<p class="secondary-intro pv-loading" role="status">${esc(overlayText[0])}</p>`:'';const skippedNote=s.skippedLayers?.length?`<p class="secondary-intro">${esc(overlayText[1])}${s.skippedLayers.map(id=>esc(overlayNames[id]||id)).join(', ')}. ${esc(overlayText[2])}</p>`:'';const requestWarning=s.failed?'<p class="source-warning">Some map details could not be loaded. Verify the complete rules in the official portal.</p>':'';const featureRows=ruleParts.map(([label,arr])=>`<div class="official-feature-group"><div class="official-feature-label">${label} <span>${arr.length}</span></div>${uniqueFeatures(arr).slice(0,4).map(x=>`<div class="official-feature-row"><span>${esc(x.properties?.naam||label)}</span>${x.properties?.verwijzingnaartekst?`<a href="${esc(x.properties.verwijzingnaartekst.split(',')[0])}" target="_blank" rel="noopener noreferrer" aria-label="Open official rule">${icon('external')}</a>`:''}</div>`).join('')}</div>`).join('');const authority=planRecord?.naamoverheid||s.municipality?.name||'';const otherDocs=(s.layers.documents||[]).filter(d=>d.identificatie!==sourceId&&(!authority||d.naamoverheid?.replace(/^gemeente /i,'')===authority.replace(/^gemeente /i,'')));const facetDocs=otherDocs.filter(d=>/facet|parkeer|short stay/i.test(d.naam||'')).slice(0,4);const hiddenCount=otherDocs.length-facetDocs.length;const facetHtml=facetDocs.map(d=>`<div class="secondary-item"><div><strong>${esc(d.naam)}</strong><span>${esc(d.typeplan||'Plan')} · possible supplementary rule · ${esc(d.planstatus||'status to verify')}</span></div><a href="${esc(officialPlanLink(d.identificatie,p))}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(d.naam)}">${icon('external')}</a></div>`).join('');const target=document.getElementById('detail-content');
const locale=document.documentElement.lang;
const msg=(en,nl,de)=>locale==='de'?de:locale==='nl'?nl:en;
const exact=new Set(featuresAtPoint(s.layers.zoning||[],p));
const neighbors=(s.layers.zoning||[]).filter(feature=>!exact.has(feature)&&['Polygon','MultiPolygon'].includes(feature.geometry?.type));
const names=[...new Set(neighbors.map(feature=>feature.properties?.naam).filter(Boolean))];
const nearby=names.length?`<p class="secondary-intro">${msg('Nearby or on the boundary, unconfirmed at this point','Nabij of op de grens, op dit punt niet bevestigd','In der Nähe oder auf der Grenze, am Punkt unbestätigt')}: ${names.map(name=>esc(name)).join(', ')}</p>`:'';
if(!s.primary){
  const failed=!!s.zoningFailed;
  const localDocs=(s.layers.documents||[]).filter(doc=>(doc.gemeentecode===s.municipality?.code||doc.identificatie?.startsWith(`NL.IMRO.${s.municipality?.code}.`))&&/bestemmingsplan|beheersverordening|inpassingsplan|uitwerkingsplan|wijzigingsplan/i.test(doc.typeplan||'')).sort((a,b)=>(b.historisch==='0')-(a.historisch==='0')).slice(0,4);
  const links=localDocs.map(doc=>`<div class="secondary-item"><div><strong>${esc(doc.naam)}</strong><span>${esc(doc.typeplan)} · ${esc(doc.planstatus||'status to verify')} · ${esc(doc.identificatie)}</span></div><a href="${esc(officialPlanLink(doc.identificatie,p))}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(doc.naam)}">${icon('external')}</a></div>`).join('');
  const title=failed?msg('Plan map temporarily unavailable','Plankaart tijdelijk niet beschikbaar','Plankarte vorübergehend nicht geladen'):msg('No designation returned','Geen bestemming teruggegeven','Keine Festsetzung zurückgegeben');
  const explanation=failed?msg('The official zoning query failed. This does not mean the site has no designation. Please retry the point query.','De officiële bestemmingsvraag is mislukt. Dat betekent niet dat hier geen bestemming geldt. Probeer de puntvraag opnieuw.','Die amtliche Nutzungsabfrage ist fehlgeschlagen. Das bedeutet nicht, dass hier keine Festsetzung gilt. Bitte die Punktabfrage erneut versuchen.'):msg('PDOK returned no designation geometry for this exact point. This may be a boundary or data gap; check the official rules before drawing a conclusion.','PDOK gaf voor dit exacte punt geen bestemmingsgeometrie terug. Dit kan een grens- of gegevenslacune zijn; controleer de officiële regels.','PDOK hat für genau diesen Punkt keine Festsetzungsgeometrie geliefert. Das kann an einer Plan- oder Datenlücke liegen; bitte die amtlichen Regeln prüfen.');
  const parcelText=pp.perceelnummer?`<p class="secondary-intro">${esc(msg('Cadastral parcel','Kadastraal perceel','Flurstück'))}: ${esc(parcelName)}</p>`:'';
  target.innerHTML=`<div class="empty-detail"><span class="empty-symbol">${icon('map')}</span><h2>${title}</h2><p>${explanation}</p>${nearby}${parcelText}${links?`<div style="margin-top:18px">${links}</div>`:''}<div class="detail-actions"><button type="button" class="detail-action" id="retry-plan">${icon('refresh')} ${msg('Retry plan query','Planvraag opnieuw proberen','Planabfrage erneut versuchen')}</button><a class="source-link" href="${OFFICIAL}" target="_blank" rel="noopener noreferrer">${msg('Open Omgevingsloket','Open Omgevingsloket','Omgevingsloket öffnen')} ${icon('external')}</a></div><div class="detail-actions"><button type="button" class="detail-action" id="save-area">${icon('map-pin')} ${msg('Save area','Locatie bewaren','Gebiet speichern')}</button><button type="button" class="detail-action" id="copy-brief">${icon('file')} ${msg('Copy case brief','Dossiernotitie kopiëren','Fallnotiz kopieren')}</button></div></div>`;
  document.getElementById('retry-plan').onclick=()=>selectPoint(p);
  wireCaseActions();return;
}
const matched=!!sourceId&&!!planRecord;
const sourceLabel=matched?'Primary applicable source':msg('Plan map reference','Verwijzing op de plankaart','Verweis der Plankarte');
const verification=matched?`${icon('check')} GEOMETRY + DOCUMENT MATCH`:msg('Geometry matched · document unconfirmed','Geometrie bevestigd · document niet bevestigd','Geometrie bestätigt · Dokument unbestätigt');
const basis=matched?`The PDOK designation geometry at this exact point carries document ID <strong>${esc(sourceId)}</strong>. That direct feature-to-document link determines the primary zoning source shown here.`:msg('The map polygon contains this point. No matching plan document was confirmed.','Dit punt ligt in het kaartvlak. Er is geen bijbehorend plandocument bevestigd.','Der Punkt liegt in der Kartenfläche. Ein zugehöriges Plandokument wurde nicht bestätigt.');
target.innerHTML=`<div class="detail-inner"><div class="detail-top"><div class="detail-overline"><span>OFFICIAL PLAN FEATURE</span><button id="close-details" title="Close details" aria-label="Close details">${icon('x')}</button></div><div class="detail-title-row"><div class="area-symbol" style="background:#72e4c5">${icon('map')}</div><div><h2>${esc(pr.naam||'Designation')}</h2><div class="detail-location">${esc(pointLabel(p))}</div></div></div><div class="tag-row"><span class="tag tag-primary">${esc(pr.bestemmingshoofdgroep||'ZONING').toUpperCase()}</span><span class="tag tag-outline">PDOK PLAN MAP</span></div><div class="detail-actions"><button type="button" class="detail-action ${state.saved.some(item=>samePoint(item,p))?'saved':''}" id="save-area">${icon('map-pin')} ${state.saved.some(item=>samePoint(item,p))?'Saved':'Save area'}</button><button type="button" class="detail-action" id="copy-brief">${icon('file')} Copy case brief</button></div><p class="case-note">For planning research · saved locations stay in this browser.</p></div><section class="detail-section"><h3>What intersects this point</h3><div class="metric-grid">${valueRow('Primary designation',pr.naam)}${valueRow('Cadastral parcel',parcelName)}${valueRow('Municipality',s.municipality?.name||planRecord?.naamoverheid)}${valueRow('Plan status',pr.planstatus)}${valueRow('Plan date',date)}</div>${nearby}${parcelConflict?`<p class="source-warning">The search index names ${esc(searchedParcel)}, while the current cadastral map returns ${esc(parcelName)} at this point. Confirm the parcel boundary in the official cadastre.</p>`:''}</section><section class="detail-section"><h3>${sourceLabel}</h3><div class="source-card"><div class="source-eyebrow">${verification}</div><h4>${esc(title)}</h4><div class="source-sub">${esc(planRecord?.typeplan||pr.typeplan||'Spatial plan')} · ${esc(planRecord?.naamoverheid||s.municipality?.name||'Municipality to verify')}</div><dl class="source-facts"><div><dt>Legal status</dt><dd>${esc(status)}</dd></div><div><dt>Plan date</dt><dd>${esc(date)}</dd></div><div style="grid-column:1/-1"><dt>IMRO document ID</dt><dd>${esc(sourceId)}</dd></div></dl><a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open in Omgevingsloket ${icon('external')}</a></div><button type="button" class="why-button" id="why-button" aria-expanded="false">Why this source? ${icon('chevron-down')}</button><div id="why-content" class="why-content" hidden><p>${basis}</p><p>Other instruments and supplementary rules may also apply. Use the Omgevingsloket link for the complete current legal position.</p></div></section><section class="detail-section"><h3>Plan features at this point</h3><p class="secondary-intro">These shapes and labels come from the published spatial-plan map. Select a rule link to read its original text.</p><div class="official-feature-group"><div class="official-feature-label">Designation</div><div class="official-feature-row"><span>${esc(pr.naam)}</span>${txt?`<a href="${esc(txt)}" target="_blank" rel="noopener noreferrer" aria-label="Open zoning rule">${icon('external')}</a>`:''}</div></div>${featureRows||(!s.loadingLayers?'<p class="secondary-intro">No additional plan features returned at this point.</p>':'')}${featureStatus}${skippedNote}${requestWarning}</section><section class="detail-section"><h3>Geometry and provenance</h3><div class="provenance-row"><strong>Designation polygon</strong><span>PDOK Ruimtelijke plannen · ${esc(pr.identificatie||'feature')} · ${esc(sourceId)}</span></div><div class="provenance-row"><strong>Parcel outline</strong><span>PDOK Kadastrale Kaart · ${esc(parcelName)}${pp.identificatieLokaalID?' · '+esc(pp.identificatieLokaalID):''}</span></div><div class="provenance-row"><strong>Buildings and streets</strong><span>${state.baseMode==='bgt'&&(state.perspective?state.perspectiveMap.getZoom():state.map.getZoom())>=15?'PDOK BGT detailed background':state.baseMode==='aerial'?'Esri World Imagery':'OpenStreetMap street basemap'}</span></div></section><section class="detail-section"><h3>Other documents</h3><p class="secondary-intro">Potentially supplementary documents are separated from the plan that supplies this designation.</p>${facetHtml}${hiddenCount>0?`<div class="secondary-item"><div><strong>${hiddenCount} other municipality document${hiddenCount===1?'':'s'} de-emphasized</strong><span>No direct source link to this designation. Review legal effect in the official portal.</span></div></div>`:''}<a class="source-link" href="${OFFICIAL}" target="_blank" rel="noopener noreferrer">Check all rules at this location ${icon('external')}</a></section></div>`;document.getElementById('why-button').onclick=()=>{const el=document.getElementById('why-content');el.hidden=!el.hidden;document.getElementById('why-button').setAttribute('aria-expanded',String(!el.hidden));};document.getElementById('close-details').onclick=()=>document.getElementById('detail-panel').classList.remove('open');wireCaseActions();}
function parseWkt(s){const m=/POINT\(([-0-9.]+) ([-0-9.]+)\)/.exec(s||'');return m?{lng:Number(m[1]),lat:Number(m[2])}:null;}
// Search returns a location; source ranking still happens only after the point query.
async function searchOfficial(q,signal){
  const parcelQuery=/\b[A-Z]{2,4}\d{2}\b/i.test(q)||/\b[A-Z]\s*\d{3,6}\b/i.test(q);
  const params=new URLSearchParams({q,rows:'12'});if(parcelQuery)params.set('fq','type:perceel');
  const response=await fetch(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?${params}`,{signal});
  if(!response.ok)throw new Error('Location search unavailable');
  const data=await response.json();
  return (data.response?.docs||[]).map(d=>({...parseWkt(d.centroide_ll),name:d.weergavenaam,type:d.type,municipality:d.gemeentenaam,rd:d.centroide_rd})).filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lng)&&inNetherlands(x)).slice(0,8);
}
function initSearch(){
  const input=document.getElementById('search'),box=document.getElementById('search-results');let timer=0,ticket=0,request=null;
  const message=(en,nl,de)=>({en,nl,de})[document.documentElement.lang]||en;
  const cancel=()=>{clearTimeout(timer);++ticket;request?.abort();request=null;box.setAttribute('aria-busy','false');};
  input.addEventListener('input',()=>{
    cancel();const q=input.value.trim(),n=ticket;state.searchResults=[];box.replaceChildren();box.hidden=true;
    if(q.length<3)return;
    timer=setTimeout(async()=>{
      request=new AbortController();box.hidden=false;box.setAttribute('aria-busy','true');
      const loading=message('Searching official addresses…','Officiële adressen zoeken…','Amtliche Adressen werden gesucht…');
      box.innerHTML=`<div class="pv-address-state pv-loading" role="status">${esc(loading)}<div class="pv-progress" role="progressbar" aria-label="${esc(loading)}"><span></span></div></div>`;
      try{
        const found=await searchOfficial(q,request.signal);if(n!==ticket)return;state.searchResults=found;
        box.innerHTML=found.length?found.map((x,i)=>`<button type="button" class="search-result" data-result="${i}"><strong>${esc(x.name)}</strong><small>PDOK · ${esc(x.type)} · ${esc(x.municipality||'Nederland')}</small></button>`).join(''):`<div class="pv-address-state" role="status">${esc(message('No Netherlands result found. Try an address or parcel number.','Geen resultaat in Nederland. Probeer een adres of perceelnummer.','Kein Treffer in den Niederlanden. Adresse oder Flurstücksnummer versuchen.'))}</div>`;
        box.querySelectorAll('[data-result]').forEach(el=>el.onclick=()=>chooseSearch(Number(el.dataset.result)));
      }catch(error){if(n!==ticket||error.name==='AbortError')return;box.innerHTML=`<div class="pv-address-state" role="status">${esc(message('Address search unavailable. You can select a point on the map.','Adreszoeken niet beschikbaar. Kies een punt op de kaart.','Adresssuche nicht verfügbar. Du kannst einen Punkt auf der Karte wählen.'))}</div>`;}
      finally{if(n===ticket){box.setAttribute('aria-busy','false');request=null;}}
    },280);
  });
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!box.hidden){const first=box.querySelector('[data-result]');if(first){e.preventDefault();chooseSearch(Number(first.dataset.result));}}if(e.key==='Escape'){cancel();box.hidden=true;}});
  input.addEventListener('planview-address-picked',cancel);
  document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap')){cancel();box.hidden=true;}});
}
function chooseSearch(index){const p=state.searchResults[index];if(!p)return;document.getElementById('search').dispatchEvent(new Event('planview-address-picked'));document.getElementById('search').value=p.name;document.getElementById('search-results').hidden=true;const m=municipalityAt(p);if(m)setMunicipalitySelection(m);navigateToPoint(p,17);selectPoint({...p,address:p.name});}
function wireControls(){
  document.getElementById('theme-toggle').onclick=()=>{const light=document.body.classList.toggle('theme-light');document.body.classList.toggle('theme-dark',!light);document.getElementById('theme-toggle').innerHTML=icon(light?'sun':'moon');};
  document.getElementById('fit-city').onclick=()=>selectMunicipality(state.municipality);
  document.getElementById('municipality').onchange=e=>selectMunicipality(e.target.value);
  document.getElementById('province').onchange=e=>selectProvince(e.target.value);
  document.getElementById('basemap-toggle').onclick=()=>{const modes=['street','bgt','aerial'];state.baseMode=modes[(modes.indexOf(state.baseMode)+1)%modes.length];updateBase();if(state.selected){const panel=document.getElementById('detail-panel'),scroll=panel.scrollTop;renderDetails();panel.scrollTop=scroll;}};
  document.getElementById('render-toggle').onclick=()=>{state.mapStyle=state.mapStyle==='clean'?'official':'clean';document.getElementById('render-mode-label').textContent=state.mapStyle==='clean'?'Clean view':'Official ink';document.getElementById('render-toggle').setAttribute('aria-pressed',String(state.mapStyle==='official'));updateLayers();showToast(state.mapStyle==='official'?'Full PDOK layer opacity.':'Reduced overlay opacity for a clearer view.');};
  document.getElementById('perspective-toggle').onclick=togglePerspective;
  document.getElementById('reset-filters').onclick=()=>{for(const d of layerDefs)d.on=['zoning','double','building','function','area','dso','parcels'].includes(d.id);document.querySelectorAll('[data-layer]').forEach(el=>el.checked=layerDefs.find(d=>d.id===el.dataset.layer).on);updateLayers();};
  document.getElementById('mobile-layers').onclick=()=>document.getElementById('sidebar').classList.add('open');
  document.getElementById('close-layers').onclick=()=>document.getElementById('sidebar').classList.remove('open');
  document.getElementById('mobile-details').onclick=()=>document.getElementById('detail-panel').classList.add('open');
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing)return;
    const searchShortcut=(event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k';
    if(!searchShortcut&&event.key!=='Escape')return;
    if(searchShortcut)event.preventDefault();
    if(document.querySelector('dialog[open],#services-dialog:not([hidden])'))return;
    if(searchShortcut){
      document.getElementById('search').focus();
      return;
    }
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('detail-panel').classList.remove('open');
    document.getElementById('search-results').hidden=true;
  });
}
function init(){loadSaved();renderLayers();renderLegend();initMap();wireControls();initSearch();renderWelcome();loadRegion().catch(()=>{document.getElementById('municipality').innerHTML='<option value="all">Boundary source unavailable</option>';});}
window.addEventListener('load',init);
window.addEventListener('planview-storage-change',loadSaved);
