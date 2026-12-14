const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function install(file,first,last,entry,context){
  const js=fs.readFileSync(require.resolve('../'+file+'.js'),'utf8');
  const a=js.indexOf('function '+first+'('),b=js.indexOf('function '+last+'(',a);
  assert.ok(a>=0&&b>a);
  return vm.runInNewContext(js.slice(a,b)+'\n'+entry,context);
}

test('current view captures the visible MapLibre bounds in Leaflet latitude order',()=>{
  const active={getSouth:()=>50.87,getWest:()=>5.96,getNorth:()=>50.9,getEast:()=>6.01};
  let hiddenReads=0;
  const state={perspective:true,perspectiveReady:true,map:{getBounds:()=>++hiddenReads},
    perspectiveMap:{getBounds:()=>active}};
  const scope=install('smart-search','selectedScope','wantsMarkedArea','selectedScope',{
    state,$:()=>({value:'view'}),tr:t=>t,L:{latLngBounds:(sw,ne)=>[...sw,...ne]},searchCore:{queryLocation:()=>null}
  });
  assert.deepEqual(scope('land near a train station').bounds,[50.87,5.96,50.9,6.01]);
  assert.equal(hiddenReads,0);
  state.perspective=false;
  assert.equal(scope().bounds,1);
});

function node(){
  return {children:[],dataset:{},events:{},append(child){this.children.push(child);},
    prepend(child){this.children.unshift(child);},setAttribute(name,value){this[name]=value;},
    removeAttribute(name){delete this[name];},setPointerCapture(){},focus(){},click(){this.onclick();},
    addEventListener(name,fn){this.events[name]=fn;},remove(){},showModal(){this.open=true;},
    close(){this.open=false;this.onclose();},getBoundingClientRect:()=>({top:592})};
}

test('groups zoom inward, then offer every point by touch and keyboard at maximum zoom',()=>{
  let zoom,marker,dialog;
  const views=[],opened=[],results=['One','Two'].map((name,i)=>({name,point:{lat:52,lng:5+i*.00001}}));
  const map={getZoom:()=>zoom,getMaxZoom:()=>19,latLngToContainerPoint:()=>({x:100,y:100}),setView:(_,z)=>views.push(z)};
  const advanced={results,markers:{clearLayers(){},eachLayer(fn){fn(marker);}}};
  const L={divIcon:opts=>opts,DomEvent:{stopPropagation(){}},marker(){
    const element=node();
    return marker={getElement:()=>element,addTo(){return this;},bindTooltip(){},on(name,fn){this[name]=fn;}};
  }};
  const render=install('smart-search','syncMarkerSelection','resultUiState','renderMarkers',{
    L,state:{map,selectedPoint:results[1].point},advanced,window:{},tr:t=>t,resultVisible:()=>true,
    document:{createElement:node,body:{append(el){dialog=el;}}},openResult:(r,opts)=>opened.push([r.name,opts.zoom])
  });
  for(zoom of [16,17,18]){render();marker.click({originalEvent:{}});}
  assert.deepEqual(views,[18,19,19]);
  zoom=19;render();
  assert.equal(marker.getElement()['aria-current'],'location');
  assert.equal(marker.getElement()['aria-haspopup'],'dialog');
  marker.click({originalEvent:{}});
  assert.equal(dialog.open,true);
  dialog.children[1].click();
  assert.equal(dialog.open,false);
  marker.getElement().onkeydown({key:'Enter',preventDefault(){},stopPropagation(){}});
  assert.equal(dialog.open,true);
  dialog.children[2].click();
  assert.deepEqual(opened,[['One',19],['Two',19]]);
  assert.deepEqual(views,[18,19,19]);
});

function phoneResults(){
  const elements={},get=id=>elements[id]??=node(),events={},moves=[],selected=[],opened=[];
  const results=['One','Hidden','Three'].map((name,i)=>({name,point:{lat:52+i/100,lng:5}}));
  const search={open:true,screening:true,resultProgress:{phase:'complete'},activeTab:'results',
    results,resultVisible:r=>r.name!=='Hidden',setOpen(value,options){this.open=value;if(options)this.activeTab=options.tab;},
    resultStatus:()=>({verdict:'Permission unverified',source:'Map sample',open:['Noise']}),
    openResult:r=>opened.push(r.name),syncMarkerSelection:p=>selected.push(p)};
  const ctx={window:{planviewAdvanced:search,addEventListener:(name,fn)=>events[name]=fn},
    document:{body:{style:{setProperty(){},removeProperty(){}}},querySelector:()=>null},$:get,tr:t=>t,
    matchMedia:()=>({matches:false}),phone:{matches:true,addEventListener(){}},
    ResizeObserver:class{observe(){}},state:{map:{stop(){},setView:p=>moves.push(p),getZoom:()=>15,
      getContainer:()=>({getBoundingClientRect:()=>({bottom:774})}),panInside(){}}},
    L:{circleMarker:()=>({addTo(){return this;},remove(){}})}};
  const mount=install('mobile-shell','mountResultCards','mount','mountResultCards',ctx);
  mount(node(),(_,id)=>get(id));
  return {search,moves,selected,opened,finish:()=>events['planview-search-busy']({detail:{busy:false}}),
    get:id=>get('phone-result-'+id),browse:get('phone-browse-results'),events};
}

test('swiping or using previous/next moves the selected map result without loading details',()=>{
  const {search,moves,selected,opened,get,finish,browse}=phoneResults();
  finish();
  assert.equal(get('card').hidden,false);assert.equal(search.open,false);
  assert.match(get('title').textContent,/1 \/ 2 · One/);
  assert.match(get('open').textContent,/Noise/);
  assert.equal(get('previous').disabled,true);
  const swipe=(x,y)=>{
    get('info').onpointerdown({isPrimary:true,button:0,pointerId:1,clientX:150,clientY:120});
    get('info').onpointerup({pointerId:1,clientX:x,clientY:y});
  };
  swipe(110,25);assert.equal(moves.length,1,'vertical scroll keeps current result');
  swipe(50,121);assert.equal(get('next').disabled,true);
  assert.match(get('title').textContent,/2 \/ 2 · Three/);
  get('previous').click();get('next').click();swipe(250,110);
  assert.deepEqual(moves.map(p=>p.lat),[52,52.02,52,52.02,52]);
  assert.deepEqual(moves,selected);
  assert.deepEqual(opened,[]);
  get('list').click();assert.equal(search.open,true);assert.equal(get('card').hidden,true);
  browse.click();get('details').click();assert.deepEqual(opened,['One']);
});

test('closed search, draft preparation, history and cancellation do not hijack the phone map',()=>{
  for(const changed of [{open:false},{screening:false},{activeTab:'history'},{resultProgress:{phase:'stopped'}}]){
    const h=phoneResults();
    Object.assign(h.search,changed);h.finish();
    assert.equal(h.get('card').hidden,true);assert.equal(h.moves.length,0);
  }
});
