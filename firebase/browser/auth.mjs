import {createAccountStorage} from './account-storage.mjs';
import {authenticatedFetch} from './transport.mjs';
import {TEST_ACCOUNTS} from '../functions/login-policy.mjs';
import {mountAdminMonitoring} from './admin-monitor.mjs';
import {mountWeeklyQuota} from './weekly-quota.mjs';
import {mountTestFeedback} from './test-feedback.mjs';
import {mountSearchFeedback} from './search-feedback.mjs';
import {mountAdminFeedback} from './admin-feedback.mjs';
import {mountAccountHeader} from './account-header.mjs';
import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,onAuthStateChanged,signOut} from 'firebase/auth';
const tr=(en,nl,de)=>({nl,de}[document.documentElement.lang]||en);
const loginMessages={
  loading:()=>tr('Preparing sign-in…','Aanmelden voorbereiden…','Anmeldung wird vorbereitet…'),
  google:()=>tr('Google sign-in did not complete. Try again.','Aanmelden met Google is niet voltooid. Probeer het opnieuw.','Google-Anmeldung nicht abgeschlossen. Bitte erneut versuchen.'),
  test:()=>tr('Check your test username and password.','Controleer je testnaam en wachtwoord.','Benutzername und Passwort des Testkontos prüfen.'),
  denied:()=>tr('This account has no access. Choose a different account or contact the owner.','Dit account heeft geen toegang. Kies een ander account of neem contact op met de beheerder.','Dieses Konto hat keinen Zugang. Ein anderes Konto wählen oder den Administrator kontaktieren.'),
  backend:()=>tr('The service is unavailable. Please try again later.','De dienst is niet beschikbaar. Probeer het later opnieuw.','Der Dienst ist nicht erreichbar. Bitte später erneut versuchen.'),
  expired:()=>tr('Your trial has ended. Paid subscriptions are coming soon.','Je proefperiode is afgelopen. Betaalde abonnementen volgen binnenkort.','Deine Testphase ist abgelaufen. Bezahlabos sind demnächst verfügbar.')
};
const originalFetch=window.fetch.bind(window);
let apiBase,auth,resolveReady,weeklyQuota,testFeedback,searchFeedback,accountHeader,expireSession,expiryTimer;
const accountStorage=createAccountStorage({
  currentUid:()=>auth?.currentUser?.uid,
  onChange:()=>window.dispatchEvent(new Event('planview-storage-change'))
});
window.PlanViewAccountStorage=accountStorage.store;
function setAccountScope(scope,endsAt=''){
  document.body.dataset.accountScope=scope;
  document.body.dataset.trialEndsAt=endsAt;
  window.dispatchEvent(new Event('planview-account-scope'));
}
const ready=new Promise(resolve=>{resolveReady=resolve;});
window.fetch=authenticatedFetch(originalFetch,{ready,user:()=>auth?.currentUser,apiBase:()=>apiBase,origin:location.origin,onResponse:(response,request)=>{weeklyQuota?.onResponse(response,request);if(response.status===402)expireSession?.();}});
function mount() {
  const style=document.createElement('style');style.textContent=`
    #pv-firebase-gate{position:fixed;inset:0;box-sizing:border-box;width:100%;max-width:none;height:100%;max-height:none;margin:0;border:0;background:#f7f5ef;z-index:99999;display:grid;place-items:center;padding:24px;color:#253b3c;font:16px system-ui;overflow:auto}
    #pv-firebase-gate:not([open]){display:none}
    #pv-firebase-gate section{box-sizing:border-box;width:min(100%,440px);background:white;border:1px solid #d7ded9;border-radius:16px;padding:32px;box-shadow:0 12px 40px #253b3c0b}
    #pv-firebase-gate h1{margin:0 0 12px;font-size:30px}
    #pv-firebase-gate h2{font-size:18px;margin:0 0 16px}
    #pv-firebase-gate p{line-height:1.5}
    #pv-firebase-gate button{font:inherit;cursor:pointer;border:0;border-radius:8px;padding:12px 16px;background:#18796e;color:white}
    #pv-firebase-gate button{width:100%}
    #pv-firebase-gate button:disabled{opacity:.6;cursor:wait}
    #pv-firebase-gate form{border-top:1px solid #d7ded9;margin-top:24px;padding-top:24px}
    #pv-firebase-gate label{display:block;font-size:14px;font-weight:600;margin:12px 0 6px}
    #pv-firebase-gate input,#pv-firebase-gate select{box-sizing:border-box;display:block;width:100%;padding:12px;border:1px solid #aebbb5;border-radius:8px;font:inherit;background:#fff;color:#253b3c}
    #pv-firebase-gate input:focus-visible,#pv-firebase-gate select:focus-visible,#pv-firebase-gate button:focus-visible{outline:3px solid #8ed0c6;outline-offset:3px}
    #pv-firebase-gate form button{margin-top:16px}
    #pv-firebase-gate .pv-login-test-toggle{display:none}
    #pv-firebase-gate .pv-login-test-toggle:focus-visible{outline:3px solid #18796e;outline-offset:3px}
    body[data-map-layout=atlas] #pv-firebase-gate section{display:grid;grid-template-columns:145px minmax(0,1fr);column-gap:24px;width:min(100%,620px);border-radius:4px;overflow:hidden;padding:0 24px 0 0}
    body[data-map-layout=atlas] #pv-firebase-title{grid-column:1;grid-row:1 / 6;align-self:stretch;margin:0;padding:30px 15px;background:#1c4942;color:white;font:24px Georgia,serif}
    body[data-map-layout=atlas] #pv-firebase-gate section>:not(h1){grid-column:2}
    body[data-map-layout=studio] #pv-firebase-gate section{width:min(100%,760px);display:grid;grid-template-columns:1fr 1.1fr;gap:4px 28px;align-items:start;border-top:5px solid #78553d}
    body[data-map-layout=studio] #pv-firebase-gate section>h1,body[data-map-layout=studio] #pv-firebase-gate section>p,body[data-map-layout=studio] #pv-google-login{grid-column:1}
    body[data-map-layout=studio] #pv-test-login{grid-column:2;grid-row:1 / 5;margin:0;padding:0 0 0 24px;border:0;border-left:1px solid #d7ded9}
    body[data-map-layout=focus] #pv-firebase-gate section{width:min(100%,376px)}
    body[data-map-layout=focus] #pv-firebase-gate .pv-login-test-toggle{display:block;color:#25544d;background:transparent;margin:14px auto 0;padding:8px;text-decoration:underline}
    #pv-firebase-gate form[hidden]{display:none}
    #pv-firebase-error{color:#9f3025;line-height:1.5;min-height:1.5em;margin-bottom:0}
    #pv-firebase-gate .pv-login-map{display:none}
    @media (max-width:900px){
      #pv-firebase-gate{
        --gate-pad:clamp(16px,5vw,26px);
        grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(min-content,1fr);
        height:var(--app-height,100dvh); color-scheme:light; overscroll-behavior:contain;
        background:#eef4ef; color:#173b36;
        padding:max(14px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
      }
      body #pv-firebase-gate[open] section{
        display:block; width:min(100%,440px); min-width:0; overflow:visible; overflow-wrap:anywhere;
        padding:var(--gate-pad); background:#fff; border:1px solid #d7e5df; border-radius:22px;
        box-shadow:0 18px 48px #173b3610;
      }
      #pv-firebase-gate #pv-firebase-title{
        position:relative; isolation:isolate; display:flex; align-items:center;
        min-height:94px; margin:calc(-1 * var(--gate-pad)) calc(-1 * var(--gate-pad)) 18px;
        padding:16px var(--gate-pad); overflow:hidden; border-radius:21px 21px 0 0;
        font:750 28px/1.1 system-ui; letter-spacing:-.05em; background:#123f39; color:#fff;
      }
      #pv-firebase-gate .pv-login-map{
        display:block; position:absolute; z-index:-1; inset:0 0 0 auto; height:100%; width:52%;
        mask-image:linear-gradient(90deg,transparent,#000 36%);
      }
      #pv-firebase-gate section > p{font-size:15px; line-height:1.55; margin:0 0 18px; color:#425c55}
      #pv-firebase-gate #pv-firebase-error{margin:12px 0 0; min-height:0; color:#9f3025}
      #pv-firebase-gate #pv-firebase-error:empty{margin:0}
      #pv-firebase-gate :is(button,input,select){
        min-height:50px; border-radius:12px; font-size:16px; touch-action:manipulation; scroll-margin-block:14px;
      }
      #pv-firebase-gate button{font-weight:650; padding:10px 12px; line-height:1.35; background:#07685d}
      #pv-firebase-gate button:active{background:#12443d}
      body #pv-firebase-gate[open] .pv-login-test-toggle{
        display:flex; justify-content:center; align-items:center; gap:12px; min-height:46px;
        margin:8px 0 0; color:#35564e; font-size:15px; background:transparent; text-decoration:none;
      }
      #pv-firebase-gate .pv-login-test-toggle::after{
        content:""; width:7px; height:7px; border:solid currentColor; border-width:0 2px 2px 0;
        transform:translateY(-2px) rotate(45deg);
      }
      #pv-firebase-gate .pv-login-test-toggle[aria-expanded=true]::after{transform:translateY(2px) rotate(225deg)}
      #pv-firebase-gate #pv-test-login{margin:6px 0 0; padding:4px 0 0; border:0; border-top:1px solid #d7ded9}
      #pv-firebase-gate #pv-test-title{position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%)}
      #pv-firebase-gate #pv-test-login button{background:#e5f3ed; color:#125347; border:1px solid #abcec2}
      #pv-firebase-gate #pv-test-login button:active{background:#cae7dd}
    }
    @media (max-width:900px) and (max-height:480px){
      #pv-firebase-gate #pv-firebase-title{min-height:56px; padding-block:12px; font-size:23px}
      #pv-firebase-gate section > p{margin-bottom:12px}
    }
    @media (max-width:900px) and (prefers-reduced-motion:no-preference){
      #pv-firebase-gate button{transition:background-color .15s, color .15s}
      #pv-firebase-gate .pv-login-test-toggle::after{transition:transform .16s ease}
    }
  `;document.head.append(style);
  const gate=document.createElement('dialog');gate.id='pv-firebase-gate';gate.dataset.pvManaged='';gate.setAttribute('role','dialog');gate.setAttribute('aria-modal','true');gate.setAttribute('aria-labelledby','pv-firebase-title');
  gate.innerHTML=`<section><h1 id="pv-firebase-title">PlanView
    <svg class="pv-login-map" viewBox="0 0 180 94" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <path fill="#18564c" d="M0 0h180v94H0z"/>
      <path fill="#24695a" d="M16 0h53L50 44 0 27zM141 55l39-15v54h-22zM51 94l22-33 25 33z"/>
      <path d="M8 3l38 91M42-5L0 62l54 13L96 0M15 49l74 17M71 30l15 64M142 0l38 83M120 45l24 49M180 11l-72 27 72 22M117 68l63 17" fill="none" stroke="#81bb9e" stroke-opacity=".48"/>
      <path d="M108-8C77 30 157 39 92 105" fill="none" stroke="#65bbb7" stroke-width="15"/>
      <path d="M-5 80L187 22M0 10l62 22 17-38M141 97l-13-34 61-28" fill="none" stroke="#d8e9c9" stroke-width="3"/>
      <circle cx="130" cy="39" r="13" fill="#fff" opacity=".22"/>
      <circle cx="130" cy="39" r="7" stroke="#fff" fill="#0a695c" stroke-width="3"/>
    </svg>
    </h1>
    <p>30 Tage kostenlos mit Google · 5 KI-Suchen pro Tag.<br>30-day Google trial · 5 AI searches per day.</p>
    <button type="button" id="pv-google-login" disabled>Mit Google anmelden</button>
    <button type="button" class="pv-login-test-toggle" disabled aria-controls="pv-test-login" aria-expanded="false">Testzugang · Test account</button>
    <form id="pv-test-login" method="dialog" aria-labelledby="pv-test-title">
      <h2 id="pv-test-title">Testzugang · Test account</h2>
      <label for="pv-test-username">Benutzername · Username</label>
      <select id="pv-test-username" name="username" autocomplete="username" required disabled></select>
      <label for="pv-test-password">Passwort · Password · Wachtwoord</label>
      <input id="pv-test-password" type="password" name="password" autocomplete="current-password" required disabled>
      <button type="submit" disabled>Mit Testkonto anmelden</button>
    </form><p id="pv-firebase-error" role="status" aria-live="polite"></p><button id="pv-login-retry" type="button" hidden></button></section>`;
  gate.addEventListener('cancel',event=>event.preventDefault());
  const testToggle=gate.querySelector('.pv-login-test-toggle');
  const testForm=gate.querySelector('form');
  const username=gate.querySelector('#pv-test-username');
  const password=gate.querySelector('#pv-test-password');
  // Block native form navigation before insertion, even during slow or failed initialization.
  testForm.addEventListener('submit',event=>event.preventDefault());
  const button=gate.querySelector('#pv-google-login'),testButton=gate.querySelector('[type="submit"]'),retry=gate.querySelector('#pv-login-retry');
  function setReady(ready){
    for(const control of [button,testToggle,username,password,testButton])control.disabled=!ready;
    testForm.setAttribute('aria-busy',String(!ready));
  }
  setReady(false);
  retry.hidden=true;
  retry.addEventListener('click',()=>location.reload());
  document.body.append(gate);
  for(const account of TEST_ACCOUNTS){
    const option=document.createElement('option');
    option.value=account.name;
    option.textContent=account.name;
    username.append(option);
  }
  username.addEventListener('change',()=>{password.value='';showError();});
  const phone=window.matchMedia('(max-width:900px)');
  let testExpanded=false;
  function updateLoginLayout(){
    const secondary=phone.matches||document.body.dataset.mapLayout==='focus';
    const collapsed=secondary&&!testExpanded&&!testForm.contains(document.activeElement);
    testForm.hidden=collapsed;
    testToggle.setAttribute('aria-expanded',String(!collapsed));
  }
  testToggle.addEventListener('click',()=>{
    testExpanded=testForm.hidden;
    testForm.hidden=!testExpanded;
    testToggle.setAttribute('aria-expanded',String(!testForm.hidden));
    if(!testForm.hidden)username.focus();
  });
  phone.addEventListener('change',updateLoginLayout);
  new MutationObserver(updateLoginLayout).observe(document.body,{attributes:true,attributeFilter:['data-map-layout']});
  let errorKey='loading';
  function showError(key=''){
    errorKey=key;
    gate.querySelector('[role="status"]').textContent=loginMessages[key]?.()||'';
    gate.querySelector('section > p').hidden=key==='expired';
    gate.querySelector('#pv-google-login').textContent=key==='expired'
      ? tr('Switch Google account','Ander Google-account kiezen','Google-Konto wechseln')
      : tr('Continue with Google','Doorgaan met Google','Mit Google anmelden');
    if(key && phone.matches && gate.open){
      gate.querySelector('[role="status"]').scrollIntoView({block:'nearest'});
    }
  }
  function translateGate(){
    gate.querySelector('section > p').textContent=tr('New to Planview? Sign in with Google for 30 days and five AI searches a day.','Nieuw bij Planview? Meld je aan met Google voor 30 dagen toegang en vijf AI-zoekopdrachten per dag.','Neu bei Planview? Mit Google erhältst du 30 Tage Zugang und fünf KI-Suchen pro Tag.');
    const testLabel=tr('Test account','Testaccount','Testzugang');
    testToggle.textContent=testLabel;
    gate.querySelector('#pv-test-title').textContent=testLabel;
    gate.querySelector('label[for="pv-test-username"]').textContent=tr('Username','Gebruikersnaam','Benutzername');
    gate.querySelector('label[for="pv-test-password"]').textContent=tr('Password','Wachtwoord','Passwort');
    gate.querySelector('[type="submit"]').textContent=tr('Sign in with test account','Aanmelden met testaccount','Mit Testkonto anmelden');
    retry.textContent=tr('Restart sign-in','Aanmelden opnieuw starten','Anmeldung neu starten');
    showError(errorKey);
  }
  translateGate();
  // The main UI restores its saved language during load, after the gate mounts.
  window.addEventListener('load',translateGate,{once:true});
  window.addEventListener('planview-language-change',translateGate);
  updateLoginLayout();
  gate.showModal();
  return {gate,showError,setReady,button,retry,form:testForm,username,password,testButton,error:gate.querySelector('[role="status"]')};
}
async function boot() {
  if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));
  const ui=mount();
  try {
    const runtimeResponse=await originalFetch('/firebase-runtime.json',{cache:'no-store'});if(!runtimeResponse.ok)throw Error();const runtime=await runtimeResponse.json();
    if(!/^https:\/\/europe-west1-[a-z0-9-]+\.cloudfunctions\.net\/planviewApi$/.test(runtime.apiBase))throw Error();apiBase=runtime.apiBase;
    const firebaseResponse=await originalFetch('/__/firebase/init.json');if(!firebaseResponse.ok)throw Error();const firebaseConfig=await firebaseResponse.json();
    if(firebaseConfig.projectId!==runtime.projectId)throw Error();
    auth=getAuth(initializeApp(firebaseConfig));
    ui.button.addEventListener('click',async()=>{ui.button.disabled=true;ui.showError();try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);}catch{ui.showError('google');}finally{ui.button.disabled=false;}});
    ui.form.addEventListener('submit',async event=>{
      event.preventDefault();if(ui.testButton.disabled)return;ui.testButton.disabled=true;ui.username.disabled=true;ui.showError();
      try {
        const account=TEST_ACCOUNTS.find(account=>account.name===ui.username.value);
        if(!account)throw Error();
        await signInWithEmailAndPassword(auth,account.email,ui.password.value);
      }catch{ui.showError('test');}
      finally{ui.password.value='';ui.username.disabled=false;ui.testButton.disabled=false;}
    });
    let sessionVersion=0;
    expireSession=()=>{
      sessionVersion++;accountStorage.lock();
      clearTimeout(expiryTimer);
      if(!ui.gate.open)ui.gate.showModal();
      setAccountScope('expired');
      ui.showError('expired');
    };
    function watchExpiry(date){
      clearTimeout(expiryTimer);
      const remaining=Date.parse(date)-Date.now();
      if(remaining<=0){expireSession();return;}
      expiryTimer=setTimeout(()=>watchExpiry(date),Math.min(remaining,86_400_000));
    }
    let first=true;
    onAuthStateChanged(auth,async user=>{
      const version=++sessionVersion;
      if(!ui.gate.open)ui.gate.showModal();
      accountStorage.lock();
      resolveReady();
      clearTimeout(expiryTimer);
      setAccountScope('signed-out');
      if(!user){searchFeedback?.destroy();searchFeedback=null;testFeedback?.destroy();testFeedback=null;weeklyQuota?.destroy();weeklyQuota=null;accountHeader?.destroy();accountHeader=null;if(!ui.gate.open)ui.gate.showModal();first=false;return;}
      try {
        const response=await window.fetch('/api/status');
        if(version!==sessionVersion||auth.currentUser?.uid!==user.uid)return;
        if(response.status===402){expireSession();first=false;return;}
        if(!response.ok){if(!ui.gate.open)ui.gate.showModal();ui.showError(response.status===403?'denied':'backend');return;}
        const status=await response.json();
        if(version!==sessionVersion||auth.currentUser?.uid!==user.uid)return;
        if(!first){location.reload();return;}
        const isAdmin=status.credentialScope==='shared'&&status.canManageKeys===true;
        const isTester=!isAdmin&&status.accountType==='test-user';
        const isTrial=status.accountType==='google-trial';
        const role=isAdmin?'admin':isTester?'tester':isTrial?'trial':'member';
        if(isTrial&&Date.parse(status.trialEndsAt)<=Date.now()){expireSession();first=false;return;}
        const active=await accountStorage.activate(runtime.projectId,user.uid,{
          isAdmin,
          confirmMove:()=>window.confirm(tr(
            'Move older cases, comparisons and searches from this browser into this account? They have no owner labels. Continue only if this was your private browser and all the records are yours.',
            'Oudere dossiers, vergelijkingen en zoekopdrachten uit deze browser naar dit account verplaatsen? De eigenaar is onbekend. Ga alleen door als je deze browser alleen gebruikte en alles van jou is.',
            'Ältere Fälle, Vergleiche und Suchen aus diesem Browser in dieses Konto verschieben? Sie sind keinem Konto zugeordnet. Nur fortfahren, wenn du diesen Browser allein genutzt hast und alle Einträge dir gehören.')),
          onImportError:()=>window.alert(tr('Import failed. Check browser storage.','Importeren mislukt. Controleer de browseropslag.','Import fehlgeschlagen. Browserspeicher prüfen.'))
        });
        if(!active||version!==sessionVersion)return;
        setAccountScope(role,status.trialEndsAt||'');
        const profile=isTester
          ? {name:status.testerName||user.displayName||tr('Test account','Testaccount','Testzugang'),email:''}
          : {name:user.displayName||user.email||'Planview user',email:user.email||''};
        accountHeader=mountAccountHeader({user:profile,isAdmin,accountType:role,onSignOut:async()=>{await signOut(auth);location.reload();}});
        ui.gate.close();
        if(isAdmin){mountAdminMonitoring();mountAdminFeedback();}
        else if(isTrial){weeklyQuota=mountWeeklyQuota({container:accountHeader.quotaSlot,daily:true});watchExpiry(status.trialEndsAt);}
        else if(isTester){weeklyQuota=mountWeeklyQuota({container:accountHeader.quotaSlot});testFeedback=mountTestFeedback({container:accountHeader.feedbackSlot});searchFeedback=mountSearchFeedback();}
      }catch{
        if(version!==sessionVersion)return;
        accountStorage.lock();ui.showError('backend');ui.retry.hidden=false;
      }
      first=false;
    });
    ui.showError();ui.setReady(true);
  }catch{resolveReady();ui.setReady(false);ui.retry.hidden=false;ui.showError('backend');}
}
boot();
