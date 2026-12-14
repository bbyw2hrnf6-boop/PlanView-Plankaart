/* UI shell over the existing PDOK/Leaflet, MapLibre and spatial-search adapters.
   No concept images or invented site records are used by the live interface. */
(() => {
  const $=id=>document.getElementById(id);
  const messages={
    'Environmental models':['Omgevingsmodellen','Umweltmodelle'],'Modeled noise Lden':['Gemodelleerd geluid Lden','Modellierter Pegel Lden'],'Maximum terrain slope':['Maximale terreinhelling','Maximale Geländeneigung'],'BRO soil class':['BRO-bodemhoofdklasse','BRO-Bodenhauptklasse'],'Groundwater depth GHG':['Grondwaterdiepte GHG','Grundwassertiefe GHG'],'Model data returned':['Modelgegevens ontvangen','Modelldaten vorhanden'],'Models, not on-site measurements.':['Modellen, geen metingen ter plaatse.','Modelle, keine Messungen vor Ort.'],
    'Location context':['Locatie in beeld','Standort im Bild'],'Aerial image · Esri':['Luchtfoto · Esri','Luftbild · Esri'],'Google Street View':['Google Street View','Google Street View'],'Open street imagery':['Straatbeeld openen','Straßenansicht öffnen'],'Imagery availability and date can be checked in Google Maps.':['Beschikbaarheid en opnamedatum zijn te controleren in Google Maps.','Verfügbarkeit und Aufnahmedatum in Google Maps prüfen.'],'Aerial imagery unavailable. Open Google Maps for location context.':['Luchtfoto niet beschikbaar. Open Google Maps voor de omgeving.','Luftbild nicht verfügbar. Umgebung in Google Maps öffnen.'],'Aerial imagery loading…':['Luchtfoto laden…','Luftbild wird geladen…'],'Find sites':['Locaties zoeken','Flächen finden'],'Check an address':['Adres controleren','Adresse prüfen'],'Additional official references':['Aanvullende officiële verwijzingen','Weitere amtliche Verweise'],'Load DSO references':['DSO-verwijzingen laden','DSO-Verweise laden'],'Find current documents and location references in addition to your question above.':['Zoek actuele documenten en locatieverwijzingen naast je vraag hierboven.','Aktuelle Dokumente und Ortsverweise ergänzend zur Frage oben laden.'],'Previous notes retained':['Eerdere notities bewaard','Frühere Notizen erhalten'],'Shared with comparison':['Gedeeld met vergelijking','Mit Vergleich geteilt'],'Switching to 2D to mark an area.':['Naar 2D om een gebied te markeren.','Zum Markieren wird auf 2D umgeschaltet.'],
    Map:['Kaart','Karte'], 'Save area':['Locatie bewaren','Standort speichern'], 'More actions':['Meer acties','Weitere Aktionen'], 'Export site brief (TXT)':['Locatiedossier exporteren (TXT)','Standortbericht exportieren (TXT)'], 'Export comparison (JSON)':['Vergelijking exporteren (JSON)','Vergleich exportieren (JSON)'], 'Remove from comparison':['Uit vergelijking verwijderen','Aus Vergleich entfernen'], 'Snapshot':['Momentopname','Momentaufnahme'], 'Selected point':['Geselecteerd punt','Ausgewählter Punkt'], 'No designation returned':['Geen bestemming teruggegeven','Keine Festsetzung zurückgegeben'],
    'Current DSO documents and RP V4':['Actuele DSO-documenten en RP V4','Aktuelle DSO-Dokumente und RP V4'], 'Current DSO rules supplement the geometry-linked PDOK plan. A matched document is not a building permission.':['Actuele DSO-regels vullen het geometrisch gekoppelde PDOK-plan aan. Een gevonden document is geen bouwvergunning.','Aktuelle DSO-Regeln ergänzen den geometrisch zugeordneten PDOK-Plan. Ein gefundenes Dokument ist keine Baugenehmigung.'], 'Open local connections':['Lokale verbindingen openen','Lokale Verbindungen öffnen'], 'DSO is not configured. Existing official links remain available.':['DSO is niet ingesteld. Bestaande officiële links blijven beschikbaar.','DSO ist nicht konfiguriert. Vorhandene amtliche Links bleiben verfügbar.'], 'No geometry-linked plan was returned. Check the official location view.':['Geen geometrisch gekoppeld plan teruggegeven. Controleer de officiële locatie.','Kein geometrisch zugeordneter Plan wurde geliefert. Amtliche Ortsansicht prüfen.'],
    'Deletion failed. Please try again.':['Verwijderen mislukt. Probeer het opnieuw.','Löschen fehlgeschlagen. Bitte erneut versuchen.'],
    'Note not fully saved. Export a copy before leaving.':['Notitie niet volledig bewaard. Exporteer eerst een kopie.','Notiz nicht vollständig gespeichert. Vor dem Verlassen eine Kopie exportieren.'],
    'Case not saved':['Dossier niet bewaard','Fall nicht gespeichert'],
    'All 30 places are in use. Export this brief or open your saved cases to choose one to remove.':['Alle 30 plekken zijn bezet. Exporteer dit dossier of open de bewaarde dossiers om er een te verwijderen.','Alle 30 Plätze sind belegt. Exportiere diesen Bericht oder öffne die gespeicherten Fälle und wähle einen zum Löschen aus.'],
    'Browser storage failed. Export this brief to keep your work.':['Opslaan in de browser is mislukt. Exporteer dit dossier om je werk te behouden.','Speichern im Browser fehlgeschlagen. Exportiere diesen Bericht, um deine Arbeit zu sichern.'],
    Site:['Locatie','Standort'], Building:['Gebouw','Gebäude'], 'Sources and review':['Bronnen en controle','Belege und Prüfung'], 'Saved locations':['Bewaarde locaties','Gespeicherte Standorte'], 'Delete locally':['Lokaal verwijderen','Lokal löschen'], 'Delete this local case?':['Dit lokale dossier verwijderen?','Diesen lokalen Fall löschen?'], 'Permanently delete':['Definitief verwijderen','Dauerhaft löschen'], 'Delete this case, its comparison entry, and all their notes and history on this device? This cannot be undone.':['Dit dossier, de vergelijkingslocatie en alle bijbehorende notities en eerdere versies op dit apparaat verwijderen? Dit kan niet ongedaan worden gemaakt.','Diesen Fall einschließlich Vergleichseintrag, Notizen und früherer Versionen auf diesem Gerät löschen? Dies ist endgültig.'], 'Case deleted locally.':['Dossier lokaal verwijderd.','Fall lokal gelöscht.'], 'Copy brief':['Dossier kopiëren','Kurzbericht kopieren'], 'Brief copied.':['Dossier gekopieerd.','Kurzbericht kopiert.'], 'Copy unavailable. Export the text brief instead.':['Kopiëren niet beschikbaar. Exporteer het tekstdossier.','Kopieren nicht verfügbar. Textbericht exportieren.'], 'Locally saved notes':['Lokaal opgeslagen notities','Lokal gespeicherte Notizen'], 'of 30 saved locations':['van 30 bewaarde locaties','von 30 gespeicherten Standorten'],
    'Click two points on the 2D map to measure distance.':['Klik twee punten op de 2D-kaart om de afstand te meten.','Zwei Punkte auf der 2D-Karte anklicken, um die Entfernung zu messen.'],
    'Criterion':['Criterium','Kriterium'],'Designation':['Bestemming','Festsetzung'],'Municipality':['Gemeente','Gemeinde'],'Cadastral parcel':['Kadastraal perceel','Flurstück'],'Plan status':['Planstatus','Planstatus'],'Plan date':['Plandatum','Plandatum'],'Heritage / dual':['Erfgoed / dubbel','Denkmal / Zusatz'],'Dimensions':['Maatvoering','Maßangaben'],'Station · approx.':['Station · indicatief','Bahnhof · ungefähr'],'Park · approx.':['Park · indicatief','Park · ungefähr'],'Industry · approx.':['Industrie · indicatief','Industrie · ungefähr'],'Source':['Bron','Quelle'],'Evidence captured':['Gegevens vastgelegd','Daten erfasst'],'Review':['Beoordeling','Prüfung'],'Partial evidence':['Onvolledige gegevens','Unvollständige Daten'],'Current legal position must be checked.':['Controleer de actuele juridische situatie.','Aktuelle Rechtslage prüfen.'],
    Explore:['Verkennen','Erkunden'],Inspect:['Inspecteren','Prüfen'],Compare:['Vergelijken','Vergleichen'],Cases:['Dossiers','Fälle'],Search:['Zoeken','Suche'],Saved:['Bewaard','Gespeichert'],
    Day:['Dag','Tag'],Night:['Nacht','Nacht'],Sand:['Zand','Sand'],System:['Systeem','System'],Appearance:['Weergave','Darstellung'],Layers:['Lagen','Ebenen'],Planning:['Plannen','Planung'],Context:['Omgeving','Umgebung'],
    'Permit history':['Bouwaanvragen','Bauanträge'],Summary:['Overzicht','Übersicht'],Rules:['Regels','Regeln'],Sources:['Bronnen','Quellen'],'Add to comparison':['Vergelijken','Zum Vergleich'],'Export brief':['Exporteer dossier','Bericht exportieren'],
    'Visible':['Zichtbaar','Sichtbar'],'Zoom to detail':['Zoom naar detail','Details vergrößern'],'Visible closer in':['Zichtbaar na inzoomen','Beim Hineinzoomen sichtbar'],'Off':['Uit','Aus'],'Loading…':['Laden…','Lädt…'],'Some tiles unavailable':['Sommige tegels ontbreken','Einige Kacheln fehlen'],
    'Draw area':['Gebied tekenen','Bereich markieren'],'Measure':['Meten','Messen'],'Stop measuring':['Stop meten','Messung beenden'],'Close':['Sluiten','Schließen'],
    'Expand details':['Details vergroten','Details vergrößern'],'Collapse details':['Details verkleinen','Details verkleinern'],
    'Street View':['Street View','Street View'],'Show aerial context':['Luchtfoto tonen','Luftbildvorschau anzeigen'],'Aerial context · Esri':['Luchtfoto · Esri','Luftbild · Esri'],'Street imagery opens externally':['Straatbeeld opent extern','Straßenansicht öffnet extern'],
    'Your next site starts here.':['Je volgende locatie begint hier.','Hier beginnt deine Standortsuche.'],
    'Explore adjoining plans, then click a location to inspect its source.':['Bekijk aangrenzende plannen en klik op een locatie voor de bron.','Benachbarte Pläne ansehen und einen Standort samt Quelle prüfen.'],
    'Explore Maastricht':['Verken Maastricht','Maastricht erkunden'],'Find an area':['Zoek een gebied','Gebiet finden'],
    'Compare sites':['Locaties vergelijken','Standorte vergleichen'],'Saved cases':['Bewaarde dossiers','Gespeicherte Fälle'],'Back to map':['Terug naar kaart','Zur Karte'],
    'Choose up to three sites.':['Kies maximaal drie locaties.','Bis zu drei Standorte auswählen.'],'Compare real plan evidence side by side.':['Vergelijk echte plangegevens naast elkaar.','Echte Plandaten direkt vergleichen.'],
    'No sites compared yet':['Nog geen vergelijking','Noch keine Standorte im Vergleich'],'Select an area, then add it to your comparison.':['Selecteer een gebied en voeg het toe aan de vergelijking.','Eine Fläche auswählen und zum Vergleich hinzufügen.'],
    'No saved cases yet':['Nog geen dossiers','Noch keine Fälle gespeichert'],'Save a selected location to keep its evidence and your notes on this device.':['Bewaar een locatie met gegevens en notities op dit apparaat.','Einen Standort mit Belegen und Notizen auf diesem Gerät speichern.'],
    'Open on map':['Open op kaart','Auf Karte öffnen'],'Remove':['Verwijderen','Entfernen'],'Notes and open questions':['Notities en open vragen','Notizen und offene Fragen'],
    'Stored on this device. Sources are snapshots; reopen a site to refresh.':['Opgeslagen op dit apparaat. Open een locatie opnieuw voor actuele gegevens.','Lokal gespeichert. Standort erneut öffnen, um aktuelle Daten zu laden.'],
    'No evidence snapshot yet':['Nog geen gegevensmomentopname','Noch kein Datenstand gespeichert'],'Not queried':['Niet opgevraagd','Nicht abgefragt'],'Not returned':['Niet gevonden','Nicht zurückgegeben'],'Unavailable':['Niet beschikbaar','Nicht verfügbar'],'Unknown':['Onbekend','Unbekannt'],'Mapped':['Ingetekend','Kartiert'],'Needs review':['Te controleren','Zu prüfen'],
    'Check rules here':['Controleer regels hier','Regeln hier prüfen'],'Checking sources…':['Bronnen worden gecontroleerd…','Quellen werden geprüft…'],'BAG building':['BAG-gebouw','BAG-Gebäude'],'No building at point':['Geen gebouw op dit punt','Kein Gebäude an diesem Punkt'],
    'Current rules · DSO':['Actuele regels · DSO','Aktuelle Regeln · DSO'],'Open connections':['Verbindingen openen','Verbindungen öffnen'],'DSO connection needed':['DSO-verbinding nodig','DSO-Verbindung nötig'],'Central DSO connection missing · owner setup needed':['Centrale DSO-verbinding ontbreekt · eigenaar moet instellen','Zentrale DSO-Verbindung fehlt · Besitzer muss sie einrichten'],'Existing official links remain available.':['Bestaande officiële links blijven beschikbaar.','Vorhandene amtliche Links bleiben verfügbar.'],'No named area returned':['Geen benoemd gebied gevonden','Kein benanntes Gebiet gefunden'],'area-linked refs':['gebiedsgebonden verwijzingen','gebietsbezogene Verweise'],'broad refs':['algemene verwijzingen','allgemeine Verweise'],
    'Sources refreshed':['Bronnen vernieuwd','Quellen aktualisiert'],
    'Matches':['Treffers','Treffer'],'All':['Alle','Alle'],'Add':['Toevoegen','Hinzufügen'],'Cancel':['Annuleren','Abbrechen'],'Clear previous search':['Vorige zoekopdracht wissen','Alte Suche löschen'],'Search and map results cleared.':['Zoekopdracht en kaartresultaten gewist.','Suche und Kartenergebnisse gelöscht.'],
    'Search cancelled. Displayed results are partial.':['Zoeken geannuleerd. Getoonde resultaten zijn onvolledig.','Suche abgebrochen. Angezeigte Ergebnisse sind unvollständig.'],
    'Query failed for some sources.':['Enkele bronvragen zijn mislukt.','Einige Quellenabfragen sind fehlgeschlagen.'],
    'Source linked · legal review required':['Bron gekoppeld · juridische toets nodig','Quelle verknüpft · rechtliche Prüfung nötig'],
    'Manual criteria':['Handmatige criteria','Manuelle Kriterien'],'Zoning group':['Bestemmingsgroep','Nutzungsgruppe'],'Any designation':['Elke bestemming','Alle Nutzungen'],Residential:['Wonen','Wohnen'],'Mixed use':['Gemengd','Mischnutzung'],
    'Building envelope':['Bouwvlak','Baufenster'],'No mapped building':['Geen gebouw op punt','Kein Gebäude am Punkt'],'Near station (km)':['Nabij station (km)','Bahnhofnähe (km)'],'Near park (km)':['Nabij park (km)','Parknähe (km)'],'Industry distance (km)':['Industrieafstand (km)','Industrieabstand (km)'],'Run manual search':['Handmatig zoeken','Manuell suchen'],'Blank distance = no filter. Straight-line approximations.':['Leeg = geen filter. Afstanden bij benadering in rechte lijn.','Leer = kein Filter. Ungefähre Luftlinienabstände.'],
    'Camping location':['Campinglocatie','Camping-Lage'],'Any location':['Elke locatie','Beliebige Lage'],'Inside campsite or holiday park':['Binnen camping of vakantiepark','Innerhalb von Camping- oder Ferienpark'],'Near campsite or holiday park':['Nabij camping of vakantiepark','Nahe Camping- oder Ferienpark'],
    'Camping within (km)':['Camping binnen (km)','Camping im Umkreis (km)'],'Residential buildings nearby · BAG':['Woongebouwen in de buurt · BAG','Wohngebäude in der Nähe · BAG'],'BAG radius (m)':['BAG-straal (m)','BAG-Umkreis (m)'],'Map criteria met':['Kaartcriteria voldaan','Kartenkriterien erfüllt']
  };
  const t=s=>messages[s]?.[document.documentElement.lang==='nl'?0:document.documentElement.lang==='de'?1:-1]||s;
  const ui={view:'explore',tab:'summary',inspectorOffsets:{},compare:[],layerStatus:{},measuring:false,measurePoints:[],ready:false,appearance:'day',streetClosed:false};
  const button=(label,id='',cls='pv-button')=>`<button type="button" ${id?`id="${id}"`:''} class="${cls}">${esc(t(label))}</button>`;
  function storeFor(key){return key==='planview-compare-v2'&&window.PlanViewAccountStorage||localStorage;}
  function readStorage(key,fallback){try{return JSON.parse(storeFor(key).getItem(key))??fallback;}catch{return fallback;}}
  function writeStorage(key,value){try{storeFor(key).setItem(key,JSON.stringify(value));return true;}catch{showToast('Local storage is unavailable. Export your brief to keep it.');return false;}}
  function applyAppearance(choice){ui.appearance=['day','night','sand','system'].includes(choice)?choice:'day';const resolved=ui.appearance==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'):ui.appearance;document.body.dataset.appearance=resolved;document.body.classList.toggle('theme-dark',resolved==='night');document.body.classList.toggle('theme-light',resolved!=='night');if($('pv-theme'))$('pv-theme').value=ui.appearance;document.querySelector('meta[name="theme-color"]').content=resolved==='night'?'#0b191c':resolved==='sand'?'#f4efe4':'#f5f4ef';writeStorage('planview-appearance',ui.appearance);}
  function navMarkup(mobile=false){
    const items=mobile?[['explore','Map','map'],['search','Search','search'],['layers','Layers','layers2'],['compare','Compare','grid'],['cases','Cases','file']]:[['explore','Map','map'],['compare','Compare','layers2'],['cases','Cases','file']];
    const lang=document.documentElement.lang;
    const labels={compare:{de:'Vergleich',nl:'Vergelijk'},search:{de:'Suche',nl:'Zoeken'},layers:{de:'Ebenen',nl:'Lagen'}};
    return items.map(([view,label,ico])=>{
      const active=view==='explore'?!['compare','cases'].includes(ui.view):view===ui.view;
      const tool=['layers','search'].includes(view);
      const text=mobile?labels[view]?.[lang]||t(label):view==='compare'?({de:'Vergleich',nl:'Vergelijking'}[lang]||t(label)):t(label);
      const target=tool?'data-mobile-tool':'data-view';
      const badge=view==='compare'&&(!mobile||ui.compare.length)?`<span class="pv-nav-count">${ui.compare.length}</span>`:'';
      return `<button type="button" ${target}="${view}" class="${active?'active':''}" aria-pressed="${active}">${icon(ico)}<span>${esc(text)}</span>${badge}</button>`;
    }).join('');
  }
  function updateNav(){
    for(const [id,mobile] of [['pv-nav',false],['pv-mobile-nav',true]]){
      const nav=$(id);if(!nav)continue;
      const markup=navMarkup(mobile);
      // Keep the focused control alive during view changes and asynchronous map updates.
      if(mobile && nav.dataset.lang===document.documentElement.lang && nav.dataset.count===String(ui.compare.length))continue;
      nav.dataset.lang=document.documentElement.lang;nav.dataset.count=String(ui.compare.length);
      nav.innerHTML=markup;
      nav.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
        if(mobile&&b.dataset.view==='explore')window.dispatchEvent(new Event('planview-mobile-map'));
        setView(b.dataset.view);
      });
      nav.querySelectorAll('[data-mobile-tool]').forEach(b=>b.onclick=()=>$(b.dataset.mobileTool==='layers'?'pv-layers':'pv-research')?.click());
      if(mobile)window.dispatchEvent(new Event('planview-nav-ready'));
    }
  }
  function notifyView(){window.dispatchEvent(new CustomEvent('planview-view-change',{detail:{view:ui.view,inspectorOpen:$('detail-panel')?.classList.contains('open')||false,researchOpen:!!window.planviewAdvanced?.open}}));}
  function setView(view){
    if(!['explore','inspect','search','compare','cases'].includes(view))return;
    if(view!=='compare')window.PlanViewComparison?.deactivate();
    if(view!=='explore'&&ui.measuring)stopMeasure();
    const inspector=$('detail-panel'),research=window.planviewAdvanced;
    const keepInspector=view==='search'&&innerWidth>=1360&&inspector.classList.contains('open');
    const keepResearch=view==='inspect'&&innerWidth>=1360&&research?.open;
    if(!keepInspector)inspector.classList.remove('open');
    $('sidebar').classList.remove('open');$('pv-workbench').hidden=true;
    if(view!=='search'&&!keepResearch)research?.setOpen?.(false);
    ui.view=view;
    document.body.classList.toggle('pv-inspecting',view==='inspect'||keepInspector);
    document.body.classList.toggle('pv-searching',view==='search'||keepResearch);
    if(view==='inspect'){inspector.classList.add('open');if(!state.selected)renderWelcome();}
    if(view==='search')research?.setOpen?.(true);
    if(view==='compare'||view==='cases'){document.body.classList.add('pv-sidebar-hidden');renderWorkbench(view);if(view==='compare')ui.compare.filter(item=>item.enrichmentState!=='loading'&&(!item.enrichmentAt||Date.now()-Date.parse(item.enrichmentAt)>600000)).forEach(enrichCompare);}
    else if(innerWidth>1200)document.body.classList.remove('pv-sidebar-hidden');
    updateNav();notifyView();
  }
  function closeInspector(){
    const researchOpen=window.planviewAdvanced?.open;
    $('detail-panel').classList.remove('open','pv-expanded');
    setView(researchOpen?'search':'explore');
    // On touchscreens a focus on the address input would reopen the keyboard over the map.
    const target=researchOpen?$(`research-tab-${window.planviewAdvanced.activeTab||'results'}`)
      :innerWidth<=900?$('pv-mobile-nav')?.querySelector('[data-view="explore"]'):$('search');
    target?.focus({preventScroll:true});
  }
  function addShell(){
    const nav=document.createElement('nav');nav.id='pv-nav';nav.className='pv-nav';nav.setAttribute('aria-label','Workspace');nav.dataset.pvManaged='';document.querySelector('.brand').after(nav);
    $('theme-toggle').hidden=true;const theme=document.createElement('select');theme.id='pv-theme';theme.className='pv-theme';theme.dataset.pvManaged='';theme.setAttribute('aria-label',t('Appearance'));theme.innerHTML=['day','night','sand','system'].map(v=>`<option value="${v}">${t(v[0].toUpperCase()+v.slice(1))}</option>`).join('');$('theme-toggle').before(theme);theme.onchange=()=>applyAppearance(theme.value);
    const presets=document.createElement('div');presets.className='pv-presets';presets.id='pv-presets';presets.dataset.pvManaged='';presets.innerHTML=button('Planning','pv-planning')+button('Context','pv-context');document.querySelector('.select-wrap').after(presets);
    $('pv-planning').onclick=()=>preset('planning');$('pv-context').onclick=()=>preset('context');
    const toolbar=document.createElement('div');toolbar.id='pv-toolbar';toolbar.className='pv-toolbar';toolbar.dataset.pvManaged='';toolbar.innerHTML=`<button id="pv-layers" type="button">${icon('layers')}<span>${t('Layers')}</span></button><button id="pv-draw" type="button">${icon('square')}<span>${t('Draw area')}</span></button><button id="pv-measure" type="button">${icon('ruler')}<span>${t('Measure')}</span></button>`;document.querySelector('.map-stage').append(toolbar);
    $('pv-layers').onclick=()=>{if(innerWidth<=600){$('sidebar').classList.toggle('open');$('detail-panel').classList.remove('open');document.body.classList.remove('pv-inspecting');window.planviewAdvanced?.setOpen(false);}else{document.body.classList.toggle('pv-sidebar-hidden');if(innerWidth<=1200&&$('detail-panel').classList.contains('open'))setView('explore');}};
    $('pv-draw').onclick=async()=>{if(state.perspective){showToast(t('Switching to 2D to mark an area.'));await togglePerspective();if(state.perspective)return;}$('pv-welcome').hidden=true;stopMeasure();setView('explore');window.planviewAdvanced?.startDrawing(false);};$('pv-measure').onclick=()=>ui.measuring?stopMeasure():startMeasure();
    const welcome=document.createElement('section');welcome.hidden=true;welcome.className='pv-welcome';welcome.id='pv-welcome';welcome.dataset.pvManaged='';welcome.innerHTML=`<div class="eyebrow">LIMBURG / 31</div><h2>${t('Your next site starts here.')}</h2><p>${t('Explore adjoining plans, then click a location to inspect its source.')}</p>${button('Explore Maastricht','pv-example','pv-button primary')}`;document.querySelector('.map-stage').append(welcome);$('pv-example').onclick=()=>{selectMunicipality('0935');navigateToPoint(FOCUS,17);selectPoint(FOCUS);};
    const street=document.createElement('section');ui.street=street;street.id='pv-street';street.className='pv-street';street.hidden=true;street.dataset.pvManaged='';street.setAttribute('aria-label',t('Location context'));street.innerHTML=`<div class="pv-preview-image"><div class="pv-aerial" id="pv-aerial" aria-label="${esc(t('Aerial image · Esri'))}"></div><span class="pv-preview-credit">${esc(t('Aerial image · Esri'))}</span><div id="pv-preview-status" class="pv-preview-status pv-loading" role="status"></div></div><div class="pv-street-copy"><div class="pv-preview-head"><strong>${t('Location context')}</strong><span id="pv-preview-coordinates"></span></div><a class="pv-preview-primary" id="pv-street-link" target="_blank" rel="noopener noreferrer">${icon('external')} <span>${t('Google Street View')}</span></a><div class="pv-preview-links"><a id="pv-maps-link" target="_blank" rel="noopener noreferrer">Google Maps ${icon('external')}</a></div><p class="pv-preview-note">${t('Imagery availability and date can be checked in Google Maps.')}</p></div>`;document.querySelector('.map-stage').append(street);
    const workbench=document.createElement('section');workbench.id='pv-workbench';workbench.className='pv-workbench';workbench.dataset.pvManaged='';workbench.hidden=true;workbench.setAttribute('aria-label','Comparison and saved cases');document.querySelector('.workspace').append(workbench);
    const mobile=document.createElement('nav');mobile.id='pv-mobile-nav';mobile.className='pv-mobile-nav';mobile.dataset.pvManaged='';mobile.setAttribute('aria-label','Mobile workspace');document.querySelector('.workspace').append(mobile);
    const zoom=document.createElement('button');zoom.id='pv-zoom-detail';zoom.className='pv-zoom-detail';zoom.dataset.pvManaged='';zoom.textContent=t('Zoom to detail');$('layer-list').after(zoom);zoom.onclick=()=>{const map=state.perspective?state.perspectiveMap:state.map;const p=state.perspective?{lat:map.getCenter().lat,lng:map.getCenter().lng}:map.getCenter();navigateToPoint(p,17);};
    updateNav();
  }
  function preset(name){for(const d of layerDefs){d.on=(name==='planning'?['zoning','double','building','function','area','dso','parcels']:['parcels','novex','provincial','projects','camping']).includes(d.id);}document.querySelectorAll('[data-layer]').forEach(el=>el.checked=layerDefs.find(d=>d.id===el.dataset.layer).on);updateLayers();for(const d of layerDefs.filter(d=>d.on&&state.selected?.skippedLayers?.includes(d.id)))loadOverlayForSelection(d,state.selected);$('pv-planning').classList.toggle('active',name==='planning');$('pv-context').classList.toggle('active',name==='context');}
  function layerStates(){if(!ui.ready)return;cancelAnimationFrame(layerStates.frame);layerStates.frame=requestAnimationFrame(refreshLayerStates);}
  function refreshLayerStates(){if(!ui.ready)return;const zoom=state.perspective&&state.perspectiveReady?state.perspectiveMap.getZoom():state.map.getZoom();for(const d of layerDefs){const row=document.querySelector(`[data-layer="${d.id}"]`)?.closest('.layer-row');if(!row)continue;let label=row.querySelector('.pv-layer-state');if(!label){label=document.createElement('small');label.className='pv-layer-state';label.dataset.pvManaged='';row.querySelector('.layer-label').append(label);}if(d.context)continue;const hidden=d.on&&!d.context&&!d.localSource&&!['zoning','novex'].includes(d.id)&&zoom<12;const k=!d.on?'off':hidden?'zoom':ui.layerStatus[d.id]||'visible';label.dataset.state=k;const text=t({off:'Off',zoom:'Visible closer in',loading:'Loading…',error:'Some tiles unavailable',visible:'Visible'}[k]);if(label.textContent!==text)label.textContent=text;}if($('pv-zoom-detail'))$('pv-zoom-detail').hidden=zoom>=16;}
  function relevantFeatures(key,s=state.selected){if(!s?.layers[key])return null;return s.layers[key].filter(f=>{const geo=geoToLatLng(f);return f.properties?.plangebied===s.primary?.properties?.plangebied&&geo&&['Polygon','MultiPolygon'].includes(geo.geometry.type)&&geometryContains(geo.geometry,s.point);});}
  function savedPlanningEvidence(result={}) {
    const saved={};
    if (!result) return saved;
    for (const key of ['heightEvidence','heightAssessment','permitEvidence','permitAssessment','discoveryLead','planningStatus','planningConflict','newBuildAssessment']) {
      if (result[key]) saved[key]=result[key];
    }
    if (result.planningRuleEvidence) {
      const evidence=result.planningRuleEvidence;
      const sources=(evidence.sources||[]).slice(0,6).map(source=>({...source,
        text:String(source.text||'').slice(0,1200),excerpt:!!source.excerpt||String(source.text||'').length>1200}));
      saved.planningRuleEvidence={...evidence,sources};
      if(evidence.sources?.length>sources.length)saved.planningRuleEvidence.truncated=true;
    }
    return saved;
  }
  function snapshot(s=state.selected){if(!s)return null;const p=s.point,pr=s.primary?.properties||{},record=s.layers.documents?.find(x=>x.identificatie===pr.plangebied),parcel=s.parcel?.properties||{},envelopes=relevantFeatures('building',s);const distances=p.searchEvidence?window.PlanViewJourneyCore.snapshotDistances(p.searchEvidence):{};return {lat:p.lat,lng:p.lng,label:pointLabel(p),designation:pr.naam||t('Not returned'),group:pr.bestemmingshoofdgruppe||pr.bestemmingshoofdgroep||'',municipality:s.municipality?.name||'',plan:record?.naam||planTitle(pr.plangebied),sourceId:pr.plangebied||'',sourceUrl:pr.plangebied?officialPlanLink(pr.plangebied,p):OFFICIAL,status:record?.dossierstatus||pr.planstatus||t('Unknown'),date:record?.datum||pr.datum||'',parcel:parcel.perceelnummer?`${parcel.AKRKadastraleGemeenteCodeWaarde||''} ${parcel.sectie||''} ${parcel.perceelnummer}`.trim():t('Not returned'),envelope:envelopes===null?'unknown':envelopes.length?'mapped':'not-returned',features:Object.fromEntries(['double','function','area','dimensions','building'].map(k=>[k,relevantFeatures(k,s)?.map(f=>f.properties?.naam).filter(Boolean)??null])),geometry:pr.plangebied&&s.primary?.geometry?geoToLatLng(s.primary).geometry:null,...savedPlanningEvidence(p.searchEvidence),pointFindings:p.searchEvidence?.pointFindings||null,letter:p.searchEvidence?.letter||'',query:p.searchEvidence?.query||$('advanced-query')?.value||'',parcelEvidence:s.parcelScreenEvidence||p.searchEvidence?.parcelEvidence||null,environmentEvidence:s.environmentEvidence||p.searchEvidence?.environmentEvidence||null,searchCriteria:p.searchEvidence?.searchCriteria||null,distances,industry:distances.industry||p.searchEvidence?.industry||null,capturedAt:new Date().toISOString(),partial:!!s.failed||!!s.loadingLayers||!!s.environmentLoading||!!p.searchEvidence?.review||Object.values(s.environmentEvidence||p.searchEvidence?.environmentEvidence||{}).some(value=>value?.state==='unknown'),brief:buildCaseBrief()};}
  // Assign existing renderer output by its semantic markup, never by section order.
  function classifySection(section){
    if(section.dataset.pvTab)return section.dataset.pvTab;
    if(section.matches('.pv-building-insights')||section.querySelector('.metric-grid'))return 'summary';
    if(section.querySelector('.official-feature-group'))return 'rules';
    return 'sources';
  }
  function decorateDetails(){
    if(!ui.ready)return;
    const content=$('detail-content');let inner=content.querySelector('.detail-inner');
    if(!inner){
      const empty=content.querySelector('.empty-detail');
      if(!empty||!state.selected){if(!content.querySelector('[data-pv-back]')){const closer=document.createElement('button');closer.className='pv-button';closer.dataset.pvManaged='';closer.dataset.pvBack='';closer.textContent=t('Back to map');closer.onclick=closeInspector;content.append(closer);}return;}
      inner=document.createElement('div');inner.className='detail-inner';empty.before(inner);
      const top=document.createElement('div');top.className='detail-top';top.innerHTML=`<div class="detail-overline"><span>${esc(t('Selected point'))}</span><button id="close-details" type="button" aria-label="${esc(t('Close'))}">${icon('x')}</button></div><div class="detail-title-row"><div><h2>${esc(pointLabel(state.selected.point))}</h2></div></div>`;
      inner.append(top,empty);empty.classList.add('detail-section');empty.dataset.pvTab='summary';
      const originalDocs=[...empty.children].find(node=>node.querySelector('.secondary-item'));
      if(originalDocs){const sources=document.createElement('section');sources.className='detail-section';sources.dataset.pvTab='sources';sources.innerHTML=`<h3>${esc(t('Sources'))}</h3>`;sources.append(originalDocs);inner.append(sources);}
    }
    const sections=[...inner.querySelectorAll(':scope > .detail-section')];sections.forEach(section=>section.dataset.pvTab=classifySection(section));
    const top=inner.querySelector('.detail-top');
    const header=document.createElement('div');header.className='pv-inspector-header';top.before(header);header.append(top);
    const actions=document.createElement('div');actions.className='pv-primary-actions';actions.dataset.pvManaged='';
    const save=$('save-area'),copy=$('copy-brief');
    if(save){save.className='pv-button primary';save.innerHTML=`${icon('map-pin')} ${esc(t(state.saved.some(item=>samePoint(item,state.selected.point))?'Saved':'Save area'))}`;actions.append(save);}
    actions.insertAdjacentHTML('beforeend',button('Add to comparison','pv-add-selected'));
    const more=document.createElement('details');more.className='pv-action-menu';more.innerHTML=`<summary aria-label="${esc(t('More actions'))}" title="${esc(t('More actions'))}">···</summary><div class="pv-action-menu-items"></div>`;
    const menu=more.querySelector('div');if(copy){copy.className='pv-menu-button';copy.innerHTML=`${icon('file')} ${esc(t('Copy brief'))}`;menu.append(copy);}
    menu.insertAdjacentHTML('beforeend',button('Export site brief (TXT)','pv-export-selected','pv-menu-button')+button('Show aerial context','pv-show-aerial','pv-menu-button')+`<a class="pv-menu-button" id="pv-open-street-view" href="https://www.google.com/maps/@?api=1&amp;map_action=pano&amp;viewpoint=${state.selected.point.lat},${state.selected.point.lng}" target="_blank" rel="noopener noreferrer" title="${esc(t('Street imagery opens externally'))}">${esc(t('Street View'))} ${icon('external')}</a>`);actions.append(more);header.append(actions);
    $('pv-add-selected').onclick=()=>addCompare(snapshot());$('pv-export-selected').onclick=()=>{downloadBrief(snapshot());more.open=false;};$('pv-show-aerial').onclick=()=>{ui.tab='summary';applyTab();updateStreet();more.open=false;requestAnimationFrame(()=>ui.aerial?.invalidateSize());$('pv-street').scrollIntoView?.({block:'nearest'});};
    for(const old of inner.querySelectorAll('.detail-actions'))if(!old.children.length)old.remove();
    top.querySelector('.case-note')?.remove();
    const tabs=document.createElement('div');tabs.className='pv-inspector-tabs';tabs.dataset.pvManaged='';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',t('Selected point'));tabs.innerHTML=['summary','rules','permits','sources'].map(tab=>`<button type="button" id="pv-tab-${tab}" role="tab" data-tab="${tab}" aria-selected="${ui.tab===tab}">${esc(t(tab==='permits'?'Permit history':tab[0].toUpperCase()+tab.slice(1)))}</button>`).join('');header.append(tabs);
    for(const tab of ['summary','rules','permits','sources'])sections.filter(section=>section.dataset.pvTab===tab).forEach(section=>inner.append(section));
    tabs.querySelectorAll('button').forEach(b=>{b.onclick=()=>{ui.tab=b.dataset.tab;applyTab();};b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const all=[...tabs.querySelectorAll('button')],i=all.indexOf(b),next=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:all.length-1))%all.length;ui.tab=all[next].dataset.tab;applyTab();all[next].focus();};});
    const rulesAction=document.createElement('section');rulesAction.className='detail-section pv-rule-controls';rulesAction.dataset.pvTab='rules';rulesAction.dataset.pvManaged='';rulesAction.innerHTML=`<details class="pv-rule-reference-details"><summary>${esc(t('Additional official references'))}</summary><p class="pv-evidence-note${state.selected.failed?' warning':''}">${esc(t(state.selected.failed?'Query failed for some sources.':state.selected.primary?'Source linked · legal review required':'No designation returned'))}</p><p class="pv-evidence-note">${esc(t('Find current documents and location references in addition to your question above.'))}</p><button type="button" class="pv-button pv-review-point">${esc(t('Load DSO references'))}</button></details>`;const ruleAnchor=inner.querySelector(':scope > .detail-section[data-pv-tab="rules"]');if(ruleAnchor)ruleAnchor.before(rulesAction);else inner.append(rulesAction);
    rulesAction.querySelector('button').onclick=()=>{ui.tab='rules';applyTab();window.planviewOfficialServices?.reviewSelectedPoint?.();};
    if(!$('detail-content').querySelector('[data-pv-tab="sources"]')){const sourceEmpty=document.createElement('section');sourceEmpty.className='detail-section';sourceEmpty.dataset.pvTab='sources';sourceEmpty.innerHTML=`<h3>${esc(t('Sources'))}</h3><p class="secondary-intro">${esc(t('No geometry-linked plan was returned. Check the official location view.'))}</p><a class="source-link" href="${esc(OFFICIAL)}" target="_blank" rel="noopener noreferrer">Omgevingsloket ↗</a>`;inner.append(sourceEmpty);}
    addInspectorBar(header,top);
    $('close-details').setAttribute('aria-label',t('Close'));
    $('close-details').title=t('Close');
    $('close-details').onclick=closeInspector;applyTab();updateStreet();
  }
  // Keep the address and the map action reachable. Only the small bar and tabs
  // stay pinned on a phone. Desktop retains its original header and actions.
  function placeInspectorControls(){
    const panel=$('detail-panel'),header=panel.querySelector('.pv-inspector-header');
    if(!header)return;
    const bar=header.querySelector('.pv-sheet-bar'),top=panel.querySelector('.detail-top');
    const actions=panel.querySelector('.pv-primary-actions'),close=$('close-details');
    if(innerWidth<=900){
      bar.append(close);
      header.after(top,actions);
    }else{
      top.querySelector('.detail-overline').append(close);
      header.querySelector('.pv-inspector-tabs').before(top,actions);
    }
    requestAnimationFrame(()=>ui.aerial?.invalidateSize());
  }
  window.matchMedia?.('(max-width:900px)').addEventListener('change',placeInspectorControls);
  function addInspectorBar(header,top){
    const bar=document.createElement('div'),selected=state.selected;
    bar.className='pv-sheet-bar';bar.dataset.pvManaged='';
    bar.innerHTML=`<button id="pv-sheet-toggle" type="button" class="pv-sheet-size">
      <span class="pv-sheet-identity"><strong></strong><small></small></span>
      <span class="pv-sheet-open">Details ${icon('chevron-down')}</span>
      <span class="pv-sheet-back">${icon('arrow-right')} ${esc(t('Map'))}</span>
    </button>`;
    const toggle=bar.querySelector('button');
    toggle.setAttribute('aria-expanded',String($('detail-panel').classList.contains('pv-expanded')));
    toggle.onclick=()=>setInspectorExpanded(!$('detail-panel').classList.contains('pv-expanded'));
    // PDOK can deliver the parcel address after the first plan response. Never
    // treat one of several parcel addresses as the exact clicked location.
    function updateIdentity(){
      const {point,primary}=selected, parcelAddress=top.querySelector('.pv-parcel-address strong')?.textContent;
      const place=point.address||parcelAddress;
      const designation=primary?.properties?.naam;
      const title=place||designation||selected.municipality?.name||t('Selected point');
      const context=parcelAddress&&!point.address?top.querySelector('.pv-parcel-address-label')?.textContent
        :place&&designation?designation:pointLabel({lat:point.lat,lng:point.lng});
      bar.querySelector('strong').textContent=title;
      bar.querySelector('small').textContent=context;
    }
    updateIdentity();
    if(!selected.point.address)new MutationObserver(updateIdentity).observe(top,{childList:true});
    header.prepend(bar);placeInspectorControls();
  }
  function setInspectorExpanded(expanded){
    const panel=$('detail-panel');
    if(!expanded){
      ui.inspectorOffsets[ui.tab]=panel.scrollTop;
      const menu=panel.querySelector('.pv-action-menu');if(menu)menu.open=false;
    }
    panel.classList.toggle('pv-expanded',expanded);
    $('pv-sheet-toggle')?.setAttribute('aria-expanded',String(expanded));
    panel.scrollTop=expanded?ui.inspectorOffsets[ui.tab]||0:0;
    if(expanded)requestAnimationFrame(()=>ui.aerial?.invalidateSize());
    else keepMobileSelectionVisible(true);
  }
  // local-services.js is loaded after this adapter. Move its existing nodes after
  // the complete renderer has run; do not duplicate records or issue requests.
  function dsoConnectionMissing(){
    const service=window.planviewOfficialServices;
    return t(window.planviewRuntime?.isLocal===false&&service?.sharedCredentials&&service.canManageKeys===false?'Central DSO connection missing · owner setup needed':'DSO connection needed');
  }
  function arrangeServiceContent(){
    const content=$('detail-content'),inner=content.querySelector('.detail-inner');if(!inner)return;
    const service=window.planviewOfficialServices,cloud=window.planviewRuntime?.isLocal===false;
    // Rule text can be connected even when cloud map geometry is unavailable.
    const dsoConfigured=typeof service?.ruleTextConfigured==='boolean'?service.ruleTextConfigured:!!service?.configured?.dso;
    const connectionLabel=cloud?'Open connections':'Open local connections';
    const missingText=`${dsoConnectionMissing()}. ${t('Existing official links remain available.')}`;
    for(const section of content.querySelectorAll('.pv-services-detail:not([data-pv-arranged])')){
      section.dataset.pvArranged='';section.dataset.pvTab='rules';
      const heading=section.querySelector(':scope > h3');if(heading)heading.textContent=t('Current rules · DSO');
      const intro=section.querySelector(':scope > .secondary-intro');if(intro)intro.textContent=t('Current DSO rules supplement the geometry-linked PDOK plan. A matched document is not a building permission.');
      const metadata=[...section.querySelectorAll(':scope > details.pv-dso-documents, :scope > .pv-rp-note')];
      if(metadata.length){const sources=document.createElement('section');sources.className='detail-section pv-service-sources';sources.dataset.pvTab='sources';sources.dataset.pvManaged='';sources.innerHTML=`<h3>${esc(t('Current DSO documents and RP V4'))}</h3>`;metadata.forEach(node=>sources.append(node));inner.append(sources);}
      if(section.dataset.pvDsoContent==='false'){section.remove();continue;}
      if(!dsoConfigured){section.classList.add('pv-dso-unconfigured');if(intro)intro.textContent=missingText;const connection=document.createElement('button');connection.type='button';connection.className='pv-button';connection.textContent=t(connectionLabel);connection.onclick=()=>$('services-settings').click();section.append(connection);}
      inner.append(section);
    }
    if((!cloud||service?.sharedCredentials)&&!dsoConfigured&&!inner.querySelector('.pv-dso-unconfigured')){const hint=document.createElement('section');hint.className='detail-section pv-dso-unconfigured';hint.dataset.pvTab='rules';hint.dataset.pvManaged='';hint.innerHTML=`<h3>${esc(t('Current rules · DSO'))}</h3><p class="secondary-intro">${esc(missingText)}</p>${button(connectionLabel,'','pv-button')}`;hint.querySelector('button').onclick=()=>$('services-settings').click();inner.append(hint);}
    applyTab();
  }
  function applyTab(){
    const content=$('detail-content');if(!content)return;
    const panel=$('detail-panel'),previous=content.dataset.inspectorTab;
    // Renderer refreshes also call applyTab. Preserve the active reading
    // position on refresh and restore only the newly selected tab's position.
    const switched=previous&&previous!==ui.tab&&innerWidth<=900;
    if(switched&&panel.classList.contains('pv-expanded'))ui.inspectorOffsets[previous]=panel.scrollTop;
    content.dataset.inspectorTab=ui.tab;
    const ids={summary:[],rules:[],permits:[],sources:[]};
    content.querySelectorAll('[data-pv-tab]').forEach((section,i)=>{const tab=section.dataset.pvTab;section.hidden=tab!==ui.tab;section.id=`pv-inspector-section-${i}`;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',`pv-tab-${tab}`);ids[tab]?.push(section.id);});
    content.querySelectorAll('.pv-inspector-tabs [data-tab]').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.tab===ui.tab));b.setAttribute('aria-controls',ids[b.dataset.tab].join(' '));b.tabIndex=b.dataset.tab===ui.tab?0:-1;});
    window.planviewPermits?.activate(ui.tab==='permits');
    if(switched){
      if(!panel.classList.contains('pv-expanded'))setInspectorExpanded(true);
      else panel.scrollTop=ui.inspectorOffsets[ui.tab]||0;
      if(ui.tab==='summary')requestAnimationFrame(()=>ui.aerial?.invalidateSize());
    }
  }
  function dockStreet(){
    const street=ui.street,inner=$('detail-content')?.querySelector('.detail-inner');if(!street)return;
    if(inner&&state.selected&&(!state.selectedPoint||`${Number(state.selectedPoint.lat)},${Number(state.selectedPoint.lng)}`===`${Number(state.selected.point.lat)},${Number(state.selected.point.lng)}`)){
      let context=inner.querySelector('.pv-location-context');
      if(!context){context=document.createElement('section');context.className='detail-section pv-location-context';context.dataset.pvTab='summary';context.dataset.pvManaged='';(inner.querySelector(':scope > .pv-primary-actions')||inner.querySelector('.pv-inspector-header'))?.after(context);}
      context.hidden=ui.tab!=='summary';if(street.parentElement!==context){context.append(street);requestAnimationFrame(()=>ui.aerial?.invalidateSize());}
    }else{street.hidden=true;}
  }
  function updateStreet(){
    dockStreet();const p=state.selected?.point,street=ui.street;if(!p||!street?.isConnected){if(street)street.hidden=true;return;}
    keepMobileSelectionVisible();$('pv-welcome').hidden=true;street.hidden=false;street.setAttribute('aria-label',t('Location context'));$('pv-aerial').setAttribute('aria-label',t('Aerial image · Esri'));
    const lat=Number(p.lat),lng=Number(p.lng),key=`${lat},${lng}`;
    $('pv-preview-coordinates').textContent=`${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    $('pv-maps-link').href=`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:key})}`;
    $('pv-street-link').href=`https://www.google.com/maps/@?${new URLSearchParams({api:'1',map_action:'pano',viewpoint:key})}`;
    if(!ui.aerial){
      ui.aerial=L.map('pv-aerial',{zoomControl:false,attributionControl:true,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false});
      ui.aerialTiles=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'© Esri',maxZoom:19}).addTo(ui.aerial);
      ui.aerialTiles.on('loading',()=>{const status=$('pv-preview-status');if(status){status.textContent=t('Aerial imagery loading…');status.hidden=false;status.classList.add('pv-loading');}ui.aerialFailed=false;});
      ui.aerialTiles.on('tileerror',()=>{ui.aerialFailed=true;});
      ui.aerialTiles.on('load',()=>{const status=$('pv-preview-status');if(status){status.textContent=ui.aerialFailed?t('Aerial imagery unavailable. Open Google Maps for location context.'):'';status.hidden=!ui.aerialFailed;status.classList.remove('pv-loading');}});
      ui.aerialPin=L.circleMarker([lat,lng],{radius:6,color:'#fff',weight:2,fillColor:'#087f70',fillOpacity:1}).addTo(ui.aerial);
    }
    requestAnimationFrame(()=>{if(!state.selected?.point||`${Number(state.selected.point.lat)},${Number(state.selected.point.lng)}`!==key)return;ui.aerial.invalidateSize();if(ui.aerialPoint!==key){ui.aerial.setView([lat,lng],17,{animate:false});ui.aerialPin.setLatLng([lat,lng]);ui.aerialPoint=key;}});
  }
  function keepMobileSelectionVisible(force=false){
    if(innerWidth>900||!state.selected?.point)return;
    const p=state.selected.point,key=`${p.lat}:${p.lng}`;if(!force&&ui.mobilePoint===key)return;ui.mobilePoint=key;clearTimeout(ui.mobilePan);
    ui.mobilePan=setTimeout(()=>{
      const panel=$('detail-panel');
      if(innerWidth>900||ui.view!=='inspect'||!state.selected||!samePoint(p,state.selected.point)||!panel.classList.contains('open')||panel.classList.contains('pv-expanded'))return;
      const map=$(state.perspective?'perspective-map':'map').getBoundingClientRect();
      const bottom=Math.max(0,map.bottom-panel.getBoundingClientRect().top);
      if(!map.width||map.height<bottom+48)return;
      if(state.perspective&&state.perspectiveMap){
        const {x,y}=state.perspectiveMap.project([p.lng,p.lat]);
        if(x>=24&&x<map.width-24&&y>=24&&y<map.height-bottom-24)return;
        state.perspectiveMap.easeTo({center:[p.lng,p.lat],offset:[0,-bottom/2],duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:200});
      }else state.map.panInside([p.lat,p.lng],{paddingTopLeft:[24,24],paddingBottomRight:[24,bottom+24],animate:false});
    },force?120:300);
  }
  const compareContext=()=>ui.compareContextPromise??=fetchDataJSON('data/netherlands_context.json.gz').catch(error=>{ui.compareContextPromise=null;throw error;});
  const approxKm=(p,f)=>{const box=f.extent||[],lat=Math.max(box[1]??f.point.lat,Math.min(p.lat,box[3]??f.point.lat)),lng=Math.max(box[0]??f.point.lng,Math.min(p.lng,box[2]??f.point.lng));return L.latLng(p.lat,p.lng).distanceTo([lat,lng])/1000;};
  function nearestContext(p,items){let nearest=null;for(const item of items||[]){if(!item.point)continue;const km=approxKm(p,item);if(!nearest||km<nearest.km)nearest={km,name:item.name||item.type||'',source:item.source||'PDOK TOP10NL',accuracy:'extent'};}return nearest;}
  function compareStatus(item,source=''){const status=item.sourceStates?.[source];if(status==='error'||status==='unavailable'||item.enrichmentState==='unavailable')return t('Unavailable');if(item.enrichmentState==='loading')return t('Checking sources…');if(status==='not-queried')return t('Not queried');if(status==='unknown')return t('Unknown');return ['complete','partial'].includes(item.enrichmentState)?t('Not returned'):t('Not queried');}
  async function enrichCompare(item){
    if(item.enrichmentState==='loading')return;
    item.enrichmentState='loading';item.sourceStates={};if(ui.view==='compare')renderWorkbench('compare');
    const point={lat:item.lat,lng:item.lng};
    const dsoCheck=fetch('/api/settings').then(r=>r.ok?r.json():r.status===404?null:Promise.reject(new Error(`Settings ${r.status}`))).then(async settings=>{if(!settings?.configured?.dso)return {state:'unconfigured'};const [x,y]=wgs84ToRd(point),r=await fetch(`/api/dso/rules?x=${x.toFixed(3)}&y=${y.toFixed(3)}`,{cache:'no-store'});if(!r.ok)throw new Error(`DSO ${r.status}`);return {state:'checked',data:await r.json()};});
    const requests=[['building',fetchFeatures(PLAN_WMS,'bouwvlak',point)],['double',fetchFeatures(PLAN_WMS,'dubbelbestemming',point)],['dimensions',fetchFeatures(PLAN_WMS,'maatvoering',point)],['context',compareContext()],['bag',fetch(`https://api.pdok.nl/kadaster/bag/ogc/v2/collections/pand/items?bbox=${[point.lng-.00022,point.lat-.00022,point.lng+.00022,point.lat+.00022].map(n=>n.toFixed(6)).join(',')}&limit=100&f=json`).then(r=>{if(!r.ok)throw new Error(`BAG ${r.status}`);return r.json();})],['dso',dsoCheck]];
    const settled=await Promise.allSettled(requests.map(([,request])=>request));
    if(!ui.compare.includes(item))return;
    let failures=0;
    for(let i=0;i<requests.length;i++){
      const [kind]=requests[i],outcome=settled[i];if(outcome.status!=='fulfilled'){failures++;item.sourceStates[kind]='error';if(kind==='building')item.envelope='unavailable';if(kind==='double'||kind==='dimensions')item.features={...item.features,[kind]:undefined};if(kind==='bag')item.bag={state:'unavailable'};continue;}
      const value=outcome.value;
      if(['building','double','dimensions'].includes(kind)){
        const matches=value.filter(f=>{const geo=geoToLatLng(f);return geo&&['Polygon','MultiPolygon'].includes(geo.geometry.type)&&geometryContains(geo.geometry,point)&&(!item.sourceId||f.properties?.plangebied===item.sourceId);});
        if(kind==='building'){item.envelope=matches.length?'mapped':'not-returned';item.envelopeSource=matches[0]?.properties?.plangebied||'';}
        item.features={...item.features,[kind]:matches.map(f=>f.properties?.naam||f.properties?.aanduiding||f.properties?.identificatie||t('Mapped'))};
      }else if(kind==='context'){
        item.distances={...item.distances};for(const kind of ['station','park'])if(!item.distances[kind])item.distances[kind]=nearestContext(point,value.features?.[kind]);
        if(!item.industry)item.industry=nearestContext(point,value.industry);
      }else if(kind==='bag'){
        const building=(value.features||[]).find(f=>['Polygon','MultiPolygon'].includes(f.geometry?.type)&&geometryContains(f.geometry,point)&&f.properties?.status!=='Pand gesloopt');
        item.bag=building?{state:'building',id:building.properties?.identificatie,year:building.properties?.bouwjaar,status:building.properties?.status,use:building.properties?.gebruiksdoel,source:`https://api.pdok.nl/kadaster/bag/ogc/v2/collections/pand/items/${encodeURIComponent(building.id)}?f=html`}:{state:'none'};
      }else if(kind==='dso'){
        const instruments=value.data?.instruments||[],names=[...new Set(instruments.flatMap(source=>[...(source.designations||[]),...(source.areas||[])].map(area=>area.name)).filter(Boolean))].slice(0,4);
        const usable=instruments.filter(source=>!source.error),state=value.state==='checked'?!usable.length?'unavailable':value.data.complete?'checked':'partial':value.state;
        item.dso={state,areas:names,sourceCount:usable.length,specificRuleCount:usable.reduce((count,source)=>count+(source.specificRuleCount||0),0),authorityWideRuleCount:usable.reduce((count,source)=>count+(source.authorityWideRuleCount||0),0),checkedAt:new Date().toISOString()};
        if(state==='unavailable')item.sourceStates.dso='error';
      }
    }
    item.enrichmentState=failures?'partial':'complete';item.enrichmentFailures=failures;item.enrichmentAt=new Date().toISOString();writeStorage('planview-compare-v2',ui.compare);if(ui.view==='compare')renderWorkbench('compare');
  }
  function addCompare(item){if(!item)return;const exists=ui.compare.some(x=>samePoint(x,item));if(exists){setView('compare');return;}if(ui.compare.length>=3){showToast(t('Choose up to three sites.'));setView('compare');return;}const next=[...ui.compare,item];if(!writeStorage('planview-compare-v2',next)){offerCaseExport(item,'storage');return false;}ui.compare=next;updateNav();window.dispatchEvent(new Event('planview-collection-change'));showToast(`${ui.compare.length}/3 · ${t('Compare sites')}`);if(ui.view==='compare')renderWorkbench('compare');enrichCompare(item);}
  function resultSnapshot(r){const distances=window.PlanViewJourneyCore.snapshotDistances(r);return {lat:r.point.lat,lng:r.point.lng,label:r.name,designation:r.name,...savedPlanningEvidence(r),pointFindings:window.PlanViewJourneyCore?.pointFindings(r,r.searchCriteria,{contains:geometryContains}),letter:window.PlanViewJourneyCore?.letter(window.planviewAdvanced?.results?.indexOf(r)??-1)||'',group:r.group,municipality:r.municipality,plan:planTitle(r.sourceId),sourceId:r.sourceId,sourceUrl:officialPlanLink(r.sourceId,r.point),status:r.envelopeStatus||r.status,date:r.envelopeDate||'',envelope:r.envelope?'mapped':'unknown',parcel:r.parcelEvidence?.parcel?.id||t('Not queried'),parcelEvidence:r.parcelEvidence||null,environmentEvidence:r.environmentEvidence||null,searchCriteria:r.searchCriteria||null,capturedAt:new Date().toISOString(),geometry:geoToLatLng(r.feature)?.geometry,partial:!!r.review,features:{},distances,industry:distances.industry||(r.industry?{km:r.industry.km,name:r.industry.item?.name,source:r.industry.item?.source,accuracy:r.industry.accuracy}:null),query:r.searchCriteria?.queryText||r.searchCriteria?.query||window.planviewAdvanced?.lastQuery||$('advanced-query').value};}
  function openSnapshot(item,review=false){setView('inspect');navigateToPoint(item,17);selectPoint({lat:item.lat,lng:item.lng,address:item.label,searchEvidence:{...savedPlanningEvidence(item),pointFindings:item.pointFindings,query:item.query,letter:item.letter,group:item.group,status:item.status,parcelEvidence:item.parcelEvidence,environmentEvidence:item.environmentEvidence,searchCriteria:item.searchCriteria,distances:item.distances,industry:item.industry,checkedAt:item.capturedAt,review:item.partial}});if(review){const wanted=`${item.lat.toFixed(6)},${item.lng.toFixed(6)}`;const timer=setInterval(()=>{const p=state.selected?.point;if(p&&`${p.lat.toFixed(6)},${p.lng.toFixed(6)}`===wanted){clearInterval(timer);window.planviewOfficialServices?.reviewSelectedPoint?.();}},200);setTimeout(()=>clearInterval(timer),12000);}}
  function planningBrief(item){
    const intent=item.searchCriteria?.planningIntent,height=item.heightEvidence,rules=item.planningRuleEvidence;
    const construction=item.newBuildAssessment,check=item.heightAssessment||construction?.dimensions?.assessment;
    const lines=[];
    if(!item.brief&&Number.isFinite(item.lat)&&Number.isFinite(item.lng))lines.push('Coordinates: '+item.lat.toFixed(6)+' N, '+item.lng.toFixed(6)+' E');
    if(!item.brief||item.parcelEvidence?.parcel?.id)lines.push('Cadastral parcel: '+(item.parcelEvidence?.parcel?.id||item.parcel||'Not recorded'));
    if(item.query)lines.push('Search: '+item.query);
    if(intent?.project&&intent.project!=='none')lines.push('Project: '+intent.project);
    if(intent?.targetStoreys!=null)lines.push('Target storeys: '+intent.targetStoreys);
    if(intent?.addedStoreys!=null)lines.push('Additional storeys requested: '+intent.addedStoreys);
    if(item.planningStatus)lines.push('Planning screen: '+item.planningStatus);
    if(item.planningConflict)lines.push('Conflict: '+item.planningConflict);
    if(height||check||intent?.targetStoreys||intent?.addedStoreys){
      const maximum=check?check.limit:null;
      lines.push('Height check: '+(check?.status||'unknown'),
        'Existing storeys (model estimate): '+(height?.model?.estimatedStoreys??'Unknown'),
        'Required total storeys: '+(check?.requiredStoreys??intent?.targetStoreys??'Unknown'),
        'Maximum storeys: '+(maximum??'Unknown'),
        'Building: '+(height?.bagId||'Not recorded')+' · checked '+(height?.checkedAt||item.capturedAt||'date unknown'));
      if(Number.isFinite(height?.plans?.maxStoreys))lines.push('Mapped storey limit: '+height.plans.maxStoreys+' · '+(height.planId||item.sourceId||'Plan not recorded'));
      if(Number.isFinite(height?.rules?.maxStoreys))lines.push('Written storey limit: '+height.rules.maxStoreys);
      if(check?.status==='blocked'&&check.requiredStoreys>maximum&&maximum!=null)lines.push('The requested total exceeds the recorded storey limit.');
    }
    if(construction)lines.push('New construction check: '+construction.status);
    for(const permit of item.permitEvidence?.sameParcel||[]){
      const notice=permit.statusEvent||permit.events?.[0];
      lines.push('Permit history: '+[permit.status,permit.statusDate,permit.title,notice?.url].filter(Boolean).join(' · '));
    }
    const open=new Set();
    for(const result of [check,construction,item.permitAssessment]){
      if(result?.reasons?.length)lines.push('Reasons: '+result.reasons.join(', '));
      for(const reason of result?.uncertainties||[])open.add(reason);
    }
    const references=new Set();
    for(const source of [...(height?.rules?.rows||[]),...(construction?.findings||[]),...(construction?.dimensions?.rows||[]),...(rules?.sources||[])]){
      const citation=[source.documentTitle||source.documentId,source.article||source.title||source.id,source.url||source.sourceUrl,
        source.checkedAt||rules?.checkedAt||height?.rules?.checkedAt,source.quote||source.text].filter(Boolean).join(' · ');
      if(citation)references.add(citation);
      if(source.excerpt||source.truncated||source.conditional)open.add('Review full rule text and applicable conditions.');
    }
    if(references.size)lines.push('Rule sources and passages:',...references);
    if(rules?.truncated||rules&&rules.coverage?.complete!==true||height&&height.rules?.complete!==true)open.add('Rule coverage incomplete. Verify current local rules.');
    if(intent?.project&&intent.project!=='none')open.add('Confirm the proposal and any required permits with the municipality.');
    if(open.size)lines.push('Checks still open:',...open);
    return lines.length?'\n\n'+lines.join('\n'):'';
  }
  function siteBriefText(item){const lines=item.brief||['PLANVIEW · SITE RESEARCH',item.label,`Designation: ${item.designation}`,`Municipality: ${item.municipality}`,`Plan: ${item.plan}`,`IMRO: ${item.sourceId}`,`Status: ${item.status}`,`Source: ${item.sourceUrl}`].join('\n');const models=window.PlanViewEnvironmentScreen?.rows(item.environmentEvidence||{},document.documentElement.lang)||[];const environmentalText=models.length?'\n\n'+t('Environmental models')+'\n'+models.map(row=>{const source=row.source;return `${row.label}: ${row.value} · ${row.scope} · ${row.complete?t('Model data returned'):t('Needs review')}\n${source.title||source.label||''} ${source.url||''}\nSource period: ${source.dataPeriod||source.dataDate||'Not recorded'}; retrieved: ${source.retrievedAt||'Not recorded'}`;}).join('\n')+'\n'+t('Models, not on-site measurements.') : '';const distances=Object.entries({...item.distances,...(item.industry?{industry:item.industry}:{})}).filter(([,value])=>Number.isFinite(value?.km)).map(([kind,value])=>`${kind}: ${value.accuracy==='upper-bound'?'≤ ':''}${value.km.toFixed(3)} km · ${value.item?.name||value.name||''} · ${value.item?.source||value.source||''} ${value.item?.url||value.sourceUrl||''} · ${value.accuracy||'approximation'} · source date ${value.item?.date||value.sourceDate||'unknown'} · retrieved ${value.checkedAt||value.importedAt||'date unknown'}`).join('\n');const searchText=item.searchCriteria?'\n\nSearch criteria snapshot:\n'+JSON.stringify({planningIntent:item.searchCriteria.planningIntent,siteCriteria:item.searchCriteria.siteCriteria,environmentCriteria:item.searchCriteria.environmentCriteria,distanceRules:item.searchCriteria.distanceRules,groups:item.searchCriteria.groups,excludeGroups:item.searchCriteria.excludeGroups,unsupported:item.searchCriteria.unsupported},null,2):'';return `${lines}${planningBrief(item)}${environmentalText}${distances?'\n\nMapped distances (straight line):\n'+distances:''}${searchText}\n\nEvidence captured: ${item.capturedAt||'Not recorded'}\n${item.partial?'Partial evidence. Reopen this site to refresh.\n':''}Notes / open questions:\n${item.notes||'None recorded'}${item.notesHistory?.length?'\n\nPrevious notes retained:\n'+item.notesHistory.map(entry=>entry.text).join('\n\n'):''}\n\nResearch support, not a legal buildability decision.\n`;}
  function offerCaseExport(item,reason){
    const dialog=document.createElement('dialog');
    dialog.className='pv-confirm-dialog';dialog.dataset.pvManaged='';
    dialog.setAttribute('aria-labelledby','pv-save-failure');
    const explanation=reason==='limit'?'All 30 places are in use. Export this brief or open your saved cases to choose one to remove.':'Browser storage failed. Export this brief to keep your work.';
    dialog.innerHTML=`<form method="dialog"><h2 id="pv-save-failure">${esc(t('Case not saved'))}</h2><strong>${esc(item.label)}</strong><p>${esc(t(explanation))}</p><div class="pv-inline-actions">
      <button value="cancel" class="pv-button" autofocus>${esc(t('Cancel'))}</button>
      <button value="cases" class="pv-button">${esc(t('Saved locations'))}</button>
      <button value="export" class="pv-button primary">${esc(t('Export brief'))}</button></div></form>`;
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if(dialog.returnValue==='export')downloadBrief(item);
      if(dialog.returnValue==='cases')setView('cases');
    });
    document.body.append(dialog);dialog.showModal();
  }
  function downloadBrief(item){if(item)download('PlanView-site-brief.txt',siteBriefText(item),'text/plain');}
  function download(name,body,type){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  // Keep the original point measurements separate from the parcel-wide checks.
  function comparisonSnapshotRows(){
    const val=v=>esc(v==null||v===''?t('Unknown'):String(v));
    const date=v=>val(v?new Date(v).toLocaleString(document.documentElement.lang):null);
    const link=(url,caption)=>/^https?:\/\//i.test(url||'')
      ?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${caption} ↗</a>`:caption;
    const distance=(x,k)=>{
      const record=x.distances?.[k]||(k==='industry'?x.industry:null);
      if(!record)return ['complete','partial'].includes(x.enrichmentState)
        ?x.sourceStates?.context==='error'?t('Unavailable'):t('Not returned'):compareStatus(x,'context');
      if(!Number.isFinite(record.km))return t('Unknown');
      // Rounding an upper bound down would make a promise the source does not support.
      const display=record.accuracy==='upper-bound'?`≤ ${Math.ceil(record.km*1000)} m`:
        record.accuracy==='parcel-edge'?`${Math.round(record.km*1000)} m`:
        `${record.km.toLocaleString(document.documentElement.lang,{maximumFractionDigits:3})} km`;
      return `${display}<small>${val(record.name||record.item?.name)} · ${val(record.source||record.item?.source)}</small>`;
    };
    const feature=(x,k)=>Array.isArray(x.features?.[k])?val(x.features[k].join('; ')||t('Not returned')):compareStatus(x,k);
    const dso=x=>{
      if(x.dso?.state==='unconfigured')return dsoConnectionMissing();
      if(!['checked','partial'].includes(x.dso?.state))return compareStatus(x,'dso');
      const [rdx,rdy]=wgs84ToRd(x),url=`${OFFICIAL}zoeken?locatie-stelsel=RD&locatie-x=${rdx.toFixed(1)}&locatie-y=${rdy.toFixed(1)}`;
      return `${x.dso.state==='partial'?`${t('Partial evidence')} · `:''}${x.dso.areas?.length?val(x.dso.areas.join(' · ')):t('No named area returned')}<small>${val(x.dso.specificRuleCount)} ${t('area-linked refs')} · ${val(x.dso.authorityWideRuleCount)} ${t('broad refs')} · ${link(url,'DSO')}</small>`;
    };
    const environmental=(item,kind)=>{
      const row=window.PlanViewEnvironmentScreen?.rows(item.environmentEvidence||{},document.documentElement.lang).find(row=>row.kind===kind);
      return row?`${esc(row.value)}<small>${esc(row.scope)} · ${esc(row.complete?t('Model data returned'):t('Needs review'))}</small>`:t('Not queried');
    };
    return [
      ['Designation',x=>val(x.designation)],['Municipality',x=>val(x.municipality)],['Cadastral parcel',x=>val(x.parcel)],
      ['Building envelope',x=>x.envelope==='mapped'?link(x.sourceUrl,t('Mapped')+' · PDOK'):x.envelope==='not-returned'?t('Not returned'):compareStatus(x,'building')],
      ['BAG building',x=>x.bag?.state==='building'?`${val(x.bag.year)} · ${val(x.bag.status)}<small>${val(x.bag.use)} · ${link(x.bag.source,'BAG '+val(x.bag.id))}</small>`:x.bag?.state==='none'?t('No building at point'):compareStatus(x,'bag')],
      ['Plan status',x=>val(x.status)],['Plan date',x=>val(x.date)],
      ['Heritage / dual',x=>feature(x,'double')],['Dimensions',x=>feature(x,'dimensions')],
      ['Station · approx.',x=>distance(x,'station')],['Park · approx.',x=>distance(x,'park')],['Industry · approx.',x=>distance(x,'industry')],
      ['Current rules · DSO',dso],
      ['Source',x=>`${link(x.sourceUrl,val(x.plan))}<small>${val(x.sourceId)}</small>`],
      ['Evidence captured',x=>`${date(x.capturedAt)}${x.enrichmentAt?`<small>${t('Sources refreshed')}: ${date(x.enrichmentAt)}</small>`:''}`],
      ['Review',(x,i)=>`${x.partial?t('Partial evidence')+' · ':''}${t('Current legal position must be checked.')}<div><button type="button" class="pv-button" data-review-compare="${i}">${t('Check rules here')} ↗</button></div>`],
      ['Modeled noise Lden',x=>environmental(x,'noise')],['Maximum terrain slope',x=>environmental(x,'slope')],
      ['BRO soil class',x=>environmental(x,'soil')],['Groundwater depth GHG',x=>environmental(x,'groundwater')]
    ];
  }
  function comparisonPointFacts(item,index){
    const rows=comparisonSnapshotRows();
    return rows.map(([label,render])=>`<div><dt>${esc(t(label))}</dt><dd>${render(item,index)}</dd></div>`).join('');
  }
  function renderWorkbench(view){const wb=$('pv-workbench');if(view==='compare'&&window.PlanViewComparison?.enabled){window.PlanViewComparison.render(wb,ui.compare,comparisonPointFacts);return;}window.PlanViewComparison?.deactivate();wb.classList.remove('modern-comparison');wb.hidden=false;wb.classList.toggle('compare',view==='compare');wb.classList.toggle('cases',view==='cases');wb.dataset.view=view;wb.innerHTML=`<div class="pv-workbench-head"><div><span class="eyebrow">PLANVIEW / ${view==='compare'?'SHORTLIST':'RESEARCH'}</span><h2>${t(view==='compare'?'Compare sites':'Saved cases')}</h2><p>${t(view==='compare'?'Compare real plan evidence side by side.':'Stored on this device. Sources are snapshots; reopen a site to refresh.')}</p></div><div class="pv-inline-actions">${view==='compare'&&ui.compare.length?button('Export comparison (JSON)','pv-export-comparison'):''}${button('Back to map','pv-workbench-close')}</div></div><div id="pv-workbench-body"></div>`;$('pv-workbench-close').onclick=()=>setView('explore');const box=$('pv-workbench-body');
    if(view==='compare'){
      if(!ui.compare.length){box.innerHTML=`<div class="pv-empty">${icon('layers2')}<h3>${t('No sites compared yet')}</h3><p>${t('Select an area, then add it to your comparison.')}</p></div>`;return;}
      const val=v=>esc(v||t('Unknown')),rows=comparisonSnapshotRows();
      box.innerHTML=`<div class="pv-table-wrap"><table class="pv-table"><caption class="sr-only">${t('Compare sites')} · ${ui.compare.length}/3 · ${t('Snapshot')}</caption><thead><tr><th scope="col">${t('Criterion')}</th>${ui.compare.map((x,i)=>`<th scope="col"><span class="pv-compare-letter">${String.fromCharCode(65+i)}</span> ${val(x.label)}<small>${t('Snapshot')} · ${x.capturedAt?val(new Date(x.capturedAt).toLocaleString()):t('No evidence snapshot yet')}</small><div class="pv-inline-actions"><button class="pv-button" data-open-compare="${i}">${t('Open on map')}</button><button class="pv-button" data-remove-compare="${i}">${t('Remove from comparison')}</button></div></th>`).join('')}</tr></thead><tbody>${[['Site',[0,1,2]],['Planning',[3,5,6,7,8]],['Building',[4]],['Context',[9,10,11]],['Environmental models',[16,17,18,19]],['Sources and review',[12,13,14,15]]].map(([group,indexes])=>`<tr class="pv-table-group"><th colspan="${ui.compare.length+1}" scope="colgroup">${esc(t(group))}</th></tr>${indexes.map(index=>{const [label,fn]=rows[index];return `<tr><th scope="row">${esc(t(label))}</th>${ui.compare.map((x,i)=>`<td>${fn(x,i)}</td>`).join('')}</tr>`;}).join('')}`).join('')}</tbody></table></div>`;
      box.querySelectorAll('[data-open-compare]').forEach(b=>b.onclick=()=>openSnapshot(ui.compare[Number(b.dataset.openCompare)]));box.querySelectorAll('[data-review-compare]').forEach(b=>b.onclick=()=>openSnapshot(ui.compare[Number(b.dataset.reviewCompare)],true));box.querySelectorAll('[data-remove-compare]').forEach(b=>b.onclick=()=>window.planviewUI.removeCompare(Number(b.dataset.removeCompare)));$('pv-export-comparison').onclick=()=>download('PlanView-comparison.json',JSON.stringify({version:2,exportedAt:new Date().toISOString(),disclaimer:'Research snapshots. Verify current legal rules.',sites:ui.compare},null,2),'application/json');
    }else{
      wb.scrollTop=0;
      if(!state.saved.length){box.innerHTML=`<div class="pv-empty">${icon('file')}<h3>${t('No saved cases yet')}</h3><p>${t('Save a selected location to keep its evidence and your notes on this device.')}</p><div class="pv-inline-actions pv-empty-actions">${button('Find sites','pv-empty-search','pv-button primary')}${button('Check an address','pv-empty-address')}</div></div>`;$('pv-empty-search').onclick=()=>setView('search');$('pv-empty-address').onclick=()=>{setView('explore');$('search').focus();};return;}
      renderCases(box);

    }
  }
  const caseKey=item=>String(item.id||`${item.lat},${item.lng}`);
  const noteDrafts=new WeakMap();
  function noteStatus(item){
    return noteDrafts.has(item)?t('Note not fully saved. Export a copy before leaving.'):t('Locally saved notes')+' · '+t('Shared with comparison');
  }
  function noteCopy(item){return noteDrafts.get(item)||item;}
  function getSharedNote(item){return state.saved.find(record=>samePoint(record,item))?.notes??ui.compare.find(record=>samePoint(record,item))?.notes??'';}
  function setSharedNote(item,value,{source='saved'}={}){
    const note=String(value??'').slice(0,4000),saved=state.saved.find(record=>samePoint(record,item)),compared=ui.compare.find(record=>samePoint(record,item));
    if(saved){
      const next={...saved,notes:note,notesSource:source};
      if((saved.notesSource||'saved')!==source&&saved.notes&&saved.notes!==note){
        const history=Array.isArray(saved.notesHistory)?saved.notesHistory:[];
        if(!history.some(entry=>entry.text===saved.notes))next.notesHistory=[...history,{text:saved.notes,at:new Date().toISOString(),source:saved.notesSource||'saved'}];
      }
      if(persistSaved(state.saved.map(item=>item===saved?next:item))===false){noteDrafts.set(saved,next);return false;}
      Object.assign(saved,next);noteDrafts.delete(saved);
    }
    if(compared){
      const next=ui.compare.map(item=>item===compared?{...item,notes:note}:item);
      if(!writeStorage('planview-compare-v2',next)){if(saved)noteDrafts.set(saved,saved);return false;}
      compared.notes=note;
    }
    window.dispatchEvent(new CustomEvent('planview-site-note-change',{detail:{item:{lat:Number(item.lat),lng:Number(item.lng)},value:note,source}}));
    return note;
  }
  function noteArchive(item){return Array.isArray(item.notesHistory)&&item.notesHistory.length?`<details class="pv-note-history"><summary>${esc(t('Previous notes retained'))} (${item.notesHistory.length})</summary>${item.notesHistory.map(entry=>`<blockquote>${esc(entry.text||'')}</blockquote>`).join('')}</details>`:'';}
  function renderCases(box,showDetail=false){
    let selected=state.saved.find(item=>caseKey(item)===ui.caseId)||state.saved[0];if(!selected)return;ui.caseId=caseKey(selected);
    const value=v=>esc(v||t('Unknown'));
    box.innerHTML=`<div class="pv-cases-layout" data-case-pane="${showDetail?'detail':'list'}"><nav class="pv-case-list" aria-label="${esc(t('Saved locations'))}"><div class="pv-case-list-heading">${state.saved.length} ${esc(t('of 30 saved locations'))}</div>${state.saved.map((item,i)=>`<button type="button" id="pv-case-row-${i}" data-case-select="${esc(caseKey(item))}" aria-current="${item===selected?'true':'false'}"><strong>${esc(item.label)}</strong><span>${esc(item.municipality||'Nederland')} · ${esc(item.designation||'')}</span><small>${item.capturedAt?esc(new Date(item.capturedAt).toLocaleDateString(document.documentElement.lang)):esc(t('No evidence snapshot yet'))}</small></button>`).join('')}</nav><article class="pv-case-detail" aria-label="${esc(selected.label)}"><button id="pv-case-back" type="button" class="pv-button"><span aria-hidden="true">←</span> ${esc(t('Saved cases'))}</button><div class="pv-case-title"><div><span class="eyebrow">${esc(selected.municipality||'NEDERLAND')}</span><h3>${esc(selected.label)}</h3><p>${esc(selected.designation||'')} · ${esc(selected.plan||'')}</p></div><details class="pv-action-menu"><summary aria-label="${esc(t('More actions'))}" title="${esc(t('More actions'))}">···</summary><div class="pv-action-menu-items"><button class="pv-menu-button danger" type="button" id="pv-case-delete">${esc(t('Delete locally'))}</button></div></details></div><p class="pv-small-note">${esc(t('Snapshot'))} · ${selected.capturedAt?esc(new Date(selected.capturedAt).toLocaleString(document.documentElement.lang)):esc(t('No evidence snapshot yet'))}${selected.partial?` · ${esc(t('Partial evidence'))}`:''}</p><div class="pv-inline-actions pv-case-actions">${button('Open on map','pv-case-open','pv-button primary')}${button('Add to comparison','pv-case-compare')}${button('Export site brief (TXT)','pv-case-export')}${button('Copy brief','pv-case-copy')}</div>${selected.capturedAt?`<dl class="pv-case-facts"><div><dt>${esc(t('Cadastral parcel'))}</dt><dd>${value(selected.parcel)}</dd></div><div><dt>${esc(t('Plan status'))}</dt><dd>${value(selected.status)}</dd></div><div><dt>${esc(t('Plan date'))}</dt><dd>${value(selected.date)}</dd></div><div><dt>${esc(t('Source'))}</dt><dd>${selected.sourceUrl?`<a href="${esc(selected.sourceUrl)}" target="_blank" rel="noopener noreferrer">${value(selected.plan)} ↗</a>`:value(selected.plan)}<small>${value(selected.sourceId)}</small></dd></div></dl>`:''}${window.PlanViewEnvironmentScreen?.render(selected.environmentEvidence||{},document.documentElement.lang)||''}<div class="pv-case-notes"><label for="pv-case-note">${esc(t('Notes and open questions'))}</label><textarea id="pv-case-note" maxlength="4000" rows="8" aria-describedby="pv-case-note-count pv-case-note-storage">${esc(noteCopy(selected).notes||'')}</textarea>${noteArchive(selected)}<div class="pv-note-footer"><span id="pv-case-note-storage" role="status">${esc(noteStatus(selected))}</span><span id="pv-case-note-count">${(noteCopy(selected).notes||'').length} / 4000</span></div></div></article></div>`;
    const wb=$('pv-workbench'),phone=()=>matchMedia('(max-width:900px)').matches;
    const focusSelected=()=>box.querySelector('[aria-current="true"]')?.focus({preventScroll:true});
    box.querySelectorAll('[data-case-select]').forEach(row=>row.onclick=()=>{
      ui.caseId=row.dataset.caseSelect;
      if(phone())ui.caseListScroll=wb.scrollTop;
      renderCases(box,true);
      if(phone()){
        wb.scrollTop=0;
        $('pv-case-back').focus({preventScroll:true});
      }else focusSelected();
    });
    $('pv-case-back').onclick=()=>{
      box.querySelector('.pv-cases-layout').dataset.casePane='list';
      wb.scrollTop=ui.caseListScroll||0;
      focusSelected();
    };
    $('pv-case-open').onclick=()=>openSnapshot(selected);
    $('pv-case-compare').onclick=()=>{
      if(addCompare(selected)===false)return;
      if(phone()&&ui.view==='cases')setView('compare');
    };
    $('pv-case-export').onclick=()=>downloadBrief(noteCopy(selected));
    $('pv-case-copy').onclick=async()=>{try{await navigator.clipboard.writeText(siteBriefText(noteCopy(selected)));showToast(t('Brief copied.'));}catch{showToast(t('Copy unavailable. Export the text brief instead.'));}};
    $('pv-case-note').oninput=event=>{setSharedNote(selected,event.target.value);$('pv-case-note-storage').textContent=noteStatus(selected);$('pv-case-note-count').textContent=`${event.target.value.length} / 4000`;};
    $('pv-case-delete').onclick=event=>confirmRemoveCase(selected,event.currentTarget);
  }
  function deleteLocalCase(item){
    const saved=state.saved.filter(record=>caseKey(record)!==caseKey(item)),compare=ui.compare.filter(site=>!samePoint(item,site));
    if(saved.length===state.saved.length)return false;
    const updated=[];
    try{
      const store=window.PlanViewAccountStorage||localStorage;
      const workspace=window.PlanViewComparison?.workspaceAfterDelete?.(item);
      const writes=[{key:'planview-saved-v1',value:saved}];
      if(compare.length!==ui.compare.length)writes.push({key:'planview-compare-v2',value:compare});
      if(workspace&&store.getItem(workspace.key)!=null)writes.push(workspace);
      if(!workspace&&store.getItem('planview-comparison-workspace-v1')!=null)throw Error('Comparison unavailable');
      for(const {key,value} of writes){
        const previous=store.getItem(key);
        store.setItem(key,JSON.stringify(value));updated.push({key,previous});
      }
      state.saved=saved;ui.compare=compare;workspace?.apply();
    }catch{
      for(const {key,previous} of updated.reverse()){
        try{const store=window.PlanViewAccountStorage||localStorage;if(previous==null)store.removeItem(key);else store.setItem(key,previous);}catch{}
      }
      showToast(t('Deletion failed. Please try again.'));return false;
    }
    renderSaved();updateNav();window.dispatchEvent(new Event('planview-collection-change'));
    if(state.selected)renderDetails();
    if(ui.view==='cases'||ui.view==='compare')renderWorkbench(ui.view);
    showToast(t('Case deleted locally.'));return true;
  }
  function confirmRemoveCase(item,trigger=document.activeElement){
    let dialog=$('pv-case-delete-dialog');if(dialog)dialog.remove();
    dialog=document.createElement('dialog');dialog.id='pv-case-delete-dialog';dialog.className='pv-confirm-dialog';dialog.setAttribute('aria-labelledby','pv-case-delete-title');dialog.setAttribute('aria-describedby','pv-case-delete-description');dialog.dataset.pvManaged='';dialog.innerHTML=`<form method="dialog"><h2 id="pv-case-delete-title">${esc(t('Delete this local case?'))}</h2><strong>${esc(item.label)}</strong><p id="pv-case-delete-description">${esc(t('Delete this case, its comparison entry, and all their notes and history on this device? This cannot be undone.'))}</p><div class="pv-inline-actions"><button type="submit" value="cancel" class="pv-button" autofocus>${esc(t('Cancel'))}</button><button type="submit" value="delete" class="pv-button danger">${esc(t('Permanently delete'))}</button></div></form>`;
    document.body.append(dialog);
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
    dialog.addEventListener('close',()=>{
      if(dialog.returnValue==='delete'&&deleteLocalCase(item)){
        ($('pv-workbench')?.querySelector('[aria-current="true"]')||$('pv-workbench-close'))?.focus({preventScroll:true});
      }else if(trigger?.isConnected)trigger.focus({preventScroll:true});
      dialog.remove();
    });
    dialog.showModal();
  }
  function signalMeasure(){
    const points=ui.measurePoints;
    const distance=points.length===2?state.map.distance(...points):null;
    window.dispatchEvent(new CustomEvent('planview-measure-change',{detail:{active:ui.measuring,points:points.length,distance}}));
  }
  function startMeasure(){$('pv-welcome').hidden=true;setView('explore');ui.measuring=true;ui.measurePoints=[];window.planviewAdvanced?.cancelDrawing?.();ui.measureLayer?.clearLayers();document.body.classList.add('pv-measuring');$('pv-measure').classList.add('active');$('pv-measure').querySelector('span').textContent=t('Stop measuring');signalMeasure();if(innerWidth>900)showToast(t('Click two points on the 2D map to measure distance.'));if(state.perspective){togglePerspective();}}
  function stopMeasure(){if(!ui.measuring)return;ui.measuring=false;ui.measurePoints=[];signalMeasure();document.body.classList.remove('pv-measuring');ui.measureLayer?.clearLayers();$('pv-measure')?.classList.remove('active');if($('pv-measure'))$('pv-measure').querySelector('span').textContent=t('Measure');}
  function searchExtras(){
    const actions=document.createElement('div');actions.className='pv-search-actions';$('advanced-run').before(actions);actions.append($('advanced-run'));const cancel=document.createElement('button');cancel.type='button';cancel.id='pv-cancel-search';cancel.className='pv-button';cancel.dataset.pvManaged='';cancel.textContent=t('Cancel');cancel.hidden=true;actions.append(cancel);cancel.onclick=()=>window.planviewAdvanced?.cancel?.();
    const clear=document.createElement('button');clear.type='button';clear.id='pv-clear-search';clear.className='pv-clear-search';clear.dataset.pvManaged='';clear.textContent=t('Clear previous search');clear.disabled=true;actions.append(clear);clear.onclick=()=>window.planviewAdvanced?.clearSearch?.();$('advanced-query').addEventListener('input',()=>{clear.disabled=!$('advanced-query').value.trim()&&!window.planviewAdvanced?.results?.length&&!window.planviewAdvanced?.bounds;});
    const tabs=document.createElement('div');tabs.className='pv-result-tabs';tabs.id='pv-result-tabs';tabs.dataset.pvManaged='';tabs.hidden=true;$('advanced-results').before(tabs);
    window.PlanViewCriteriaUI.mount($('advanced-parsed'),spec=>window.planviewAdvanced?.runManual?.(spec));
  }
  function decorateResults(){const advanced=window.planviewAdvanced;if(!advanced)return;const results=advanced.results,matches=results.filter(r=>advanced.mapCriteriaMet(r)).length;const tabs=$('pv-result-tabs');tabs.hidden=!results.length;tabs.innerHTML=[['all','All',results.length],['matches','Map criteria met',matches],['review','Needs review',results.length-matches]].map(([v,l,n])=>`<button type="button" data-filter="${v}" class="${(advanced.filter||'all')===v?'active':''}">${t(l)} ${n}</button>`).join('');tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>advanced.filterResults?.(b.dataset.filter));
    if(window.PlanViewDesktop?.enabled){window.PlanViewDesktop.bindResultActions();return;}
    $('advanced-results').querySelectorAll('[data-smart-result]').forEach(b=>{const index=Number(b.dataset.smartResult),r=results[index];if(!r)return;const add=document.createElement('button');add.className='pv-result-add';add.type='button';add.dataset.pvManaged='';add.textContent=t('Add to comparison');add.onclick=()=>addCompare(resultSnapshot(r));b.after(add);b.onmouseenter=b.onfocus=()=>{ui.hoverLayer?.clearLayers();if(r.feature?.geometry)L.geoJSON(geoToLatLng(r.feature),{interactive:false,style:{color:'#087f70',weight:5,fillOpacity:0}}).addTo(ui.hoverLayer);};b.onmouseleave=b.onblur=()=>ui.hoverLayer?.clearLayers();});
  }
  function translateShell(){
    window.PlanViewCriteriaUI?.translate();
    for(const id of ['pv-presets','pv-toolbar','pv-welcome','pv-manual','pv-street','pv-cancel-search','pv-clear-search','pv-zoom-detail']){
      const root=$(id);if(!root)continue;const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
      while(node=walker.nextNode()){const text=node.textContent.trim(),key=Object.keys(messages).find(k=>k===text||messages[k].includes(text));if(key)node.textContent=node.textContent.replace(text,t(key));}
    }
  }
  // Hooks keep data ownership in app.js. They are installed before its load handler runs.
  const originalRender=renderDetails;renderDetails=function(){const whyOpen=$('why-button')?.getAttribute('aria-expanded')==='true';if(ui.street?.isConnected)ui.street.remove();originalRender();decorateDetails();if(whyOpen&&$('why-content')){$('why-content').hidden=false;$('why-button').setAttribute('aria-expanded','true');}};
  const originalLayers=updateLayers;updateLayers=function(){originalLayers();layerStates();};
  const originalSelect=selectPoint;selectPoint=async function(p){
    window.planviewRulesSearch?.selectionChanged(p);if(ui.measuring)return;
    window.planviewPermits?.selectionChanged(p);
    if(ui.street){ui.street.hidden=true;ui.street.remove();}
    if(ui.ready){
      // A search result or plain map tap must not inherit the previous PDOK address.
      if(innerWidth<=900 && $('search'))$('search').value=p.address||'';
      ui.tab='summary';ui.inspectorOffsets={};ui.mobilePoint=null;
      $('detail-content').dataset.inspectorTab='summary';
      $('detail-panel').classList.remove('pv-expanded');
      setView('inspect');$('pv-welcome').hidden=true;
    }
    const pending=originalSelect(p);
    window.planviewAdvanced?.syncMarkerSelection?.();
    // Both loading and out-of-bounds states precede the regular close control.
    const empty=ui.ready&&$('detail-content').querySelector(':scope > .empty-detail');
    if(empty){
      const dismiss=document.createElement('button');dismiss.type='button';
      dismiss.className='pv-sheet-dismiss';dismiss.setAttribute('aria-label',t('Close'));
      dismiss.innerHTML=icon('x');dismiss.onclick=closeInspector;empty.append(dismiss);
    }
    return pending;
  };
  const originalRenderSaved=renderSaved;renderSaved=function(){originalRenderSaved();$('saved-areas')?.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{const item=state.saved.find(record=>record.id===button.dataset.remove);if(item)confirmRemoveCase(item,button);});};
  const originalRegion=loadRegion;loadRegion=async function(){await originalRegion();layerStates();};
  window.planviewUI={stopMeasure,snapshot,resultSnapshot,offerCaseExport,selectedBrief(){const item=snapshot();if(!item)return '';const saved=state.saved.find(site=>samePoint(item,site));return siteBriefText({...item,notes:saved?noteCopy(saved).notes:getSharedNote(item),notesHistory:saved?.notesHistory});},getSharedNote,setSharedNote,openSnapshot,addCompare,removeCompare(index){if(!Number.isInteger(index)||index<0||index>=ui.compare.length)return;const next=ui.compare.filter((_,i)=>i!==index);if(!writeStorage('planview-compare-v2',next))return false;ui.compare=next;updateNav();window.dispatchEvent(new Event('planview-collection-change'));if(ui.view==='compare')renderWorkbench('compare');},saveResult(r){return saveCaseRecord(resultSnapshot(r));},get comparison(){return ui.compare.slice();},get saved(){return state.saved.slice();},setView,applyAppearance,closeInspector,get view(){return ui.view;},get appearance(){return ui.appearance;},get inspectorTab(){return ui.tab;},get compareCount(){return ui.compare.length;},get savedCount(){return state.saved.length;},setInspectorTab(tab){if(['summary','rules','permits','sources'].includes(tab)){ui.tab=tab;applyTab();}},confirmRemoveCase};
  function loadComparison(){
    const items=readStorage('planview-compare-v2',[]);
    ui.compare=Array.isArray(items)?items.filter(x=>Number.isFinite(x?.lat)&&Number.isFinite(x?.lng)).slice(0,3):[];
  }
  window.addEventListener('planview-storage-change',()=>{
    ui.caseId=null;loadComparison();
    if(!ui.ready)return;
    if(ui.view==='cases'||ui.view==='compare')setView('explore');
    $('pv-workbench')?.replaceChildren?.();
    ui.compare.filter(x=>x.enrichmentState!=='complete').forEach(enrichCompare);
    updateNav();window.dispatchEvent(new Event('planview-collection-change'));
  });
  window.addEventListener('load',()=>{
    loadComparison();addShell();ui.compare.filter(x=>x.enrichmentState!=='complete').forEach(enrichCompare);ui.ready=true;
    const completeRender=renderDetails;renderDetails=function(){const content=$('detail-content'),active=content.contains(document.activeElement)?document.activeElement.id:null,scroll=$('detail-panel').scrollTop;const point=state.selected?.point,key=point?`${point.lat},${point.lng}`:'';const opened=[...content.querySelectorAll('details[open]')].map(node=>node.querySelector('summary')?.textContent);completeRender();arrangeServiceContent();window.planviewRulesSearch?.render();window.planviewPermits?.render();const current=state.selected?.point;if(key===(current?`${current.lat},${current.lng}`:'')){content.querySelectorAll('details').forEach(node=>{if(opened.includes(node.querySelector('summary')?.textContent))node.open=true;});$('detail-panel').scrollTop=scroll;if(active)$(active)?.focus({preventScroll:true});}};
    if(state.selected)renderDetails();
    applyAppearance(readStorage('planview-appearance','day'));matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(ui.appearance==='system')applyAppearance('system');});
    ui.measureLayer=L.layerGroup().addTo(state.map);ui.hoverLayer=L.layerGroup().addTo(state.map);updateStreet();
    state.map.on('click',e=>{if(!ui.measuring)return;if(ui.measurePoints.length===2){ui.measureLayer.clearLayers();ui.measurePoints=[];}ui.measurePoints.push(e.latlng);signalMeasure();L.circleMarker(e.latlng,{radius:5,color:'#087f70',fillColor:'#fff',fillOpacity:1}).addTo(ui.measureLayer);if(ui.measurePoints.length===2){const distance=state.map.distance(...ui.measurePoints);L.polyline(ui.measurePoints,{color:'#087f70',weight:3,dashArray:'5 5'}).bindTooltip(distance>=1000?`${(distance/1000).toFixed(2)} km`:`${distance.toFixed(0)} m`,{permanent:true,className:'pv-measure-value'}).addTo(ui.measureLayer);}});
    for(const [id,layer] of Object.entries(state.planLayers)){
      let failed=false,retries=0,retryTimer;
      layer.on('loading',()=>{failed=false;ui.layerStatus[id]='loading';layerStates();});
      layer.on('tileerror',()=>{failed=true;ui.layerStatus[id]='error';layerStates();});
      layer.on('load',()=>{
        if(failed&&retries<1&&state.map.hasLayer(layer)){
          retries++;clearTimeout(retryTimer);
          retryTimer=setTimeout(()=>{if(state.map.hasLayer(layer))layer.redraw();},1400);
        }else if(!failed){retries=0;ui.layerStatus[id]='visible';}
        else ui.layerStatus[id]='error';
        layerStates();
      });
    }state.map.on('zoomend',layerStates);
    window.addEventListener('resize',()=>{keepMobileSelectionVisible(true);dockStreet();});new MutationObserver(dockStreet).observe($('detail-panel'),{attributes:true,attributeFilter:['class']});searchExtras();layerStates();document.querySelector('.map-hint').style.display='none';
    window.addEventListener('planview-search-open',e=>{document.body.classList.toggle('pv-searching',e.detail.open);if(e.detail.open){stopMeasure();ui.view='search';$('pv-workbench').hidden=true;if(innerWidth<1360){$('detail-panel').classList.remove('open');document.body.classList.remove('pv-inspecting');}$('sidebar').classList.remove('open');}else if(ui.view==='search')ui.view=$('detail-panel').classList.contains('open')?'inspect':'explore';updateNav();notifyView();});
    window.addEventListener('planview-search-results',()=>{decorateResults();if($('pv-clear-search'))$('pv-clear-search').disabled=!$('advanced-query').value.trim()&&!window.planviewAdvanced?.results?.length&&!window.planviewAdvanced?.bounds;});
    window.addEventListener('planview-search-busy',e=>{$('pv-cancel-search').hidden=!e.detail.busy;if(e.detail.busy)$('pv-clear-search').disabled=false;$('pv-run-manual').disabled=e.detail.busy;});
    document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented)return;if($('pv-case-delete-dialog')?.open||!$('services-dialog').hidden)return;const menu=document.activeElement?.closest?.('.pv-action-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();return;}stopMeasure();if($('detail-panel').contains(document.activeElement)&&$('detail-panel').classList.contains('open'))closeInspector();else if(window.planviewAdvanced?.open)window.planviewAdvanced.setOpen(false);else setView('explore');});
    window.addEventListener('planview-language-change',()=>{translateShell();updateNav();layerStates();$('pv-theme').innerHTML=['day','night','sand','system'].map(v=>`<option value="${v}">${t(v[0].toUpperCase()+v.slice(1))}</option>`).join('');$('pv-theme').value=ui.appearance;if(state.selected)renderDetails();if(['cases','compare'].includes(ui.view))renderWorkbench(ui.view);});
  });
})();
