const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function install(file, start, end, context) {
  const js = fs.readFileSync(require.resolve('../'+file+'.js'), 'utf8');
  const from = js.indexOf('function '+start+'('), to = js.indexOf('function '+end+'(', from);
  assert.ok(from>=0 && to>from);
  return vm.runInNewContext(js.slice(from,to)+'\n'+start,context);
}

test('phone offers the five primary destinations and only displays a nonempty comparison count',()=>{
  const ui={view:'explore',compare:[]},document={documentElement:{lang:'de'}};
  const nav=install('interface','navMarkup','updateNav',{ui,document,t:k=>k,icon:k=>k,esc:k=>k});
  assert.deepEqual([...nav(true).matchAll(/data-(?:view|mobile-tool)="(\w+)"/g)].map(m=>m[1]),['explore','search','layers','compare','cases']);
  assert.doesNotMatch(nav(true),/pv-nav-count/);
  ui.compare.push({});
  assert.match(nav(true),/pv-nav-count">1/);
  assert.match(nav(true),/Ebenen/);
  document.documentElement.lang='nl';
  assert.match(nav(true),/Zoeken/);
  assert.equal((nav(false).match(/<button/g)||[]).length,3);
});

test('phone navigation shows a single active destination through overlays, inspection and collections',()=>{
  const buttons=['explore','search','layers','compare','cases'].map(name=>({
    name,dataset:['search','layers'].includes(name)?{mobileTool:name}:{view:name},
    setAttribute(k,v){this[k]=v;},classList:{toggle(k,v){this[k]=v;}}
  }));
  const ui={},dataset={},panel={},nav={querySelectorAll:()=>buttons};
  const sync=install('workspace-ui','syncMobileNav','syncMapChoices',{
    window:{planviewUI:ui},document:{body:{dataset}},$:id=>id==='pv-mobile-nav'?nav:panel
  });
  for (const [view,left,selected] of [['inspect','none','explore'],['explore','layers','layers'],['search','research','search'],['compare','none','compare'],['cases','none','cases'],['explore','none','explore']]) {
    ui.view=view;dataset.left=left;panel.hidden=left!=='research';sync();
    assert.deepEqual(buttons.filter(b=>b['aria-pressed']==='true').map(b=>b.name),[selected]);
    for (const b of buttons) {
      assert.equal(b.classList.active,b.name===selected);
      if (b.dataset.mobileTool) assert.equal(b['aria-expanded'],b['aria-pressed']);
    }
  }
});

test('only the selected point is highlighted, including when switching to another result or an empty map location',()=>{
  const elements=['0','1',undefined].map(pointIndex=>({dataset:{pointIndex},hasAttribute:()=>pointIndex!=null,
    setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];}}));
  const advanced={markers:{eachLayer(fn){for(const e of elements)fn({getElement:()=>e});}},
    results:[{point:{lat:52,lng:5}},{point:{lat:52,lng:6}}]};
  const sync=install('smart-search','syncMarkerSelection','renderMarkers',{advanced,state:{selectedPoint:advanced.results[1].point}});
  const active=()=>elements.map(e=>e['aria-current']==='location');
  sync();assert.deepEqual(active(),[false,true,false]);
  sync({...advanced.results[0].point});assert.deepEqual(active(),[true,false,false]);
  sync({lat:51,lng:6});assert.deepEqual(active(),[false,false,false]);
  sync(null);assert.deepEqual(active(),[false,false,false]);
});

test('Team on a phone does not interpose a dossier when first opening a drawn area',()=>{
  for (const width of [320,390,844,900,1440]) {
    let open;
    const sync=install('workspace-dossier-console','syncLayout','setup',{
      document:{body:{dataset:{mapLayout:'team'}}},innerWidth:width,lastLayout:null,hasOpenedCover:false,
      window:{planviewAdvanced:{results:[]}},$:()=>({value:'',open:false}),setCover:v=>{open=v;},
      refreshCounts(){},refreshTelemetry(){},renderRegister(){}
    });
    sync();assert.equal(open,width>900);
  }
});
