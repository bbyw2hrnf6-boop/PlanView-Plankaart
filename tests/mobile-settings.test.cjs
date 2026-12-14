const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../firebase/browser/auth.mjs'),'utf8');

// Exercise the real gate presentation in isolation. Never start the Firebase
// client, sign in, or send a request from a presentation test.
function gateFixture(layout='team', mobile=true, location={}){
  const phone=Object.assign(new EventTarget(),{matches:mobile});
  const window=Object.assign(new EventTarget(),{matchMedia:()=>phone});
  const nodes=new Map();
  const querySelector=selector=>{
    if(!nodes.has(selector))nodes.set(selector,element());
    return nodes.get(selector);
  };
  function element(){
    return Object.assign(new EventTarget(),{
      dataset:{},attributes:{},hidden:false,children:[],querySelector,
      setAttribute(key,value){this.attributes[key]=String(value);},
      append(child){this.children.push(child);},
      scrollIntoView(options){this.scrollBlock=options.block;},
      showModal(){this.open=true;},
      focus(){document.activeElement=this;},
      contains(node){return [querySelector('#pv-test-username'),querySelector('#pv-test-password')].includes(node);},
    });
  }
  const document={documentElement:{lang:'en'},body:element(),head:element(),createElement:element};
  document.body.dataset.mapLayout=layout;
  const labels=source.slice(source.indexOf('const tr='),source.indexOf('const originalFetch='));
  const mount=source.slice(source.indexOf('function mount()'),source.indexOf('async function boot()'));
  const ui=vm.runInNewContext(labels+mount+';mount()',{
    document,window,location,MutationObserver:class {observe(){}},
    TEST_ACCOUNTS:[{name:'first'},{name:'second'}]
  });
  const toggle=querySelector('.pv-login-test-toggle');
  return {
    ...ui,document,toggle,
    toggleForm(){toggle.focus();toggle.dispatchEvent(new Event('click'));},
    resize(matches){phone.matches=matches;phone.dispatchEvent(new Event('change'));},
    translate(lang,event='planview-language-change'){
      document.documentElement.lang=lang;
      window.dispatchEvent(new Event(event));
    }
  };
}

test('phone login prioritizes Google and opens the full tester form on all map layouts',()=>{
  for(const layout of ['atlas','studio','team','focus']){
    const ui=gateFixture(layout);
    assert.ok(ui.gate.open);
    assert.equal(ui.form.hidden,true);
    assert.equal(ui.toggle.attributes['aria-expanded'],'false');
    assert.equal(ui.button.textContent,'Continue with Google');
    ui.toggleForm();
    assert.equal(ui.form.hidden,false);
    assert.equal(ui.toggle.attributes['aria-expanded'],'true');
    assert.equal(ui.document.activeElement,ui.username);
    assert.deepEqual(ui.username.children.map(option=>option.value),['first','second']);
    ui.password.value='sample';
    ui.username.dispatchEvent(new Event('change'));
    assert.equal(ui.password.value,'');
    ui.toggleForm();
    assert.equal(ui.form.hidden,true);
  }
});

test('desktop defaults survive rotation and changing the width does not conceal an active login field',()=>{
  for(const layout of ['atlas','studio','team','focus']){
    const ui=gateFixture(layout,false);
    assert.equal(ui.form.hidden,layout==='focus');
    if(ui.form.hidden)ui.toggleForm();
    ui.password.focus();
    ui.resize(true);
    assert.equal(ui.form.hidden,false);
    assert.equal(ui.document.activeElement,ui.password);
    ui.toggleForm();
    ui.resize(false);
    assert.equal(ui.form.hidden,layout==='focus');
  }
});

test('language restored after initial mount updates login actions and any pending message',()=>{
  const ui=gateFixture();
  ui.showError('test');
  assert.equal(ui.error.scrollBlock,'nearest');
  ui.translate('de','load');
  assert.equal(ui.button.textContent,'Mit Google anmelden');
  assert.equal(ui.toggle.textContent,'Testzugang');
  assert.match(ui.error.textContent,/Passwort/);
  ui.translate('nl');
  assert.equal(ui.button.textContent,'Doorgaan met Google');
  assert.equal(ui.toggle.textContent,'Testaccount');
  assert.match(ui.error.textContent,/wachtwoord/);
  ui.showError('expired');
  assert.equal(ui.button.textContent,'Ander Google-account kiezen');
});

function startBoot(ui){
 const requests=[];
 const boot=source.slice(source.indexOf('async function boot()'));
 const done=vm.runInNewContext(boot,{
  mount:()=>ui,document:ui.document,originalFetch:path=>new Promise(resolve=>requests.push({path,resolve})),
  initializeApp:()=>({}),getAuth:()=>({}),onAuthStateChanged(){},resolveReady(){},
  clearTimeout,TEST_ACCOUNTS:[]
 });
 return {requests,done};
}
test('login cannot navigate before both configuration requests finish',async()=>{
 const ui=gateFixture(),{requests,done}=startBoot(ui);
 const controls=[ui.button,ui.toggle,ui.username,ui.password,ui.testButton];
 function assertLocked(){
  assert.ok(controls.every(el=>el.disabled));
  const submit=new Event('submit',{cancelable:true});
  ui.form.dispatchEvent(submit);assert.equal(submit.defaultPrevented,true);
  assert.match(ui.gate.innerHTML,/<form id="pv-test-login" method="dialog"/);
 }
 assertLocked();
 requests[0].resolve({ok:true,json:async()=>({projectId:'fixture',apiBase:'https://europe-west1-fixture.cloudfunctions.net/planviewApi'})});
 await new Promise(setImmediate);assert.equal(requests.length,2);assertLocked();
 requests[1].resolve({ok:true,json:async()=>({projectId:'fixture'})});
 await done;
 assert.ok(controls.every(el=>!el.disabled));assert.equal(ui.retry.hidden,true);
});
test('configuration error keeps the login form inert and offers a working restart',async()=>{
 let restarts=0;
 const ui=gateFixture('team',true,{reload(){restarts++;}}),{requests,done}=startBoot(ui);
 requests[0].resolve({ok:false});await done;
 assert.equal(ui.retry.hidden,false);
 assert.ok([ui.button,ui.toggle,ui.username,ui.password,ui.testButton].every(el=>el.disabled));
 const submit=new Event('submit',{cancelable:true});ui.form.dispatchEvent(submit);assert.equal(submit.defaultPrevented,true);
 ui.retry.dispatchEvent(new Event('click'));assert.equal(restarts,1);
});
