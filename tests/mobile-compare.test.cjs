const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../comparison-core.js');
const read=name=>fs.readFileSync(require.resolve('../'+name),'utf8');

function site(i){
  return {
    id:'site-'+i, lat:50.84+i*.01, lng:5.7+i*.01, label:'Test <'+i+'> & Co',
    municipality:'Maastricht', designation:'Wonen', plan:'Test plan', sourceId:'NL.IMRO.'+i,
    capturedAt:'2026-10-12T10:00:00Z', dso:{state:'unconfigured'},
    bag:{state:'building',id:'BAG-'+i,status:'Pand in gebruik',year:1990+i},
    parcelEvidence:{parcel:{complete:true,areaM2:350+i*200},buildings:{complete:true,coveragePct:0}},
    distances:{industry:{accuracy:'unavailable',km:null},station:{km:0,name:'Station'}},
    searchCriteria:{siteCriteria:{parcelMinAreaM2:500}}
  };
}

// Use the real renderer and event handlers with a small DOM stand-in. No map,
// provider request, user storage or UI framework is needed for these checks.
function fixture(lang='de',width=320){
  const nodes=new Map(), listeners={}, selected=[], removed=[], state={saved:[site(0),site(1)]};
  function el(id=''){
    const node={id,dataset:{},attributes:{},setAttribute(name,value){this.attributes[name]=value;},classList:{add(){},remove(){},toggle(){}},scrollTop:0,innerHTML:'',
      contains(){return false;},focus(){document.activeElement=this;},querySelector(){return null;},
      querySelectorAll(){return [];},getClientRects(){return [1];}};
    if(id)nodes.set(id,node);
    return node;
  }
  const box=el('pv-workbench'),body=el('pv-workbench-body'),layout=el(),tabs=['overview','criteria','map'].map(tab=>{
    const button=el('compare-tab-'+tab);button.dataset.compareTab=tab;return button;
  });
  const forSite=type=>[0,1,2].map(value=>{const b=el();b.dataset[type]=String(value);return b;});
  const opens=forSite('open'),removes=forSite('remove'),reviews=forSite('reviewCompare');
  box.querySelectorAll=q=>({'[data-compare-tab]':tabs,'[data-open]':opens,'[data-review-compare]':reviews,'[data-remove]':removes}[q]||[]);
  const cases=state.saved.map(item=>{const row=el();row.dataset.caseSelect=item.id;return row;});
  body.querySelectorAll=q=>q==='[data-case-select]'?cases:[];
  body.querySelector=q=>q==='.pv-cases-layout'?layout:cases[1];
  const document={documentElement:{lang},body:el(),getElementById:id=>nodes.get(id)||el(id)};
  const matchMedia=q=>({matches:q.includes('min-width')?width>=901:q.includes('max-width')&&width<=900,addEventListener(){}});
  const window={matchMedia,addEventListener:(name,fn)=>listeners[name]=fn,PlanViewCompareCore:core,
    PlanViewEnvironmentScreen:require('../environment-screen.js')};
  const context=vm.createContext({
    document,window,matchMedia,innerWidth:width,state,geometryContains:()=>true,clearTimeout,
    localStorage:{getItem:()=>null,setItem(){}},URL,structuredClone,icon:()=>'',queueMicrotask(){},
    esc:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
    renderDetails(){},updateLayers(){},selectPoint(){},renderSaved(){},saveCurrent(){},loadRegion(){}
  });
  vm.runInContext(read('interface.js').replace(/\}\)\(\);\s*$/,'globalThis.work={comparisonPointFacts,renderCases,ui};})();'),context);
  window.planviewUI={view:'compare',openSnapshot:(item,review=false)=>selected.push([item.id,review]),removeCompare:i=>removed.push(i),
    setView(view){this.view=view;}};
  vm.runInContext(read('comparison-ui.js'),context);
  const render=n=>window.PlanViewComparison.render(box,Array.from({length:n},(_,i)=>site(i)),context.work.comparisonPointFacts);
  return {box,body,layout,document,window,render,tabs,opens,removes,reviews,selected,removed,cases,work:context.work,listeners};
}

for(const [lang,heading,returnLabel] of [['de','Vergleich','Zur Karte'],['en','Compare','Back to map'],['nl','Vergelijking','Terug naar kaart']]){
  test('phone comparison keeps all sites and point evidence in '+lang,()=>{
    const h=fixture(lang);
    assert.ok(h.window.PlanViewComparison.enabled);
    h.render(0);
    assert.ok(h.box.innerHTML.includes(heading));
    assert.ok(h.box.innerHTML.includes(returnLabel));
    assert.match(h.box.innerHTML,/compare-empty-map/);
    assert.match(h.box.innerHTML,/compare-empty-find/);
    assert.doesNotMatch(h.box.innerHTML,/data-compare-tab/);
    for(const n of [1,2,3]){
      h.render(n);
      const html=h.box.innerHTML;
      assert.doesNotMatch(html,/<table|<thead|<td|>undefined</);
      assert.match(html,/compare-mobile-values/);
      assert.equal((html.match(/class="compare-snapshot"/g)||[]).length,n);
      assert.equal((html.match(/data-open="/g)||[]).length,n);
      assert.equal((html.match(/compare-add-card" id=/g)||[]).length,n<3?1:0);
      assert.match(html,/BAG-0/);
      assert.match(html,/0 km/);
      assert.match(html,/Test &lt;0&gt; &amp; Co/);
      assert.match(html,/data-priority=/);
      assert.match(html,/data-state="unknown"/);
      assert.match(html,/compare-source/);
    }
    h.opens[2].onclick();h.reviews[1].onclick();h.removes[0].onclick();
    assert.deepEqual(h.selected,[['site-2',false],['site-1',true]]);
    assert.deepEqual(h.removed,[0]);
    h.document.getElementById('compare-back-map').onclick();
    assert.equal(h.window.planviewUI.view,'explore');
  });
}
test('phone tabs reset scroll and print keeps the desktop table without changing saved sites',()=>{
  const h=fixture('de',844);
  h.render(2);
  h.box.scrollTop=850;
  h.tabs[1].onclick();
  assert.equal(h.box.scrollTop,0);
  assert.match(h.box.innerHTML,/data-compare-tab="criteria" aria-selected="true"/);
  assert.match(h.box.innerHTML,/compare-view-criteria" role="tabpanel" aria-labelledby="compare-tab-criteria" >/);
  assert.match(h.box.innerHTML,/BAG-1/);
  h.tabs[2].onclick();
  assert.match(h.box.innerHTML,/id="compare-route-form"/);
  h.listeners.beforeprint();
  assert.match(h.box.innerHTML,/<table class="compare-grid-table/);
  assert.doesNotMatch(h.box.innerHTML,/compare-phone-header/);
  const desktop=fixture('de',1440);desktop.render(2);
  assert.match(desktop.box.innerHTML,/<table class="compare-grid-table/);
  assert.doesNotMatch(desktop.box.innerHTML,/compare-mobile-values/);
});
test('saved case opens from the list, then returns to the same selection and scroll offset',()=>{
  const h=fixture();
  h.work.renderCases(h.body);
  assert.match(h.body.innerHTML,/data-case-pane="list"/);
  h.box.scrollTop=314;h.cases[1].onclick();
  assert.equal(h.work.ui.caseId,'site-1');
  assert.match(h.body.innerHTML,/data-case-pane="detail"/);
  assert.equal(h.box.scrollTop,0);
  assert.equal(h.document.activeElement.id,'pv-case-back');
  h.document.activeElement.onclick();
  assert.equal(h.layout.dataset.casePane,'list');
  assert.equal(h.box.scrollTop,314);
  assert.equal(h.document.activeElement,h.cases[1]);
});

test('route editing clears stale choices without replacing the input or dismissing the keyboard',()=>{
  const h=fixture();h.render(1);h.tabs[2].onclick();
  const byId=h.document.getElementById,input=byId('compare-route-target'),options=byId('compare-target-options');
  const submit=byId('route-submit');
  byId('compare-route-form').querySelector=()=>submit;
  options.replaceChildren=()=>{options.innerHTML='';};
  options.innerHTML='old address';
  const content=h.box.innerHTML;
  let renders=0;
  Object.defineProperty(h.box,'innerHTML',{get:()=>content,set:()=>renders++});
  input.focus();input.value='Ma';input.oninput();
  assert.equal(h.document.activeElement,input);
  assert.equal(renders,0);
  assert.equal(options.hidden,true);
  assert.equal(options.innerHTML,'');
  assert.equal(input.attributes['aria-expanded'],'false');
  assert.equal(submit.attributes['aria-busy'],'false');
});

test('phone snapshot retains an outward distance bound and handles missing measurements',()=>{
  const h=fixture(),item=site(0);
  item.industry={accuracy:'unavailable',km:null};
  item.distances.industry={accuracy:'upper-bound',km:.06054,item:{name:'Industrie',source:'PDOK'}};
  const known=h.work.comparisonPointFacts(item,0);
  assert.match(known,/≤ 61 m/);
  assert.match(known,/Industrie · PDOK/);
  delete item.distances.industry;
  const missing=h.work.comparisonPointFacts(item,0);
  assert.doesNotMatch(missing,/NaN|undefined|null/);
  assert.match(missing,/Unbekannt/);
});
