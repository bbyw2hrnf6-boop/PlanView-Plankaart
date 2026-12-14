/* Atlas browses places. Focus keeps one task above a continuous map.
   Both are projections of the existing tools, search results and selected site. */
(() => {
  const byId = id => document.getElementById(id);
  const lang = (en, nl, de) => ({nl,de}[document.documentElement.lang] || en);
  const cities = [
    {id:'utrecht', name:'Utrecht', region:'Utrecht', code:'0344', lat:52.0907, lng:5.1214, x:8425, y:5405},
    {id:'maastricht', name:'Maastricht', region:'Limburg', code:'0935', lat:50.85, lng:5.69, x:8450, y:5495},
    {id:'groningen', name:'Groningen', region:'Groningen', code:'0014', lat:53.217, lng:6.566, x:8490, y:5320}
  ];
  const copy = {
    browse:['Discover','Ontdekken','Entdecken'], home:['Explore a place','Verken een plek','Einen Ort entdecken'],
    intro:['Choose a city, then select a plot on the map.','Kies een stad en selecteer een perceel op de kaart.','Wähle eine Stadt und dann ein Grundstück auf der Karte.'],
    area:['Browse by city','Verken een stad','Städte entdecken'], find:['Find sites','Zoek locaties','Flächen finden'],
    query:['Search by criteria','Zoek op criteria','Nach Kriterien suchen'], layers:['Map layers','Kaartlagen','Kartenebenen'],
    photo:['Aerial imagery','Luchtbeelden','Luftbilder'],
    focus:['Explore the map','Verken de kaart','Karte erkunden'], address:['Check an address','Controleer een adres','Adresse prüfen'],
    addressShort:['Address','Adres','Adresse'], focusHint:['Select a plot for its planning record.','Selecteer een perceel voor het plandossier.','Wähle ein Grundstück, um seine Planungsakte zu öffnen.'],
    hide:['Minimize map actions','Kaartacties minimaliseren','Kartenaktionen minimieren'],
    show:['Map actions','Kaartacties','Kartenaktionen'], map:['Full map','Hele kaart','Ganze Karte'],
    tools:['Map tools','Kaartgereedschap','Kartenwerkzeuge'],
    back:['Return to site details','Terug naar de locatie','Zur Grundstücksakte'],
    footprint:['Site geometry','Locatiegeometrie','Standortgeometrie'],
    municipal:['Municipality','Gemeente','Gemeinde']
  };
  function el(tag, cl, text) {
    const element = document.createElement(tag);
    if (cl) element.className = cl;
    if (text) element.textContent = text;
    return element;
  }
  function label(node, key) {
    node.dataset.ghLabel = key;
    node.textContent = lang(...copy[key]);
    return node;
  }
  function button(id, key, glyph, run) {
    const result = el('button','gh-action');
    result.type = 'button';
    if (id) result.id = id;
    if (glyph) result.innerHTML = icon(glyph);
    result.append(label(el('span'), key));
    result.addEventListener('click', run);
    return result;
  }

  function mount() {
    const workspace = document.querySelector('.workspace');
    const body = document.body;
    const names = new Set(['focus','atlas']);
    let layout, previousLeft, previousDetail, priority, browse = false, compact = false;
    const openSearch = () => {
      browse = false;
      priority = 'research';
      window.planviewUI.setView('search');
      window.planviewAdvanced.setOpen(true, {tab:'request'});
      sync();
    };
    const openLayers = () => {
      browse = false;
      priority = 'layers';
      if (body.dataset.left !== 'layers') byId('pv-layers').click();
      sync();
    };
    function mapOnly() {
      window.planviewUI.setView('explore');
      if (body.dataset.left === 'layers') byId('pv-layers').click();
      browse = false;
      priority = null;
      sync();
    }
    function openGuide() {
      mapOnly();
      browse = true;
      sync();
      guide.scrollTop = 0;
      guide.focus({preventScroll:true});
    }
    function openAddress() {
      mapOnly();
      byId('search').focus({preventScroll:true});
    }
    function onPlace(city) {
      mapOnly();
      if (state.region?.municipalities.some(m => m.code === city.code)) selectMunicipality(city.code);
      navigateToPoint(city, 14);
      byId('map').focus({preventScroll:true});
    }
    const browseButton = button('atlas-browse','browse','compass',openGuide);
    document.querySelector('.brand').after(browseButton);
    const toolbar=byId('pv-toolbar');
    const toolsButton=button('atlas-tools','tools','settings',()=>setTools(toolsButton.getAttribute('aria-expanded')!=='true'));
    byId('pv-layers').after(toolsButton);
    toolsButton.setAttribute('aria-controls','pv-toolbar');
    function setTools(open) {
      body.dataset.atlasTools=open?'open':'closed';
      toolsButton.setAttribute('aria-expanded',String(open));
    }
    setTools(false);
    document.addEventListener('pointerdown',event=>{
      if (body.dataset.atlasTools==='open' && !toolbar.contains(event.target)) setTools(false);
    });
    document.addEventListener('keydown',event=>{
      if (event.key==='Escape' && layout==='atlas' && body.dataset.atlasTools==='open') {
        event.preventDefault(); event.stopImmediatePropagation();setTools(false);toolsButton.focus();
      }
    },true);
    const guide = el('section','atlas-guide');
    guide.id = 'atlas-guide';
    guide.tabIndex = -1;
    guide.setAttribute('aria-labelledby','atlas-guide-title');
    const intro = el('header','atlas-intro');
    const full = button('atlas-map','map','map',mapOnly);
    const title = label(el('h1'),'home');
    title.id = 'atlas-guide-title';
    intro.append(full,title,label(el('p'),'intro'),button('atlas-find','query','search',openSearch));
    const citiesSection = el('div','atlas-cities');
    citiesSection.append(label(el('h2'),'area'));
    const gallery = el('div','atlas-gallery');
    for (const city of cities) {
      const card = el('button','atlas-place');
      card.type = 'button';
      card.dataset.place = city.id;
      const picture = el('span','atlas-aerial');
      picture.setAttribute('aria-hidden','true');
      for (const dx of [0,1]) {
        const tile = el('img');
        tile.alt = '';
        // Set sources when the catalogue is first visible, including on a later layout switch.
        tile.dataset.cityTile = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/'+city.y+'/'+(city.x+dx);
        picture.append(tile);
      }
      const description = el('span','atlas-place-label');
      description.append(el('strong','',city.name),el('small','',city.region+' · NL'));
      const arrow = el('span','atlas-place-arrow');
      arrow.innerHTML = icon('arrow-right');
      card.append(picture,description,arrow);
      card.addEventListener('click',()=>onPlace(city));
      gallery.append(card);
    }
    const credit = el('div','atlas-credit');
    const esri = el('a','', 'Esri, Vantor, Earthstar Geographics, GIS User Community ↗');
    esri.href = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
    esri.target = '_blank'; esri.rel = 'noopener noreferrer';
    credit.append(label(el('span'),'photo'),document.createTextNode(' · '),esri);
    citiesSection.append(gallery,credit);
    const guideActions = el('div','atlas-guide-actions');
    guideActions.append(button('atlas-layers','layers','layers2',openLayers),button('atlas-address','address','map-pin',openAddress));
    guide.append(intro,citiesSection,guideActions);
    const lens = el('section','focus-lens');
    lens.id = 'focus-lens';
    lens.setAttribute('aria-labelledby','focus-title');
    const lensText = el('div','focus-lead');
    const focusTitle = label(el('h1'),'focus'); focusTitle.id = 'focus-title';
    lensText.append(focusTitle,label(el('p'),'focusHint'));
    const minimizer = button('focus-minimize','hide','minus',()=>{
      compact = true; sync(); byId('focus-expand').focus();
    });
    const actions = el('div','focus-actions');
    actions.append(button('focus-find','find','search',openSearch),button('focus-address','addressShort','map-pin',openAddress),button('focus-layers','layers','layers2',openLayers));
    lens.append(lensText,minimizer,actions);
    const expand = button('focus-expand','show','compass',()=>{compact=false;sync();byId('focus-find').focus();});
    const resume = button('gh-resume-detail','back','map-pin',()=>{priority='detail';sync();byId('detail-panel').querySelector('[role=tab][aria-selected=true],button')?.focus();});
    workspace.append(guide,lens,expand,resume);
    function nextLayout() {
      const next = body.dataset.mapLayout;
      if (layout === next) return;
      layout = next;
      setTools(false);
      previousLeft = body.dataset.left;
      previousDetail = body.dataset.inspector;
      priority = null;
      browse = false;
      if (names.has(next) && body.dataset.workspace !== 'collection' && !byId('detail-panel').classList.contains('open')) {
        const search = window.planviewAdvanced;
        // Preserve an ongoing search and its query and results when switching views.
        const criterionCount=Number(byId('journey-count')?.textContent)||0;
        if (!byId('advanced-query').value.trim() && !criterionCount && !search.results?.length && !search.busy && !search.pending && !search.drawing) {
          mapOnly();
          browse = next === 'atlas' && innerWidth>900;
        }
      }
    }
    function sync() {
      if (!names.has(layout)) {
        delete body.dataset.ghTask;
        guide.hidden = lens.hidden = expand.hidden = resume.hidden = browseButton.hidden = toolsButton.hidden = true;
        return;
      }
      const left = body.dataset.left;
      const detail = body.dataset.inspector === 'open' && byId('detail-panel').classList.contains('open');
      if (detail && previousDetail !== 'open') priority = 'detail';
      else if (left !== previousLeft && left !== 'none') priority = left;
      previousLeft = left; previousDetail = detail ? 'open':'closed';
      const leftActive = left === 'layers' || left === 'research';
      const task = body.dataset.workspace === 'collection' ? 'collection'
        : detail && (priority === 'detail' || !leftActive) ? 'detail'
        : leftActive ? left : layout === 'atlas' && browse ? 'home':'map';
      body.dataset.ghTask = task;
      browseButton.hidden = layout !== 'atlas';
      toolsButton.hidden = layout !== 'atlas';
      browseButton.setAttribute('aria-pressed',String(task === 'home'));
      guide.hidden = task !== 'home';
      if (!guide.hidden) guide.querySelectorAll('[data-city-tile]:not([src])').forEach(tile=>{tile.src=tile.dataset.cityTile;});
      lens.hidden = layout !== 'focus' || task !== 'map' || compact;
      expand.hidden = layout !== 'focus' || task !== 'map' || !compact;
      resume.hidden = !detail || !leftActive || task === 'detail' || task === 'collection';
      if (layout === 'atlas') decorateSites();
    }
    // Decorate real search geometries locally. No private saved coordinates are sent to an image provider.
    function decorateSites() {
      const cards = byId('advanced-results').querySelectorAll('[data-journey-card]:not([data-atlas-drawn])');
      for (const card of cards) {
        const result = window.planviewAdvanced.results?.[Number(card.dataset.journeyCard)];
        if (!result) continue;
        const shape = result.parcelEvidence?.parcel?.geometry || (result.feature && geoToLatLng(result.feature)?.geometry);
        drawMap(card,shape,'footprint');
      }
      const rows = byId('pv-workbench').querySelectorAll('[data-case-select]:not([data-atlas-drawn])');
      for (const [i,row] of Array.from(rows).entries()) {
        const index = Number(row.id.replace('pv-case-row-',''));
        const item = window.planviewUI.saved[Number.isInteger(index)?index:i];
        const boundary = state.region?.municipalities.find(m=>m.name===item?.municipality);
        if (boundary) drawMap(row,boundary.geometry,'municipal',item);
      }
    }
    function drawMap(node,shape,caption,point) {
      if (!['Polygon','MultiPolygon'].includes(shape?.type)) return;
      const polygons = shape.type === 'Polygon' ? [shape.coordinates]:shape.coordinates;
      const rings = polygons.flat();
      if (!rings.length) return;
      let west=Infinity, east=-Infinity, north=-Infinity, south=Infinity;
      for (const ring of rings) for (const [lng,lat] of ring) {
        west=Math.min(west,lng);east=Math.max(east,lng);south=Math.min(south,lat);north=Math.max(north,lat);
      }
      if (!(north>south && east>west)) return;
      const c=el('canvas','atlas-footprint');
      c.width=192; c.height=112; c.setAttribute('role','img');
      c.dataset.ghImage=caption;
      c.setAttribute('aria-label',lang(...copy[caption]));
      const ctx=c.getContext('2d');
      if (!ctx) return;
      const factor=Math.cos((north+south)*Math.PI/360);
      const scale=Math.min(166/((east-west)*factor),88/(north-south));
      const x=v=>96+(v-(east+west)/2)*scale*factor, y=v=>56-(v-(north+south)/2)*scale;
      ctx.fillStyle='#ede9db';ctx.fillRect(0,0,192,112);
      ctx.strokeStyle='#d8d3c4';ctx.lineWidth=.8;
      ctx.beginPath();
      for(let i=8;i<192;i+=16){ctx.moveTo(i,0);ctx.lineTo(i,112);}
      for(let i=8;i<112;i+=16){ctx.moveTo(0,i);ctx.lineTo(192,i);}
      ctx.stroke();
      ctx.beginPath();
      for(const ring of rings) {
        ring.forEach(([lng,lat],i)=>{if(i===0)ctx.moveTo(x(lng),y(lat));else ctx.lineTo(x(lng),y(lat));});
        ctx.closePath();
      }
      ctx.fillStyle='#b0bc9b';ctx.fill('evenodd');ctx.strokeStyle='#526546';ctx.lineWidth=1.8;ctx.stroke();
      if(point && Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
        ctx.beginPath();ctx.arc(x(point.lng),y(point.lat),4,0,Math.PI*2);ctx.fillStyle='#713e2e';ctx.fill();
      }
      node.dataset.atlasDrawn='true';node.prepend(c);
    }
    document.addEventListener('click',event=>{
      if(!names.has(layout))return;
      const control=event.target.closest('button');
      if (!control) return;
      // A wide native workspace can keep another tool open behind the active dossier.
      // The first click on its toggle brings it forward without toggling its data owner off.
      if (body.dataset.ghTask==='detail') {
        const behind=body.dataset.left;
        const layered=behind==='layers' && control.matches('#pv-layers,[data-mobile-tool=layers]');
        const searching=behind==='research' && control.matches('#pv-research,[data-mobile-tool=search]');
        if (layered || searching) {
          event.preventDefault();event.stopImmediatePropagation();priority=behind;browse=false;sync();return;
        }
      }
      if(control.matches('#journey-nav-find,#pv-research,[data-mobile-tool=search],.journey-back-results')) priority='research';
      else if(control.matches('#pv-layers,[data-mobile-tool=layers]')) priority='layers';
      else if(control.matches('[data-smart-result],#pv-case-open,[data-tray-open]')) priority='detail';
      else if(control.matches('#journey-nav-inspect,[data-view=explore],#pv-measure,#pv-draw,#advanced-draw,#journey-change-area')) priority=null;
      else return;
      browse=false; requestAnimationFrame(sync);
    },true);
    window.addEventListener('planview-view-change',event=>{
      if(event.detail?.view==='inspect') priority='detail';
      sync();
    });
    byId('map').addEventListener('pointerdown',()=>{
      if (body.dataset.ghTask==='detail') priority='detail';
    },{passive:true});
    new MutationObserver(()=>{nextLayout();sync();}).observe(body,{attributes:true,attributeFilter:['data-map-layout','data-workspace','data-inspector','data-left']});
    const observer=new MutationObserver(()=>{if(layout==='atlas')decorateSites();});
    observer.observe(byId('advanced-results'),{childList:true,subtree:true});
    observer.observe(byId('pv-workbench'),{childList:true,subtree:true});
    window.addEventListener('planview-language-change',()=>{
      document.querySelectorAll('[data-gh-label]').forEach(n=>{n.textContent=lang(...copy[n.dataset.ghLabel]);});
      document.querySelectorAll('[data-gh-image]').forEach(n=>n.setAttribute('aria-label',lang(...copy[n.dataset.ghImage])));
    });
    nextLayout();sync();
  }
  window.addEventListener('load',()=>requestAnimationFrame(()=>requestAnimationFrame(mount)),{once:true});
})();
