/* One phone shell around the native map, search, layers, dossier and account controls.
   Keep the underlying map mounted. Each tool retains its own draft and scroll position. */
(() => {
  const $ = id => document.getElementById(id);
  const phone = matchMedia('(max-width:900px)');
  const tr = (en,nl,de) => ({nl,de}[document.documentElement.lang] || en);
  // Browsing a map sample is local. Only Details starts a full point inspection.
  function mountResultCards(workspace,make){
    const search=window.planviewAdvanced;
    const browse=make('button','phone-browse-results',$('advanced-results-view'));
    $('advanced-results-view').prepend(browse);
    const card=make('section','phone-result-card',workspace);
    card.hidden=true;
    const info=make('div','phone-result-info',card);
    info.setAttribute('aria-live','polite');info.setAttribute('aria-atomic','true');
    const title=make('strong','phone-result-title',info);
    const verdict=make('span','phone-result-verdict',info);
    const sources=make('small','phone-result-sources',info);
    const open=make('small','phone-result-open',info);
    const close=make('button','phone-result-close',card);
    const actions=make('div','phone-result-actions',card);
    const previous=make('button','phone-result-previous',actions);
    const list=make('button','phone-result-list',actions);
    const details=make('button','phone-result-details',actions);
    const next=make('button','phone-result-next',actions);
    previous.textContent='←';next.textContent='→';close.textContent='×';
    const visible=()=>search.results.filter(search.resultVisible);
    let current=null,gesture=null,halo=null;
    function dismiss(){
      if(card.hidden)return;
      card.hidden=true;gesture=null;
      halo?.remove();halo=null;search.previewResult=null;
      document.body.style.removeProperty('--phone-card');
      search.syncMarkerSelection();
    }
    function layout(){
      if(card.hidden)return;
      const box=card.getBoundingClientRect(),map=state.map.getContainer().getBoundingClientRect();
      const side=matchMedia('(min-width:610px) and (max-height:520px)').matches;
      document.body.style.setProperty('--phone-card',side?'0px':(map.bottom-box.top+6)+'px');
      state.map.panInside(current.point,{animate:false,
        paddingTopLeft:[side?box.right-map.left+28:28,side?78:124],
        paddingBottomRight:[70,side?32:map.bottom-box.top+32]});
    }
    function render(){
      const items=visible(),index=items.indexOf(current);
      browse.hidden=!phone.matches||!items.length||search.busy;
      browse.textContent=tr('Browse on map','Bekijk op kaart','Auf Karte ansehen')+' · '+items.length;
      if(!phone.matches||index<0){dismiss();current=null;return;}
      if(card.hidden)return;
      const status=search.resultStatus(current);
      card.setAttribute('aria-label',tr('Map results','Kaartresultaten','Kartentreffer'));
      const pin=items.length!==search.results.length?'#'+(search.results.indexOf(current)+1):'';
      title.textContent=[pin,(index+1)+' / '+items.length,current.parcelEvidence?.parcel?.label||current.name,current.municipality].filter(Boolean).join(' · ');
      verdict.textContent=status.verdict;
      sources.textContent=status.source;
      open.hidden=!status.open.length;
      open.textContent=tr('Still open','Nog te controleren','Weiterhin offen')+' · '+status.open.join(' · ');
      previous.setAttribute('aria-label',tr('Previous result','Vorig resultaat','Vorheriger Treffer'));
      next.setAttribute('aria-label',tr('Next result','Volgend resultaat','Nächster Treffer'));
      previous.disabled=index===0;next.disabled=index===items.length-1;
      list.textContent=tr('List','Lijst','Liste');
      details.textContent='Details';
      close.setAttribute('aria-label',tr('Close results','Sluit resultaten','Treffer schließen'));
    }
    function show(item){
      if(!item||!phone.matches)return;
      current=item;search.previewResult=item;card.hidden=false;info.scrollTop=0;render();
      if(card.hidden)return;
      state.map.stop();state.map.setView(item.point,Math.max(17,state.map.getZoom()),{animate:false});
      halo?.remove();
      halo=L.circleMarker(item.point,{radius:23,color:'#08786d',weight:3,fillOpacity:.08,interactive:false}).addTo(state.map);
      search.syncMarkerSelection(item.point);
      layout();
    }
    function move(step){
      const items=visible();
      show(items[items.indexOf(current)+step]);
      if(previous.disabled&&step<0)next.focus({preventScroll:true});
      if(next.disabled&&step>0)previous.focus({preventScroll:true});
    }
    function start(){
      const items=visible();
      if(!items.length||!phone.matches||search.busy)return;
      if(state.perspective)togglePerspective();
      search.setOpen(false);
      show(items.includes(current)?current:items[0]);
      details.focus({preventScroll:true});
    }
    browse.onclick=start;
    previous.onclick=()=>move(-1);next.onclick=()=>move(1);
    close.onclick=()=>{dismiss();$('pv-mobile-nav').querySelector('[data-view=explore]')?.focus({preventScroll:true});};
    list.onclick=()=>{dismiss();search.setOpen(true,{tab:'results'});browse.focus({preventScroll:true});};
    details.onclick=()=>{dismiss();search.openResult(current);};
    card.onkeydown=event=>{
      if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
        event.preventDefault();move(event.key==='ArrowRight'?1:-1);
      }else if(event.key==='Escape'){event.preventDefault();close.click();}
    };
    info.onpointerdown=event=>{
      if(!event.isPrimary||event.button!==0)return;
      gesture={id:event.pointerId,x:event.clientX,y:event.clientY};
      info.setPointerCapture(event.pointerId);
    };
    info.onpointercancel=()=>{gesture=null;};
    info.onpointerup=event=>{
      if(gesture?.id!==event.pointerId)return;
      const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
      gesture=null;
      if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx<0?1:-1);
    };
    window.addEventListener('planview-search-busy',event=>{
      render();
      if(!event.detail.busy&&search.screening&&search.resultProgress?.phase==='complete'&&
        search.open&&search.activeTab==='results'&&!document.querySelector('dialog[open]'))start();
    });
    window.addEventListener('planview-search-results',render);
    window.addEventListener('planview-language-change',render);
    window.addEventListener('planview-view-change',event=>{if(event.detail.view!=='explore')dismiss();});
    for(const id of ['pv-mobile-nav','mobile-perspective','fit-city','mobile-map-options'])$(id).addEventListener('click',dismiss,true);
    $('search').addEventListener('focus',dismiss);
    phone.addEventListener('change',render);
    new ResizeObserver(layout).observe(card);
    render();
  }
  function mount(){
    const body = document.body, nav = $('pv-mobile-nav'), options = $('mobile-map-options');
    const menu = options.querySelector('.mobile-map-menu'), summary = options.querySelector('summary');
    const search = $('search'), locationList = $('search-results'), workspace = document.querySelector('.workspace');
    const tools = $('pv-toolbar');
    const make = (tag,id,parent) => {
      const node = document.createElement(tag);
      node.id = id;
      node.dataset.pvManaged = '';
      if(tag==='button') node.type='button';
      parent.append(node);
      return node;
    };
    const scrim = make('div','phone-tools-scrim',workspace);
    scrim.hidden=true;
    scrim.setAttribute('aria-hidden','true');
    const close = make('button','phone-close-tools',menu);
    const heading = make('header','phone-tools-title',menu);
    const title = make('strong','phone-tools-label',heading);
    heading.append(close);menu.prepend(heading);
    close.innerHTML=icon('x');
    close.onclick=()=>{ options.open=false;summary.focus({preventScroll:true}); };
    const extra = make('div','phone-tools-extra',menu);
    const done = make('button','phone-apply-tools',menu);
    done.onclick=close.onclick;
    const showLayers = make('button','phone-apply-layers',$('sidebar'));
    showLayers.onclick=()=>$('close-layers').click();
    $('pv-zoom-detail').addEventListener('click',()=>{ if(phone.matches)showLayers.click(); });
    const badge = make('span','phone-logo',search.parentNode);
    badge.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" d="M4 8.5 12 5l8 3.3L28 5v18.5L20 27l-8-3.3L4 27z"/><path d="M12 5v18.7M20 8.5V27M5 21l8-8 6 3.6 8-7" stroke="var(--on-accent)" fill="none" stroke-width="1.85"/></svg>';
    badge.setAttribute('role','img');badge.setAttribute('aria-label','PlanView');
    search.before(badge);
    const action = make('section','phone-map-action',workspace);
    action.hidden=true;
    const hint = make('span','phone-tool-hint',action);
    hint.setAttribute('role','status');
    const exit = make('button','phone-tool-exit',action);
    // Keep the installed account, language and layout handlers intact. Restore each
    // element at its original location when resizing from a phone to the desktop.
    const parked = new Map();
    function placeUtilities(){
      for(const [element,anchor] of parked){
        if(!phone.matches || !anchor.isConnected){
          if(anchor.isConnected)anchor.replaceWith(element);else element.remove();
          parked.delete(element);
        }
      }
      if(!phone.matches)return;
      const candidates = [$('atlas-browse'),$('dc-folio-toggle'),$('dc-command-toggle'),
        tools.querySelector('.pv-demo-link'),$('pv-firebase-header-quota'),$('pv-firebase-header-feedback')];
      for(const element of candidates){
        if(!element || parked.has(element) || extra.contains(element))continue;
        const anchor=document.createComment('PlanView utility');
        element.replaceWith(anchor);parked.set(element,anchor);extra.append(element);
      }
    }
    const header = document.querySelector('.topbar');
    const portals = new MutationObserver(placeUtilities);
    portals.observe(header,{childList:true,subtree:true});
    portals.observe(tools,{childList:true});
    extra.addEventListener('click',e=>{
      if(e.target.closest('#atlas-browse,#dc-folio-toggle,#dc-command-toggle,.pv-demo-link'))options.open=false;
    });
    let measure=null, draw=null;
    function updateMode(){
      const active=!!(measure || draw);
      body.classList.toggle('phone-tool-active',active && phone.matches);
      action.hidden=!active || !phone.matches;
      if(action.hidden)return;
      options.open=false;
      if(draw){
        hint.textContent=draw.message;
        exit.textContent=tr('Cancel','Annuleren','Abbrechen');
      }else{
        const distance=measure.distance;
        hint.textContent=measure.points===2&&Number.isFinite(distance)
          ? new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:distance>=1000?2:0})
              .format(distance>=1000?distance/1000:distance)+(distance>=1000?' km':' m')
          : measure.points ? tr('Tap the end point','Tik op het eindpunt','Endpunkt antippen')
                           : tr('Tap the start point','Tik op het beginpunt','Startpunkt antippen');
        exit.textContent=tr('Done','Klaar','Fertig');
      }
    }
    function cancelTool(restore=false){
      if(draw)window.planviewAdvanced.cancelDrawing({restore});
      if(measure)window.planviewUI.stopMeasure();
    }
    exit.onclick=()=>cancelTool(true);
    window.addEventListener('planview-measure-change',e=>{ measure=e.detail.active?e.detail:null;updateMode(); });
    window.addEventListener('planview-drawing-change',e=>{ draw=e.detail.drawing?e.detail:null;updateMode(); });
    nav.addEventListener('click',e=>{if(e.target.closest('button')) cancelTool();},true);
    function dismissAddress(){
      search.dispatchEvent(new Event('planview-address-picked'));
      locationList.hidden=true;search.blur();
    }
    search.addEventListener('planview-address-picked',()=>{if(phone.matches)search.blur();});
    nav.addEventListener('click',dismissAddress,true);
    search.addEventListener('focus',()=>{
      if(!phone.matches)return;
      cancelTool();options.open=false;
      if(search.value)search.select();
    });
    options.addEventListener('toggle',()=>{
      scrim.hidden=!phone.matches || !options.open;
      if(scrim.hidden)return;
      dismissAddress();menu.scrollTop=0;
      close.focus({preventScroll:true});
    });
    scrim.addEventListener('click',()=>{options.open=false;});
    menu.addEventListener('keydown',e=>{
      if(e.key!=='Tab')return;
      if(e.shiftKey && e.target===close){e.preventDefault();done.focus();}
      if(!e.shiftKey && e.target===done){e.preventDefault();close.focus();}
    });
    const mapButton=()=>nav.querySelector('[data-view=explore]');
    function render(){
      const mobile=phone.matches;
      placeUtilities();updateMode();
      nav.setAttribute('aria-label',tr('Navigation','Navigatie','Navigation'));
      title.textContent='PlanView';
      close.setAttribute('aria-label',tr('Close tools','Sluit gereedschap','Werkzeuge schließen'));
      const toMap=tr('Show map','Kaart tonen','Karte anzeigen');
      done.textContent=toMap;
      showLayers.textContent=toMap;
      if(!mobile)return;
      search.placeholder=tr('Address, place or parcel','Adres, plaats of perceel','Adresse, Ort, Flurstück');
      search.enterKeyHint='search';
      summary.title=tr('Map tools','Kaartgereedschap','Kartenwerkzeuge');
      $('fit-city').title=tr('Fit selected region','Toon hele regio','Gewählte Region einpassen');
      $('fit-city').setAttribute('aria-label',$('fit-city').title);
    }
    const desktopAddress=()=>search.getAttribute('aria-label')||search.placeholder;
    phone.addEventListener('change',()=>{
      if(!phone.matches){
        search.placeholder=desktopAddress();
        search.removeAttribute('enterkeyhint');
      }
      render();
    });
    window.addEventListener('planview-language-change',()=>requestAnimationFrame(render));
    // Returning to the map must not open the software keyboard or change the extent.
    $('advanced-close').addEventListener('click',()=>{if(phone.matches)mapButton()?.focus({preventScroll:true});});
    $('fit-city').addEventListener('click',()=>{
      if(phone.matches && body.dataset.inspector==='open') window.planviewUI.closeInspector();
    });
    document.addEventListener('keydown',e=>{
      if(!phone.matches||e.key!=='Escape'||e.defaultPrevented||!$('services-dialog').hidden||document.querySelector('dialog[open]'))return;
      if(body.dataset.ghTask==='home') {e.preventDefault();$('atlas-map')?.click();}
    });
    mountResultCards(workspace,make);
    render();
  }
  window.addEventListener('load',mount,{once:true});
})();
