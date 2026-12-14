const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require.resolve('../'+name+'.js'), 'utf8');

// Install the real map and drawing listeners in browser order. No network or AI.
function workspace(width = 390, touch = false) {
  const calls = [], events = [], fields = new Map(), layers = new Set();
  function listeners() {
    const callbacks = {};
    return {
      on(name, fn) { (callbacks[name] ??= []).push(fn); },
      fire(name, event) { for (const fn of callbacks[name] || []) fn(event); }
    };
  }
  function field(id) {
    if (!fields.has(id)) {
      const classList = new Set();
      classList.remove = classList.delete.bind(classList);
      classList.contains = classList.has.bind(classList);
      fields.set(id, {
        id, classList, dataset:{}, textContent:'', value:'',
        setAttribute(name, value) { this[name] = value; },
        querySelector(selector) { return field(selector); },
        appendChild(el) { fields.set(el.id,el); },
        remove() { fields.delete(this.id); },
        focus() { document.activeElement = this; }, scrollTo() {}
      });
    }
    return fields.get(id);
  }
  const document = {documentElement:{lang:'de'}, body:field('body'), getElementById:field,
    createElement:()=>field('new'), querySelectorAll:()=>[]};
  const bus = listeners();
  const window = {
    addEventListener:bus.on, dispatchEvent(e) { events.push(e); bus.fire(e.type, e); },
    matchMedia:()=>({matches:touch}), innerWidth:width, PlanViewSearchCore:require('../search-core.js')
  };
  const handler = () => ({on:true, enable(){this.on=true;}, disable(){this.on=false;}, enabled(){return this.on;}});
  const map = {
    ...listeners(), dragging:handler(), doubleClickZoom:handler(), fitBounds(){return this;},
    latLngToContainerPoint:p=>({x:p.lng, y:p.lat}), removeLayer:l=>layers.delete(l)
  };
  const layer = (_,options) => ({options,addTo(){layers.add(this);return this;},setBounds(b){this.bounds=b;}});
  const L = {
    map:()=>map, control:{zoom:layer}, tileLayer:Object.assign(()=>({}),{wms:()=>({})}),
    layerGroup:layer, circleMarker:layer, rectangle:layer, latLngBounds:(a,b)=>[a,b]
  };
  const context = vm.createContext({window,document,L,calls,AbortController,setTimeout(){},clearTimeout(){},matchMedia:window.matchMedia,
    CustomEvent:class {constructor(type,{detail}){this.type=type;this.detail=detail;}}});
  vm.runInContext(source('app') + `
    updateBase=updateLayers=updateViewLabel=()=>{};
    globalThis.select=selectPoint;
    selectPoint=p=>calls.push(['inspect',p]);
    initMap();
  `, context);
  vm.runInContext(source('smart-search').replace(/\}\)\(\);\s*$/, `
    updateResearchState=refreshBackendStatus=()=>{};
    runSearch=()=>calls.push(['search',advanced.bounds]);
    initDrawing();
  })();`), context);
  const fire = (type,x,y) => map.fire(type,{latlng:{lat:y,lng:x}});
  return {api:window.planviewAdvanced,window,bus,map,document,context,field,fire,calls,layers,
    latest:()=>events.filter(e=>e.type==='planview-drawing-change').at(-1).detail};
}

test('repeating Area releases the very next parcel tap, even after placing one corner',async()=>{
  for (const width of [320,390,600,601,844,900]) {
    const h=workspace(width);
    await h.api.startDrawing();
    assert.equal(h.latest().step,1);
    h.fire('click',20,30);
    assert.equal(h.latest().step,2);
    const preview=h.api.preview;
    assert.ok(h.layers.has(preview));
    await h.api.startDrawing();
    assert.equal(h.latest().drawing,false);
    assert.ok(!h.layers.has(preview));
    assert.equal(h.map.doubleClickZoom.enabled(),true);
    assert.equal(h.api.open,false);
    h.fire('click',40,50);
    assert.deepEqual(structuredClone(h.calls),[['inspect',{lat:50,lng:40}]]);
  }
});

test('two-corner selection survives rotation and ignores a too-small rectangle with feedback',async()=>{
  const h=workspace();
  h.api.startDrawing();
  h.fire('click',20,50);
  h.window.innerWidth=932;
  h.fire('click',22,80);
  assert.match(h.latest().message,/diagonal/);
  assert.equal(h.api.preview.options.interactive,false);
  h.fire('click',125,180);
  assert.deepEqual(h.api.bounds,[{lat:50,lng:20},{lat:180,lng:125}]);
  assert.equal(h.field('advanced-scope-select').value,'drawn');
  assert.equal(h.api.open,true);
  assert.equal(h.api.activeTab,'request');
  assert.equal(h.calls.length,0);
  assert.equal(h.api.suppressClick,false);
  assert.equal(h.map.dragging.enabled(),true);
});

test('cancelling an automatic retry preserves the prior area, query, draft and search origin',()=>{
  const h=workspace(844);
  h.api.setOpen(true);
  assert.equal(h.document.activeElement.id,'[data-search-tab="request"]');
  h.field('advanced-query').value='Mein Suchgebiet';
  const draft=h.api.pending={query:'Mein Suchgebiet'}, previous=h.api.bounds={id:'old'};
  h.api.startDrawing(true);
  assert.equal(h.api.open,false);
  assert.equal(h.latest().fromSearch,true);
  h.fire('click',10,10);
  h.api.cancelDrawing({restore:true});
  assert.equal(h.api.open,true);
  assert.equal(h.api.autoRunAfterDraw,false);
  assert.equal(h.api.pending,draft);
  assert.equal(h.api.bounds,previous);
  assert.equal(h.field('advanced-query').value,'Mein Suchgebiet');
  assert.equal(h.calls.length,0);
  h.api.startDrawing(true);
  h.fire('click',20,20);
  h.fire('click',70,70);
  assert.deepEqual(structuredClone(h.calls),[['search',h.api.bounds]]);
  assert.equal(h.api.pending,null);
});

test('navigation and measuring never leak drawing taps through to parcel inspection',()=>{
  const h=workspace(1024,true);
  h.map.doubleClickZoom.disable();
  h.api.startDrawing();h.fire('click',10,10);
  assert.equal(h.latest().step,2);
  h.bus.fire('planview-view-change',{detail:{view:'compare'}});
  assert.equal(h.map.doubleClickZoom.enabled(),false,'original settings are preserved');
  assert.equal(h.api.drawing,false);
  h.api.startDrawing();h.api.setOpen(true);
  assert.equal(h.api.drawing,false);
  h.api.startDrawing();h.bus.fire('planview-mobile-map');
  assert.equal(h.api.drawing,false);
  h.document.body.classList.add('pv-measuring');
  h.fire('click',60,50);
  assert.equal(h.calls.length,0);
  h.document.body.classList.remove('pv-measuring');
  h.fire('click',60,50);
  assert.equal(h.calls.length,1);
});

test('desktop drag still works, ignores the synthetic click and releases the next press',()=>{
  const h=workspace(1340);
  h.api.startDrawing();
  assert.equal(h.map.dragging.enabled(),false);
  h.fire('mousedown',40,40);h.fire('mousemove',70,80);
  assert.deepEqual(h.api.preview.bounds,[{lat:40,lng:40},{lat:80,lng:70}]);
  h.fire('mouseup',70,80);h.fire('click',70,80);
  assert.equal(h.calls.length,0);
  assert.equal(h.map.dragging.enabled(),true);
  assert.equal(h.document.activeElement.id,'advanced-query');
  h.fire('mousedown',75,90);h.fire('click',75,90);
  assert.equal(h.calls.length,1);
});

test('a desktop release outside the map cancels the draft without committing a rectangle',()=>{
  for(const event of ['mouseup','blur']){
    const h=workspace(1280);
    h.api.setOpen(true);
    h.api.startDrawing();
    h.fire('mousedown',40,40);
    h.bus.fire(event);
    assert.equal(h.api.drawing,false);
    assert.equal(h.api.open,true);
    assert.equal(h.api.bounds,null);
    assert.equal(h.map.dragging.enabled(),true);
    h.fire('click',60,50);
    assert.equal(h.calls.length,1);
  }
});

test('drawing from a 3D search switches to 2D and does not reopen a touch keyboard',async()=>{
  const h=workspace(932,true);
  vm.runInContext('state.perspective=true;togglePerspective=async()=>{state.perspective=false;};',h.context);
  h.api.setOpen(true);
  await h.api.startDrawing();
  assert.equal(vm.runInContext('state.perspective',h.context),false);
  h.fire('click',10,10);
  h.fire('click',45,70);
  assert.equal(h.api.open,true);
  assert.equal(h.document.activeElement.id,'[data-search-tab="request"]');
});

test('loading a parcel does not reopen a dismissed inspector or cover a new view',async()=>{
  const h=workspace();
  vm.runInContext(`
    inNetherlands=()=>true;
    drawSelection=renderLegend=renderDetails=()=>{};
    municipalityAt=()=>null;
    fetchFeatures=fetchZoning=fetchPlanRecords=async()=>[];
    choosePrimary=parcelAtPoint=()=>null;
  `,h.context);
  for (const view of ['explore','search','compare','inspect']) {
    h.window.planviewUI={view:'inspect'};
    const pending=h.context.select({lat:51,lng:5});
    h.window.planviewUI.view=view;
    await pending;
    assert.equal(h.field('detail-panel').classList.contains('open'),view==='inspect');
  }
});
