/* Shared search draft, scope and evidence. The map and inspectors choose their layout separately. */
(() => {
  const $=id=>document.getElementById(id),media=matchMedia('(min-width:901px)'),core=window.PlanViewJourneyCore;
  const tr=(en,nl,de)=>({nl,de}[document.documentElement.lang]||en),safe=value=>esc(String(value??''));
  const label=key=>({quiet:tr('Quietness preference','Rustvoorkeur','Ruhe gewünscht'),accommodation:tr('Accommodation permission','Verblijfsrecht','Unterkunft zulässig')}[key]||window.PlanViewCriteriaUI.text(key));
  const shortLabel=key=>({groups:tr('Zoning','Bestemming','Nutzung'),excludeGroups:tr('Excluded zoning','Uitgesloten bestemming','Ausgeschlossene Nutzung'),statuses:tr('Plan status','Planstatus','Planstatus'),excludeStatuses:tr('Excluded status','Uitgesloten status','Ausgeschlossener Status')}[key]||label(key)).replace(/\s*[≥≤].*$/,'');
  const ui={draft:null,dirty:false,reviewedQuery:'',mode:'find',scopeLayer:null,selected:-1,ready:false};
  const enabled=()=>media.matches;
  const dependencies={contains:geometryContains,labels:shortLabel,parcel:window.PlanViewParcelScreen,environment:window.PlanViewEnvironmentScreen,height:window.PlanViewHeightScreen};
  function describe(spec=ui.draft){return core.describe(spec||{},shortLabel);}
  const mappedDistance=row=>row.id.startsWith('distance:')&&['industry','surface_water'].includes(row.key);
  const mappedLabel=row=>row.key==='industry'?tr('Industrial area','Industrieterrein','Industriegebiet'):tr('Surface water','Oppervlaktewater','Oberflächengewässer');
  function metres(value,upper=false){
    if(upper)return '≤ '+new Intl.NumberFormat(document.documentElement.lang).format(Math.ceil(value))+' m';
    if(value>0&&value<1)return '< 1 m';
    return new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:0}).format(value)+' m';
  }
  function distanceFinding(row){
    if(!Number.isFinite(row.distanceM))return row.coverageComplete&&row.status!=='unknown'?tr('Checked radius clear','Gecontroleerde straal vrij','Kein Objekt im geprüften Radius'):tr('Distance unresolved','Afstand onbekend','Abstand offen');
    if(row.distanceM===0)return tr('0 m · touches or overlaps','0 m · raakt of overlapt','0 m · Kontakt oder Überschneidung');
    if(row.accuracy==='upper-bound')return metres(row.distanceM,true);
    return (row.distanceM>=1?tr('approx. ','ca. ','ca. '):'')+metres(row.distanceM);
  }
  function itemLink(value,collection){
    try{
      const url=new URL(value);
      if(url.origin!=='https://api.pdok.nl'||url.username||url.password)return '';
      const prefix=collection==='perceel'?'/kadaster/brk-kadastrale-kaart/ogc/v1/collections/':'/kadaster/brt-top10nl/ogc/v1/collections/';
      const allowed=collection==='industry'?['functioneel_gebied_vlak','functioneel_gebied_multivlak']:[collection];
      const isItem=allowed.some(name=>{
        const path=prefix+name+'/items/';
        return url.pathname.startsWith(path)&&/^[A-Za-z0-9._-]+$/.test(url.pathname.slice(path.length));
      });
      return isItem?url.href:'';
    }catch{return '';}
  }
  function linkedObject(url,name){
    return url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(name)} ↗</a>`:safe(name);
  }
  function proofDate(value){
    const match=typeof value==='string'&&value.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/);
    if(!match)return '';
    const date=new Date(match[1]+'T12:00:00Z');
    return Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat(document.documentElement.lang,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(date);
  }
  function dateLine(date,checked){
    const stand=proofDate(date),retrieved=proofDate(checked);
    const parts=[stand?tr('Source date ','Bronstand ','Datenstand ')+stand:tr('Source date unavailable','Bronstand onbekend','Datenstand unbekannt')];
    if(retrieved)parts.push(tr('Source retrieved ','Brongegevens opgehaald ','Quelldaten abgerufen ')+retrieved);
    return parts.join(' · ');
  }
  function distanceProof(rows,parcel){
    const checks=rows.filter(mappedDistance);
    if(!checks.length)return '';
    const parcelUrl=itemLink(parcel?.source?.featureUrl,'perceel');
    const base=parcel?.label||parcel?.id;
    const parcelLine=base?`<p class="journey-distance-origin"><strong>${safe(tr('Parcel boundary','Perceelgrens','Grundstücksgrenze'))}</strong> · ${linkedObject(parcelUrl,'BRK · '+base)}<small>${safe(dateLine(parcel.registeredAt,parcel.source?.checkedAt))}</small></p>`:'';
    const items=[...new Map(checks.map(row=>[row.key,row])).values()];
    return `<section class="journey-distance-proof"><h4>${safe(tr('How the distance was checked','Hoe de afstand is bepaald','So wurde der Abstand geprüft'))}</h4>${parcelLine}${items.map(row=>{
      const item=row.item,collection=row.key==='industry'?'industry':'waterdeel_vlak';
      const url=itemLink(item?.url,collection);
      const note=row.accuracy==='upper-bound'?tr('Distance to a known object. A closer object may exist.','Afstand tot een bekend object. Een dichterbij gelegen object is mogelijk.','Abstand zu einem erfassten Objekt. Ein näher gelegenes Objekt ist möglich.'):!Number.isFinite(row.distanceM)?row.coverageComplete&&row.status!=='unknown'?tr('The source covered the checked radius.','De bron dekte de gecontroleerde straal.','Die Quelle deckte den geprüften Radius ab.'):tr('The available records cannot establish this distance.','De beschikbare gegevens geven geen uitsluitsel over de afstand.','Mit den verfügbaren Daten ist der Abstand offen.'):tr('Shortest distance between the mapped areas.','Kortste afstand tussen de ingetekende vlakken.','Kürzester Abstand zwischen den kartierten Flächen.');
      const source=item&&(item.name||item.type||item.id);
      return `<div class="journey-distance-item"><strong>${safe(mappedLabel(row))} · ${safe(distanceFinding(row))}</strong><p>${safe(note)}</p>${source?linkedObject(url,'PDOK TOP10NL · '+source):''}<small>${safe(dateLine(item?.date||item?.registeredAt,row.checkedAt))}</small></div>`;
    }).join('')}</section>`;
  }
  function proximityProgress(p){
    const counts=p.proximityResults,coverage=p.proximityCoverage;
    if(!counts&&!coverage)return '';
    const parts=[tr('Sample of parcels in the search area','Steekproef van percelen in het zoekgebied','Grundstücksstichprobe im Suchgebiet')];
    if(counts){
      const matched=counts.matched??counts.confirmed,shown=counts.displayed??counts.shown,open=counts.unresolved;
      if([matched,shown,open].every(Number.isInteger))parts.push(tr(`${matched} matched · ${open} unresolved · ${shown} shown`,`${matched} passend · ${open} onbeslist · ${shown} getoond`,`${matched} bestätigt · ${open} offen · ${shown} angezeigt`));
    }
    if(coverage){
      const state=coverage.available===false?tr('Water source unavailable','Waterbron niet beschikbaar','Gewässerquelle nicht verfügbar'):coverage.complete?tr('Water coverage complete for requested area','Waterdekking volledig voor opgevraagd gebied','Gewässerabdeckung für das abgefragte Gebiet vollständig'):tr('Water coverage partial','Waterdekking gedeeltelijk','Gewässerabdeckung teilweise');
      const tiles=Number.isInteger(coverage.completeTiles)&&Number.isInteger(coverage.requestedTiles)?tr(` · ${coverage.completeTiles}/${coverage.requestedTiles} tiles complete`,` · ${coverage.completeTiles}/${coverage.requestedTiles} vakken volledig`,` · ${coverage.completeTiles}/${coverage.requestedTiles} Kartenkacheln vollständig`):'';
      parts.push(state+tiles);
    }
    return `<div class="journey-distance-progress">${parts.map(part=>`<p>${safe(part)}</p>`).join('')}</div>`;
  }
  function displayValue(row,value=row.value,actual=false){
    if(mappedDistance(row))return actual?distanceFinding(row):metres(value*1000);
    if(row.key==='granted_unbuilt'&&actual&&value==='positive')return tr('Grant matches a BAG planned-building record; actual construction unverified','Vergunning past bij BAG-gepland pand; daadwerkelijke bouw ongecontroleerd','Genehmigung passt zu geplantem BAG-Gebäude; tatsächliche Ausführung ungeprüft');
    if(row.key==='building_height'){
      if(actual&&value!=null)return tr('Cited limit: ','Bronlimiet: ','Quellenlimit: ')+core.fmt(value,document.documentElement.lang)+' '+label('storeys');
      if(value!=null)return (row.operator==='+'?'+ ':'')+core.fmt(value,document.documentElement.lang)+' '+label('storeys');
      return tr('Compare limits and existing storeys','Limieten en bestaande bouwlagen vergelijken','Limits und Bestandsgeschosse vergleichen');
    }
    if(['permit','nearby_precedents','granted_unbuilt'].includes(row.key)&&typeof value==='string')return ({positive:tr('Published grant evidence','Gepubliceerd vergunningsbewijs','Veröffentlichter Genehmigungsbefund'),negative:tr('Refusal or withdrawal found','Weigering of intrekking gevonden','Ablehnung oder Rücknahme gefunden'),mixed:tr('Mixed case history','Gemengde dossierhistorie','Gemischter Verfahrensverlauf'),context:tr('Nearby cases · applicability open','Zaken in de buurt · toepasbaarheid open','Fälle in der Nähe · Übertragbarkeit offen')}[value]||value);
    if(value==null&&row.key==='unsupported'&&window.PlanViewSearchCore.requestsBuildingHeightReview(row.label))
      return tr('Check plan limits and 3DBAG','Planmaten en 3DBAG toetsen','Planmaße und 3DBAG prüfen');
    if(value==null&&row.key==='unsupported')return tr('Separate review','Apart controleren','Gesondert prüfen');
    if(value==null)return tr('Data missing','Gegevens ontbreken','Daten fehlen');
    if(row.key==='soilClasses')return value.map(v=>label('soil_'+v)).join(' / ');
    if(Array.isArray(value))return value.map(label).join(' / ');
    if(typeof value==='boolean')return value?tr('Yes','Ja','Ja'):tr('No','Nee','Nein');
    return typeof value==='number'?`${value===row.actual&&row.status==='unknown'&&row.key==='maxSlopeDeg'?'≥ ':''}${core.fmt(value,document.documentElement.lang)} ${row.unit}${value===row.actual&&row.status==='unknown'?' · '+tr('unverified','ongecontroleerd','ungeprüft'):''}`.trim():label(value);
  }
  function setDraft(spec){ui.draft=structuredClone(spec);window.PlanViewCriteriaUI.writeSpec(ui.draft);renderCriteria();}
  // One large edit target per condition, with a separate remove button. A point
  // check and a parcel check can have the same value but mean different things.
  const separateCheck=row=>['unsupported','preferQuiet','accommodation','planning_permission'].includes(row.key);
  function mobileCriterion(row,editable){
    const open=separateCheck(row);
    const scope=open?tr('Separate review','Apart controleren','Gesondert prüfen'):
      row.scope==='parcel'?tr('Whole parcel','Hele perceel','Ganzes Grundstück'):
      row.scope==='planning'?tr('Proposal','Voorstel','Vorhaben'):
      row.scope==='building'?tr('Building','Gebouw','Gebäude'):tr('Sample point','Steekproefpunt','Prüfpunkt');
    let value=row.value==null||typeof row.value==='boolean'?'':displayValue(row);
    if(row.key==='nearbyHomes')value=(ui.draft.homeRadiusM||250)+' m';
    const content='<span><small>'+safe(scope)+'</small><strong>'+safe(row.label)+'</strong></span>'+
      (value?'<b>'+safe((row.operator&&row.operator!=='+'?row.operator+' ':'')+value)+'</b>':'');
    const target=editable?'<button type="button" class="journey-edit-criterion" data-criterion-edit="'+safe(row.id)+'">'+content+'<span aria-hidden="true">›</span></button>':'<div>'+content+'</div>';
    // This is a derivative of the proposal. Changing the proposal retires it.
    const remove=row.proposalLocked?'':'<button type="button" class="journey-remove" data-criterion-remove="'+safe(row.id)+'" aria-label="'+safe(tr('Remove criterion: ','Criterium verwijderen: ','Kriterium entfernen: ')+row.label)+'">×</button>';
    return '<div class="journey-criterion" data-criterion-row="'+safe(row.id)+'" data-review="'+open+'">'+target+
      remove+'</div>';
  }
  function renderCriteria(){
    if(!ui.ready)return;const rows=describe(),box=$('journey-criteria');
    if(!enabled()){
      const edits=new Set(window.PlanViewCriteriaUI.pickerCatalog().map(entry=>entry.id));
      box.innerHTML=rows.map(row=>mobileCriterion(row,edits.has(window.PlanViewCriteriaUI.entryForRow(row.id)))).join('');
    }else{
    box.innerHTML=rows.length?rows.map(row=>`<div class="journey-criterion" data-criterion-row="${safe(row.id)}"><span class="journey-criterion-icon" aria-hidden="true">${row.scope==='parcel'?'▱':'◉'}</span><span class="journey-criterion-label">${window.PlanViewCriteriaUI.pickerCatalog().some(entry=>entry.id===window.PlanViewCriteriaUI.entryForRow(row.id))?`<button type="button" class="journey-edit-criterion" data-criterion-edit="${safe(row.id)}">${safe(row.label)}</button>`:safe(row.label)}${row.operator?` <small>${safe(row.operator)}</small>`:''}</span>${typeof row.value==='number'&&!row.id.startsWith('planning:')?`<label class="journey-value"><span class="sr-only">${safe(row.label)}</span><input type="number" min="0" step="any" value="${row.value}" data-criterion-value="${safe(row.id)}"><span>${safe(row.unit)}</span></label>`:`<span class="journey-criterion-value">${safe(displayValue(row))}</span>`}<button type="button" class="journey-remove" data-criterion-remove="${safe(row.id)}" aria-label="${safe(tr('Remove criterion: ','Criterium verwijderen: ','Kriterium entfernen: ')+row.label)}">×</button></div>`).join(''):`<div class="journey-empty-criteria">${safe(tr('Describe your site above or add your first criterion.','Beschrijf je locatie hierboven of voeg een criterium toe.','Beschreibe deine Fläche oben oder füge dein erstes Kriterium hinzu.'))}</div>`;
    }
    const height=window.planviewRulesSearch?.selectedHeightReviewButton(state.selected,ui.draft);
    if(height){
      const row=[...box.querySelectorAll('[data-criterion-row^="unsupported:"] :is(.journey-criterion-label,div)')].find(node=>window.PlanViewSearchCore.requestsBuildingHeightReview(node.textContent));
      row?.append(height);
    }
    for(const row of rows.filter(row=>row.proposalLocked)){
      const element=box.querySelector('[data-criterion-row="'+row.id+'"]');
      element?.querySelector('[data-criterion-remove]')?.remove();
      const input=element?.querySelector('[data-criterion-value]');
      if(input)input.disabled=true;
      const edit=element?.querySelector('[data-criterion-edit]');
      if(edit){edit.dataset.criterionEdit='planning:permission';edit.title=label(ui.draft.planningIntent.project+'Lock');}
    }
    box.querySelectorAll('[data-criterion-edit]').forEach(button=>button.onclick=()=>window.PlanViewCriteriaUI.openPicker(button.dataset.criterionEdit));
    box.querySelectorAll('[data-criterion-remove]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.criterionRemove;
      if(id==='planning:new_build_rules'){window.PlanViewCriteriaUI.openPicker(id);return;}
      setDraft(core.remove(ui.draft,id));ui.dirty=false;window.planviewAdvanced.pending=null;$('advanced-parsed').hidden=true;sync();
    });
    box.querySelectorAll('[data-criterion-value]').forEach(input=>{input.oninput=()=>{if(input.value===''||!input.checkValidity())return;const [section,key,bound]=input.dataset.criterionValue.split(':');if(section==='site')ui.draft.siteCriteria[key]=Number(input.value);else if(section==='environment')ui.draft.environmentCriteria[key]=Number(input.value);else if(section==='distance')ui.draft.distanceRules[key][bound]=Number(input.value);window.PlanViewCriteriaUI.writeSpec(ui.draft);ui.dirty=false;sync();};input.onchange=()=>{
      const [section,key,bound]=input.dataset.criterionValue.split(':');if(input.value===''){setDraft(core.remove(ui.draft,input.dataset.criterionValue));sync();return;}
      if(!input.reportValidity())return;const value=Number(input.value);if(section==='site')ui.draft.siteCriteria[key]=value;else if(section==='environment')ui.draft.environmentCriteria[key]=value;else if(section==='distance')ui.draft.distanceRules[key][bound]=value;
      window.PlanViewCriteriaUI.writeSpec(ui.draft);ui.dirty=false;sync();
    };});
    $('journey-count').textContent=String(rows.length);$('advanced-panel').dataset.hasCriteria=String(rows.length>0);summaryChips();
  }
  function summaryChips(){
    const target=$('journey-active-search');if(!target)return;const spec=window.planviewAdvanced.lastSpec,rows=core.describe(spec||{},shortLabel);
    target.innerHTML=`<button type="button" data-edit-criteria>${safe(window.planviewAdvanced.lastScopeName||$('advanced-scope-label').textContent)}</button>${rows.slice(0,4).map(row=>`<span>${safe(row.label)} ${safe(row.operator)} ${safe(displayValue(row))}</span>`).join('')}<button type="button" data-edit-criteria>${safe(tr('All '+rows.length+' criteria','Alle '+rows.length+' criteria','Alle '+rows.length+' Kriterien'))} ↗</button>`;
    target.querySelectorAll('[data-edit-criteria]').forEach(button=>button.onclick=()=>window.planviewAdvanced.setTab('request'));
  }
  function syncScope(){
    if(!ui.ready)return;
    const a=window.planviewAdvanced,showingResults=a.activeTab==='results'&&a.resultScope,scope=showingResults||a.getScope?.();
    // Address navigation can change the canonical selection without firing a
    // select change event. Refresh both mirrors whenever scope syncs.
    for(const id of ['province','municipality']){const original=$(id),mirror=$('journey-'+id);if(original&&mirror){if(mirror.innerHTML!==original.innerHTML)mirror.innerHTML=original.innerHTML;mirror.value=original.value;}}
    $('journey-scope-name').textContent=scope?.name||tr('Choose your search area','Kies je zoekgebied','Suchgebiet wählen');
    $('journey-scope-picker').value=$('advanced-scope-select').value;for(const option of $('journey-scope-picker').options){const original=$('advanced-scope-select').querySelector(`[value="${option.value}"]`);if(original)option.disabled=original.disabled;option.textContent=({view:tr('Current map view','Huidige kaartweergave','Aktueller Kartenausschnitt'),municipality:tr('Selected municipality','Gekozen gemeente','Gewählte Gemeinde'),province:tr('Selected province','Gekozen provincie','Gewählte Provinz'),country:tr('All Netherlands · 12 provinces','Heel Nederland · 12 provincies','Niederlande · 12 Provinzen'),drawn:tr('Marked area on map','Gemarkeerd kaartgebied','Markierter Kartenbereich')})[option.value]||option.textContent;}if(a.rectangle)a.rectangle.setStyle({opacity:$('advanced-scope-select').value==='drawn'?1:0,fillOpacity:$('advanced-scope-select').value==='drawn'?.1:0});
    if(ui.scopeLayer){state.map.removeLayer(ui.scopeLayer);ui.scopeLayer=null;}
    if(!enabled()){
      $('journey-scope-name').textContent=scope?.error||scope?.name||tr('Choose an area','Kies een gebied','Gebiet wählen');
      $('journey-scope-name').classList.toggle('scope-error',!!scope?.error);
      return;
    }
    if(!a.open||a.drawing||a.bounds&&$('advanced-scope-select').value==='drawn'||scope?.error||showingResults&&a.scopeOutline)return;
    const municipality=state.region?.municipalities?.find(m=>m.code===state.municipality),shape=showingResults?scope.geometry:municipality?.geometry;
    if((showingResults||$('advanced-scope-select').value==='municipality')&&shape)ui.scopeLayer=L.geoJSON(shape,{interactive:false,style:{color:'#167970',weight:2,dashArray:'8 6',fillColor:'#167970',fillOpacity:.045}}).addTo(state.map);
    else if(scope?.bounds)ui.scopeLayer=L.rectangle(scope.bounds,{interactive:false,color:'#167970',weight:2,dashArray:'8 6',fillOpacity:.035}).addTo(state.map);
  }
  function mobileSearch(panel){
    const undo=document.createElement('button');undo.type='button';undo.id='journey-revert-query';
    undo.dataset.pvManaged='';undo.hidden=true;
    $('advanced-query').after(undo);
    undo.onclick=()=>{
      $('advanced-query').value=ui.reviewedQuery;
      $('advanced-query').dispatchEvent(new Event('input',{bubbles:true}));
    };
    const adjust=document.createElement('div');adjust.id='journey-adjust';adjust.dataset.pvManaged='';
    adjust.innerHTML='<button type="button" id="journey-adjust-criteria"></button><button type="button" id="journey-adjust-area"></button>';
    $('advanced-results-view').prepend(adjust);
    $('journey-adjust-criteria').onclick=()=>{
      window.planviewAdvanced.setTab('request');
      const target=panel.querySelector('[data-criterion-edit]')||$('journey-add-criterion');
      if(target.getClientRects().length){
        target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
      }
    };
    $('journey-adjust-area').onclick=()=>{
      window.planviewAdvanced.setTab('request');
      const picker=$('journey-choose-area').parentElement;picker.open=true;
      $('journey-scope-picker').focus({preventScroll:true});picker.scrollIntoView({block:'start'});
    };
    // Errors before a scan (incompatible area, 3D drawing, etc.) do not
    // trigger a progress event. Do not lose them inside a closed disclosure.
    new MutationObserver(()=>{
      if(enabled()||!window.planviewAdvanced.open||window.planviewAdvanced.busy||!$('advanced-status').textContent.trim())return;
      const details=$('journey-status-details');details.hidden=window.planviewAdvanced.activeTab==='history'||window.planviewAdvanced.activeTab==='results'&&!window.planviewAdvanced.screening;
      if(window.planviewAdvanced.activeTab==='request'&&!window.planviewAdvanced.pending){
        details.open=true;panel.scrollTop=0;
      }
    }).observe($('advanced-status'),{childList:true});
  }
  function syncMobile(query,prepared){
    const a=window.planviewAdvanced,panel=$('advanced-panel'),review=!!query&&(ui.dirty||!prepared);
    const labels={request:tr('Search','Zoeken','Suche'),results:tr('Results','Treffers','Treffer'),history:tr('History','Historie','Verlauf')};
    for(const button of panel.querySelectorAll('[data-search-tab]'))button.querySelector('.pv-research-tab-label').textContent=labels[button.dataset.searchTab];
    panel.dataset.review=String(review);panel.dataset.searchBusy=String(a.busy);
    $('journey-description-label').textContent=tr('What are you looking for?','Wat zoek je?','Was suchst du?');
    $('advanced-query').setAttribute('aria-label',$('journey-description-label').textContent);
    $('journey-change-area').textContent=tr('Draw on map','Op kaart tekenen','Markieren');
    $('journey-choose-area').textContent=tr('Change area','Gebied wijzigen','Gebiet ändern');
    $('journey-revert-query').hidden=!review||!prepared;
    $('journey-revert-query').textContent=tr('Keep previous criteria','Vorige criteria behouden','Bisherige Kriterien behalten');
    $('journey-adjust-criteria').textContent=tr('Edit criteria','Criteria wijzigen','Kriterien ändern');
    $('journey-adjust-area').textContent=tr('Change area','Gebied wijzigen','Gebiet ändern');
    $('journey-adjust').hidden=a.busy||!a.hasSearched;
    const checks=prepared&&!review&&!a.busy?describe().filter(separateCheck).length:0;
    panel.dataset.openChecks=String(checks>0);
    if(checks)$('journey-stage').textContent=tr(
      checks===1?'1 condition needs separate review':checks+' conditions need separate review',
      checks===1?'1 voorwaarde apart controleren':checks+' voorwaarden apart controleren',
      checks===1?'1 Bedingung gesondert prüfen':checks+' Bedingungen gesondert prüfen');
    const runLabel=a.busy?tr('Checking…','Controleren…','Wird geprüft…'):
      review?tr('Review criteria','Criteria controleren','Kriterien prüfen'):
      prepared?tr('Find sites','Locaties zoeken','Flächen suchen'):tr('Choose criteria','Criteria kiezen','Kriterien auswählen');
    if($('advanced-run').textContent!==runLabel)$('advanced-run').textContent=runLabel;
    const reset=$('pv-clear-search');
    if(reset){
      reset.textContent=tr('Reset','Wissen','Zurücksetzen');
      reset.setAttribute('aria-describedby','pv-research-footer-note');
    }
    // The scan always uses the visible draft. Lock only the editable controls
    // while an interpretation is running, leaving navigation and Cancel usable.
    $('advanced-current-view').inert=a.busy;
    const details=$('journey-status-details');
    if(a.activeTab==='history'||!$('advanced-status').textContent.trim())details.hidden=true;
  }
  function sync(){
    if(!ui.ready)return;const a=window.planviewAdvanced;
    document.body.classList.toggle('journey-desktop',enabled());document.body.dataset.journeyMode=ui.mode;if(ui.lastTab!==a.activeTab){$('advanced-panel').scrollTop=0;ui.lastTab=a.activeTab;}
    $('journey-nav-find').lastElementChild.textContent=tr('Find sites','Flächen zoeken','Flächen finden');$('journey-nav-inspect').lastElementChild.textContent=tr('Check an address','Adres controleren','Adresse prüfen');$('journey-nav-saved').lastElementChild.textContent=tr('Saved sites','Bewaarde locaties','Merkliste');$('journey-nav-compare').lastElementChild.textContent=tr('Compare','Vergelijken','Vergleich')+' ('+(window.planviewUI.compareCount||0)+')';
    const view=window.planviewUI.view;
    $('journey-nav-find').setAttribute('aria-pressed',String(a.open));$('journey-nav-inspect').setAttribute('aria-pressed',String(!a.open&&!['cases','compare'].includes(view)));$('journey-nav-saved').setAttribute('aria-pressed',String(view==='cases'));$('journey-nav-compare').setAttribute('aria-pressed',String(view==='compare'));
    $('journey-eyebrow').textContent=tr('PLANVIEW / SITE SEARCH','PLANVIEW / LOCATIES ZOEKEN','PLANVIEW / FLÄCHENSUCHE');$('journey-title').textContent=tr('Find suitable sites','Passende locaties vinden','Passende Flächen finden');
    $('journey-step-area').textContent=tr('1  Choose area','1  Gebied kiezen','1  Gebiet wählen');$('journey-step-criteria').textContent=tr('2  Check criteria','2  Criteria controleren','2  Kriterien prüfen');$('journey-step-run').textContent=tr('3  Search sites','3  Locaties zoeken','3  Flächen suchen');
    $('journey-description-label').textContent=tr('Describe your search (optional)','Beschrijf je zoekopdracht (optioneel)','Suche beschreiben (optional)');if(enabled())$('advanced-query').setAttribute('aria-label',$('journey-description-label').textContent);
    $('journey-criteria-title').textContent=tr('Your criteria','Je criteria','Deine Kriterien');$('journey-add-criterion').textContent=tr('+ Add criterion','+ Criterium toevoegen','+ Kriterium hinzufügen');
    $('journey-area-label').textContent=tr('Search area','Zoekgebied','Suchgebiet');$('journey-change-area').textContent=tr('Change on map','Wijzigen op kaart','Auf Karte ändern');$('journey-choose-area').textContent=tr('Choose area','Gebied kiezen','Gebiet wählen');
    const query=$('advanced-query').value.trim(),prepared=describe().length>0;const clear=$('pv-clear-search');if(clear)clear.disabled=a.busy?false:!query&&!prepared&&!a.results.length&&!a.bounds;
    $('advanced-run').hidden=a.activeTab!=='request';$('journey-stage').hidden=a.activeTab!=='request';const runLabel=a.busy?tr('Checking…','Controleren…','Wird geprüft…'):query&&ui.dirty?tr('Review criteria →','Criteria controleren →','Kriterien prüfen →'):prepared?tr('Search sites →','Flächen zoeken →','Flächen suchen →'):query?tr('Review criteria →','Criteria controleren →','Kriterien prüfen →'):tr('Add search criteria','Zoekcriteria toevoegen','Suchkriterien ergänzen');if(enabled()&&$('advanced-run').textContent!==runLabel)$('advanced-run').textContent=runLabel;
    $('advanced-run').disabled=a.busy;
    $('journey-stage').textContent=a.busy?tr('Checking official data','Officiële gegevens controleren','Amtliche Daten werden geprüft'):a.pending?tr('Map search has not started yet.','De kaartzoekopdracht is nog niet gestart.','Die Kartensuche wurde noch nicht gestartet.'):tr('Screening from sampled points · legal review follows','Screening via steekproeven · juridische controle volgt','Suche mit Stichproben · Rechtsprüfung folgt');
    const resultNoun=a.results.length===1?tr('candidate site','kandidaatlocatie','Kandidatenfläche'):tr('candidate sites','kandidaatlocaties','Kandidatenflächen');
    $('journey-results-title').textContent=a.hasSearched||a.results.length?`${a.results.length} ${resultNoun}`:tr('Map search results','Resultaten van de kaartzoekopdracht','Ergebnisse der Kartensuche');
    $('journey-results-note').textContent=a.resultSummary(a.results,a.lastSpec);
    const stage=a.busy||a.activeTab==='results'?'run':prepared||query?'criteria':'area';for(const step of ['area','criteria','run']){$('journey-step-'+step).classList.toggle('active',step===stage);if(step===stage)$('journey-step-'+step).setAttribute('aria-current','step');else $('journey-step-'+step).removeAttribute('aria-current');}
    if(enabled()){requestAnimationFrame(()=>{state.map.invalidateSize({pan:false});if(state.perspectiveReady)state.perspectiveMap.resize();});for(const button of document.querySelectorAll('[data-search-tab]'))button.querySelector('.pv-research-tab-label').textContent=({request:tr('Search','Zoeken','Suche'),results:tr('Results','Treffers','Treffer'),history:tr('History','Geschiedenis','Verlauf')})[button.dataset.searchTab];}
    renderTray();summaryChips();syncProgress();const status=$('advanced-status'),details=$('journey-status-details');if(details){details.hidden=!status.textContent.trim()||a.activeTab==='results'&&!a.screening;const mode=a.progress?.phase;if(mode!==ui.lastStatusMode){if(mode==='preparing'){ui.statusUserToggled=false;details.open=false;}else if(['stopped','failed','incomplete'].includes(mode))details.open=true;else if(mode==='complete'&&!ui.statusUserToggled)details.open=false;ui.lastStatusMode=mode;}$('journey-status-label').textContent=tr('Source details and coverage','Brondetails en dekking','Quelldetails und Abdeckung');}
    if(!enabled())syncMobile(query,prepared);
  }
  function syncProgress(){
    if(!ui.ready)return;const a=window.planviewAdvanced,p=(a.activeTab==='results'?a.resultProgress:a.progress)||{},box=$('journey-coverage');if(!box)return;
    box.hidden=a.activeTab==='history'||!a.busy&&!a.hasSearched&&!['failed','stopped'].includes(p.phase)||a.activeTab==='request'&&!a.busy&&p.phase!=='failed';if(box.hidden)return;
    const busy=a.busy&&['preparing','sampling','evidence'].includes(p.phase);
    const titles={
      'criteria':tr('Review your search criteria','Controleer je zoekcriteria','Suchkriterien prüfen'),
      'interpretation':tr('The search criteria could not be prepared','De zoekcriteria konden niet worden opgesteld','Suchkriterien konnten nicht vorbereitet werden'),
      'context-empty':tr('No mapped surroundings for this filter','Geen omgevingsobjecten voor dit filter','Keine kartierten Umgebungsobjekte für diesen Filter'),
      'sample-empty':tr('No sample points available for these conditions','Geen steekproefpunten voor deze voorwaarden','Keine Prüfpunkte für diese Bedingungen'),
      'no-match':tr('No sites found in this sample','Geen locaties gevonden in deze steekproef','Keine Treffer in dieser Stichprobe'),
      'scope-limit':tr('The selected area is too large','Het gekozen gebied is te groot','Das gewählte Gebiet ist zu groß'),
      'sources':tr('Some source checks could not be completed','Sommige broncontroles zijn niet afgerond','Einige Quellenabfragen sind fehlgeschlagen'),
      'point-errors':tr('Some sample points could not be checked','Sommige steekproefpunten konden niet worden gecontroleerd','Einige Stichprobenpunkte konnten nicht geprüft werden'),
      'unexpected':tr('The search was interrupted','De zoekopdracht werd onderbroken','Die Suche wurde unterbrochen'),
      'results':tr('Sample checked','Steekproef gecontroleerd','Stichprobe geprüft')
    };
    const title=p.phase==='stopped'?tr('Stopped · partial results','Gestopt · gedeeltelijke resultaten','Gestoppt · unvollständige Ergebnisse'):busy?p.phase==='sampling'?tr('Checking map criteria','Kaartcriteria controleren','Kartenkriterien werden geprüft'):p.phase==='evidence'?tr('Completing site evidence','Locatiegegevens aanvullen','Standortbefunde ergänzen'):tr('Preparing your search','Zoekopdracht voorbereiden','Suche wird vorbereitet'):titles[p.reason]||tr('Review the search details','Bekijk de zoekdetails','Suchdetails prüfen');
    let detail=p.detail||'';
    if(p.reason==='sources')detail=(p.sources||[]).join(' · ');
    if(p.reason==='no-match')detail=tr('Try a wider area or adjust a criterion.','Vergroot het gebied of pas een criterium aan.','Vergrößere das Suchgebiet oder passe ein Kriterium an.');
    const checked=Math.max(0,(p.completed||0)-(p.failed||0));
    const count=Number.isFinite(p.total)?tr(`${checked} of ${p.total} sample points checked`,`${checked} van ${p.total} steekproefpunten gecontroleerd`,`${checked} von ${p.total} Stichprobenpunkten geprüft`):'';
    const planning=p.planning,planningParts=[];
    if(planning?.heightRequested)planningParts.push(tr(`${planning.heightChecked}/${planning.total} candidates with height data`,`${planning.heightChecked}/${planning.total} kandidaten met hoogtegegevens`,`${planning.heightChecked}/${planning.total} Kandidaten mit Höhendaten`));
    if(planning)planningParts.push(tr(`${planning.rulesChecked}/${planning.total} rule excerpt queries returned · automatic limit 6`,`${planning.rulesChecked}/${planning.total} regeltekstcontroles beantwoord · automatische limiet 6`,`${planning.rulesChecked}/${planning.total} beantwortete Regelauszugabfragen · automatisches Limit 6`));
    if(planning?.permitRequested)planningParts.push(tr(`${planning.permitChecked}/${planning.total} public notice source checks returned · automatic limit 6 parcels`,`${planning.permitChecked}/${planning.total} openbare publicatiecontroles beantwoord · automatische limiet 6 percelen`,`${planning.permitChecked}/${planning.total} beantwortete Veröffentlichungsabfragen · automatisches Limit 6 Grundstücke`));
    const planningNote=planning?planningParts.join(' · ')+' · '+tr('Sampled coverage; no complete parcel inventory or determination of building rights.','Steekproefdekking; geen volledige percelenlijst of vaststelling van bouwrecht.','Stichprobenabdeckung; kein vollständiges Grundstücksverzeichnis und keine Feststellung des Baurechts.'):'';
    const retry=p.reason==='sources'&&!a.busy&&a.retryPlan;
    const open=p.open?.length?tr('Still open','Nog te controleren','Weiterhin offen')+' · '+p.open.join(' · '):'';
    box.dataset.state=busy?'loading':p.phase==='complete'&&['results','no-match','context-empty','sample-empty'].includes(p.reason)&&!open?'ready':'warning';
    box.setAttribute('aria-busy',String(busy));
    const html=`<div class="journey-coverage-title"><strong>${safe(title)}</strong></div>${busy?`<progress class="pv-progress" aria-label="${safe(title)}" ${p.phase==='sampling'&&p.total>0?`max="${p.total}" value="${p.completed||0}"`:''}></progress>`:''}${count?`<span class="journey-coverage-count">${safe(count)}</span>`:''}${proximityProgress(p)}${planningNote?`<p class="journey-planning-coverage">${safe(planningNote)}</p>`:''}${detail?`<p>${safe(detail)}</p>`:''}${open?`<p>${safe(open)}</p>`:''}${retry?`<button class="pv-button" type="button" data-retry-sources>${safe(tr('Retry source checks','Broncontroles opnieuw proberen','Quellen erneut prüfen'))}</button>`:''}`;
    if(ui.coverageMarkup!==html){ui.coverageMarkup=html;box.innerHTML=html;const button=box.querySelector('[data-retry-sources]');if(button)button.onclick=()=>a.retrySources();}
  }
  function run(){
    if(window.planviewAdvanced.busy)return;
    const query=$('advanced-query').value.trim();
    if(query&&ui.dirty){window.planviewAdvanced.run();return;}
    if(ui.draft?.distanceConflicts?.length){window.PlanViewCriteriaUI.openPicker('distance:'+ui.draft.distanceConflicts[0]);return;}
    const manual=$('pv-manual'),invalid=[...manual.querySelectorAll('input')].find(input=>!input.checkValidity());if(invalid){window.PlanViewCriteriaUI.openInvalid(invalid);return;}
    if(!describe().length){if(query){ui.dirty=true;window.planviewAdvanced.run();}else{$('journey-add-criterion').click();}return;}
    const spec=window.PlanViewCriteriaUI.readSpec();spec.queryText=query||describe().slice(0,4).map(row=>`${row.label} ${row.operator} ${displayValue(row)}`).join(' · ');window.planviewAdvanced.runManual(spec);
  }
  function resultCard(r,index,spec){
    const letter=core.letter(index),area=r.parcelEvidence?.parcel?.areaM2,rows=core.evidence(spec,r,dependencies),known=rows.filter(row=>row.actual!=null&&row.key!=='unsupported'&&!row.id.startsWith('planning:')),open=rows.filter(row=>row.status==='unknown'),failed=rows.filter(row=>row.status==='fail'),verdict=failed.length?'fail':r.review||open.length?'unknown':'pass';
    const distances=rows.filter(mappedDistance),distanceOnly=distances.length>0&&distances.length===rows.length;
    const parcel=r.parcelEvidence?.parcel;
    const metrics=known.filter(row=>!mappedDistance(row)&&!(core.finite(area)&&['parcelMinAreaM2','parcelMaxAreaM2'].includes(row.key))).slice(0,3);
    const proximity=distances.length?`<dl class="journey-proximity-metrics">${distances.map(row=>`<div data-state="${safe(row.status)}"><dt>${safe(mappedLabel(row))}<small>${safe(tr('Requested','Gevraagd','Gesucht'))} ${safe(row.operator)} ${safe(displayValue(row))}</small></dt><dd>${safe(distanceFinding(row))}</dd></div>`).join('')}</dl>`:'';
    const planSource=r.sourceId&&(!distanceOnly)?`<p>PDOK · ${safe(r.sourceId)} · ${safe(r.status)}</p><a href="${safe(officialPlanLink(r.sourceId,r.point))}" target="_blank" rel="noopener noreferrer">${safe(tr('Official plan','Officieel plan','Amtlicher Plan'))} ↗</a>`:'';
    const bookmark=window.planviewUI?.saved.some(item=>samePoint(item,r.point));
    const status=window.planviewAdvanced?.resultStatus?.(r,rows);
    return `<article class="journey-card ${r.review?'has-open-checks':''} ${verdict==='fail'?'has-conflicting-checks':''}" data-journey-card="${index}"><div class="journey-card-heading"><span class="journey-letter">${letter}</span><div><h3>${safe(tr('Site','Locatie','Fläche'))} ${letter} · ${safe(r.municipality||'Nederland')}</h3><p>${safe(distanceOnly?(parcel?.label||r.name):label(r.group)||r.name)}</p></div><button type="button" class="journey-bookmark" data-journey-save="${index}" aria-label="${safe(bookmark?tr('Open saved site','Bewaarde locatie openen','Gespeicherte Fläche öffnen'):tr('Save site','Locatie bewaren','Fläche merken'))}" aria-pressed="${!!bookmark}">${bookmark?'◆':'◇'}</button></div>${core.finite(area)?`<strong class="journey-area">${core.fmt(area,document.documentElement.lang)} <small>m²</small></strong>`:''}<div class="journey-card-metrics">${metrics.map(row=>`<span>${safe(row.label)} <b>${safe(displayValue(row,row.actual,true))}</b></span>`).join('')}</div>${proximity}${distanceOnly?'':planningVerdict(r)}<p class="journey-verdict" data-state="${verdict}">${verdict==='fail'?'×':verdict==='unknown'?'?':'✓'} ${safe(core.criteriaCount(rows,tr)||tr('Site sampled','Locatie bemonsterd','Standort geprüft'))}</p>${failed.length?`<p class="journey-conflict-reason">${safe(tr('Conflicting evidence','Tegenstrijdig bewijs','Widersprechende Befunde')+' · '+failed.map(row=>row.label).join(' · '))}</p>`:''}${open.length?`<p class="journey-open-reason">${safe(tr('Still open','Nog te controleren','Weiterhin offen')+' · '+open.map(row=>row.label).join(' · '))}</p>`:''}${status?`<p class="journey-legal-note">${safe(status.verdict)}<br>${safe(status.source)}</p>`:''}<div class="journey-card-actions"><button type="button" class="journey-primary" data-smart-result="${index}">${safe(tr('Check site','Locatie controleren','Standort prüfen'))} →</button><button type="button" class="journey-secondary" data-journey-compare="${index}">${safe(tr('Compare','Vergelijken','Vergleichen'))}</button></div>${window.PlanViewSearchRouting?.card(r,index)||''}<details class="journey-card-evidence"><summary>${safe(tr('Evidence and sources','Gegevens en bronnen','Befunde und Quellen'))}</summary>${distanceProof(rows,parcel)}${evidenceTable(rows)}${distanceOnly?'':window.PlanViewEnvironmentScreen.render(r.environmentEvidence||{},document.documentElement.lang)}${planSource}</details></article>`;
  }
  function planningVerdict(result){
    if(!result.searchCriteria?.planningIntent||result.searchCriteria.planningIntent.project==='none'&&!result.searchCriteria.planningIntent.checks?.length)return '';
    const check=result.heightAssessment,negative=result.planningStatus==='negative',supported=result.planningStatus==='supported';
    const title=negative?result.planningConflict==='permit-history'?tr('Poor fit · matched history conflicts with requested grant','Ongeschikt signaal · dossier botst met gevraagde vergunning','Schwacher Kandidat · Verfahrensverlauf widerspricht gewünschter Genehmigung'):result.planningConflict==='new-build-rule'?tr('Poor fit · a cited rule conflicts with new construction','Ongeschikt signaal · een bronregel botst met nieuwbouw','Schwacher Kandidat · zitierte Regel widerspricht dem Neubau'):tr('Poor fit · cited limit conflicts with proposal','Ongeschikt signaal · bronlimiet botst met voorstel','Schwacher Kandidat · Quellenlimit widerspricht dem Vorhaben'):supported?tr('Supporting evidence · proposal review remains open','Ondersteunend bewijs · beoordeling voorstel blijft open','Stützender Befund · Vorhabenprüfung bleibt offen'):tr('Planning evidence unresolved','Planbewijs onopgelost','Planbefunde ungeklärt');
    const current=result.heightEvidence?.model?.estimatedStoreys,parts=[];
    if(check?.requiredStoreys!=null)parts.push(tr('Required total','Benodigd totaal','Benötigte Gesamtzahl')+' '+check.requiredStoreys);
    if(check?.limit!=null)parts.push(tr('Cited maximum','Bronmaximum','Quellenmaximum')+' '+check.limit);
    if(current!=null)parts.push(tr('Existing ≈','Bestaand ≈','Bestand ≈')+' '+current+' '+label('storeys'));
    if(check?.basis==='estimated')parts.push(tr('Indicative model comparison','Indicatieve modelvergelijking','Indikativer Modellvergleich'));
    if(result.discoveryLead)parts.push(tr('Municipal notice lead','Gemeentelijke publicatie-aanwijzing','Kommunaler Bekanntmachungshinweis'));
    const lead=result.discoveryLead;let url='';try{const parsed=new URL(lead?.url);if(parsed.protocol==='https:')url=parsed.href;}catch{}
    const source=lead?`<div class="journey-discovery-lead"><strong>${safe(lead.address||lead.title)}</strong><small>${safe(lead.title)} · ${safe(lead.phase)} · ${safe(lead.publicationDate||'')}</small>${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(tr('Official permit notice','Officiële vergunningpublicatie','Amtliche Genehmigungsbekanntmachung'))} ↗</a>`:''}</div>`:'';
    return `<div class="journey-planning-verdict" data-state="${negative?'fail':supported?'support':'unknown'}"><strong>${safe(title)}</strong>${parts.length?`<small>${safe(parts.join(' · '))}</small>`:''}${source}</div>`;
  }
  function bindResultActions(){
    window.PlanViewSearchRouting?.bind();
    if(!ui.hoverLayer)ui.hoverLayer=L.layerGroup().addTo(state.map);$('advanced-results').querySelectorAll('[data-journey-card]').forEach(card=>{const r=window.planviewAdvanced.results[Number(card.dataset.journeyCard)];card.onmouseenter=()=>{ui.hoverLayer.clearLayers();const shape=r.parcelEvidence?.parcel?.geometry||geoToLatLng(r.feature);if(shape)L.geoJSON(shape,{interactive:false,style:{color:'#146e66',weight:4,fillOpacity:.08}}).addTo(ui.hoverLayer);};card.onmouseleave=()=>ui.hoverLayer.clearLayers();});
    $('advanced-results').querySelectorAll('[data-journey-save]').forEach(button=>button.onclick=()=>{const r=window.planviewAdvanced.results[Number(button.dataset.journeySave)];if(window.planviewUI.saved.some(item=>samePoint(item,r.point))){window.planviewUI.setView('cases');return;}if(!window.planviewUI.saveResult(r))return;button.setAttribute('aria-pressed','true');button.setAttribute('aria-label',tr('Open saved site','Bewaarde locatie openen','Gespeicherte Fläche öffnen'));button.textContent='◆';renderTray();});
    $('advanced-results').querySelectorAll('[data-journey-compare]').forEach(button=>button.onclick=()=>{window.planviewUI.addCompare(window.planviewUI.resultSnapshot(window.planviewAdvanced.results[Number(button.dataset.journeyCompare)]));renderTray();});
    $('advanced-results').querySelectorAll('[data-smart-result]').forEach(button=>{const index=Number(button.dataset.smartResult);button.addEventListener('click',()=>{ui.selected=index;document.querySelectorAll('[data-journey-card]').forEach(card=>card.classList.toggle('selected',Number(card.dataset.journeyCard)===index));});});
  }
  function evidenceTable(rows){
    return `<div class="journey-evidence-wrap"><table class="journey-evidence"><thead><tr><th>${safe(tr('Criterion','Criterium','Kriterium'))}</th><th>${safe(tr('Your requirement','Je wens','Dein Wunsch'))}</th><th>${safe(tr('Finding','Bevinding','Befund'))}</th></tr></thead><tbody>${rows.map(row=>`<tr data-state="${row.status}"><th scope="row">${safe(mappedDistance(row)?mappedLabel(row):row.label)}<small>${safe(row.scope==='parcel'?tr('Whole parcel','Hele perceel','Gesamtes Grundstück'):row.scope==='building'?tr('BAG building','BAG-pand','BAG-Gebäude'):row.scope==='planning'?tr('Proposal evidence','Voorstelbewijs','Vorhabenbefund'):tr('Sample point','Steekproefpunt','Prüfpunkt'))}</small></th><td>${safe(row.operator)} ${safe(displayValue(row))}</td><td><span class="journey-state">${row.status==='pass'?'✓':row.status==='fail'?'×':'?'}</span> ${safe(mappedDistance(row)?distanceFinding(row):row.actual==null?tr('Check open','Controle open','Prüfung offen'):displayValue(row,row.actual,true))}${row.basis==='estimated'?`<small>${safe(tr('Indicative estimate','Indicatieve schatting','Indikative Schätzung'))}</small>`:''}</td></tr>`).join('')}</tbody></table></div>${window.planviewContext?.sourceEvidence?.(rows)||''}`;
  }
  function clearSelection(){ui.parcelLayer?.clearLayers();ui.hoverLayer?.clearLayers();const key=$('journey-map-key');if(key)key.hidden=true;}
  function inspector(){
    if(!enabled()||!state.selected){clearSelection();return;}const selected=state.selected,search=selected.point.searchEvidence||{},spec=search.searchCriteria;
    const inner=$('detail-content').querySelector('.detail-inner'),summary=inner?.querySelector('[data-pv-tab="summary"]:not(.pv-location-context)');if(!summary){clearSelection();return;}
    inner.querySelector('.journey-site-review')?.remove();
    const section=document.createElement('section');section.className='journey-site-review';
    const result={...search,parcelEvidence:selected.parcelScreenEvidence||search.parcelEvidence,environmentEvidence:selected.environmentEvidence||search.environmentEvidence,group:selected.primary?.properties?.bestemmingshoofdgroep||search.group,status:selected.primary?.properties?.planstatus||search.status,distances:search.distances};
    const rows=spec?core.evidence(spec,result,dependencies):[];
    const distanceOnly=rows.length>0&&rows.every(mappedDistance);
    section.innerHTML=`<div class="journey-review-heading"><button type="button" class="journey-back-results">← ${safe(tr('Back to results','Terug naar treffers','Zurück zu Treffern'))}</button><span>${safe(tr('SITE CHECK','LOCATIECONTROLE','STANDORTPRÜFUNG'))}</span><h3>${safe(spec?tr('Does this site meet your search?','Past deze locatie bij je zoekopdracht?','Passt diese Fläche zu deiner Suche?'):tr('Understand this site','Deze locatie begrijpen','Diesen Standort verstehen'))}</h3></div>${distanceProof(rows,result.parcelEvidence?.parcel)}${rows.length?evidenceTable(rows):`<p>${safe(tr('This address was opened directly. Check the environmental data and applicable rules below.','Dit adres is direct geopend. Controleer hieronder de omgevingsgegevens en regels.','Diese Adresse wurde direkt geöffnet. Prüfe die Umweltwerte und die geltenden Regeln.'))}</p>`}${distanceOnly?'':`<div class="journey-review-next"><strong>${safe(tr('Next: check building rights','Volgende: bouwrecht controleren','Nächster Schritt: Baurecht prüfen'))}</strong><p>${safe(tr('Map criteria and model values support the search. A legal assessment requires the applicable rule text.','Kaartcriteria en modelwaarden ondersteunen de zoekactie. Voor juridische beoordeling zijn de geldende regelteksten nodig.','Kartenkriterien und Modellwerte unterstützen die Suche. Für die rechtliche Prüfung braucht es die geltenden Regeltexte.'))}</p><button type="button" class="journey-primary" data-journey-rules>${safe(tr('Check proposal against rules','Toets voorstel aan regels','Vorhaben anhand der Regeln prüfen'))} →</button></div>`}`;
    summary.prepend(section);section.querySelector('.journey-back-results').onclick=()=>{window.planviewUI.closeInspector();window.planviewAdvanced.setOpen(true,{tab:'results'});};const rulesButton=section.querySelector('[data-journey-rules]');if(rulesButton)rulesButton.onclick=()=>{window.planviewUI.setInspectorTab('rules');requestAnimationFrame(()=>$('pv-rules-query')?.focus({preventScroll:true}));};
    const height=window.planviewRulesSearch?.selectedHeightReviewButton(selected);
    if(height&&rulesButton)rulesButton.replaceWith(height);
    const env=summary.querySelector('.pv-env-summary');if(env){env.classList.add('journey-environment');section.insertBefore(env,section.querySelector('.journey-review-next'));}
    const top=inner.querySelector('.detail-title-row h2');if(top&&search.letter)top.textContent=`${tr('Site','Locatie','Fläche')} ${search.letter} · ${selected.municipality?.name||'Nederland'}`;
    summary.classList.add('journey-secondary-evidence');
    renderParcelOutline(selected,search);
  }
  function renderParcelOutline(selected,search){
    if(ui.parcelLayer)state.map.removeLayer(ui.parcelLayer);ui.parcelLayer=L.layerGroup().addTo(state.map);
    const geometry=selected.parcelScreenEvidence?.parcel?.geometry||search.parcelEvidence?.parcel?.geometry||(selected.parcel?.geometry?geoToLatLng(selected.parcel).geometry:null),keys=[];
    if(geometry){L.geoJSON(geometry,{interactive:false,style:{color:'#116d65',weight:3,fillOpacity:.045}}).addTo(ui.parcelLayer);keys.push(['parcel',tr('Parcel','Perceel','Grundstück')]);}
    // Only the parcel is highlighted. Bouwvlak and BAG evidence stay in the inspector and search context.
    let legend=$('journey-map-key');if(!legend){legend=document.createElement('div');legend.id='journey-map-key';legend.setAttribute('aria-label',tr('Selected site geometry','Locatiegeometrie','Geometrie am Standort'));document.querySelector('.map-stage').append(legend);}
    legend.hidden=!keys.length;legend.innerHTML=keys.map(([kind,name])=>`<span><i class="${kind}"></i>${safe(name)}</span>`).join('');
  }
  function renderTray(){
    const target=$('journey-tray');if(!target)return;const items=window.planviewUI.comparison||[];
    target.hidden=!items.length||!enabled()||['compare','cases'].includes(window.planviewUI.view);
    target.innerHTML=`<span>${items.length}/3 ${safe(tr('sites in comparison','locaties in vergelijking','Flächen im Vergleich'))}</span><div>${items.map((item,index)=>`<button type="button" data-tray-open="${index}"><b>${safe(item.letter&&item.query===window.planviewAdvanced.lastQuery?item.letter:'↗')}</b> ${safe(item.label||item.municipality)}</button>`).join('')}</div><button type="button" class="journey-primary" data-tray-compare>${safe(tr('Compare sites','Locaties vergelijken','Flächen vergleichen'))} →</button>`;
    target.querySelector('[data-tray-compare]').onclick=()=>window.planviewUI.setView('compare');target.querySelectorAll('[data-tray-open]').forEach(button=>button.onclick=()=>window.planviewUI.openSnapshot(items[Number(button.dataset.trayOpen)]));
  }
  function init(){
    if(!$('pv-manual')){requestAnimationFrame(init);return;}
    const nav=document.createElement('nav');nav.id='journey-nav';nav.className='journey-nav';nav.setAttribute('aria-label',tr('Main tasks','Hoofdtaken','Hauptaufgaben'));nav.innerHTML='<button type="button" id="journey-nav-find"></button><button type="button" id="journey-nav-inspect"></button><button type="button" id="journey-nav-saved"></button><button type="button" id="journey-nav-compare"></button>';document.querySelector('.brand').after(nav);
    for (const [index, button] of [...nav.children].entries()) {
      button.innerHTML = icon(['search','map-pin','file','grid'][index]) + '<span></span>';
    }
    $('journey-nav-find').onclick=()=>{ui.mode='find';window.planviewAdvanced.setOpen(true,{tab:'request'});syncScope();sync();};
    $('journey-nav-inspect').onclick=()=>{ui.mode='inspect';window.planviewAdvanced.setOpen(false);window.planviewUI.setView(state.selected?'inspect':'explore');$('search').focus();sync();};
    $('journey-nav-saved').onclick=()=>window.planviewUI.setView('cases');
    $('journey-nav-compare').onclick=()=>window.planviewUI.setView('compare');
    const panel=$('advanced-panel'),head=document.createElement('header');head.className='journey-search-head';head.innerHTML='<span class="journey-eyebrow" id="journey-eyebrow">PLANVIEW</span><h2 id="journey-title"></h2><ol class="journey-steps"><li id="journey-step-area"></li><li id="journey-step-criteria"></li><li id="journey-step-run"></li></ol>';panel.prepend(head);
    const area=document.createElement('section');area.className='journey-scope';area.innerHTML=`<div><span id="journey-area-label">${safe(tr('Search area','Zoekgebied','Suchgebiet'))}</span><strong id="journey-scope-name"></strong></div><button type="button" id="journey-change-area"></button><details><summary id="journey-choose-area">${safe(tr('Choose area','Gebied kiezen','Gebiet wählen'))}</summary><select id="journey-scope-picker" aria-label="${safe(tr('Search area type','Type zoekgebied','Art des Suchgebiets'))}"></select><div id="journey-province-slot"></div><div id="journey-municipality-slot"></div></details>`;
    $('advanced-current-view').prepend(area);$('journey-scope-picker').innerHTML=$('advanced-scope-select').innerHTML;
    // Both layouts edit the existing region selection.
    const province=document.createElement('select');province.id='journey-province';province.setAttribute('aria-label',tr('Search province','Zoekprovincie','Suchprovinz'));$('journey-province-slot').append(province);const syncProvince=()=>{province.innerHTML=$('province').innerHTML;province.value=$('province').value;};syncProvince();new MutationObserver(syncProvince).observe($('province'),{childList:true});province.onchange=()=>{$('province').value=province.value;$('province').dispatchEvent(new Event('change'));$('advanced-scope-select').value='province';$('advanced-scope-select').dispatchEvent(new Event('change'));syncScope();};
    const municipal=document.createElement('select');municipal.id='journey-municipality';municipal.setAttribute('aria-label',tr('Search municipality','Zoekgemeente','Suchgemeinde'));$('journey-municipality-slot').append(municipal);
    const syncMunicipal=()=>{municipal.innerHTML=$('municipality').innerHTML;municipal.value=$('municipality').value;};syncMunicipal();new MutationObserver(syncMunicipal).observe($('municipality'),{childList:true});
    municipal.onchange=()=>{$('municipality').value=municipal.value;$('municipality').dispatchEvent(new Event('change'));$('advanced-scope-select').value='municipality';$('advanced-scope-select').dispatchEvent(new Event('change'));syncScope();};
    $('journey-scope-picker').onchange=()=>{$('advanced-scope-select').value=$('journey-scope-picker').value;$('advanced-scope-select').dispatchEvent(new Event('change'));syncScope();};
    $('journey-change-area').onclick=()=>window.planviewAdvanced.startDrawing(false);
    const queryLabel=document.createElement('label');queryLabel.id='journey-description-label';queryLabel.htmlFor='advanced-query';$('advanced-query').before(queryLabel);
    const criteria=document.createElement('section');criteria.className='journey-criteria-section';criteria.innerHTML='<div class="journey-section-title"><h3 id="journey-criteria-title"></h3><span id="journey-count">0</span></div><div id="journey-criteria"></div><button type="button" id="journey-add-criterion"></button>';$('pv-manual').before(criteria);
    $('journey-add-criterion').onclick=()=>window.PlanViewCriteriaUI.openPicker();
    const progress=document.createElement('section');progress.id='journey-coverage';progress.setAttribute('aria-label',tr('Search coverage','Zoekdekking','Suchabdeckung'));$('advanced-status').before(progress);
    const statusDetails=document.createElement('details');statusDetails.id='journey-status-details';statusDetails.innerHTML='<summary id="journey-status-label"></summary>';const status=$('advanced-status');status.before(statusDetails);statusDetails.append(status);$('journey-status-label').addEventListener('click',()=>{ui.statusUserToggled=true;});const stage=document.createElement('p');stage.id='journey-stage';stage.setAttribute('role','status');$('advanced-run').after(stage);
    const resultsHead=document.createElement('div');resultsHead.className='journey-results-head';resultsHead.innerHTML='<div id="journey-active-search"></div><h2 id="journey-results-title"></h2><p id="journey-results-note"></p>';$('advanced-results-view').prepend(resultsHead);
    const tray=document.createElement('aside');tray.id='journey-tray';tray.hidden=true;tray.setAttribute('aria-label',tr('Comparison shortlist','Vergelijkingslijst','Vergleichsauswahl'));document.querySelector('.workspace').append(tray);
    new MutationObserver(()=>{if(enabled())sync();}).observe($('advanced-run'),{childList:true});new MutationObserver(()=>syncProgress()).observe($('advanced-status'),{childList:true,characterData:true,subtree:true});
    const unifyFooter=()=>{const footer=panel.querySelector('.pv-research-footer'),actions=panel.querySelector('.pv-search-actions');if(!footer||!actions){requestAnimationFrame(unifyFooter);return;}footer.prepend(actions);};unifyFooter();
    ui.ready=true;ui.draft=window.PlanViewCriteriaUI.readSpec();renderCriteria();
    $('pv-manual').open=false;
    const manualChanged=()=>{ui.draft=window.PlanViewCriteriaUI.readSpec();ui.dirty=false;window.planviewAdvanced.pending=null;$('advanced-parsed').hidden=true;renderCriteria();sync();};$('pv-manual').addEventListener('input',manualChanged);$('pv-manual').addEventListener('change',manualChanged);
    let mobileScopeTimer;
    $('advanced-query').addEventListener('input',()=>{
      ui.dirty=enabled()||$('advanced-query').value.trim()!==ui.reviewedQuery;
      clearTimeout(mobileScopeTimer);
      if(enabled()){sync();syncScope();return;}
      // Avoid rescanning every municipality and rebuilding the result tray on
      // every soft-keyboard event. A submitted request always reads live input.
      const query=$('advanced-query').value.trim(),a=window.planviewAdvanced,prepared=describe().length>0;
      $('pv-clear-search').disabled=!query&&!prepared&&!a.results.length&&!a.bounds;
      syncMobile(query,prepared);
      mobileScopeTimer=setTimeout(syncScope,170);
    });
    document.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>{$('advanced-query').dispatchEvent(new Event('input',{bubbles:true}));}));
    mobileSearch(panel);
    $('advanced-run').onclick=run;
    $('advanced-query').addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();event.stopImmediatePropagation();run();}},true);
    window.addEventListener('planview-search-cleared',()=>{setDraft({siteCriteria:window.PlanViewSearchCore.emptySiteCriteria(),environmentCriteria:window.PlanViewSearchCore.emptyEnvironmentCriteria(),distanceRules:window.PlanViewSearchCore.emptyRules(),groups:[],excludeGroups:[],statuses:[],excludeStatuses:[],unsupported:[]});ui.dirty=false;syncScope();sync();});
    window.addEventListener('planview-search-cleared',()=>{ui.reviewedQuery='';if(!enabled())panel.scrollTop=0;});
    window.addEventListener('planview-criteria-ready',event=>{
      if(!ui.ready)return;
      setDraft(event.detail.spec);ui.reviewedQuery=$('advanced-query').value.trim();ui.dirty=false;sync();
      if(event.detail.restored)$('advanced-parsed').hidden=true;
    });
    window.addEventListener('planview-search-busy',event=>{
      const a=window.planviewAdvanced;
      if(enabled()||!a.open||a.activeTab!=='request')return;
      if(event.detail.busy||!a.pending){panel.scrollTop=0;return;}
      // Bring the reviewed criteria into view only when the interpretation
      // has actually completed, never after switching to the map or history.
      requestAnimationFrame(()=>{
        if(!enabled()&&a.pending&&a.open&&a.activeTab==='request')
          panel.querySelector('.journey-criteria-section').scrollIntoView({block:'start'});
      });
    });
    for(const event of ['planview-search-progress','planview-search-results','planview-search-busy','planview-search-open','planview-search-tab','planview-view-change','planview-collection-change'])window.addEventListener(event,()=>{sync();if(event==='planview-search-open'||event==='planview-search-tab')syncScope();});
    window.addEventListener('planview-language-change',()=>{requestAnimationFrame(()=>{renderCriteria();syncScope();sync();});renderCriteria();sync();window.planviewAdvanced.redraw();if(state.selected)renderDetails();});
    $('advanced-scope-select').addEventListener('change',()=>{syncScope();if(!enabled())sync();});
    $('advanced-clear-area').addEventListener('click',()=>{syncScope();sync();});
    state.map.on('moveend',()=>{if($('advanced-scope-select').value==='view'&&(enabled()||window.planviewAdvanced.open))syncScope();});
    const original=renderDetails;renderDetails=function(){original();inspector();};
    window.addEventListener('planview-environment-updated',event=>{if(state.selected===event.detail.selected)inspector();});
    media.addEventListener('change',()=>{
      $('advanced-current-view').inert=false;
      if(enabled())$('pv-clear-search').textContent=tr('Reset current search','Huidige zoekopdracht wissen','Aktuelle Suche zurücksetzen');
      renderCriteria();syncScope();sync();window.planviewAdvanced.redraw();if(state.selected)renderDetails();
    });
    sync();if(enabled() && document.body.dataset.mapLayout !== 'focus')window.planviewAdvanced.setOpen(true,{focus:false});syncScope();
  }
  window.PlanViewDesktop={get enabled(){return enabled();},resultCard,bindResultActions,inspector,clearSelection};
  window.addEventListener('load',()=>requestAnimationFrame(init));
})();
