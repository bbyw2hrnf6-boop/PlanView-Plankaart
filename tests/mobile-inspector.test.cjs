const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const uiCode = source('interface.js');
function between(start,end,code = uiCode) {
  const offset = code.indexOf(start), last = code.indexOf(end,offset);
  assert.ok(offset >= 0 && last > offset, start);
  return code.slice(offset,last);
}

function inspector(width=390) {
  const ui={view:'inspect',tab:'summary',ready:true,inspectorOffsets:{}};
  const calls=[],classes=new Set(['open']);
  const panel={
    classList:{
      toggle(name,value){ value ? classes.add(name) : classes.delete(name); },
      contains:name=>classes.has(name),
      remove:(...names)=>names.forEach(name=>classes.delete(name))
    },
    scrollTop:0,
    getBoundingClientRect:()=>({top:670}),
    querySelector:()=>null
  };
  const button = tab => ({
    dataset:{tab},attrs:{},setAttribute(key,value){this.attrs[key]=value;}
  });
  const tabs=['summary','rules','permits','sources'].map(button);
  const sections=tabs.map(t=>({...button(),dataset:{pvTab:t.dataset.tab}}));
  const content={
    dataset:{inspectorTab:'summary'},querySelector:()=>null,
    querySelectorAll:selector=>selector==='[data-pv-tab]'?sections:tabs
  };
  const mapElement={getBoundingClientRect:()=>({width,height:670,bottom:770})};
  const nodes={'pv-welcome':{},'detail-panel':panel,'detail-content':content,'pv-sheet-toggle':button(),
    'pv-mobile-nav':{querySelector:()=>({focus:()=>calls.push('map focus')})},
    'search':{focus:()=>calls.push('input focus')},'map':mapElement,'perspective-map':mapElement};
  const state={
    selected:{point:{lat:50,lng:5}},
    map:{panInside:(latlng,opts)=>calls.push(opts)},
    perspectiveMap:{project:()=>({x:90,y:200}),easeTo:opts=>calls.push(opts)}
  };
  const scope=vm.createContext({
    $:id=>nodes[id],ui,state,innerWidth:width,selectPoint(){},
    setView:view=>{ui.view=view;},window:{planviewPermits:{selectionChanged(){},activate:flag=>calls.push(flag)}},
    samePoint:(a,b)=>a.lat===b.lat&&a.lng===b.lng,clearTimeout(){},setTimeout:f=>f(),
    requestAnimationFrame:f=>f(),matchMedia:()=>({matches:true})
  });
  vm.runInContext(
    between('  function closeInspector()', '  function addShell()')+
    between('  function setInspectorExpanded(', '  function dsoConnectionMissing()')+
    between('  function applyTab()', '  function dockStreet()')+
    between('  function keepMobileSelectionVisible(', '  const compareContext=')+
    between('  const originalSelect=selectPoint;', '  const originalRenderSaved='),
    scope
  );
  return {scope,panel,tabs,sections,ui,state,nodes,calls,classes};
}

test('Each inspector tab starts at its own top and never inherits an unrelated scroll offset',()=>{
  const {scope,panel,tabs,sections,ui,calls}=inspector();
  scope.setInspectorExpanded(true);
  panel.scrollTop=660;ui.tab='permits';scope.applyTab();
  assert.equal(panel.scrollTop,0);
  assert.equal(calls.at(-1),true);
  assert.deepEqual(tabs.map(t=>t.tabIndex),[-1,-1,0,-1]);
  assert.equal(tabs[2].attrs['aria-controls'],sections[2].id);
  assert.deepEqual(sections.map(s=>s.hidden),[true,true,false,true]);
  panel.scrollTop=1490;scope.applyTab(); // same-tab data refresh
  assert.equal(panel.scrollTop,1490);
  ui.tab='sources';scope.applyTab();
  assert.equal(panel.scrollTop,0);assert.equal(calls.at(-1),false);
  panel.scrollTop=203;ui.tab='permits';scope.applyTab();assert.equal(panel.scrollTop,1490);
  ui.tab='summary';scope.applyTab();assert.equal(panel.scrollTop,660);
});

test('Collapse preserves reading position. A new point begins with a fresh preview', async ()=>{
  const {scope,panel,ui,nodes,classes}=inspector();
  ui.tab='rules';scope.applyTab(); // open from a point-linked rule shortcut
  assert.equal(classes.has('pv-expanded'),true);
  panel.scrollTop=480;scope.setInspectorExpanded(false);
  assert.equal(nodes['pv-sheet-toggle'].attrs['aria-expanded'],'false');assert.equal(panel.scrollTop,0);
  scope.setInspectorExpanded(true);assert.equal(panel.scrollTop,480);
  await scope.selectPoint({lat:51,lng:5});
  assert.equal(classes.has('pv-expanded'),false);
  assert.equal(ui.tab,'summary');assert.deepEqual(Object.keys(ui.inspectorOffsets),[]);
  ui.tab='rules';scope.applyTab();assert.equal(panel.scrollTop,0);
});

test('Dismiss returns focus to the map button without summoning a keyboard on a phone',()=>{
  for(const [width,expected] of [[320,'map focus'],[844,'map focus'],[900,'map focus'],[1280,'input focus']]){
    const {scope,calls,classes,ui}=inspector(width);
    scope.closeInspector();assert.deepEqual(calls,[expected]);
    assert.equal(classes.has('open'),false);assert.equal(ui.view,'explore');
  }
});

test('Map keeps the selection clear of the actual card bounds. No pan while reading or after closing',()=>{
  const {scope,classes,calls,state}=inspector();
  scope.keepMobileSelectionVisible();
  assert.deepEqual(Array.from(calls[0].paddingBottomRight),[24,124]);
  scope.keepMobileSelectionVisible();assert.equal(calls.length,1);
  state.perspective=true;scope.keepMobileSelectionVisible(true);assert.equal(calls.length,1,'already visible in 3D');
  state.perspectiveMap.project=()=>({x:100,y:660});scope.keepMobileSelectionVisible(true);
  assert.deepEqual(Array.from(calls[1].offset),[0,-50]);assert.equal(calls[1].duration,0);
  classes.add('pv-expanded');scope.keepMobileSelectionVisible(true);
  classes.clear();scope.keepMobileSelectionVisible(true);assert.equal(calls.length,2);
});

test('Jump over the permit question form and focus the original list, respecting reduced motion',()=>{
  const code=between('    const listHeading = el(', '    const controls = el(', source('permits-ui.js'));
  for(const reduce of [false,true]){
    const nodes=[];
    const context={
      window:{matchMedia:()=>({matches:reduce})},tr:(_en,_nl,de)=>de,questionForm:()=>({}),
      node:{append:(...items)=>nodes.push(...items)},
      el:(tag,name,text)=>({tag,name,text,focus(){this.focused=true;},
        scrollIntoView(opts){this.scroll=opts;},addEventListener(key,handler){this[key]=handler;}})
    };
    vm.runInNewContext(code,context);
    const [jump,,target]=nodes;
    assert.equal(jump.type,'button');assert.equal(jump.text,'Zur Verfahrensliste');
    jump.click();assert.equal(target.focused,true);assert.equal(target.tabIndex,-1);
    assert.equal(target.scroll.block,'start');assert.equal(target.scroll.behavior,reduce?'instant':'smooth');
  }
});
