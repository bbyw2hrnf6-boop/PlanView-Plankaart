const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../search-routing.js'),'utf8');

// Minimal DOM for the two sets of checkboxes. Run the unchanged module and
// interact through its event handlers, without a map or an external service.
function workspace(width=390){
  const events={},nodes=new Map(),requests=[];
  const sites=[0,1,2,3].map(i=>({point:{lat:52+i*.001,lng:5},sourceId:'plan-'+i}));
  sites[0].name='A <B> & "C"';
  sites[0].parcelEvidence={parcel:{areaM2:1530.5}};
  sites[1].group='Wonen';
  sites[2].point.address='Hoofdstraat 12';
  const advanced={results:sites,busy:false};
  let resize,timer;
  function element(){
    return {
      dataset:{},classList:{toggle(){}},inputs:[],values:[],options:[],
      focus(){},setAttribute(key,value){this[key]=value;},
      querySelector:field,replaceChildren(){this.innerHTML='';},
      querySelectorAll(selector){
        if(selector==='button')return this.options;
        const key=selector==='[data-search-route]'?'inputs':'values';
        return [...field('cards')[key],...field('phone-route-sites')[key]];
      },
      get innerHTML(){return this.markup||'';},
      set innerHTML(markup){
        this.markup=markup;
        this.inputs=Array.from(markup.matchAll(/data-search-route="(\d+)"/g),
          ([,index])=>({dataset:{searchRoute:index}}));
        this.values=Array.from(markup.matchAll(/data-search-route-value="(\d+)"/g),
          ([,index])=>({...element(),dataset:{searchRouteValue:index}}));
        this.options=Array.from(markup.matchAll(/data-target="\d+"/g),()=>element());
      }
    };
  }
  function field(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);}
  field('.journey-results-head').after=panel=>nodes.set(panel.id,panel);
  const document={documentElement:{lang:'de'},querySelector:field,getElementById:field,createElement:element};
  const window={planviewAdvanced:advanced,addEventListener:(name,fn)=>events[name]=fn,
    matchMedia:query=>({addEventListener:(name,fn)=>{
      assert.equal(query,'(max-width:900px)');assert.equal(name,'change');resize=fn;
    }}),
    PlanViewCompareRouting:{inspect:async(origins,target)=>{
      requests.push({origins:Array.from(origins),target});
      return {routes:origins.map(origin=>({origin,durationSeconds:120,distanceMeters:1250}))};
    }}
  };
  const ctx=vm.createContext({document,window,innerWidth:width,AbortController,URLSearchParams,
    setTimeout:fn=>{timer=fn;},clearTimeout:()=>{timer=null;},
    fetch:async()=>({ok:true,json:async()=>({response:{docs:[
      {id:'goal',weergavenaam:'M & <N>',centroide_ll:'POINT(5.1 52.3)'}
    ]}})})
  });
  vm.runInContext(source,ctx);
  const phone=field('phone-route-sites'),cards=field('cards');
  const renderCards=()=>{cards.innerHTML=advanced.results.map(window.PlanViewSearchRouting.card).join('');};
  if(width>900)renderCards();
  events['planview-search-results']();
  return {advanced,events,phone,cards,sites,field,requests,
    language(lang){document.documentElement.lang=lang;events['planview-language-change']();},
    resize(value){ctx.innerWidth=value;if(value>900)renderCards();else cards.replaceChildren();resize();},
    submit:()=>field('journey-route-form').onsubmit({preventDefault(){}}),
    async chooseTarget(){
      const input=field('journey-route-target');input.value='Maastricht';input.oninput();
      await timer();await field('journey-target-options').options[0].onclick();
    }
  };
}
function tap(input){assert.equal(input.disabled,false);input.checked=!input.checked;input.onchange();}

test('the 900px breakpoint shares selections with desktop cards and rebinds without another search',()=>{
  const h=workspace(901);
  assert.equal(h.phone.inputs.length,0);
  tap(h.cards.inputs[1]);h.resize(900);
  assert.deepEqual(h.phone.inputs.map(i=>i.checked),[false,true,false,false]);
  tap(h.phone.inputs[2]);h.resize(901);
  assert.deepEqual(h.cards.inputs.map(i=>i.checked),[false,true,true,false]);
  tap(h.cards.inputs[1]);h.resize(390);
  assert.deepEqual(h.phone.inputs.map(i=>i.checked),[false,false,true,false]);
  assert.equal(h.requests.length,0);
});

test('phone labels escape data, use fallback names and refresh localized areas in place',()=>{
  const h=workspace();
  assert.match(h.phone.innerHTML,/1\. A &lt;B&gt; &amp; &quot;C&quot; · 1\.530,5 m²/);
  assert.match(h.phone.innerHTML,/2\. Wonen/);
  assert.match(h.phone.innerHTML,/3\. Hoofdstraat 12/);
  assert.match(h.phone.innerHTML,/4\. plan-3/);
  const first=h.phone.inputs[0];tap(first);h.events['planview-search-results']();
  assert.equal(h.phone.inputs[0],first,'an unchanged result list retains its focused controls');
  h.language('en');
  assert.match(h.phone.innerHTML,/1,530\.5 m²/);assert.equal(h.phone.inputs[0].checked,true);
  tap(h.phone.inputs[0]);assert.match(h.field('journey-routes-label').textContent,/0\/3/);
});

test('selection follows site keys when results move, disappear or are replaced at the same index',()=>{
  const h=workspace();
  tap(h.phone.inputs[0]);tap(h.phone.inputs[2]);
  h.advanced.results=[h.sites[2],h.sites[0],h.sites[1]];h.events['planview-search-results']();
  assert.deepEqual(h.phone.inputs.map(i=>i.checked),[true,true,false]);
  h.advanced.results=[h.sites[1],h.sites[2]];h.events['planview-search-results']();
  assert.deepEqual(h.phone.inputs.map(i=>i.checked),[false,true]);
  assert.match(h.field('journey-routes-label').textContent,/1\/3/);
  h.advanced.results=[];h.events['planview-search-results']();
  assert.equal(h.phone.inputs.length,0);assert.equal(h.field('journey-routes').hidden,true);
  h.advanced.results=h.sites;h.events['planview-search-results']();
  assert.equal(h.phone.inputs.some(i=>i.checked),false);
});

test('three-site cap, busy state, explicit calculation and reset work via phone checkboxes',async()=>{
  const h=workspace();
  const [a,b,c,d]=h.phone.inputs;
  tap(a);tap(b);tap(c);
  assert.equal(d.disabled,true);assert.match(h.field('journey-routes-label').textContent,/3\/3/);
  tap(b);assert.equal(d.disabled,false);tap(d);
  h.advanced.busy=true;h.events['planview-search-busy']();
  assert.equal(h.phone.inputs.every(input=>input.disabled),true);
  h.advanced.busy=false;h.events['planview-search-busy']();
  assert.equal(a.disabled,false);assert.equal(b.disabled,true);
  await h.submit();assert.equal(h.requests.length,0);
  await h.chooseTarget();assert.equal(h.requests.length,0);
  await h.submit();assert.equal(h.requests.length,1);
  assert.deepEqual(h.requests[0].origins,[h.sites[0].point,h.sites[2].point,h.sites[3].point]);
  assert.match(h.phone.values[3].innerHTML,/2 min · 1,3 km/);
  assert.match(h.phone.values[3].innerHTML,/M &amp; &lt;N&gt;/);
  assert.equal(h.phone.values[1].dataset.ready,'false');
  h.events['planview-search-cleared']();
  assert.equal(h.phone.inputs.some(i=>i.checked||i.disabled),false);
  assert.equal(h.phone.values.some(span=>span.dataset.ready==='true'),false);
  assert.equal(h.field('journey-route-go').disabled,true);
});
