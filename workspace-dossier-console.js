/* Dossier and Studio are alternate desks for the same map, search and evidence. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const words = {
    folio: ['Dossier', 'Dossier', 'Dossier'], title: ['Planning dossier', 'Ruimtelijk dossier', 'Planungsdossier'],
    contents: ['Contents', 'Inhoud', 'Inhalt'], area: ['Research area', 'Onderzoeksgebied', 'Untersuchungsgebiet'],
    address: ['Inspect an address', 'Onderzoek een adres', 'Adresse untersuchen'], find: ['Find suitable sites', 'Zoek geschikte locaties', 'Geeignete Flächen suchen'],
    layers: ['Map layers', 'Kaartlagen', 'Kartenebenen'], history: ['Search history', 'Zoekgeschiedenis', 'Suchverlauf'],
    saved: ['Saved sites', 'Bewaarde locaties', 'Gespeicherte Flächen'], compare: ['Site comparison', 'Locatievergelijking', 'Flächenvergleich'],
    permits: ['Permit history', 'Vergunninghistorie', 'Genehmigungshistorie'], rules: ['Planning rules', 'Planregels', 'Planungsregeln'],
    sources: ['Source documents', 'Brondocumenten', 'Quelldokumente'], results: ['Search results', 'Zoekresultaten', 'Suchergebnisse'],
    measure: ['Measure distance', 'Afstand meten', 'Entfernung messen'], draw: ['Draw research area', 'Onderzoeksgebied tekenen', 'Suchgebiet zeichnen'],
    settings: ['Workspace settings', 'Werkruimte-instellingen', 'Arbeitsbereich einstellen'], commands: ['Commands', 'Opdrachten', 'Befehle'],
    palette: ['Command palette', 'Opdrachtenpalet', 'Befehlspalette'], filter: ['Filter commands', 'Opdrachten filteren', 'Befehle filtern'],
    noMatch: ['No matching commands', 'Geen passende opdrachten', 'Keine passenden Befehle'],
    selected: ['Selected site', 'Geselecteerde locatie', 'Gewählter Standort'], map: ['Map', 'Kaart', 'Karte'], desk: ['Workspace', 'Werkruimte', 'Arbeitsbereich'],
    close: ['Close', 'Sluiten', 'Schließen'], center: ['Map centre', 'Kaartmiddelpunt', 'Kartenmittelpunkt'],
    register: ['Candidate register', 'Kandidatenregister', 'Trefferregister'], cards: ['Evidence cards', 'Bewijskaarten', 'Befundkarten'],
    site: ['Site', 'Locatie', 'Standort'], use: ['Land use', 'Grondgebruik', 'Nutzung'], size: ['Parcel area', 'Perceeloppervlak', 'Flurstücksfläche'],
    checks: ['Checks', 'Controles', 'Prüfungen'], inspect: ['Inspect', 'Onderzoeken', 'Prüfen'], card: ['Evidence', 'Bewijs', 'Befunde'],
    missing: ['Unknown', 'Onbekend', 'Unbekannt'], closeFolio: ['Close dossier', 'Dossier sluiten', 'Dossier schließen']
  };
  const t = key => words[key][{nl:1, de:2}[document.documentElement.lang.split('-')[0]] || 0];
  const paths = {
    folio:'M3 5c3-1.5 6-1.2 9 1 3-2.2 6-2.5 9-1v13c-3-1.5-6-1.2-9 1-3-2.2-6-2.5-9-1z M12 6v13',
    commands:'m4 6 5 5-5 5m8 1h7', address:'M18 10c0 4-6 10-6 10s-6-6-6-10a6 6 0 1 1 12 0z M12 8v4m-2-2h4',
    find:'M15 10a5 5 0 1 1-10 0 5 5 0 0 1 10 0z M14 14l6 6',
    layers:'m3 9 9-5 9 5-9 5z M3 13l9 5 9-5 M3 17l9 5 9-5',
    saved:'M6 4h12v16l-6-4-6 4z', compare:'M3 5h7v14H3z M14 5h7v14h-7z', history:'M4 11a8 8 0 1 1 2 7 M4 5v6h6 M12 8v5l3 2'
  };
  function svg(key) {return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="${paths[key]}"/></svg>`;}
  const keyText = key => `<span data-dc-text="${key}"></span>`;
  const groups = {map:['address','find','layers','draw','measure'],desk:['results','history','saved','compare','settings'],selected:['rules','permits','sources']};
  let lastLayout, sortKey='site', sortDirection=1, presentation='register', focusBeforeDialog, boundMap;
  let hasOpenedCover=false;

  function setCover(open) {
    document.body.dataset.dcCover = open?'open':'closed';
    $('dc-folio-toggle').setAttribute('aria-expanded',String(open && !$('advanced-panel').hidden));
  }
  function openFolio() {
    if (window.planviewUI.view==='compare'||window.planviewUI.view==='cases') window.planviewUI.setView('explore');
    window.planviewAdvanced.setOpen(true,{tab:'request',focus:false});
    setCover(true);
    $('advanced-panel').scrollTop=0;
    $('dc-folio-title').focus({preventScroll:true});
    refreshCounts();
  }
  function dispatch(action) {
    const ui=window.planviewUI, advanced=window.planviewAdvanced;
    setCover(false);
    if (action==='saved'||action==='compare') {ui.setView(action==='saved'?'cases':'compare');return;}
    if (action==='settings') {$('services-settings').click();return;}
    if (ui.view==='compare'||ui.view==='cases') ui.setView('explore');
    if (['find','results','history'].includes(action)) {
      advanced.setOpen(true,{tab:action==='find'?'request':action,focus:false});
      const target=action==='find'?$('advanced-query'):$('research-tab-'+action);
      target?.focus({preventScroll:true});return;
    }
    if (action==='address') {
      $('journey-nav-inspect').click();
      if(document.body.dataset.left==='layers')$('pv-layers').click();
      $('search').focus();return;
    }
    if (action==='layers') {if(document.body.dataset.left!=='layers') $('pv-layers').click();$('close-layers')?.focus({preventScroll:true});return;}
    if (action==='draw'||action==='measure') {$('pv-'+action).click();return;}
    if (groups.selected.includes(action) && typeof state!=='undefined' && state.selected) {ui.setView('inspect');ui.setInspectorTab(action);$('pv-tab-'+action)?.focus({preventScroll:true});}
  }
  function refreshCounts() {
    $('dc-saved-count').textContent=String(window.planviewUI.savedCount);
    $('dc-compare-count').textContent=String(window.planviewUI.compareCount);
    $('dc-site-chapters').hidden=!(typeof state!=='undefined' && state.selected);
    $('dc-selected-title').textContent=$('detail-content').querySelector('.detail-title-row h2')?.textContent.trim() || t('selected');
    $('dc-area').textContent=$('journey-scope-name')?.textContent.trim() || $('advanced-scope-select')?.selectedOptions[0]?.textContent || 'Nederland';
  }
  function renderCommands() {
    const list=$('dc-command-list'), filter=$('dc-command-query').value.toLocaleLowerCase().trim();
    list.replaceChildren();
    for (const [group,actions] of Object.entries(groups)) {
      if(group==='selected' && !(typeof state!=='undefined' && state.selected))continue;
      const matches=actions.filter(key=>`${t(key)} ${t(group)}`.toLocaleLowerCase().includes(filter));
      if(!matches.length)continue;
      const section=document.createElement('section'), head=document.createElement('h3');head.textContent=t(group);section.append(head);
      for(const key of matches) {
        const button=document.createElement('button');button.type='button';button.dataset.dcAction=key;
        button.textContent=t(key);section.append(button);
      }
      list.append(section);
    }
    if (!list.children.length) {const summary=document.createElement('p');summary.textContent=t('noMatch');list.append(summary);}
  }
  function openCommands() {
    const dialog=$('dc-command-dialog');if(dialog.open)return;
    focusBeforeDialog=document.activeElement;
    $('dc-command-query').value='';renderCommands();dialog.showModal();$('dc-command-query').focus();
  }
  function refreshTelemetry() {
    if(document.body.dataset.mapLayout!=='studio'||typeof state==='undefined'||!state.map)return;
    const map=state.perspective && state.perspectiveReady && state.perspectiveMap || state.map;
    if(boundMap!==map){boundMap?.off('moveend',refreshTelemetry);map.on('moveend',refreshTelemetry);boundMap=map;}
    const center=map.getCenter();
    $('dc-coordinates').textContent=`${center.lat.toFixed(4)}°, ${center.lng.toFixed(4)}°`;
    $('dc-zoom').textContent=`Z ${Number(map.getZoom().toFixed(1))}`;
  }
  function renderRegister() {
    const register=$('dc-register');
    const cards=[...$('advanced-results').querySelectorAll('[data-journey-card],button.advanced-result[data-smart-result]')];
    const available=cards.length>0&&document.body.dataset.mapLayout==='studio';
    register.hidden=!available;
    $('advanced-results-view').dataset.dcPresentation=available?presentation:'cards';
    if(!available)return;
    const rows=cards.map(card=>{
      const index=Number(card.dataset.journeyCard??card.dataset.smartResult);
      const value=selector=>card.querySelector(selector)?.textContent.trim()||'';
      const result=window.planviewAdvanced.results[index], size=result?.parcelEvidence?.parcel?.areaM2;
      return {index,site:value('h3, strong'),use:value('.journey-card-heading p')||(typeof result?.group==='string'?result.group:t('missing')),area:Number.isFinite(size)?size:null,checks:value('.journey-verdict,.pv-result-verdict')};
    });
    rows.sort((a,b)=>{
      if(sortKey==='area'){if(a.area==null)return b.area==null?0:1;if(b.area==null)return -1;return (a.area-b.area)*sortDirection;}
      return a[sortKey].localeCompare(b[sortKey],document.documentElement.lang,{numeric:true})*sortDirection;
    });
    register.querySelectorAll('[data-dc-presentation]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.dcPresentation===presentation)));
    register.querySelectorAll('[data-dc-sort]').forEach(btn=>btn.parentElement.setAttribute('aria-sort',btn.dataset.dcSort===sortKey?(sortDirection===1?'ascending':'descending'):'none'));
    const tbody=register.querySelector('tbody');tbody.replaceChildren();
    if(presentation!=='register')return;
    for(const row of rows){
      const tr=tbody.insertRow(), head=document.createElement('th');head.scope='row';head.textContent=row.site;
      const number=document.createElement('span');number.className='dc-mobile-number';number.textContent=String(row.index+1);
      head.prepend(number);tr.append(head);
      [row.use,row.area==null?t('missing'):row.area.toLocaleString(document.documentElement.lang)+' m²',row.checks].forEach(value=>{tr.insertCell().textContent=value;});
      const cell=tr.insertCell();
      for(const [attribute,label] of [['dcInspect','inspect'],['dcEvidence','card']]){const button=document.createElement('button');button.type='button';button.dataset[attribute]=row.index;button.textContent=t(label);cell.append(button);}
      const height=window.planviewRulesSearch?.resultHeightReviewButton(window.planviewAdvanced.results[row.index]);
      const result=window.planviewAdvanced.results[row.index];
      if(result.heightEvidence)cell.append(window.PlanViewHeightScreen.render(result.heightEvidence,{multiple:result.parcelEvidence?.buildings?.existing?.count>1}));
      if(height)cell.append(height);
    }
  }
  function translate(root=document) {
    root.querySelectorAll('[data-dc-text]').forEach(node=>{node.textContent=t(node.dataset.dcText);});
    $('dc-command-query').placeholder=t('filter');$('dc-command-query').setAttribute('aria-label',t('filter'));
    $('dc-console-status').title=t('center')+' · WGS 84';$('dc-command-close').setAttribute('aria-label',t('close'));
    $('dc-folio-close').setAttribute('aria-label',t('closeFolio'));$('dc-register').querySelector('table').setAttribute('aria-label',t('register'));
    if($('dc-command-dialog').open)renderCommands();refreshCounts();renderRegister();
  }
  function syncLayout() {
    const layout=document.body.dataset.mapLayout;
    if(lastLayout===layout)return;
    lastLayout=layout;
    if(layout==='team'&&innerWidth>900&&!hasOpenedCover&&!$('advanced-query').value&&!window.planviewAdvanced.results.length){setCover(true);hasOpenedCover=true;}
    else setCover(false);
    if(layout!=='studio'&&$('dc-command-dialog').open)$('dc-command-dialog').close();
    refreshCounts();refreshTelemetry();renderRegister();
  }
  function setup() {
    if($('dc-folio'))return;
    if(!$('journey-nav')||!$('journey-scope-name')||!$('pv-toolbar')){requestAnimationFrame(setup);return;}
    const brand=document.querySelector('.brand');
    brand.insertAdjacentHTML('beforeend',`<button type="button" class="dc-toggle" id="dc-folio-toggle" aria-controls="dc-folio">${svg('folio')}${keyText('folio')}</button><button type="button" class="dc-toggle" id="dc-command-toggle" aria-haspopup="dialog" aria-controls="dc-command-dialog">${svg('commands')}${keyText('commands')}</button>`);
    const chapter=(key,count='')=>`<button type="button" data-dc-action="${key}">${svg(key)}${keyText(key)}${count?`<small id="dc-${count}-count"></small>`:''}<i aria-hidden="true">↗</i></button>`;
    $('advanced-panel').insertAdjacentHTML('afterbegin',`<section id="dc-folio" aria-labelledby="dc-folio-title"><button type="button" id="dc-folio-close">×</button><div class="dc-folio-mast"><span>PlanView</span>${svg('folio')}</div><h2 id="dc-folio-title" tabindex="-1">${keyText('title')}</h2><dl class="dc-area"><dt>${keyText('area')}</dt><dd id="dc-area"></dd></dl><div class="dc-cover-leads">${chapter('find')}${chapter('address')}</div><h3>${keyText('contents')}</h3><nav aria-labelledby="dc-folio-title">${chapter('layers')}${chapter('history')}${chapter('saved','saved')}${chapter('compare','compare')}</nav><section id="dc-site-chapters" hidden><h3 id="dc-selected-title"></h3><nav aria-labelledby="dc-selected-title">${['rules','permits','sources'].map(key=>`<button type="button" data-dc-action="${key}">${keyText(key)}<i aria-hidden="true">↗</i></button>`).join('')}</nav></section></section>`);
    document.querySelector('.map-stage').insertAdjacentHTML('beforeend',`<div id="dc-console-status"><b>WGS 84</b><span id="dc-coordinates"></span><span id="dc-zoom"></span></div>`);
    document.body.insertAdjacentHTML('beforeend',`<dialog id="dc-command-dialog" aria-labelledby="dc-command-title"><header>${svg('commands')}<h2 id="dc-command-title">${keyText('palette')}</h2><button type="button" id="dc-command-close">×</button></header><input type="search" id="dc-command-query" autocomplete="off" spellcheck="false"/><div id="dc-command-list"></div></dialog>`);
    const th=(key,label)=>`<th scope="col"><button type="button" data-dc-sort="${key}">${keyText(label)}</button></th>`;
    $('advanced-results').insertAdjacentHTML('beforebegin',`<section id="dc-register" hidden><div class="dc-register-bar"><button type="button" data-dc-presentation="register">${keyText('register')}</button><button type="button" data-dc-presentation="cards">${keyText('cards')}</button></div><div class="dc-register-scroll" tabindex="0"><table><thead><tr>${th('site','site')}${th('use','use')}${th('area','size')}${th('checks','checks')}<th scope="col">${keyText('desk')}</th></tr></thead><tbody></tbody></table></div></section>`);
    $('dc-folio-toggle').onclick=openFolio;
    $('dc-folio-close').onclick=()=>{setCover(false);$('advanced-close').click();$('dc-folio-toggle').focus({preventScroll:true});};
    $('dc-command-toggle').onclick=openCommands;
    const dialog=$('dc-command-dialog');
    $('dc-command-close').onclick=()=>dialog.close();
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();event.preventDefault();dialog.close();}});
    dialog.addEventListener('close',()=>{if(document.activeElement===document.body)focusBeforeDialog?.focus({preventScroll:true});});
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    $('dc-command-query').oninput=renderCommands;
    $('dc-command-query').onkeydown=e=>{if(['ArrowDown','Enter'].includes(e.key)){const button=$('dc-command-list').querySelector('button');if(button){e.preventDefault();if(e.key==='Enter')button.click();else button.focus();}}};
    document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&document.body.dataset.mapLayout==='studio'&&!document.querySelector('dialog[open],#services-dialog:not([hidden])')&&!e.target.closest('input,textarea,select,[contenteditable=true]')){e.preventDefault();openCommands();}});
    document.addEventListener('click',e=>{
      if(document.body.dataset.mapLayout==='team'&&e.target.closest('#journey-nav-find,#pv-research,[data-mobile-tool="search"],.journey-back-results,#advanced-toggle,#research-tab-request,#research-tab-results,#research-tab-history'))setCover(false);
      const button=e.target.closest('[data-dc-action]');if(!button)return;
      if(dialog.open)dialog.close();dispatch(button.dataset.dcAction);
    },true);
    $('dc-register').addEventListener('click',e=>{
      const button=e.target.closest('button');if(!button)return;
      if(button.dataset.dcSort){const next=button.dataset.dcSort;sortDirection=next===sortKey?-sortDirection:1;sortKey=next;renderRegister();return;}
      if(button.dataset.dcPresentation){presentation=button.dataset.dcPresentation;renderRegister();return;}
      const index=button.dataset.dcInspect??button.dataset.dcEvidence;
      if(index===undefined)return;
      const card=$('advanced-results').querySelector(`[data-journey-card="${Number(index)}"],button.advanced-result[data-smart-result="${Number(index)}"]`);if(!card)return;
      const opener=card.matches('[data-smart-result]')?card:card.querySelector('[data-smart-result]');
      if(button.hasAttribute('data-dc-inspect')){opener?.click();return;}
      presentation='cards';renderRegister();const details=card.querySelector('.journey-card-evidence');if(details)details.open=true;
      const target=details?.querySelector('summary')||opener;target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true});
    });
    new MutationObserver(syncLayout).observe(document.body,{attributes:true,attributeFilter:['data-map-layout']});
    new MutationObserver(()=>{ $('dc-folio-toggle').setAttribute('aria-expanded',String(document.body.dataset.dcCover==='open'&&!$('advanced-panel').hidden));}).observe($('advanced-panel'),{attributes:true,attributeFilter:['hidden']});
    new MutationObserver(refreshCounts).observe($('journey-scope-name'),{childList:true,characterData:true,subtree:true});
    new MutationObserver(renderRegister).observe($('advanced-results'),{childList:true});
    window.addEventListener('planview-language-change',()=>requestAnimationFrame(()=>translate()));
    window.addEventListener('planview-collection-change',refreshCounts);
    // Return to the search form after drawing, even when the dossier was open before.
    window.addEventListener('planview-drawing-change',event=>{
      if(event.detail.drawing && innerWidth<=900 && document.body.dataset.dcCover==='open')setCover(false);
    });
    window.addEventListener('planview-search-tab',event=>{if(event.detail.tab!=='request'&&document.body.dataset.dcCover==='open')setCover(false);});
    $('pv-perspective')?.addEventListener('change',()=>requestAnimationFrame(refreshTelemetry));
    translate();syncLayout();
  }
  if(document.readyState==='complete')requestAnimationFrame(setup);else window.addEventListener('load',()=>requestAnimationFrame(setup));
})();
