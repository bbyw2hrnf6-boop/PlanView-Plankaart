/* Spatial search is evidence-led: sample PDOK plan geometry, interpret the request,
   compare a cached official TOP10NL surroundings snapshot, then rank plan areas.
   It is a screening workflow, never a legal buildability or acoustic finding. */
(() => {
  const $ = id => document.getElementById(id);
  const safe = value => esc(String(value ?? ''));
  const allowedGroups = new Set(['wonen','woongebied','gemengd','bedrijf','bedrijventerrein','centrum','groen','natuur','water','verkeer','maatschappelijk','agrarisch','bos','kantoor','detailhandel','horeca','recreatie']);
  const allStatus = ['vastgesteld','onherroepelijk'];
  const buildReviewGroups = new Set(['wonen','woongebied','gemengd','centrum','bedrijf','bedrijventerrein']);
  const nearbyTypes = {
    industry:{km:.5,label:['mapped industrial area','ingetekend bedrijventerrein','kartiertes Industriegebiet']},
    surface_water:{km:.5,label:['mapped surface water','ingetekend oppervlaktewater','kartiertes Oberflächengewässer']},
    hospital:{km:2,label:['hospital','ziekenhuis','Krankenhaus'],pattern:/\b(hospitals?|ziekenhuizen|ziekenhuis|krankenh[aä]user|krankenhaus|kliniken?)\b/i},
    allotments:{km:2,label:['allotment gardens','volkstuinen','Kleingartenanlage'],pattern:/\b(allotments?|volkstuinen?|kleing[aä]rten|kleingarten\w*|schreberg[aä]rten)\b/i},
    recreation_area:{km:3,label:['recreation area','recreatiegebied','Erholungsgebiet'],pattern:/\b(recreation areas?|recreatiegebieden?|erholungsgebiete?|naherholungsgebiete?)\b/i},
    station:{km:3,label:['rail station','treinstation','Bahnhof'],pattern:/\b(train stations?|rail(?:way)? stations?|treinstations?|bahnh[oö]fe?|bahnhof)\b/i},
    park:{km:2,label:['park','park','Park'],pattern:/\b(parks?|parken|parks?anlage[n]?)\b/i},
    sports:{km:2,label:['sports complex','sportterrein','Sportanlage'],pattern:/\b(sports? (?:fields?|complex|grounds?)|sportterrein(?:en)?|sportcomplex(?:en)?|sportanlagen?|sportpl[aä]tze?)\b/i},
    cemetery:{km:2,label:['cemetery','begraafplaats','Friedhof'],pattern:/\b(cemeter(?:y|ies)|graveyards?|begraafplaats(?:en)?|friedh[oö]fe?|friedhof)\b/i},
    swimming_pool:{km:2,label:['swimming pool','zwembad','Schwimmbad'],pattern:/\b(swimming pools?|zwembad(?:en)?|schwimmb[aä]der|schwimmbad)\b/i},
    marina:{km:3,label:['marina','jachthaven','Yachthafen'],pattern:/\b(marinas?|jachthavens?|yachth[aä]fen|yachthafen)\b/i}
  };
  const advanced = {drawing:false,suppressClick:false,bounds:null,rectangle:null,preview:null,start:null,overlay:null,markers:null,results:[],ticket:0,ai:false,autoRunAfterDraw:false,pending:null,contextCache:new Map(),bagCache:new Map(),envelopeTiles:new Map(),envelopeGeoTiles:new Map(),history:loadSearchHistory(),open:false,activeTab:'request',busy:false,hasSearched:false,backendStatus:null,statusCheckedAt:0,statusRequest:null,interpretation:null};
  advanced.getParcelEnvelopes = parcelEnvelopes;
  window.planviewAdvanced = advanced;
  function searchFeedback(phase, feedback = advanced.feedback) {
    // The outer panel survives result-card and local-filter rerenders.
    const container = $('advanced-results-view');
    if (!feedback?.searchId || !container || typeof window.dispatchEvent !== 'function') return;
    if (phase === 'completed' && (!container.isConnected || feedback.container === container)) return;
    try {
      window.dispatchEvent(new CustomEvent('planview-search-feedback', { detail: { phase, kind: 'sites', searchId: feedback.searchId, ...(phase === 'completed' ? { outcome: feedback.outcome, resultCount: feedback.resultCount } : {}), container } }));
      if (phase === 'completed') feedback.container = container;
    } catch {}
  }
  function clearSearchFeedback() { searchFeedback('cleared'); advanced.feedback = null; }
  function beginSearchFeedback() {
    clearSearchFeedback();
    try { const searchId = window.crypto?.randomUUID?.(); if (searchId) { advanced.feedback = { searchId, phase: 'started' }; searchFeedback('started'); return searchId; } } catch {}
    return null;
  }
  function finishSearchFeedback(searchId, outcome, resultCount) {
    if (!searchId || advanced.feedback?.searchId !== searchId || advanced.feedback.phase === 'completed') return;
    Object.assign(advanced.feedback, { phase: 'completed', outcome, resultCount }); searchFeedback('completed');
  }
  const aliases = [
    ['woongebied',/\b(woongebieden|woongebied|residential areas?|wohngebiete?)\b/i],
    ['wonen',/\b(wonen|woningbouw|woonlocaties?|woningen?|woonhuizen?|residential|housing|homes?|houses?|living spots?|wohnungen?|wohnh[aä]user|wohnen)\b/i],
    ['gemengd',/\b(gemengd|mixed[ -]?use|mischgebiet|gemischte)\b/i],
    ['bedrijventerrein',/\b(bedrijventerrein|industrial estate|gewerbegebiet)\b/i],
    ['bedrijf',/\b(bedrijf|business|commercial|gewerbe)\b/i],
    ['centrum',/\b(centrum|city centre|stadtzentrum|innenstadt)\b/i],
    ['groen',/\b(groen|green|gruen|grün)\b/i],
    ['natuur',/\b(natuur|nature|natur)\b/i],
    ['water',/\b(water|wasser)\b/i],
    ['verkeer',/\b(verkeer|traffic|transport|verkehr)\b/i],
    ['maatschappelijk',/\b(maatschappelijk|civic|public services|gemeinbedarf)\b/i],
    ['agrarisch',/\b(agrarisch|agricultural|landwirtschaft)\b/i],
    ['bos',/\b(bos|forest|wald)\b/i],
    ['kantoor',/\b(kantoor|office|büro|buero)\b/i],
    ['detailhandel',/\b(detailhandel|retail|einzelhandel)\b/i],
    ['horeca',/\b(horeca|hospitality|restaurant|gastronomie)\b/i],
    ['recreatie',/\b(recreatie|recreation zoning|recreational zoning|freizeitgebiet)\b/i]
  ];
  const contextWords = {
    insideCamping:/\b(?:inside|within|on|in|binnen|op|in einem|innerhalb|auf einem)\s+(?:an?\s+|de\s+|het\s+|einer?\s+|einem\s+)?(?:camp(?:ing|site|ground)?|caravan\s*park|holiday\s*park|vacation\s*park|bungalow\s*park|kampeerterrein|campingplatz|ferienpark)\b/i,
    nearCamping:/\b(camp(?:ing|site|ground)?s?|caravan|kampeer\w*|campingpl[aä]tze?|zeltpl[aä]tze?)\b/i,
    nearTown:/\b(towns?|villages?|cities|city|dorp(?:en)?|stad|steden|orte?|stadt|st[aä]dte|d[oö]rfer)\b/i,
    avoidIndustry:/\b(no|without|away from|far from|geen|zonder|niet|weg van|keine?|ohne|fern von)\b.{0,40}\b(indust\w*|bedrijventerrein|gewerbe\w*)\b/i,
    preferQuiet:/\b(quiet|silent|peaceful|ruhig|leise|still|stil|rustig|l[aä]rmarm)\b/i,
    potentialBuildingLand:/\b(build(?:ing|able)?\s*(?:land|ground|site|plot)|bouwgrond|bouwlocatie|baugrund\w*|baufl[aä]che|bebouwbaar|bebaubar)\b/i
  };
  const tr = (en,nl,de) => ({nl,de}[document.documentElement.lang] || en);
  const searchCore=window.PlanViewSearchCore;
  const distanceDefaults=searchCore.defaults;
  function nearbyHomeIntent(query){
    let intent=null;
    for(const match of query.matchAll(/\b(?:houses?|homes?|dwellings?|residential buildings?|wohnh[aä]us\w*|h[aä]user\w*|wohnungen?|huizen|woningen|geb[aä]ude\w*)\b/ig)){
      const before=query.slice(0,match.index),after=query.slice(match.index+match[0].length);
      // Bind proximity to the homes themselves. A proposed house near a
      // hospital does not imply a second residential building nearby.
      if(/\b(?:away from|far from|fern von|weg van|ver van)\s+(?:(?:any|other|existing|anderen?|bestehenden?|bestaande|andere)\s+)*$/i.test(before))return 'exclude';
      const preceding=before.match(/\b(?:near(?:by)?|around|close to|surrounding|neighbou?ring|nahe|neben|in der n[aä]he von|nabij|dicht\s*bij|in de buurt van|\d+\s*(?:m|meters?|metern)\s+(?:of|from|von|van))\s+(?:(?:an?|the|any|other|existing|residential|den|von|de|een|bestaande|anderen?|bestehenden?)\s+)*$/i);
      const following=/^\s+(?:(?:are|should be|sind|sollen|zijn|moeten)\s+)?(?:nearby|close by|around(?: the corner)?|in the (?:area|neighbou?rhood)|in der n[aä]he(?! von)|in der umgebung|im umkreis|rundherum|nebenan|um die ecke|gleich um|in de omgeving(?! van)|in de buurt(?! van)|dichtbij|(?:within|binnen|innerhalb von)\s+\d+\s*(?:m|meters?|metern))\b/i.test(after);
      if(!preceding&&!following)continue;
      const lead=preceding?before.slice(0,preceding.index):before;
      if(/\b(?:no|not|without|avoid|exclude|excluding|ohne|kein\w*|nicht|geen|niet|zonder|vermijd\w*)\s+(?:(?:any|other|existing|anderen?|bestehenden?|bestaande|andere)\s+)*$/i.test(lead))return 'exclude';
      intent='require';
    }
    return intent;
  }
  function requestedHomeRadius(query){const m=query.match(/(?:houses?|homes?|wohnh[aä]us\w*|wohnh[aä]user\w*|huizen|woningen|geb[aä]ude\w*).{0,45}?(\d{2,4})\s*(?:m|meter[n]?)\b|\b(\d{2,4})\s*(?:m|meter[n]?).{0,45}?(?:houses?|homes?|wohnh[aä]us\w*|wohnh[aä]user\w*|huizen|woningen|geb[aä]ude\w*)/i);return m?Math.max(50,Math.min(1000,Number(m[1]||m[2]))):250;}
  const campingParcelCode='campsite-parcel-overlap';
  function campingReviews(spec,query,exclusion) {
    const modelParcel=spec.unsupported.includes(campingParcelCode);
    if(!exclusion&&!modelParcel)return;
    spec.unsupported=spec.unsupported.filter(item=>item!==campingParcelCode);
    if(exclusion)spec.siteCriteria.excludeMappedCamping=exclusion.parcel;
    else if(modelParcel)spec.siteCriteria.excludeMappedCamping=true;
    if(exclusion?.unspecifiedDistance)spec.unsupported.push(tr(
      'Choose a minimum distance from nearby campsites to screen this condition.',
      'Kies een minimumafstand tot campings in de buurt om deze voorwaarde te toetsen.',
      'Wähle einen Mindestabstand zu Campingplätzen in der Nähe, um diese Bedingung zu prüfen.'
    ));
    for(const radius of exclusion?.unhandledRadii||[])spec.unsupported.push(tr(
      `The requested campsite exclusion radius (${radius}) needs separate review.`,
      `De gevraagde uitsluitingsafstand voor campings (${radius}) moet apart worden gecontroleerd.`,
      `Der gewünschte Ausschlussradius für Campingplätze (${radius}) muss gesondert geprüft werden.`
    ));
    if(exclusion){
      const remaining=exclusion.remaining;
      spec.insideCamping=contextWords.insideCamping.test(remaining);
      spec.nearCamping=!spec.insideCamping&&(searchCore.withoutCampingMentions(remaining)!==remaining||exclusion.minKm!==null);
      // A holiday park in a negative request is not a second, positive park criterion.
      if(!nearbyTypes.park.pattern.test(searchCore.withoutCampingMentions(query))){
        spec.nearFeatures=spec.nearFeatures.filter(kind=>kind!=='park');spec.distanceRules.park={minKm:null,maxKm:null};
      }
    }
  }
  const assurance=/\b(?:guarante\w*|assur\w*|garant\w*|zekerheid|gewaarborg\w*|zusicher\w*|zugesicher\w*|gew[aä]hrleist\w*|verbindlich\w*)\b/i;
  const qualifiedReview=note=>assurance.test(note)||/\b(?:except\w*|condition\w*|subject to|unless|if|waiver\w*|unknown|uncertain\w*|ausnahme\w*|bedingung\w*|auflage\w*|voraussetzung\w*|falls|sofern|unbekannt\w*|ungekl[aä]rt\w*|uitzondering\w*|voorwaard\w*|tenzij|mits|onbekend\w*|onzeker\w*)\b/i.test(note);
  function obsoleteParcelNote(note, criteria){
    // Older models can describe an executable criterion as unavailable. Remove
    // only single-purpose existence/coverage notes, preserving legal questions.
    if(/\b(?:permit\w*|allow\w*|permission|legal\w*|height|storeys?|zoning|genehmig\w*|zul[aä]ssig\w*|h[oö]he|vergunning\w*|toegestaan|bouwhoogte|price|ownership|sale|preis|prijs|kauf|koop|use|condition|zustand|staat|status)\b/i.test(note))return false;
    const parcel=/\b(?:plots?|locations?|sites?|parcels?|grundst[uü]ck\w*|flurst[uü]ck\w*|perce(?:el|len)|kavels?)\b/i.test(note);
    const presence=/\b(?:contain\w*|has|have|presence|overlap\w*|intersect\w*|existing|enth[aä]lt|enthalten|vorhanden|befindet|[uü]berschneid\w*|bevat\w*|aanwezig|overlap\w*|bevindt)\b/i.test(note);
    const coverage=/\b(?:number|count|how many|anzahl|aantal|within|radius|distanc\w*|abstand|afstand|meter|building year|baujahr|bouwjaar)\b/i.test(note);
    if(!parcel||!presence||coverage||qualifiedReview(note))return false;
    if(criteria.excludeMappedCamping&&searchCore.withoutCampingMentions(note)!==note)return true;
    return criteria.requireExistingBuilding&&/\b(?:existing buildings?|bestehend\w* geb[aä]ude\w*|bestandsgeb[aä]ude\w*|bestaand\w* (?:gebouw\w*|pand\w*))\b/i.test(note);
  }
  function bareParcelProximity(query){
    const intent=searchCore.parseProximityIntent(query);
    if(!intent.industry||!intent.surface_water)return false;
    let remaining=intent.zoningText.toLowerCase();
    const parcelWords=/\b(?:grundst[uü]ck(?:e|en|s)?|flurst[uü]ck(?:e|en|s)?|parcels?|plots?|lots?|perce(?:el|len)|kavels?)\b/g;
    if(!remaining.match(parcelWords))return false;
    if(typeof state!=='undefined'&&state.region){
      const location=searchCore.queryLocation(query,state.region);
      if(location?.place?.name)remaining=remaining.replace(location.place.name.toLowerCase(),' ');
    }
    // Drop a spurious vacancy flag only when the entire remaining request is
    // demonstrably a parcel + proximity expression. Additional qualifiers survive.
    remaining=remaining.replace(parcelWords,' ').replace(/\d+(?:[.,]\d+)?/g,' ')
      .replace(/\b(?:ich|möchte|bitte|suche|finde|zeig|zeige|mir|ein|eine|der|die|dem|des|in|am|an|im|von|vom|zur|zum|und|oder|nah|nähe|nahe|innerhalb|höchstens|maximal|entfernt|find|show|me|a|an|the|of|to|and|near|nearby|close|within|from|mapped|at|most|zoek|toon|mij|een|het|de|van|en|nabij|bij|binnen|buurt|op|afstand|maximaal|m|km|meters?|metres?|kilometers?|kilometres?|metern|kilometern)\b/gu,' ');
    return !/[\p{L}\p{N}]/u.test(remaining);
  }
  function completeInterpretation(raw,query){
    const spec=normalize(raw),resolvedEnvironment=searchCore.resolveEnvironmentCriteria(raw.environmentCriteria,query,{includeParserUnsupported:spec.engine==='local'}),resolvedSite=searchCore.resolveSiteCriteria(raw.siteCriteria,query,{includeParserUnsupported:spec.engine==='local'});spec.siteCriteria=resolvedSite.siteCriteria;spec.environmentCriteria=resolvedEnvironment.environmentCriteria;spec.unsupported=[...new Set([...spec.unsupported,...resolvedEnvironment.unsupported])];if(spec.engine==='local'&&resolvedEnvironment.explanationNotes?.length)spec.explanation=[spec.explanation,...resolvedEnvironment.explanationNotes].filter(Boolean).join(' ');const explicitExclusions=searchCore.parseExclusions(query);spec.excludeGroups=[...new Set([...spec.excludeGroups,...explicitExclusions.excludeGroups])];spec.excludeStatuses=[...new Set([...spec.excludeStatuses,...explicitExclusions.excludeStatuses])];spec.unsupported=[...new Set([...spec.unsupported,...resolvedSite.unsupported])];if(spec.siteCriteria.minEnvelopeAreaM2>0||spec.siteCriteria.minEnvelopePercent>0)spec.requireEnvelope=true;const campingExclusion=searchCore.campingExclusions(query);
    campingReviews(spec,query,campingExclusion);
    spec.planningIntent=searchCore.resolvePlanningIntent(raw.planningIntent,query);
    applyPlanningIntent(spec);
    if(searchCore.parsePlanningExecutionState?.(query)==='started'&&!spec.unsupported.some(note=>/construction.{0,30}start|bouw.{0,30}begonnen|bau.{0,30}begonnen/i.test(note)))spec.unsupported.push(tr('The requested construction-started status needs separate, dated execution evidence.','De gevraagde status bouw gestart vereist afzonderlijk, gedateerd uitvoeringsbewijs.','Der gewünschte Status Baubeginn benötigt einen gesonderten, datierten Ausführungsnachweis.'));
    spec.unsupported=spec.unsupported.filter(note=>!obsoleteParcelNote(note,spec.siteCriteria));
    spec.unsupported=spec.unsupported.filter(note=>!supersededPlanningNote(note,spec.planningIntent));
    if(planningActive(spec)&&assurance.test(query)&&!spec.unsupported.some(note=>assurance.test(note)))spec.unsupported.push(tr('The requested guarantee of planning permission needs independent confirmation.','De gevraagde garantie op toestemming vereist afzonderlijke bevestiging.','Die gewünschte Genehmigungsgarantie muss gesondert bestätigt werden.'));
    searchCore.applyFeatureProximity(spec,query);
    if(bareParcelProximity(query)){
      spec.explanation=tr('Distances are measured between the cadastral parcel and mapped Dutch industrial areas and surface water. You can edit the distances below.','Afstanden worden gemeten tussen het kadastrale perceel en ingetekende Nederlandse bedrijventerreinen en oppervlaktewater. Je kunt de afstanden hieronder aanpassen.','Gemessen wird der Abstand zwischen dem Flurstück und kartierten niederländischen Industriegebieten und Oberflächengewässern. Die Entfernungen kannst du anpassen.');
      spec.requireUnbuilt=false;
      if(spec.potentialBuildingLand){spec.requireEnvelope=false;spec.potentialBuildingLand=false;}
      if(spec.siteCriteria.maxBuildingCoveragePercent===0)spec.siteCriteria.maxBuildingCoveragePercent=null;
    }
    if(searchCore.requestsSpecificWater?.(query))spec.unsupported.push(tr('The mapped water distance is checked. The requested water type or name needs separate verification.','De afstand tot ingetekend water wordt gemeten. Controleer het gevraagde watertype of de naam afzonderlijk.','Die Entfernung zum kartierten Gewässer wird geprüft. Gewünschten Gewässertyp oder Namen gesondert prüfen.'));
    spec.distanceRules=searchCore.resolveRules(spec.distanceRules,query,spec,campingExclusion,kind=>(spec.distanceConflicts??=[]).push(kind));
    spec.distanceKm=Object.fromEntries(searchCore.kinds.map(kind=>[kind,spec.distanceRules[kind].maxKm??spec.distanceRules[kind].minKm??distanceDefaults[kind]]));
    if(spec.potentialBuildingLand&&spec.siteCriteria.maxBuildingCoveragePercent===null)spec.siteCriteria.maxBuildingCoveragePercent=0;
    const homes=nearbyHomeIntent(query);
    spec.nearbyHomes=homes==='require';spec.homeRadiusM=requestedHomeRadius(query);
    if(homes==='exclude')spec.unsupported.push(tr('Verify the requested absence of nearby homes separately. The BAG proximity check only tests for their presence.','Controleer de gewenste afwezigheid van woningen in de buurt apart. De BAG-controle toetst alleen hun aanwezigheid.','Den gewünschten Ausschluss von Wohnhäusern im Umfeld gesondert prüfen. Die BAG-Prüfung prüft nur deren Anwesenheit.'));
    if(searchCore.requestsBuildingHeightReview(query)&&!spec.planningIntent.checks.includes('building_height')&&!spec.unsupported.some(searchCore.requestsBuildingHeightReview)){
      spec.unsupported.push(tr('Check the building height and allowed number of storeys at the selected site.','Controleer de bouwhoogte en het toegestane aantal bouwlagen op de gekozen locatie.','Gebäudehöhe und zulässige Geschosszahl am gewählten Standort prüfen.'));
    }
    if(spec.nearbyHomes)spec.explanation=[spec.explanation,tr('Planning and mapped surroundings are screened first. Nearby residential buildings are then checked with BAG for the first 12 candidates.','Eerst worden plannen en omgeving gecontroleerd. Daarna worden woongebouwen bij de eerste 12 kandidaten met BAG gecontroleerd.','Zuerst werden Pläne und kartierte Umgebung geprüft. Wohngebäude im Umfeld werden anschließend für die ersten 12 Kandidaten mit BAG geprüft.')].filter(Boolean).join(' ');
    return activateDistances(spec);
  }
  function localInterpret(query) {
    const negativeIndustry = contextWords.avoidIndustry.test(query);
    const campingExclusion=searchCore.campingExclusions(query),campingText=campingExclusion?.remaining??query;
    const insideCamping=contextWords.insideCamping.test(campingText);
    const nearCamping=!insideCamping&&(searchCore.withoutCampingMentions(campingText)!==campingText||contextWords.nearCamping.test(campingText)||campingExclusion?.minKm!=null);
    const zoningText=searchCore.parseProximityIntent(query).zoningText;
    const groups=aliases.filter(([g,pattern])=>pattern.test(zoningText) && !(negativeIndustry&&['bedrijf','bedrijventerrein'].includes(g))).map(([g])=>g);
    const finalOnly=/\b(onherroepelijk|rechtskräftig|rechtskraeftig|final|definitive)\b/i.test(query);
    const adopted=/\b(vastgesteld|adopted|beschlossen)\b/i.test(query);
    const build=contextWords.potentialBuildingLand.test(query),review=/\b(pr[uü]fhinweis\w*|review leads?|ter controle|onderzoekslocaties?)\b/i.test(query),envelopeMention=/\b(bouwvlak|baufenster|building envelope|buildable envelope)\b/i.test(query);
    const parsedEnvironment=searchCore.parseEnvironmentCriteria(query),parsedSite=searchCore.parseSiteCriteria(query),exclusions=searchCore.parseExclusions(query);
    const unsupported=[...parsedSite.unsupported,...parsedEnvironment.unsupported];
    if(searchCore.hasUnsupportedAlternatives(query))unsupported.push(tr('Alternative criteria (OR) need separate searches; this scan combines filters with AND.','Alternatieven (OF) vragen aparte zoekacties; deze zoekactie combineert filters met EN.','Alternative Kriterien (ODER) benötigen getrennte Suchläufe; dieser Scan verbindet Filter mit UND.'));
    if(/\b(flood\w*|overstrom\w*|hochwasser\w*|ownership|eigenaar\w*|eigentümer\w*|prijs\w*|price\w*|kosten)/i.test(query))unsupported.push('Some requested criteria need datasets not connected to this prototype.');
    return {siteCriteria:parsedSite.siteCriteria,environmentCriteria:parsedEnvironment.environmentCriteria,...exclusions,groups:[...new Set(groups)].filter(g=>!exclusions.excludeGroups.includes(g)),statuses:(finalOnly&&adopted?allStatus:finalOnly?['onherroepelijk']:adopted?allStatus:[]).filter(v=>!exclusions.excludeStatuses.includes(v)),requireEnvelope:build||envelopeMention,requireUnbuilt:build||searchCore.hasExplicitVacancy(query),nearCamping,insideCamping,accommodationIntent:/\b(tiny houses?|tiny homes?|chalet[s]?|stacaravan[s]?|permanent(?:e)? (?:bewoning|residence|wohnen)|dauerwohnen|vakantiehuisjes?|holiday homes?)\b/i.test(query)?'accommodation':'none',nearTown:contextWords.nearTown.test(query),nearFeatures:Object.entries(nearbyTypes).filter(([kind,def])=>def.pattern?.test(kind==='park'?searchCore.withoutCampingMentions(query):query)).map(([kind])=>kind),avoidIndustry:negativeIndustry,preferQuiet:contextWords.preferQuiet.test(query),potentialBuildingLand:build,includeReviewLeads:review,unsupported,explanation:'Planning geometry and nearby mapped features are checked separately.',engine:'local'};
  }
  function backendMetadata(raw={}){
    const model=typeof raw.model==='string'?raw.model:typeof raw.engine==='string'&&!['local','manual'].includes(raw.engine)?raw.engine:'';
    return {model:model.slice(0,80),backend:['codex-cli','openai-api'].includes(raw.backend)?raw.backend:'none',reasoning:['none','minimal','low','medium','high','xhigh','max','ultra'].includes(raw.reasoning)?raw.reasoning:''};
  }
  function modelLabel(meta){
    const names={'gpt-6-luna':'GPT-6 Luna','gpt-6.1-sol':'GPT-6.1 Sol','gpt-6.2-sol':'GPT-6.2 Sol'};
    const model=Object.hasOwn(names,meta.model)?names[meta.model]:meta.model||tr('AI model not reported','AI-model niet vermeld','KI-Modell nicht angegeben');
    const effort=meta.reasoning?`${meta.reasoning[0].toUpperCase()+meta.reasoning.slice(1)} Reasoning`:tr('Reasoning not reported','Reasoning niet vermeld','Reasoning nicht angegeben');
    const backend=meta.backend==='codex-cli'?'Codex':meta.backend==='openai-api'?'API':tr('Backend not reported','Backend niet vermeld','Backend nicht angegeben');
    return `${model} · ${effort} · ${backend}`;
  }
  function localInterpretationLabel(reason){
    if(window.planviewRuntime?.isLocal===false)return tr('Browser interpretation · no cloud AI connected','Browserinterpretatie · geen cloud-AI gekoppeld','Browser-Auswertung · keine Cloud-KI verbunden');
    if(reason==='interpretation-unavailable')return tr('AI temporarily unavailable · local interpretation used','AI tijdelijk niet beschikbaar · lokaal geïnterpreteerd','KI vorübergehend nicht verfügbar · lokal ausgewertet');
    if(reason==='status-unavailable')return tr('AI connection could not be checked · local interpretation used','AI-verbinding kon niet worden gecontroleerd · lokaal geïnterpreteerd','KI-Verbindung nicht prüfbar · lokal ausgewertet');
    return tr('AI unavailable · local interpretation used','AI niet beschikbaar · lokaal geïnterpreteerd','KI nicht verfügbar · lokal ausgewertet');
  }
  function interpretationLabel(spec){
    if(spec.engine==='manual')return tr('Manual criteria · official map screening','Handmatige criteria · officiële kaart','Manuelle Kriterien · amtliche Karte');
    return spec.engine==='local'?localInterpretationLabel(spec.fallbackReason):modelLabel(spec);
  }
  function renderBackendStatus(){
    const label=$('advanced-backend');if(!label)return;label.dataset.pvManaged='';
    const info=advanced.backendStatus;
    if(!info)label.textContent=tr('Checking AI connection…','AI-verbinding controleren…','KI-Verbindung wird geprüft…');
    else if(info.state==='ready')label.textContent=`${modelLabel(info)} · ${tr('ready','gereed','bereit')}`;
    else if(info.reason==='interpretation-unavailable')label.textContent=tr('AI temporarily unavailable · local parser available','AI tijdelijk niet beschikbaar · lokale parser beschikbaar','KI vorübergehend nicht verfügbar · lokaler Parser verfügbar');
    else if(info.state==='error')label.textContent=tr('AI connection could not be checked · local parser available','AI-verbinding kon niet worden gecontroleerd · lokale parser beschikbaar','KI-Verbindung nicht prüfbar · lokaler Parser verfügbar');
    else if(window.planviewRuntime?.isLocal===false)label.textContent=tr('AI search · add your API key in settings','AI-zoeken · voeg je API-sleutel toe in instellingen','KI-Suche · API-Key in Einstellungen hinterlegen');
    else label.textContent=tr('AI unavailable · local parser available','AI niet beschikbaar · lokale parser beschikbaar','KI nicht verfügbar · lokaler Parser verfügbar');
    label.dataset.state=info?.state||'checking';
    const resultLabel=$('advanced-parsed')?.querySelector('.advanced-engine');
    if(resultLabel&&advanced.interpretation)resultLabel.textContent=interpretationLabel(advanced.interpretation);
  }
  async function refreshBackendStatus({force=false}={}){
    if(advanced.statusRequest)return advanced.statusRequest;
    if(!force&&advanced.backendStatus&&Date.now()-advanced.statusCheckedAt<3000)return advanced.backendStatus;
    advanced.statusRequest=(async()=>{
      try{
        const response=await fetch('/api/status',{cache:'no-store',signal:AbortSignal.timeout(6500)});
        if(!response.ok)throw new Error('AI status unavailable');
        const raw=await response.json();
        if(typeof raw.available!=='boolean')throw new Error('AI status missing availability');
        advanced.ai=raw.available;
        advanced.backendStatus={...backendMetadata(raw),available:advanced.ai,state:advanced.ai?'ready':'unavailable',reason:advanced.ai?'':'backend-unavailable'};
      }catch(error){
        advanced.ai=false;
        advanced.backendStatus={...backendMetadata(advanced.backendStatus||{}),available:false,state:'error',reason:'status-unavailable'};
      }
      advanced.statusCheckedAt=Date.now();renderBackendStatus();return advanced.backendStatus;
    })();
    try{return await advanced.statusRequest;}finally{advanced.statusRequest=null;}
  }
  window.addEventListener('planview-ai-change',()=>refreshBackendStatus({force:true}));
  function normalize(raw){
    const build=raw.potentialBuildingLand===true,siteCriteria=searchCore.cleanSiteCriteria(raw.siteCriteria);
    if(build&&siteCriteria.maxBuildingCoveragePercent===null)siteCriteria.maxBuildingCoveragePercent=0;
    return applyPlanningIntent({...(Array.isArray(raw.distanceConflicts)?{distanceConflicts:raw.distanceConflicts.filter(kind=>searchCore.kinds.includes(kind))}:{}),siteCriteria,planningIntent:searchCore.cleanPlanningIntent(raw.planningIntent),environmentCriteria:searchCore.cleanEnvironmentCriteria(raw.environmentCriteria),excludeGroups:[...new Set((raw.excludeGroups||[]).filter(g=>allowedGroups.has(g)))],excludeStatuses:[...new Set((raw.excludeStatuses||[]).filter(s=>allStatus.includes(s)))],distanceRules:searchCore.cleanRules(raw.distanceRules),groups:[...new Set((Array.isArray(raw.groups)?raw.groups:[]).filter(g=>allowedGroups.has(g)))],statuses:[...new Set((Array.isArray(raw.statuses)?raw.statuses:[]).filter(s=>allStatus.includes(s)))],requireEnvelope:raw.requireEnvelope===true||build||siteCriteria.minEnvelopeAreaM2>0||siteCriteria.minEnvelopePercent>0,requireUnbuilt:raw.requireUnbuilt===true||build,nearCamping:raw.nearCamping===true&&raw.insideCamping!==true,insideCamping:raw.insideCamping===true,accommodationIntent:raw.accommodationIntent==='accommodation'?'accommodation':'none',nearTown:raw.nearTown===true,nearFeatures:[...new Set((Array.isArray(raw.nearFeatures)?raw.nearFeatures:[]).filter(k=>k in nearbyTypes))],avoidIndustry:raw.avoidIndustry===true,preferQuiet:raw.preferQuiet===true,potentialBuildingLand:build,includeReviewLeads:raw.includeReviewLeads===true,unsupported:Array.isArray(raw.unsupported)?raw.unsupported.slice(0,30).map(String):[],explanation:String(raw.explanation||''),engine:backendMetadata(raw).model||'local',...backendMetadata(raw),fallbackReason:['backend-unavailable','status-unavailable','interpretation-unavailable'].includes(raw.fallbackReason)?raw.fallbackReason:''});
  }
  function applyPlanningIntent(spec){
    const intent=spec.planningIntent;
    if(intent?.project==='additional_storey'){
      if(spec.potentialBuildingLand&&spec.siteCriteria.minEnvelopeAreaM2==null&&spec.siteCriteria.minEnvelopePercent==null)spec.requireEnvelope=false;
      spec.siteCriteria.requireExistingBuilding=true;spec.requireUnbuilt=false;spec.potentialBuildingLand=false;
      if(spec.siteCriteria.maxBuildingCoveragePercent===0)spec.siteCriteria.maxBuildingCoveragePercent=null;
    }else if(intent?.project==='new_build'){
      spec.requireEnvelope=true;spec.requireUnbuilt=true;spec.siteCriteria.maxBuildingCoveragePercent=0;spec.siteCriteria.requireExistingBuilding=false;
    }
    return spec;
  }
  function planningActive(spec){return !!(spec?.planningIntent&&(spec.planningIntent.project!=='none'||spec.planningIntent.checks?.length));}
  function supersededPlanningNote(note,intent){
    if(!intent?.checks?.length||qualifiedReview(note))return false;
    // Replace a duplicate executable question only. Keep unrelated rights,
    // engineering constraints, numeric metre limits and mixed review notes.
    if(/\b(?:structur\w*|foundation\w*|fire\w*|ownership|sale|price|kosten|eigentum|statik|brand\w*|fundering|constructi\w*|welstand|monument\w*|heritage|groundwater|flood\w*|noise|geluid|l[aä]rm)\b|\d\s*(?:m|metres?|meters?)\b/i.test(note))return false;
    const recognized=searchCore.parsePlanningIntent(note),checks=recognized.checks||[];
    if(recognized.targetStoreys!=null&&recognized.targetStoreys!==intent.targetStoreys)return false;
    if(recognized.addedStoreys!=null&&recognized.addedStoreys!==(intent.addedStoreys??1))return false;
    const specific=recognized.project!=='none'&&recognized.project===intent.project||searchCore.requestsBuildingHeightReview(note)&&intent.checks.includes('building_height')||checks.some(key=>['nearby_precedents','granted_unbuilt'].includes(key));
    return specific&&checks.length>0&&checks.every(key=>intent.checks.includes(key)||key==='permit'&&intent.project!=='none'&&recognized.project===intent.project);
  }
  function activateDistances(spec){
    for(const kind of searchCore.kinds){const rule=spec.distanceRules[kind];if(rule.minKm===null&&rule.maxKm===null)continue;
      if(kind==='camping'){if(spec.insideCamping){const note=tr('Inside-campsite and campsite-distance conditions need separate searches.','Binnen-camping en campingafstand vragen aparte zoekacties.','Camping-Innenlage und Campingabstand brauchen getrennte Suchläufe.');if(!spec.unsupported.includes(note))spec.unsupported.push(note);}else spec.nearCamping=true;}
      else if(kind==='town')spec.nearTown=true;
      else if(kind!=='industry'&&kind!=='surface_water'&&!spec.nearFeatures.includes(kind))spec.nearFeatures.push(kind);
    }
    for(const kind of ['industry','surface_water']){
      spec.nearFeatures=spec.nearFeatures.filter(feature=>feature!==kind);
      if(spec.distanceRules[kind]?.maxKm!=null)spec.nearFeatures.push(kind);
    }
    spec.avoidIndustry=spec.distanceRules.industry?.minKm!=null;
    return spec;
  }
  function siteNeeds(spec){return Object.values(spec.siteCriteria||{}).some(v=>v!==null&&v!==false);}
  function environmentNeeds(spec){return window.PlanViewEnvironmentScreen?.needs(spec.environmentCriteria)??Object.values(spec.environmentCriteria||{}).some(v=>Array.isArray(v)?v.length:v!==null);}
  function criteriaErrors(spec){
    const errors=[...searchCore.siteCriteriaErrors(spec.siteCriteria),...searchCore.environmentCriteriaErrors(spec.environmentCriteria)];
    if(spec.distanceConflicts?.length)errors.push(tr('The distance directions disagree. Open each highlighted distance and confirm the minimum or maximum.','De afstandsrichtingen verschillen. Open elke gemarkeerde afstand en bevestig het minimum of maximum.','Die Abstandsrichtungen widersprechen sich. Jeden markierten Abstand öffnen und Minimum oder Maximum bestätigen.'));
    if(spec.groups.some(g=>spec.excludeGroups.includes(g))||spec.statuses.some(s=>spec.excludeStatuses.includes(s))){
      errors.push(tr('A criterion is both included and excluded.','Een criterium is zowel gekozen als uitgesloten.','Ein Kriterium ist zugleich eingeschlossen und ausgeschlossen.'));
    }
    if(spec.insideCamping&&spec.siteCriteria.excludeMappedCamping){
      errors.push(tr('Choose whether to search inside mapped campsites or exclude parcels overlapping them.','Kies tussen zoeken binnen ingetekende campings en percelen uitsluiten die ermee overlappen.','Wähle, ob du innerhalb kartierter Campingplätze suchen oder Flurstücke mit Überschneidung ausschließen möchtest.'));
    }
    return errors;
  }

  async function interpret(query,context,ticket,signal){
    const ensureCurrent=()=>{
      if(signal.aborted||ticket!==advanced.ticket)throw signal.reason||new Error('Search superseded');
    };
    // Refresh before each actual interpretation, including after a server restart.
    // Opening the panel shares an in-flight request and uses only a brief status cache.
    const status=await refreshBackendStatus({force:true});
    ensureCurrent();
    if(!advanced.ai&&window.planviewRuntime?.isLocal===false){const error=new Error(status.state==='error'?'service_unavailable':'api_key_missing');error.planviewAI=true;throw error;}
    if(advanced.ai){
      try{
        const response=await fetch('/api/interpret',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,context}),signal:AbortSignal.any([signal,AbortSignal.timeout(125000)])});
        const data=await response.json();
        ensureCurrent();
        if(!response.ok)throw new Error(data.error||'provider_unavailable');
        const spec=normalize(data);
        if(spec.engine==='local')throw new Error('AI interpretation metadata missing');
        advanced.backendStatus={...backendMetadata(spec),available:true,state:'ready',reason:''};advanced.ai=true;renderBackendStatus();
        return spec;
      }catch(error){
        ensureCurrent();
        advanced.ai=false;
        advanced.backendStatus={...backendMetadata(status),available:false,state:'error',reason:'interpretation-unavailable'};
        advanced.statusCheckedAt=0;renderBackendStatus();
        if(window.planviewRuntime?.isLocal===false){error.planviewAI=true;throw error;}
        return normalize({...localInterpret(query),fallbackReason:'interpretation-unavailable'});
      }
    }
    return normalize({...localInterpret(query),fallbackReason:status.reason});
  }
  function renderInterpretation(spec){
    window.dispatchEvent(new CustomEvent('planview-criteria-ready',{detail:{spec}}));
    const box=$('advanced-parsed');box.hidden=false;advanced.interpretation=spec;
    const chips=[...spec.groups.map(g=>g),...spec.statuses,...spec.excludeGroups.map(g=>'− '+g),...spec.excludeStatuses.map(v=>'− '+v),...(spec.requireEnvelope?[tr('Building envelope','Bouwvlak','Baufenster')]:[]),...(spec.requireUnbuilt?[tr('No mapped building at point','Geen gebouw op punt','Kein Gebäude am Punkt')]:[]),...(spec.insideCamping?[tr('Inside mapped campsite boundary','Binnen campinggrens','Innerhalb der Campinggrenze')]:[]),...(spec.accommodationIntent==='accommodation'?[tr('Accommodation rules: review','Verblijfsregels: controleren','Unterkunftsregeln: prüfen')]:[]),...(spec.preferQuiet?[tr('Quietness: unverified','Rust: niet gecontroleerd','Ruhe: ungeprüft')]:[])];
    const distances=[...(spec.nearCamping?[['camping',tr('Camping or holiday park','Camping of vakantiepark','Camping- oder Ferienpark'),'<']]:[]),...(spec.nearTown?[['town',tr('Town','Plaats','Ort'),'<']]:[]),...new Set([...spec.nearFeatures,...parcelDistanceKinds(spec)])].map(entry=>Array.isArray(entry)?entry:[entry,tr(...nearbyTypes[entry].label)]);
    box.innerHTML=`<div class="advanced-engine" data-pv-managed>${safe(interpretationLabel(spec))}</div><strong class="pv-criteria-title">${safe(tr('Check the interpreted criteria','Controleer de zoekcriteria','Erkannte Kriterien prüfen'))}</strong>${spec.explanation?`<p class="advanced-explanation">${safe(spec.explanation)}</p>`:''}${chips.length?`<div class="advanced-chips">${chips.map(x=>`<span>${safe(x)}</span>`).join('')}</div>`:''}${distances.length?`<div class="pv-distance-editors">${distances.map(([kind,label])=>`<fieldset class="pv-distance-range"><legend>${safe(label)}</legend>${['minKm','maxKm'].map(bound=>`<label>${bound==='minKm'?'≥':'≤'} <input type="number" data-distance-kind="${kind}" data-distance-bound="${bound}" min="0" max="50" step="any" placeholder="—" value="${spec.distanceRules[kind][bound]??''}"> km</label>`).join('')}</fieldset>`).join('')}</div><p class="pv-criteria-note">${safe(tr('Straight-line distance to mapped features; edit before searching.','Hemelsbrede afstand tot kaartobjecten; pas aan voor zoeken.','Luftlinie zu kartierten Objekten; vor der Suche anpassen.'))}</p>`:''}${spec.nearbyHomes?`<label class="pv-home-editor">${safe(tr('Residential buildings nearby · BAG screening within','Woningen in de buurt · BAG-controle binnen','Wohngebäude in der Nähe · BAG-Prüfung im Umkreis von'))} <input type="number" data-home-radius min="50" max="1000" step="any" value="${spec.homeRadiusM}"> m <span>${safe(tr('Provisional until checked','Voorlopig tot gecontroleerd','Bis zur Prüfung vorläufig'))}</span></label>`:''}${siteNeeds(spec)&&window.PlanViewCriteriaUI?`<strong class="pv-criteria-title">${safe(tr('Whole-parcel criteria','Criteria voor het hele perceel','Kriterien für das gesamte Grundstück'))}</strong>${window.PlanViewCriteriaUI.siteMarkup(spec.siteCriteria,true)}`:''}${environmentNeeds(spec)&&window.PlanViewCriteriaUI?`<strong class="pv-criteria-title">${safe(tr('Environmental model criteria','Milieumodelcriteria','Kriterien für Umweltmodelle'))}</strong>${window.PlanViewCriteriaUI.environmentMarkup(spec.environmentCriteria,true)}`:''}${spec.unsupported.map(x=>`<p class="advanced-warning">${safe(tr('Needs separate review:','Apart controleren:','Gesondert prüfen:'))} ${safe(x)}</p>`).join('')}`;
    if(planningActive(spec)&&window.PlanViewCriteriaUI?.planningMarkup)box.insertAdjacentHTML('beforeend',`<strong class="pv-criteria-title">${safe(window.PlanViewCriteriaUI.text('planningIntent'))}</strong>${window.PlanViewCriteriaUI.planningMarkup(spec.planningIntent)}<p class="pv-criteria-note">${safe(window.PlanViewCriteriaUI.text('planningEvidenceNote'))}</p>`);
    if(planningActive(spec))window.PlanViewCriteriaUI?.bindProposal?.(box);
    const height=window.planviewRulesSearch?.selectedHeightReviewButton(state.selected,spec);
    if(height){
      const warning=[...box.querySelectorAll('.advanced-warning')].find(node=>searchCore.requestsBuildingHeightReview(node.textContent));
      warning?.append(height);
    }
  }
  // One research workspace owns the request, result list and local history.
  // Keep the original form/result nodes so existing search and manual hooks still apply.
  function touchWorkspace(){
    return window.innerWidth<=900||window.matchMedia?.('(pointer: coarse)')?.matches;
  }
  function setOpen(open,options={}){
    if(open&&advanced.drawing)cancelDrawing();
    advanced.open=Boolean(open);
    if(advanced.open)void refreshBackendStatus();
    if(options.tab)setSearchTab(options.tab);
    const panel=$('advanced-panel');panel.hidden=!advanced.open;
    $('advanced-toggle').setAttribute('aria-expanded',String(advanced.open));
    $('search-results').hidden=true;
    window.dispatchEvent(new CustomEvent('planview-search-open',{detail:{open:advanced.open,tab:advanced.activeTab}}));
    if(advanced.open&&options.focus!==false){
      // On a phone the software keyboard would cover the area and criteria at entry.
      const target=advanced.activeTab==='request'&&!touchWorkspace()?$('advanced-query'):panel.querySelector(`[data-search-tab="${advanced.activeTab}"]`);
      target?.focus({preventScroll:true});
    }
  }
  function loadSearchHistory(){try{return JSON.parse((window.PlanViewAccountStorage||localStorage).getItem('planview-search-history')||'[]').filter(item=>item&&typeof item.query==='string').slice(0,20);}catch{return[];}}
  function setSearchTab(tab){
    advanced.activeTab=tab==='current'?'request':['request','results','history'].includes(tab)?tab:'request';
    const views={request:'advanced-current-view',results:'advanced-results-view',history:'advanced-history-view'};
    document.querySelectorAll('[data-search-tab]').forEach(button=>{
      const selected=button.dataset.searchTab===advanced.activeTab;
      button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
    });
    for(const [name,id] of Object.entries(views))if($(id))$(id).hidden=name!==advanced.activeTab;
    $('advanced-panel').dataset.researchTab=advanced.activeTab;
    if(advanced.activeTab==='history')renderHistory($('advanced-history-view'));
    updateResearchState();
    window.dispatchEvent(new CustomEvent('planview-search-tab',{detail:{open:advanced.open,tab:advanced.activeTab}}));
  }
  function clearHistory(){advanced.history=[];try{(window.PlanViewAccountStorage||localStorage).removeItem('planview-search-history');}catch{}renderHistory($('advanced-history-view'));}
  function historyResultLabel(item){
    const count=Number.isInteger(item.count)&&item.count>=0?item.count:null;
    const matches=count===null?'':tr(`${count} ${count===1?'candidate':'candidates'}`,`${count} ${count===1?'kandidaat':'kandidaten'}`,`${count} Treffer`);
    if(item.outcome==='incomplete')return [matches,tr('Source coverage incomplete','Brondekking onvolledig','Quellen unvollständig')].filter(Boolean).join(' · ');
    if(count===0)return tr('0 candidates in the sample','0 kandidaten in de steekproef','0 Treffer in der Stichprobe');
    return matches;
  }
  function renderHistory(target){
    if($('search-history-count'))$('search-history-count').textContent=String(advanced.history.length);
    if(!target)return;
    if(!advanced.history.length){target.innerHTML=`<div class="pv-research-empty"><strong>${safe(tr('No searches saved yet','Nog geen zoekopdrachten bewaard','Noch kein Suchverlauf'))}</strong><p>${safe(tr('Up to 20 recent confirmed searches are stored on this device.','Maximaal 20 recente bevestigde zoekopdrachten worden op dit apparaat bewaard.','Die letzten 20 bestätigten Suchen werden auf diesem Gerät gespeichert.'))}</p></div>`;return;}
    target.innerHTML=`<div class="pv-history-toolbar"><strong>${safe(tr('Recent searches','Recente zoekopdrachten','Letzte Suchen'))}</strong><button type="button" data-clear-history>${safe(tr('Clear history','Geschiedenis wissen','Verlauf löschen'))}</button></div><p class="pv-research-note">${safe(tr('Saved on this device. Repeat a search to check current map data.','Op dit apparaat opgeslagen. Herhaal een zoekopdracht om actuele kaartgegevens te toetsen.','Auf diesem Gerät gespeichert. Erneut suchen prüft die aktuellen Kartendaten.'))}</p>${advanced.history.map((item,index)=>`<article class="pv-history-item"><button type="button" class="pv-history-query" data-history-load="${index}"><strong>${safe(item.query)}</strong><small>${safe(item.scopeName||item.scope||'Nederland')} · ${item.createdAt?safe(new Date(item.createdAt).toLocaleString()):''}</small><small>${safe(historyResultLabel(item))}</small><small>${safe(tr('Load previous search','Vorige zoekopdracht laden','Vorherige Suche laden'))} →</small></button><button type="button" class="pv-button" data-history-repeat="${index}">${safe(tr('Repeat search','Opnieuw zoeken','Erneut suchen'))}</button></article>`).join('')}`;
    target.querySelector('[data-clear-history]')?.addEventListener('click',clearHistory);
    target.querySelectorAll('[data-history-load]').forEach(button=>button.onclick=()=>restoreHistory(Number(button.dataset.historyLoad)));
    target.querySelectorAll('[data-history-repeat]').forEach(button=>button.onclick=()=>restoreHistory(Number(button.dataset.historyRepeat),true));
  }
  function resultSummary(results,spec){
    if(!results.length)return '';
    if(planningActive(spec)){
      const negative=results.filter(result=>result.planningStatus==='negative').length,supported=results.filter(result=>result.planningStatus==='supported').length,open=results.length-negative-supported;
      return tr(`${supported} with supporting planning evidence · ${negative} with conflicting limits · ${open} unresolved`,`${supported} met ondersteunend planbewijs · ${negative} met tegenstrijdige limieten · ${open} onopgelost`,`${supported} mit stützenden Planbefunden · ${negative} mit widersprechenden Limits · ${open} ungeklärt`);
    }
    const open=results.filter(r=>window.PlanViewJourneyCore?!mapCriteriaMet(r,resultCriteria(r,spec)):r.review).length;
    let fact;
    if(spec?.siteCriteria?.requireExistingBuilding&&spec.siteCriteria.excludeMappedCamping){
      const count=results.filter(r=>['requireExistingBuilding','excludeMappedCamping'].every(key=>
        r.parcelAssessment?.checks?.some(check=>check.key===key&&check.status==='pass'))).length;
      fact=count+' '+tr('with a registered building and no mapped campsite overlap','met bestaand pand en zonder overlap met een gekarteerd kampeerterrein','mit Bestandsgebäude und ohne kartierte Campingüberschneidung');
    }else{
      const supported=results.length-open;
      fact=supported+' '+tr('with requested map criteria supported','waarbij gevraagde kaartcriteria zijn onderbouwd','mit belegten Kartenkriterien');
    }
    return fact+' · '+open+' '+tr('with open checks','met open controles','mit offenen Prüfungen');
  }
  let heightBatch=null;
  function stopHeightBatch(){
    heightBatch?.abort();heightBatch=null;
  }
  function updateHeightBatch(){
    const box=$('pv-height-batch'),screen=window.PlanViewHeightScreen;
    if(!box||!screen)return;
    const active=!advanced.busy&&advanced.hasSearched&&screen.applies(advanced.lastSpec);
    const stats=active?screen.coverage(advanced.results):null;
    box.hidden=!stats?.total;
    if(box.hidden)return;
    const count=stats.checked+' / '+stats.total;
    const retry=stats.failed>0&&stats.checked===stats.total;
    const button=box.querySelector('button'),status=box.querySelector('output');
    const parts=[count+' '+tr('BAG buildings checked','BAG-panden gecontroleerd','BAG-Gebäude geprüft')];
    if(stats.comparable)parts.push(tr(
      `${stats.indicativeRoom} of ${stats.comparable} comparable buildings below the mapped storey limit (3DBAG estimate)`,
      `${stats.indicativeRoom} van ${stats.comparable} vergelijkbare panden onder het maximum aantal bouwlagen (3DBAG-schatting)`,
      `${stats.indicativeRoom} von ${stats.comparable} vergleichbaren Gebäuden unter der Geschossgrenze (3DBAG-Schätzung)`));
    if(stats.checked>stats.comparable)parts.push((stats.checked-stats.comparable)+' '+tr('without a conclusive storey comparison','zonder eenduidige vergelijking van het aantal bouwlagen','ohne eindeutigen Geschossvergleich'));
    if(stats.failed)parts.push(stats.failed+' '+tr('with a source error','met een bronfout','mit Quellenfehler'));
    status.textContent=parts.join(' · ');
    button.hidden=!heightBatch&&!retry&&stats.total===stats.checked;
    button.textContent=heightBatch?tr('Stop height checks','Hoogtecontrole stoppen','Höhenprüfung stoppen'):retry?
      tr('Retry unavailable height sources','Niet-beschikbare hoogtebronnen opnieuw proberen','Fehlende Höhenquellen erneut abrufen'):
      tr('Check heights for all candidates','Controleer hoogtematen voor alle kandidaten','Höhenangaben für alle Kandidaten prüfen');
    button.onclick=heightBatch?()=>{stopHeightBatch();showResults(advanced.lastSpec);}:checkAllHeights;
  }
  async function checkAllHeights(){
    if(heightBatch||advanced.busy||!window.PlanViewHeightScreen?.applies(advanced.lastSpec))return;
    const abort=new AbortController();heightBatch=abort;
    const results=advanced.results,spec=advanced.lastSpec;
    updateHeightBatch();
    try{
      await window.PlanViewHeightScreen.checkCandidates(results,spec,abort.signal,{rulesLimit:6,onProgress:()=>{updateHeightBatch();if(!abort.signal.aborted&&advanced.results===results)showResults(spec);}});
    }catch(error){
      if(!abort.signal.aborted)console.warn('Height checks failed',error);
    }finally{
      if(heightBatch===abort){heightBatch=null;showResults(spec);}
    }
  }
  function updateResearchState(){
    updateHeightBatch();
    const badge=$('search-results-count');
    if(badge){
      const counted=advanced.hasSearched && (advanced.results.length>0 ||
        advanced.resultProgress?.phase==='complete' && advanced.resultProgress.reason==='no-match');
      badge.hidden=!counted;
      badge.textContent=counted?String(advanced.results.length):'';
    }
    const empty=$('pv-research-empty');if(!empty)return;
    const visible=advanced.results.filter(resultVisible);
    const outcomeVisible=$('journey-coverage') && !advanced.busy && advanced.resultProgress?.reason;
    empty.hidden=visible.length>0||(!advanced.results.length&&!!outcomeVisible);
    const title=advanced.busy?tr('Screening in progress','Kaartcontrole loopt','Kartenprüfung läuft'):advanced.results.length?tr('No results in this filter','Geen resultaten in dit filter','Keine Treffer in diesem Filter'):advanced.hasSearched?tr('No candidates returned','Geen kandidaten gevonden','Keine Kandidaten zurückgegeben'):tr('Your results will appear here','Je resultaten verschijnen hier','Hier erscheinen deine Treffer');
    const copy=advanced.busy?tr('Results appear as sampled points are checked. You can stop the search; any shown results remain partial.','Resultaten verschijnen terwijl steekproefpunten worden gecontroleerd. Je kunt stoppen; getoonde resultaten blijven onvolledig.','Treffer erscheinen während der Stichprobenprüfung. Du kannst abbrechen; angezeigte Ergebnisse bleiben dann unvollständig.'):advanced.results.length?tr('Choose All to see the other candidates. A filter is not a complete assessment of available sites.','Kies Alle voor de andere kandidaten. Een filter is geen volledige beoordeling van beschikbare locaties.','Wähle Alle, um die übrigen Kandidaten zu sehen. Ein Filter ist keine vollständige Standortprüfung.'):advanced.hasSearched?tr('Review the search status and adjust the request or area. This is a sampled search, not a complete parcel inventory.','Bekijk de zoekstatus en pas de vraag of het gebied aan. Dit is een steekproef, geen volledige percelenlijst.','Prüfe den Suchstatus und passe Anfrage oder Gebiet an. Die Suche nutzt Stichproben und ist kein vollständiges Flurstücksverzeichnis.'):tr('Describe the site you need or use manual criteria in Request.','Beschrijf je locatie of gebruik handmatige criteria bij Vraag.','Beschreibe den gesuchten Standort oder nutze die manuellen Kriterien unter Anfrage.');
    empty.innerHTML=`<strong>${safe(title)}</strong><p>${safe(copy)}</p>`;
    $('advanced-results-view').setAttribute('aria-busy',String(advanced.busy));
  }
  function translateResearchPanel(){
    const panel=$('advanced-panel');
    panel.setAttribute('aria-label',tr('Research workspace','Onderzoeksruimte','Recherchebereich'));
    const heading=panel.querySelector('.advanced-heading h2');heading.textContent=tr('Research','Onderzoek','Recherche');heading.dataset.pvManaged='';
    const labels={request:tr('Request','Vraag','Anfrage'),results:tr('Results','Treffers','Treffer'),history:tr('History','Geschiedenis','Verlauf')};
    for(const button of panel.querySelectorAll('[data-search-tab]'))button.querySelector('.pv-research-tab-label').textContent=labels[button.dataset.searchTab];
    panel.querySelector('.pv-search-tabs').setAttribute('aria-label',tr('Research views','Onderzoeksweergaven','Rechercheansichten'));
    $('advanced-close').setAttribute('aria-label',tr('Close research','Onderzoek sluiten','Recherche schließen'));
    if($('pv-clear-search'))$('pv-clear-search').textContent=tr('Reset current search','Huidige zoekopdracht wissen','Aktuelle Suche zurücksetzen');
    if($('pv-research-footer-note'))$('pv-research-footer-note').textContent=tr('Reset clears the request, results and marked area. History and saved cases stay.','Wissen verwijdert vraag, resultaten en markering. Geschiedenis en dossiers blijven.','Zurücksetzen löscht Anfrage, Treffer und Markierung. Verlauf und Fälle bleiben erhalten.');
    renderHistory($('advanced-history-view'));updateResearchState();renderBackendStatus();
  }
  function initResearchPanel(){
    const panel=$('advanced-panel'),tabs=panel.querySelector('.pv-search-tabs'),request=$('advanced-current-view'),history=$('advanced-history-view');
    panel.classList.add('pv-research-panel');
    tabs.dataset.pvManaged='';
    tabs.innerHTML=[['request','advanced-current-view'],['results','advanced-results-view'],['history','advanced-history-view']].map(([tab,id])=>`<button type="button" id="research-tab-${tab}" role="tab" aria-controls="${id}" aria-selected="${tab==='request'}" data-search-tab="${tab}"><span class="pv-research-tab-label"></span>${tab==='results'?'<span id="search-results-count" hidden></span>':tab==='history'?'<span id="search-history-count">0</span>':''}</button>`).join('');
    const results=document.createElement('div');results.id='advanced-results-view';results.className='advanced-results-view';results.hidden=true;results.innerHTML='<div id="pv-research-empty" class="pv-research-empty" data-pv-managed></div><div id="pv-height-batch" hidden data-pv-managed><output aria-live="polite"></output><button type="button" class="pv-button"></button></div>';results.append($('advanced-results'));history.before(results);
    for(const [tab,view] of [['request',request],['results',results],['history',history]]){view.setAttribute('role','tabpanel');view.setAttribute('aria-labelledby',`research-tab-${tab}`);}
    history.dataset.pvManaged='';
    const status=$('advanced-status');status.classList.add('pv-research-status');tabs.after(status);
    // Remove the second result/history renderer entirely; state remains in advanced.
    $('search-results-dock')?.remove();$('search-dock-reopen')?.remove();
    tabs.querySelectorAll('[data-search-tab]').forEach(button=>{
      button.onclick=()=>setSearchTab(button.dataset.searchTab);
      button.onkeydown=event=>{const order=['request','results','history'],index=order.indexOf(button.dataset.searchTab);let next;if(event.key==='ArrowRight')next=order[(index+1)%3];else if(event.key==='ArrowLeft')next=order[(index+2)%3];else if(event.key==='Home')next=order[0];else if(event.key==='End')next=order[2];if(next){event.preventDefault();setSearchTab(next);$('research-tab-'+next).focus();}};
    });
    // interface.js adds existing manual/cancel/reset controls in its load handler.
    requestAnimationFrame(()=>{
      const footer=document.createElement('footer');footer.className='pv-research-footer';footer.dataset.pvManaged='';
      const actions=document.createElement('div');actions.className='pv-research-footer-actions';
      for(const id of ['pv-cancel-search','pv-clear-search'])if($(id))actions.append($(id));
      footer.append(actions);const note=document.createElement('p');note.id='pv-research-footer-note';note.className='pv-research-note';footer.append(note);panel.append(footer);
      translateResearchPanel();
    });
    setSearchTab('request');translateResearchPanel();
  }
  function historyCriteria(item){
    const spec=item.criteria;
    if(!spec||!item.query||item.query==='Manual criteria')return spec;
    const previous=spec.siteCriteria||{};
    // Only upgrade fields that this version of the editor could not store.
    // Current explicit edits, including turning off a suggested filter, win.
    if('requireExistingBuilding' in previous&&'excludeMappedCamping' in previous)return spec;
    const parsed=searchCore.parseSiteCriteria(item.query).siteCriteria,siteCriteria={...previous};
    for(const key of ['requireExistingBuilding','excludeMappedCamping'])if(!(key in previous))siteCriteria[key]=parsed[key];
    const unsupported=(spec.unsupported||[]).filter(note=>!(siteCriteria.excludeMappedCamping&&note===campingParcelCode)&&!obsoleteParcelNote(note,siteCriteria));
    return {...spec,siteCriteria,unsupported};
  }
  function restoreHistory(index,repeat=false){
    const item=advanced.history[index];if(!item||advanced.busy)return;
    advanced.pending=null;
    if(item.province)selectProvince(item.province);
    if(item.municipality&&item.municipality!=='all'){
      const municipality=state.region?.municipalities.find(m=>m.code===item.municipality);
      if(municipality)setMunicipalitySelection(municipality);
    }
    $('advanced-query').value=item.query==='Manual criteria'?'':item.query;
    const criteria=historyCriteria(item);
    if(criteria)window.dispatchEvent(new CustomEvent('planview-criteria-ready',{detail:{spec:criteria,restored:true}}));
    $('advanced-scope-select').value=item.scope||'view';
    const b=item.bounds,bounds=Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)?L.latLngBounds([b[0],b[1]],[b[2],b[3]]):null;
    if(bounds&&item.scope==='drawn')setBounds(bounds);
    else{
      if(advanced.bounds){if(advanced.rectangle)state.map.removeLayer(advanced.rectangle);advanced.rectangle=null;advanced.bounds=null;$('advanced-clear-area').hidden=true;$('advanced-scope-select').querySelector('[value="drawn"]').disabled=true;}
      if(bounds&&item.scope==='view')state.map.fitBounds(bounds,{animate:false});
    }
    $('advanced-scope-label').textContent=item.scopeName||tr('Current map view','Huidige kaartweergave','Aktueller Kartenausschnitt');
    setSearchTab('current');setOpen(true);$('advanced-run').focus();
    if(repeat&&criteria){
      const scope=selectedScope(item.query);
      // A fitted Leaflet viewport can be larger than the original search box.
      if(scope&&!scope.error&&item.scope==='view'&&bounds)scope.bounds=bounds;
      return runSearch({...criteria,queryText:item.query},{query:item.query,scope});
    }
    $('advanced-status').textContent=tr('Previous search restored. Review it and run again to refresh current map data.','Vorige zoekopdracht hersteld. Start opnieuw om de kaartgegevens te vernieuwen.','Vorherige Suche geladen. Erneut starten, um aktuelle Kartendaten zu prüfen.');
    if(repeat)return runSearch();
  }
  function rememberSearch(query,scope,progress){
    if(!query||!scope||!progress)return;
    const incomplete=progress.reason==='sources'||progress.reason==='point-errors'||progress.proximityCoverage?.complete===false;
    const regular=progress.phase==='complete'&&['results','no-match','context-empty','sample-empty','sources','point-errors'].includes(progress.reason);
    if(!regular&&!(progress.phase==='failed'&&progress.reason==='sources'))return;
    const mode=$('advanced-scope-select').value,b=mode==='drawn'?advanced.bounds:scope.bounds;
    const item={query,criteria:advanced.lastSpec,scope:mode,scopeName:scope.name||$('advanced-scope-label').textContent,
      bounds:b?[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()]:null,province:state.province,municipality:state.municipality,createdAt:new Date().toISOString(),
      outcome:incomplete?'incomplete':'complete',count:incomplete&&!advanced.results.length?null:advanced.results.length};
    advanced.history=[item,...advanced.history.filter(old=>old.query!==query||old.scope!==item.scope)].slice(0,20);
    try{(window.PlanViewAccountStorage||localStorage).setItem('planview-search-history',JSON.stringify(advanced.history));}catch{}
    renderHistory($('advanced-history-view'));
  }

  let releaseDrawClick;
  function exitDrawing(){
    const session=advanced.drawSession;
    clearTimeout(releaseDrawClick);
    advanced.suppressClick=false;
    advanced.autoRunAfterDraw=false;
    advanced.drawing=false;
    if(!session)return;
    advanced.drawSession=null;
    for(const handler of session.disabled)handler.enable();
    $('map').classList.remove('drawing-area');
    $('advanced-draw').classList.remove('active');
    $('pv-draw')?.setAttribute('aria-pressed','false');
    $('advanced-draw-hint')?.remove();
    if(advanced.preview){state.map.removeLayer(advanced.preview);advanced.preview=null;}
    advanced.start=null;
    publishDrawing(session,0,'');
  }
  function cancelDrawing({restore=false}={}){
    const session=advanced.drawSession;
    exitDrawing();
    if(!session)return;
    // Keep an existing completed area and draft intact when cancelling a replacement.
    if(restore&&session.fromSearch)setOpen(true);
  }
  function publishDrawing(session,step,message){
    const hint=$('advanced-draw-hint');
    if(hint)hint.textContent=message;
    window.dispatchEvent(new CustomEvent('planview-drawing-change',{detail:{
      drawing:advanced.drawing,fromSearch:session.fromSearch,step,message
    }}));
  }
  function drawingHint(tooSmall=false){
    const session=advanced.drawSession;
    if(!session)return;
    const message=!session.tap
      ?tr('Drag a rectangle on the map','Teken een rechthoek op de kaart','Rechteck auf der Karte ziehen')
      :tooSmall?tr('Tap further diagonally away','Tik verder schuin tegenover de eerste hoek','Tippe weiter diagonal von der ersten Ecke entfernt')
      :advanced.start?tr('Tap the opposite corner','Tik op de tegenoverliggende hoek','Gegenüberliegende Ecke antippen')
      :tr('Tap the first corner','Tik op de eerste hoek','Erste Ecke antippen');
    const next=advanced.autoRunAfterDraw?tr(' · Search continues automatically',' · Zoeken gaat automatisch verder',' · Suche geht automatisch weiter'):'';
    publishDrawing(session,advanced.start?2:1,message+next);
  }
  function setBounds(bounds){advanced.bounds=bounds;if(advanced.rectangle)state.map.removeLayer(advanced.rectangle);advanced.rectangle=L.rectangle(bounds,{color:'#68f3c6',weight:2,dashArray:'7 5',fillColor:'#71e2bd',fillOpacity:.1,interactive:false}).addTo(state.map);$('advanced-clear-area').hidden=false;const option=$('advanced-scope-select').querySelector('[value="drawn"]');option.disabled=false;$('advanced-scope-select').value='drawn';$('advanced-scope-label').textContent=tr('Marked area · select again to change','Gemarkeerd gebied · opnieuw kiezen om te wijzigen','Markierter Bereich · zum Ändern erneut wählen');}
  async function startDrawing(autoRun=false){
    if(advanced.drawing){cancelDrawing({restore:true});return;}
    if(state.perspective)await togglePerspective();
    if(state.perspective||$('perspective-toggle')?.disabled){
      $('advanced-status').textContent=tr('Wait for the 2D map before marking an area.','Wacht op de 2D-kaart voordat je een gebied markeert.','Warte mit der Markierung auf die 2D-Karte.');
      return;
    }
    // Keep one input method through rotation. A touch user can pan between taps.
    const tap=touchWorkspace();
    const session={tap,fromSearch:advanced.open,disabled:[]};
    setOpen(false);
    advanced.drawSession=session;
    advanced.autoRunAfterDraw=autoRun;
    advanced.drawing=true;
    advanced.suppressClick=false;
    for(const handler of tap?[state.map.doubleClickZoom]:[state.map.dragging,state.map.doubleClickZoom]){
      if(handler.enabled()){handler.disable();session.disabled.push(handler);}
    }
    $('map').classList.add('drawing-area');
    $('advanced-draw').classList.add('active');
    $('pv-draw')?.setAttribute('aria-pressed','true');
    const hint=document.createElement('div');
    hint.id='advanced-draw-hint';hint.className='advanced-draw-hint';hint.setAttribute('role','status');
    $('map').appendChild(hint);
    drawingHint();
  }
  function finishDrawing(point){
    const a=state.map.latLngToContainerPoint(advanced.start),b=state.map.latLngToContainerPoint(point);
    const valid=Math.abs(a.x-b.x)>=16&&Math.abs(a.y-b.y)>=16;
    const {tap}=advanced.drawSession;
    if(tap&&!valid){drawingHint(true);return;}
    const start=advanced.start,autoRun=advanced.autoRunAfterDraw;
    exitDrawing();
    // Only desktop mouseup may generate a second, synthetic map click.
    // The next real mousedown clears the guard immediately.
    if(!tap){
      advanced.suppressClick=true;
      releaseDrawClick=setTimeout(()=>{advanced.suppressClick=false;},200);
    }
    if(valid){
      advanced.pending=null;
      setBounds(L.latLngBounds(start,point));
      $('advanced-status').textContent=tr('Area marked. Review your search criteria.','Gebied gemarkeerd. Controleer je zoekcriteria.','Bereich markiert. Prüfe deine Suchkriterien.');
    }else $('advanced-status').textContent=tr('Drag a larger rectangle to choose an area.','Teken een grotere rechthoek.','Ziehe ein größeres Rechteck auf.');
    setOpen(true,{tab:'request'});
    if(valid&&autoRun)runSearch();
  }
  function initDrawing(){
    window.addEventListener('planview-view-change',event=>{
      if(advanced.drawing&&event.detail.view!=='explore')cancelDrawing();
    });
    window.addEventListener('planview-mobile-map',()=>cancelDrawing());
    window.addEventListener('planview-language-change',()=>drawingHint());
    // Leaflet does not receive mouseup outside its container. Never leave a
    // half-finished desktop drag holding the pan and double-click handlers.
    const interruptDrag=()=>{
      if(advanced.start&&!advanced.drawSession.tap)cancelDrawing({restore:true});
    };
    window.addEventListener('mouseup',interruptDrag);
    window.addEventListener('blur',interruptDrag);
    state.map.on('click',e=>{
      if(!advanced.drawSession?.tap)return;
      if(advanced.start){finishDrawing(e.latlng);return;}
      advanced.start=e.latlng;
      advanced.preview=L.circleMarker(e.latlng,{radius:6,color:'#087f70',fillOpacity:1,interactive:false}).addTo(state.map);
      drawingHint();
    });
    state.map.on('mousedown',e=>{
      advanced.suppressClick=false;
      if(!advanced.drawing||advanced.drawSession.tap||e.originalEvent?.button>0)return;
      advanced.start=e.latlng;
      if(advanced.preview)state.map.removeLayer(advanced.preview);
      advanced.preview=L.rectangle([e.latlng,e.latlng],{color:'#68f3c6',weight:2,dashArray:'7 5',fillColor:'#71e2bd',fillOpacity:.12,interactive:false}).addTo(state.map);
    });
    state.map.on('mousemove',e=>{
      if(advanced.start&&!advanced.drawSession.tap)advanced.preview.setBounds(L.latLngBounds(advanced.start,e.latlng));
    });
    state.map.on('mouseup',e=>{
      if(advanced.start&&!advanced.drawSession.tap)finishDrawing(e.latlng);
    });
  }
  function selectedMunicipality(query=''){
    const named=state.region?.municipalities.find(item=>new RegExp(`\\b${item.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(query));
    const chosen=state.region?.municipalities.find(item=>item.code===state.municipality);
    const center=state.map?.getCenter(),inView=state.map?.getZoom()>=11&&center&&municipalityAt(center);
    const municipality=named||chosen||inView||null;
    if(municipality&&municipality.code!==state.municipality)setMunicipalitySelection(municipality);
    return municipality;
  }
  function selectedScope(query=''){
    const choice=$('advanced-scope-select').value,location=searchCore.queryLocation(query,state.region);
    if(location?.error==='excluded')return {error:tr('This search cannot exclude '+location.names[0]+'. Select the area to include and remove the exclusion.','Deze zoekopdracht kan '+location.names[0]+' niet uitsluiten. Kies het gewenste gebied en verwijder de uitsluiting.','Diese Suche kann '+location.names[0]+' nicht ausschließen. Wähle das gewünschte Gebiet und entferne den Ausschluss.')};
    if(location?.error==='radius')return {error:tr('Mark the desired area around '+location.names[0]+' on the map and remove the place reference.','Markeer het gewenste gebied rond '+location.names[0]+' op de kaart en verwijder de plaatsnaam.','Markiere das gewünschte Gebiet um '+location.names[0]+' auf der Karte und entferne den Ortsbezug.')};
    if(location?.error==='unresolved')return {error:tr('No search boundary found for '+location.names[0]+'. Specify the municipality instead.','Geen zoekgrens gevonden voor '+location.names[0]+'. Geef de gemeente op.','Keine Suchgrenze für '+location.names[0]+' gefunden. Gib die zugehörige Gemeinde an.')};
    if(location?.error==='type')return {error:tr(`The administrative type does not match ${location.names.join(', ')}. Choose the intended municipality or province.`,`Het gebiedstype past niet bij ${location.names.join(', ')}. Kies de bedoelde gemeente of provincie.`,`Der Gebietstyp passt nicht zu ${location.names.join(', ')}. Gewünschte Gemeinde oder Provinz auswählen.`)};
    if(location?.error)return {error:location.error==='ambiguous'?tr(`The place name is ambiguous (${location.names.join(', ')}). Choose the intended municipality or province.`,`De plaatsnaam is niet eenduidig (${location.names.join(', ')}). Kies de bedoelde gemeente of provincie.`,`Der Ortsname ist mehrdeutig (${location.names.join(', ')}). Gewünschte Gemeinde oder Provinz auswählen.`):tr('Your request names several search areas. Choose one municipality or province before searching.','Je vraag noemt meerdere zoekgebieden. Kies eerst één gemeente of provincie.','Deine Anfrage nennt mehrere Suchgebiete. Vor der Suche eine Gemeinde oder Provinz auswählen.')};
    const namedScope=location?{bounds:L.latLngBounds(boundsOf(location.place.bounds)),name:`${location.place.name} · ${tr('from your request','uit je vraag','aus deiner Anfrage')}`,geometry:location.place.geometry,[location.type]:location.place.code}:null;
    if(choice==='view'&&namedScope)return namedScope;
    let scope=null;
    if(choice==='drawn')scope=advanced.bounds?{bounds:advanced.bounds,name:tr('marked area','gemarkeerd gebied','markierter Bereich')}:null;
    else if(choice==='municipality'){const m=selectedMunicipality();scope=m?{bounds:L.latLngBounds(boundsOf(m.bounds)),name:m.name,municipality:m.code,geometry:m.geometry}:null;}
    else if(choice==='province'){const province=selectedProvince();scope=province?{bounds:L.latLngBounds(boundsOf(province.bounds)),name:province.name,province:province.code,geometry:province.geometry}:null;}
    else if(choice==='country')scope={bounds:L.latLngBounds(REGION_BOUNDS),name:tr('Netherlands · all 12 provinces','Nederland · alle 12 provincies','Niederlande · alle 12 Provinzen')};
    else {
      const perspective=state.perspective&&state.perspectiveReady;
      const view=perspective?state.perspectiveMap.getBounds():state.map.getBounds();
      // Leaflet expects latitude first. MapLibre's array representation is longitude first.
      const bounds=perspective?L.latLngBounds([view.getSouth(),view.getWest()],[view.getNorth(),view.getEast()]):view;
      scope={bounds,perspective,name:tr('Current map view','Huidige kaartweergave','Aktueller Kartenausschnitt')};
    }
    if(!location||!scope)return scope;
    const compatible=location.type==='municipality'?scope.municipality===location.place.code:scope.province===location.place.code||scope.municipality&&state.region.municipalities.find(m=>m.code===scope.municipality)?.province===location.place.code;
    if(!compatible)return {error:tr(`Your request names ${location.place.name}, but the selected search area is ${scope.name}. Select that municipality/province, or choose Current map view to use the place in your request.`,`Je vraag noemt ${location.place.name}, maar het gekozen zoekgebied is ${scope.name}. Selecteer die gemeente/provincie, of kies Huidige kaartweergave om de plaats uit je vraag te gebruiken.`,`Deine Anfrage nennt ${location.place.name}, ausgewählt ist aber ${scope.name}. Wähle die passende Gemeinde/Provinz oder Aktueller Kartenausschnitt, um den Ort aus der Anfrage zu verwenden.`)};
    return scope;
  }
  function wantsMarkedArea(query){return /\b(marked|selected|drawn) (?:map )?area\b|\bmarkierte[nmrs]? (?:gebiete?s?|bereiche?s?)\b|\bgemarkeerd(?:e)? gebied\b/i.test(query);}
  function inScope(p,scope){return scope.bounds.contains([p.lat,p.lng])&&inNetherlands(p)&&(!scope.municipality||municipalityAt(p)?.code===scope.municipality)&&(!scope.province||geometryContains(scope.geometry,p));}
  function sampleGrid(scope,rows=8,cols=8){const bounds=scope.bounds,out=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const p={lat:bounds.getSouth()+(r+.5)/rows*(bounds.getNorth()-bounds.getSouth()),lng:bounds.getWest()+(c+.5)/cols*(bounds.getEast()-bounds.getWest())};if(inScope(p,scope))out.push(p);}return out;}
  function intersects(feature,p){const geo=geoToLatLng(feature);return Boolean(geo?.geometry&&['Polygon','MultiPolygon'].includes(geo.geometry.type)&&geometryContains(geo.geometry,p));}
  function envelopeInScope(item,scope){const p={lat:item.point[1],lng:item.point[0]};if(!scope.bounds.contains([p.lat,p.lng]))return false;return (!scope.municipality||municipalityAt(p)?.code===scope.municipality)&&(!scope.province||geometryContains(scope.geometry,p));}
  async function loadEnvelopeIndex(scope,status){
    if(!advanced.envelopeManifest){const response=await fetch('data/bouwvlakken/manifest.json',{cache:'no-cache'});if(!response.ok)throw new Error('Netherlands bouwvlak index unavailable');advanced.envelopeManifest=await response.json();}
    const size=advanced.envelopeManifest.tileDegrees,b=scope.bounds;
    const version=encodeURIComponent(advanced.envelopeManifest.indexVersion||advanced.envelopeManifest.retrieved);
    const keys=Object.keys(advanced.envelopeManifest.tiles).filter(key=>{const [row,col]=key.split('-').map(Number),south=row*size,west=col*size;return south<=b.getNorth()+.02&&south+size>=b.getSouth()-.02&&west<=b.getEast()+.02&&west+size>=b.getWest()-.02;});
    status.textContent=tr('Loading official Netherlands building envelopes…','Officiële bouwvlakken in Nederland laden…','Amtliche Baufenster in den Niederlanden laden…');
    if(keys.length>12){
      if(!advanced.envelopeOverview){advanced.envelopeOverview=await fetchDataJSON(`data/bouwvlakken/overview.json${advanced.envelopeManifest.compressedTiles?'.gz':''}?v=${version}`);}
      return advanced.envelopeOverview.filter(item=>envelopeInScope(item,scope));
    }
    for(let i=0;i<keys.length;i+=8){
      await Promise.all(keys.slice(i,i+8).map(async key=>{if(!advanced.envelopeTiles.has(key)){advanced.envelopeTiles.set(key,(await fetchDataJSON(`data/bouwvlakken/${key}.idx.json${advanced.envelopeManifest.compressedTiles?'.gz':''}?v=${version}`)).map(item=>({...item,tile:key})));}}));
    }
    for(const key of advanced.envelopeTiles.keys()){if(advanced.envelopeTiles.size<=24)break;if(!keys.includes(key))advanced.envelopeTiles.delete(key);}
    return keys.flatMap(key=>advanced.envelopeTiles.get(key)).filter(item=>item.point&&envelopeInScope(item,scope));
  }
  async function loadEnvelopeGeometry(item){
    if(!advanced.envelopeGeoTiles.has(item.tile)){
      const version=encodeURIComponent(advanced.envelopeManifest.retrieved);
      const request=fetchDataJSON(`data/bouwvlakken/${item.tile}.geo.json${advanced.envelopeManifest.compressedTiles?'.gz':''}?v=${version}`).then(rows=>new Map(rows));
      advanced.envelopeGeoTiles.set(item.tile,request);
      if(advanced.envelopeGeoTiles.size>4)advanced.envelopeGeoTiles.delete(advanced.envelopeGeoTiles.keys().next().value);
      request.catch(()=>advanced.envelopeGeoTiles.delete(item.tile));
    }
    const polygons=(await advanced.envelopeGeoTiles.get(item.tile)).get(`${item.plan}|${item.id}`);
    if(!polygons)return null;
    // The compact official extract is stored in Dutch RD metres; Leaflet uses WGS84.
    const rdToWgs=([x,y])=>{const dx=(x-155000)/100000,dy=(y-463000)/100000;
      const lat=52.15517440+(3235.65389*dy-32.58297*dx**2-.2475*dy**2-.84978*dx**2*dy-.0655*dy**3-.01709*dx**2*dy**2-.00738*dx+.0053*dx**4-.00039*dx**2*dy**3+.00033*dx**4*dy-.00012*dx*dy)/3600;
      const lng=5.38720621+(5260.52916*dx+105.94684*dx*dy+2.45656*dx*dy**2-.81885*dx**3+.05594*dx*dy**3-.05607*dx**3*dy+.01199*dy-.00256*dx**3*dy**2+.00128*dx*dy**4+.00022*dy**2-.00022*dx**2+.00026*dx**5)/3600;
      return [lng,lat];};
    const coordinates=polygons.map(poly=>poly.map(ring=>ring.map(rdToWgs)));
    return {type:polygons.length===1?'Polygon':'MultiPolygon',coordinates:polygons.length===1?coordinates[0]:coordinates};
  }
  async function parcelEnvelopes(parcel,plan,signal){
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    if(!advanced.envelopeManifest){const response=await fetch('data/bouwvlakken/manifest.json',{signal});if(!response.ok)throw Error('Envelope manifest');advanced.envelopeManifest=await response.json();}
    if(!advanced.envelopeSpatial){const response=await fetch('data/bouwvlakken/spatial-tiles.json',{signal});if(!response.ok)throw Error('Envelope spatial index');advanced.envelopeSpatial=await response.json();}
    const spatial=advanced.envelopeSpatial,manifest=advanced.envelopeManifest;
    if(spatial.retrieved!==manifest.retrieved)throw Error('Envelope spatial index is stale');
    const b=parcel.bbox,keys=Object.entries(spatial.tiles).filter(([,e])=>e[2]>=b[0]&&e[0]<=b[2]&&e[3]>=b[1]&&e[1]<=b[3]).map(([key])=>key),features=[];
    const version=encodeURIComponent(manifest.indexVersion||manifest.retrieved);let complete=keys.length<=12;
    for(const key of keys.slice(0,12)){
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      if(!advanced.envelopeTiles.has(key))advanced.envelopeTiles.set(key,(await fetchDataJSON(`data/bouwvlakken/${key}.idx.json${manifest.compressedTiles?'.gz':''}?v=${version}`)).map(item=>({...item,tile:key})));
      const rows=advanced.envelopeTiles.get(key).filter(item=>item.plan===plan);
      for(const item of rows){
        if(!item.point){complete=false;continue;}
        const geometry=await loadEnvelopeGeometry(item);if(geometry)features.push({type:'Feature',id:item.id,properties:{identificatie:item.id,plangebied:plan},geometry});else complete=false;
      }
    }
    return {features,complete,sourceUpdated:manifest.sourceUpdated,sourceUrl:manifest.sourcePage,sourceId:plan};
  }
  async function previewMap(scope,ticket,status){
    const points=sampleGrid(scope,3,3).slice(0,6);status.textContent=tr('Reading sample plan areas in this map view…','Voorbeeldplangebieden op de kaart lezen…','Beispiel-Plangebiete auf der Karte prüfen…');
    const result=await Promise.allSettled(points.map(async p=>{const features=await fetchFeatures(PLAN_WMS,'enkelbestemming',p);const direct=features.filter(f=>intersects(f,p));const f=direct.length?choosePrimary(direct,p):null;return f?{designation:String(f.properties?.naam||'').slice(0,100),group:String(f.properties?.bestemmingshoofdgroep||'').slice(0,40)}:null;}));
    if(ticket!==advanced.ticket)return null;
    return [...new Map(result.filter(x=>x.status==='fulfilled'&&x.value).map(x=>[`${x.value.group}:${x.value.designation}`,x.value])).values()].slice(0,6);
  }
  function haversine(a,b){const rad=Math.PI/180,lat=(b.lat-a.lat)*rad,lng=(b.lng-a.lng)*rad;const h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lng/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)));}
  function closest(point,items){return searchCore.nearest(point,items);}
  function parcelDistanceKinds(spec){
    return ['industry','surface_water'].filter(kind=>spec.distanceRules?.[kind]?.minKm!=null||spec.distanceRules?.[kind]?.maxKm!=null);
  }
  function needsPlanAtPoint(spec){
    return !parcelDistanceKinds(spec).length||spec.groups.length>0||spec.excludeGroups.length>0||spec.statuses.length>0||spec.excludeStatuses.length>0||spec.requireEnvelope||spec.requireUnbuilt||spec.planningIntent?.checks?.length>0;
  }
  function contextNeeds(spec){return spec.nearCamping||spec.insideCamping||spec.nearTown||spec.nearFeatures.length>0||parcelDistanceKinds(spec).length>0||spec.avoidIndustry||spec.preferQuiet;}
  function mappedIndustryDataset(data,items,area){
    const features=items.filter(item=>item.geometry&&Array.isArray(item.extent)).map(item=>({
      id:item.id,name:item.name,type:item.type,source:item.source,url:item.sourceUrl,date:item.sourceDate,
      bbox:item.extent,geometry:item.geometry,point:item.point
    }));
    const extent=String(data.bbox||'').split(',').map(Number);
    // Only the requested rectangle was checked. Never certify a larger parcel buffer.
    const bbox=extent.map((n,i)=>i<2?Math.max(n,area[i]):Math.min(n,area[i]));
    const complete=Boolean(data.geometryFiles?.industry)&&features.length===items.length&&(items.length>0||data.counts?.industry>0);
    const tiles=bbox.length===4&&bbox.every(Number.isFinite)&&bbox[0]<bbox[2]&&bbox[1]<bbox[3]?[{bbox,complete}]:[];
    return {features,tiles,coverage:{checkedAt:data.retrieved}};
  }
  async function loadContextIndex(){
    try{
      const index=await fetchDataJSON('data/context/spatial-index.json.gz',{cache:'no-cache'});
      if(index.spatialVersion===1&&index.geometryFiles&&index.tiles&&index.counts)return index;
    }catch{/* Older releases have only the complete national index. */}
    return fetchDataJSON('data/netherlands_context.json.gz',{cache:'no-cache'});
  }
  function rememberContext(cache,key,value,limit){
    cache.delete(key);
    cache.set(key,value);
    while(cache.size>limit)cache.delete(cache.keys().next().value);
    return value;
  }
  async function contextGeometry(path,count){
    const cache=advanced.contextGeometryCache??=new Map();
    const request=rememberContext(cache,path,cache.get(path)||fetchDataJSON(path),16);
    try{
      const rows=await request;
      if(!Array.isArray(rows)||(count!=null&&rows.length!==count))throw Error('Incomplete context geometry');
      return rows;
    }catch(error){
      if(cache.get(path)===request)cache.delete(path);
      throw error;
    }
  }
  async function loadContext(scope,spec,status){
    if(!contextNeeds(spec))return {camping:[],towns:[],industry:[],roads:[],features:{},source:'none'};
    if(!spec.nearCamping&&!spec.insideCamping&&!spec.nearTown&&!spec.avoidIndustry&&!spec.preferQuiet&&
       !parcelDistanceKinds(spec).includes('industry')&&spec.nearFeatures.every(kind=>kind==='surface_water')){
      return {camping:[],towns:[],industry:[],roads:[],features:{station:[]},source:'PDOK TOP10NL'};
    }
    const bounds=scope.bounds,maxDistance=Math.max(...Object.values(spec.distanceRules||{}).flatMap(rule=>[rule.minKm||0,rule.maxKm||0]),...Object.values(spec.distanceKm||distanceDefaults));
    const latPadding=Math.max(.12,maxDistance/110+.025),lngPadding=Math.max(.12,maxDistance/(110*Math.cos(Math.min(89,bounds.getNorth()+latPadding)*Math.PI/180))+.025);
    const area=[bounds.getWest()-lngPadding,bounds.getSouth()-latPadding,bounds.getEast()+lngPadding,bounds.getNorth()+latPadding];
    const industryEnabled=parcelDistanceKinds(spec).includes('industry')||spec.avoidIndustry;
    const cacheKey=[spec.nearCamping,spec.insideCamping,spec.nearTown,industryEnabled,...spec.nearFeatures,...area].join(':');
    if(advanced.contextCache.has(cacheKey))return advanced.contextCache.get(cacheKey);
    status.textContent=tr('Checking official mapped places and surroundings…','Officiële plaatsen en omgeving controleren…','Amtlich erfasste Orte und Umgebung prüfen…');
    const data=advanced.contextData??=await loadContextIndex();
    const overlaps=box=>box[2]>=area[0]&&box[0]<=area[2]&&box[3]>=area[1]&&box[1]<=area[3];
    const inside=item=>overlaps(item.extent||[item.point.lng,item.point.lat,item.point.lng,item.point.lat]);
    async function objects(kind,fallback,enabled){
      if(!enabled)return [];
      const path=data.geometryFiles?.[kind],tiles=data.tiles?.[kind],count=data.counts?.[kind];
      if(!path){
        if(data.spatialVersion)throw Error('Missing context geometry');
        return fallback.filter(inside);
      }
      if(Array.isArray(tiles)&&tiles.every(t=>t.bbox?.length===4&&t.bbox.every(Number.isFinite)&&t.path&&Number.isInteger(t.count)&&t.count>0)&&
         tiles.reduce((n,t)=>n+t.count,0)===count){
        const selected=tiles.filter(t=>overlaps(t.bbox));
        if(selected.length<=12){
          try{
            const rows=[];
            for(let i=0;i<selected.length;i+=4){
              const batches=await Promise.all(selected.slice(i,i+4).map(t=>contextGeometry(t.path,t.count)));
              for(const batch of batches)for(const row of batch)if(inside(row[1]))rows.push(row);
            }
            // Restore source order so ties still resolve to the same object.
            return rows.sort((a,b)=>a[0]-b[0]).map(row=>row[1]);
          }catch{/* A missing or malformed tile must never masquerade as an empty area. */}
        }
      }
      return (await contextGeometry(path,count)).filter(inside);
    }
    const activeKinds=spec.nearFeatures.filter(kind=>kind!=='industry'&&kind!=='surface_water');
    const [camping,towns,industry,...featureItems]=await Promise.all([
      objects('camping',data.camping||[],spec.nearCamping||spec.insideCamping),
      objects('town',data.towns||[],spec.nearTown),
      objects('industry',data.industry||[],industryEnabled),
      ...activeKinds.map(kind=>objects(kind,data.features?.[kind]||[],true))
    ]);
    const industryDataset=industryEnabled?mappedIndustryDataset(data,industry,area):null;
    const context={camping,towns,industry,industryDataset,roads:[],features:Object.fromEntries(Object.keys(nearbyTypes).map(kind=>[kind,kind==='industry'?industry:activeKinds.includes(kind)?featureItems[activeKinds.indexOf(kind)]:[]])),source:'PDOK TOP10NL + ProRail',retrieved:data.retrieved};
    return rememberContext(advanced.contextCache,cacheKey,context,4);
  }
  function offsetPoint(p,km,bearing){const rad=bearing*Math.PI/180,lat=p.lat+km*Math.cos(rad)/111.2,lng=p.lng+km*Math.sin(rad)/(111.2*Math.cos(p.lat*Math.PI/180));return {lat,lng};}
  function spaced(items,max){if(items.length<=max)return items;const sorted=[...items].sort((a,b)=>a.point.lat-b.point.lat||a.point.lng-b.point.lng);return Array.from({length:max},(_,i)=>sorted[Math.floor(i*(sorted.length-1)/(max-1))]);}
  async function loadWaterContext(scope,spec,context,signal){
    if(!parcelDistanceKinds(spec).includes('surface_water'))return context;
    const rule=spec.distanceRules.surface_water,industryNear=spec.distanceRules.industry?.maxKm!=null;
    const anchors=industryNear?spaced(context.industry.filter(item=>inScope(item.point,scope)),24).map(item=>item.point):[];
    let water=null;
    try {water=await window.PlanViewSurfaceWater?.load(scope.bounds,{signal,anchors,maxKm:Math.max(rule.minKm||0,rule.maxKm||0)});}
    catch(error){if(signal.aborted)throw error;}
    return {...context,water};
  }
  // Sample BAG buildings in independent map cells. A building seed supplies a
  // location only. Zoning, cadastral boundaries and overlap are checked anew.
  async function sampleExistingBuildings(scope,signal){
    const bag=window.PlanViewParcelScreen,b=scope.bounds;
    const seeds=[],ids=new Set(),cells=[];
    const west=b.getWest(),south=b.getSouth(),width=b.getEast()-west,height=b.getNorth()-south;
    const divisions=Math.max(width,height)<.015?2:4;
    for(let row=0;row<divisions;row++)for(let col=0;col<divisions;col++){
      const cellWidth=width/divisions,cellHeight=height/divisions;
      // Test inside the chosen municipality, including cells crossing its
      // boundary. City-sized BAG windows can time out on the feature count.
      let centre=null;
      for(const [x,y] of [[.5,.5],[.25,.25],[.75,.75],[.25,.75],[.75,.25]]){
        const point={lng:west+cellWidth*(col+x),lat:south+cellHeight*(row+y)};
        if(inScope(point,scope)){centre=point;break;}
      }
      if(!centre)continue;
      const halfWidth=Math.min(cellWidth/4,.18/(111.2*Math.cos(centre.lat*Math.PI/180)));
      const halfHeight=Math.min(cellHeight/4,.18/111.2);
      cells.push([centre.lng-halfWidth,centre.lat-halfHeight,centre.lng+halfWidth,centre.lat+halfHeight]);
    }
    let unavailable=false;
    for(let offset=0;offset<cells.length;offset+=3){
      signal.throwIfAborted();
      const sampled=await Promise.allSettled(cells.slice(offset,offset+3).map(async bbox=>{
        const params=new URLSearchParams({bbox:bbox.join(','),limit:'16',f:'json'});
        const url=bag.endpoints.buildings+'/items?'+params;
        const load=ms=>fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(ms)])});
        let response;
        try{response=await load(10000);}
        catch(error){
          signal.throwIfAborted();
          if(error.name!=='TimeoutError')throw error;
          response=await load(14000);
        }
        if(!response.ok)throw new Error('BAG sample unavailable');
        const collection=await response.json();
        if(!Array.isArray(collection.features))throw new Error('Invalid BAG sample');
        const points=[];
        for(const feature of collection.features){
          const id=feature.properties?.identificatie||feature.id;
          if(!id||bag.isExistingBuildingStatus(feature.properties?.status)!==true)continue;
          const point=bag.geometry.interiorPoint(feature);
          if(point&&inScope(point,scope))points.push({point,bagSeedId:String(id)});
        }
        return spaced(points,4).map(({point,bagSeedId})=>({...point,bagSeedId}));
      }));
      signal.throwIfAborted();
      for(const cell of sampled){
        if(cell.status==='rejected'){unavailable=true;continue;}
        for(const point of cell.value)if(!ids.has(point.bagSeedId)){ids.add(point.bagSeedId);seeds.push(point);}
      }
    }
    return {seeds,unavailable};
  }
  function candidateAtPoint(point,spec,context){
    const insideSite=spec.insideCamping?context.camping.find(item=>point.lng>=item.extent[0]&&point.lng<=item.extent[2]&&point.lat>=item.extent[1]&&point.lat<=item.extent[3]&&geometryContains(item.geometry,point)):null;
    if(spec.insideCamping&&!insideSite)return null;
    const parcelKinds=parcelDistanceKinds(spec),pointKinds=spec.nearFeatures.filter(kind=>!parcelKinds.includes(kind));
    const camping=insideSite?{km:0,item:insideSite}:spec.nearCamping?closest(point,context.camping):null,town=spec.nearTown?closest(point,context.towns):null,road=spec.preferQuiet?closest(point,context.roads):null,nearFeatures=Object.fromEntries(pointKinds.map(kind=>[kind,closest(point,context.features[kind])]));
    for(const near of [camping,town,...Object.values(nearFeatures)])if(near)near.importedAt=context.retrieved;
    const distanceChecks=[...(spec.nearCamping?[['camping',camping]]:[]),...(spec.nearTown?[['town',town]]:[]),...pointKinds.map(kind=>[kind,nearFeatures[kind]])].map(([kind,near])=>({kind,...searchCore.checkDistance(near,spec.distanceRules[kind])}));
    if(distanceChecks.some(check=>!check.pass))return null;
    const distanceMissing=distanceChecks.filter(check=>check.uncertain).map(check=>`distance:${check.kind}`);
    if(spec.preferQuiet&&road&&road.km<.35)return null;
    return {point,envelopeSource:point.envelope||null,camping,town,industry:null,road,nearFeatures,distanceMissing};
  }
  function checkParcelDistances(candidate,spec,context,parcel){
    const distances={},distanceMissing=[...candidate.distanceMissing];
    for(const kind of parcelDistanceKinds(spec)){
      const geometry=parcel?.complete?parcel.geometry:null,source=window.PlanViewSurfaceWater;
      const result=(kind==='industry'?source?.assessMappedPolygons(context.industryDataset,geometry,spec.distanceRules[kind],{kind}):source?.assess(context.water,geometry,spec.distanceRules[kind]))||{status:'unknown',accuracy:'unavailable',km:null,reason:'distance-source-unavailable'};
      if(result.status==='fail')return null;
      if(result.status!=='pass')distanceMissing.push('distance:'+kind);
      distances[kind]=result;
    }
    return {...candidate,distances,distanceMissing,industry:distances.industry||null,nearFeatures:{...candidate.nearFeatures,...distances}};
  }
  function locateBuildingCandidate(candidate,evidence,scope,spec,context){
    const existing=evidence.buildings?.existing;
    if(existing?.present===false&&existing.complete)return null;
    const point=evidence.buildings?.representativeBuilding?.point;
    if(!point)return {...candidate,buildingLocationUnknown:true};
    if(!inScope(point,scope))return null;
    if(point.lat===candidate.point.lat&&point.lng===candidate.point.lng)return candidate;
    // Grid, distance ring and envelope centres can lie on the other side
    // of a zoning line. The building point becomes the single query location.
    const located=candidateAtPoint(point,spec,context);return located?{...located,discoveryLead:candidate.discoveryLead}:null;
  }
  function candidatePoints(scope,spec,context,envelopes=[],buildingSeeds=[]){
    const all=[],seen=new Set();const add=p=>{if(!inScope(p,scope))return;const key=`${p.lat.toFixed(5)}:${p.lng.toFixed(5)}`;if(!seen.has(key)){seen.add(key);all.push(p);}};
    if(spec.requireEnvelope){for(const item of spaced(envelopes.map(envelope=>({point:{lat:envelope.point[1],lng:envelope.point[0]},envelope})),3000))add({...item.point,envelope:item.envelope});}
    for(const seed of buildingSeeds)add(seed);
    const ordinaryKind=spec.nearFeatures.find(kind=>kind!=='industry'&&kind!=='surface_water');
    const anchorKind=spec.nearCamping?'camping':ordinaryKind||'town';
    const anchors=spec.insideCamping?spaced(context.camping,80):spec.nearCamping?spaced(context.camping,24):ordinaryKind?spaced(context.features[ordinaryKind]||[],24):spec.nearTown?spaced(context.towns,24):[];
    const waterRule=spec.distanceRules.surface_water,industryRule=spec.distanceRules.industry;
    if(waterRule?.maxKm!=null)for(const p of context.water?.seeds||[])add({...p,proximitySeed:true});
    if(industryRule?.maxKm!=null){
      for(const row of spaced(context.industry.filter(item=>inScope(item.point,scope)),24)){
        add({...row.point,proximitySeed:true});
        for(const bearing of [0,90,180,270])add({...offsetPoint(row.point,industryRule.maxKm*.6,bearing),proximitySeed:true});
      }
    }
    if(spec.insideCamping)for(const item of anchors){const [west,south,east,north]=item.extent;for(let row=0;row<5;row++)for(let col=0;col<5;col++){const p={lat:south+(row+.5)*(north-south)/5,lng:west+(col+.5)*(east-west)/5};if(geometryContains(item.geometry,p)){add(p);break;}}}
    if(anchors.length&&!spec.insideCamping){for(const anchor of anchors)add({...anchor.point,searchRing:0});const rule=spec.distanceRules[anchorKind],radius=rule.maxKm??Math.max(distanceDefaults[anchorKind],(rule.minKm||0)*1.8),floor=rule.minKm||0;const rings=[floor+(radius-floor)*.15,floor+(radius-floor)*.35,floor+(radius-floor)*.65,floor+(radius-floor)*.9].filter((km,i,all)=>km>.05&&all.findIndex(other=>Math.abs(other-km)<.05)===i);for(const km of rings)for(const bearing of [0,90,180,270,45,135,225,315])for(const anchor of anchors)add({...offsetPoint(anchor.point,km,bearing),searchRing:km});}
    for(const point of sampleGrid(scope,8,8))add(point);
    const eligible=all.map(point=>candidateAtPoint(point,spec,context)).filter(Boolean);
    if(spec.requireEnvelope)return [...spaced(eligible.filter(item=>item.envelopeSource),spec.insideCamping?18:60),...spaced(eligible.filter(item=>!item.envelopeSource),spec.insideCamping?6:20)].slice(0,spec.insideCamping?24:80);
    if(!spec.insideCamping&&eligible.some(row=>row.point.proximitySeed)){
      const ranked=eligible.filter(row=>row.point.proximitySeed||row.point.bagSeedId).map(row=>{
        const water=waterRule?.maxKm==null?0:window.PlanViewSurfaceWater?.candidatePointDistance(context.water,row.point);
        const industry=industryRule?.maxKm==null?0:closest(row.point,context.industry)?.km;
        const rank=Math.max((water??Infinity)/Math.max(.001,waterRule?.maxKm||.001),(industry??Infinity)/Math.max(.001,industryRule?.maxKm||.001));
        return {row,rank,water};
      });
      // Start on land near both polygons where possible. Points inside mapped water
      // can still have a qualifying land parcel. Only its BRK geometry decides.
      ranked.sort((a,b)=>(a.rank>1)-(b.rank>1)||(a.water===0&&waterRule?.maxKm!=null)-(b.water===0&&waterRule?.maxKm!=null)||a.rank-b.rank);
      const chosen=ranked.slice(0,68).map(entry=>entry.row),used=new Set(chosen);
      return chosen.concat(spaced(eligible.filter(row=>!used.has(row)),80-chosen.length));
    }
    if(anchors.length&&!spec.insideCamping){
      const bands=[...new Set(eligible.map(item=>item.point.searchRing).filter(Number.isFinite))],limit=80,perBand=Math.max(8,Math.floor((limit-8)/Math.max(1,bands.length)));
      const chosen=[...spaced(eligible.filter(item=>item.point.searchRing==null),8)];
      for(const band of bands)chosen.push(...spaced(eligible.filter(item=>item.point.searchRing===band),perBand));
      const seen=new Set(chosen);for(const item of spaced(eligible,limit))if(chosen.length<limit&&!seen.has(item)){chosen.push(item);seen.add(item);}
      return chosen.slice(0,limit);
    }
    if(anchors.length)return eligible.slice(0,24);
    if(buildingSeeds.length){
      const mapped=spaced(eligible.filter(candidate=>candidate.point.bagSeedId),56);
      return mapped.concat(spaced(eligible.filter(candidate=>!candidate.point.bagSeedId),80-mapped.length));
    }
    return eligible.slice(0,spec.insideCamping?24:80);
  }
  function scoreResult(r,spec){
    let score=50;
    if(r.status==='onherroepelijk')score+=8;
    if(r.envelope)score+=12;
    if(r.unbuilt)score+=10;
    if(spec.insideCamping&&r.camping)score+=18;
    if(spec.nearCamping&&r.camping)score+=Math.max(0,15-5*r.camping.km);
    if(spec.nearTown&&r.town)score+=Math.max(0,10-1.7*r.town.km);
    for(const kind of spec.nearFeatures){
      const near=r.nearFeatures?.[kind],max=spec.distanceRules[kind]?.maxKm;
      if(!Number.isFinite(near?.km)||near.status&&near.status!=='pass')continue;
      if(kind==='surface_water'||kind==='industry')score+=max===0?12:12*Math.max(0,1-near.km/max);
      else score+=Math.max(0,12-4*near.km);
    }
    if(spec.avoidIndustry&&spec.distanceRules.industry.maxKm==null&&r.industry?.status==='pass'&&Number.isFinite(r.industry.km))score+=Math.min(8,r.industry.km);
    if(spec.preferQuiet&&r.road)score+=Math.min(8,4*r.road.km);
    return Math.round(score);
  }
  function parcelDistanceText(kind,near){
    const parts=[tr(...nearbyTypes[kind].label)];
    const distance=near?.distanceM;
    if(Number.isFinite(distance)&&distance>=0&&['parcel-edge','upper-bound'].includes(near.accuracy)){
      const meters=distance===0?'0':distance<1?'< 1':Math.round(distance).toLocaleString(document.documentElement.lang);
      const measured=near.accuracy==='upper-bound'&&distance>0
        ?tr('at most ','hoogstens ','höchstens ')+(distance<1?'1':Math.ceil(distance).toLocaleString(document.documentElement.lang))+' m'
        :meters+' m';
      parts.push(measured);
      if(distance===0)parts.push(tr('The mapped areas touch or overlap','De kaartvlakken raken of overlappen elkaar','Die kartierten Flächen berühren oder überschneiden sich'));
    }else if(near?.coverageComplete&&near.reason==='complete-radius-clear'){
      parts.push(tr('No mapped object in the checked radius','Geen kaartobject binnen de gecontroleerde straal','Kein Kartenobjekt im geprüften Radius'));
    }else if(near?.status==='fail'&&near.coverageComplete&&!Number.isFinite(distance)){
      parts.push(tr('No mapped object within the required radius','Geen kaartobject binnen de vereiste straal','Kein Kartenobjekt im geforderten Radius'));
    }
    if(near?.item?.name||near?.item?.type)parts.push(near.item.name||near.item.type);
    if(near?.status==='unknown'||!near?.status)parts.push(tr('Criterion unresolved','Criterium nog open','Kriterium offen'));
    if(near?.status==='fail')parts.push(tr('Outside your requirement','Buiten je grenswaarde','Außerhalb deiner Vorgabe'));
    if(near?.coverageComplete===false)parts.push(tr('Partial map coverage','Gedeeltelijke kaartdekking','Kartendaten nur teilweise geprüft'));
    return parts.join(' · ');
  }
  function evidenceText(r,spec){const parts=[];if(spec.insideCamping&&r.camping)parts.push(`${tr('Inside mapped boundary','Binnen ingetekende grens','Innerhalb kartierter Grenze')} ${r.camping.item.name||''} · PDOK TOP10NL`);if(spec.nearCamping&&r.camping)parts.push(`${r.camping.km.toFixed(1)} km ${tr('to camping','tot camping','zum Campingplatz')}${r.camping.item.name?` ${r.camping.item.name}`:''}`);if(spec.nearTown&&r.town)parts.push(`${r.town.km.toFixed(1)} km ${tr('to town','tot plaats','zum Ort')}${r.town.item.name?` ${r.town.item.name}`:''}`);for(const kind of parcelDistanceKinds(spec))parts.push(parcelDistanceText(kind,r.distances?.[kind]));for(const kind of spec.nearFeatures){if(kind==='industry'||kind==='surface_water')continue;const near=r.nearFeatures[kind];if(!near){parts.push(tr('No mapped feature returned: ','Geen kaartobject teruggegeven: ','Kein Kartenobjekt geliefert: ')+tr(...nearbyTypes[kind].label));continue;}parts.push(`${near.km.toFixed(1)} km ${tr('to mapped','tot','zu erfasstem')} ${tr(...nearbyTypes[kind].label)}${near.item.name?` ${near.item.name}`:''} · ${near.item.source}`);}if(spec.preferQuiet)parts.push(r.road?`${r.road.km.toFixed(1)} km ${tr('to mapped major road · quiet unverified','tot hoofdweg · stilte niet geverifieerd','zur Hauptstraße · Ruhe ungeprüft')}`:tr('Major-road proxy unavailable · quiet unverified','Geen hoofdwegindicatie · stilte ongeverifieerd','Keine Straßenindikation · Ruhe ungeprüft'));return parts.join(' · ');}
  function bagEvidence(r,spec){
    if(!spec.nearbyHomes)return '';
    if(!r.bag)return tr('Nearby homes: BAG check pending for this candidate.','Woningen in de buurt: BAG-controle nog open.','Wohnhäuser im Umfeld: BAG-Prüfung für diesen Kandidaten offen.');
    if(r.bag.state==='error')return tr('Nearby homes: BAG service unavailable; criterion unverified.','Woningen in de buurt: BAG niet beschikbaar; criterium open.','Wohnhäuser im Umfeld: BAG nicht erreichbar; Kriterium ungeprüft.');
    return `${r.bag.count} ${tr('registered residential building footprints','geregistreerde woongebouwen','registrierte Wohngebäude')} ≤ ${spec.homeRadiusM} m · PDOK BAG${r.bag.partial?` · ${tr('incomplete response','onvolledig antwoord','unvollständige Antwort')}`:''}`;
  }
  async function nearbyResidentialBuildings(point,radiusM,ownId){
    const key=[point.lat,point.lng,radiusM,ownId||''].join(':');
    if(advanced.bagCache.has(key))return advanced.bagCache.get(key);
    const task=(async()=>{
      const latPad=radiusM/111000,lonPad=radiusM/(111000*Math.cos(point.lat*Math.PI/180));
      const bbox=[point.lng-lonPad,point.lat-latPad,point.lng+lonPad,point.lat+latPad].join(',');
      const response=await fetch(`https://api.pdok.nl/kadaster/bag/ogc/v2/collections/pand/items?bbox=${bbox}&limit=1000&f=json`,{signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw new Error(`BAG ${response.status}`);
      const data=await response.json();if(!Array.isArray(data?.features))throw new Error('BAG response missing features');
      const seen=new Set();let count=0;
      let partial=['numberReturned','numberMatched'].some(k=>k in data&&data[k]!==data.features.length)||
        (Array.isArray(data.links)?data.links.some(link=>!link?.rel||link.rel==='next'):'links' in data||!('numberMatched' in data));
      for(const feature of data.features){
        const p=feature?.properties||{},id=String(p.identificatie||feature?.id||'');
        if(ownId&&(id===String(ownId)||String(feature?.id||'')===String(ownId)))continue;
        if(id&&seen.has(id)){partial=true;continue;}
        if(id)seen.add(id);
        const g=feature?.geometry,polygons=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:null;
        if(!p.gebruiksdoel||!p.status||!Array.isArray(polygons)||!polygons.length||!polygons.every(rings=>
          Array.isArray(rings)&&rings.length&&rings.every(ring=>Array.isArray(ring)&&ring.length>=4&&
            ring.every(xy=>Array.isArray(xy)&&Number.isFinite(xy[0])&&Number.isFinite(xy[1])&&Math.abs(xy[0])<=180&&Math.abs(xy[1])<=90)&&
            ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1]))){partial=true;continue;}
        if(!/woonfunctie/i.test(String(p.gebruiksdoel))||!/in gebruik/i.test(String(p.status)))continue;
        const km=searchCore.geometryDistance(point,g);
        // A shared wall is not proof of identity. Without IDs a zero distance
        // cannot distinguish the candidate itself from an adjoining building.
        if(!Number.isFinite(km)||km===0&&(!ownId||!id)){partial=true;continue;}
        if(km<=radiusM/1000)count++;
      }
      return {state:'checked',count,partial};
    })();advanced.bagCache.set(key,task);try{return await task;}catch(error){advanced.bagCache.delete(key);throw error;}
  }
  async function checkNearbyHomes(ticket,spec,status){
    if(!spec.nearbyHomes||!advanced.results.length)return;
    const leads=advanced.results.slice(0,12);status.textContent=tr(`Checking nearby BAG homes for ${leads.length} candidates…`,`BAG-woningen bij ${leads.length} kandidaten controleren…`,`BAG-Wohngebäude bei ${leads.length} Kandidaten prüfen…`);
    for(let offset=0;offset<leads.length;offset+=3){
      await Promise.allSettled(leads.slice(offset,offset+3).map(async lead=>{
        const building=lead.parcelEvidence?.buildings?.representativeBuilding;
        const ownId=lead.point.bagSeedId||building?.bagId||building?.id;
        try{
          lead.bag=await nearbyResidentialBuildings(lead.point,spec.homeRadiusM,ownId);
          if(lead.bag.count>0){
            lead.missing=lead.missing.filter(x=>x!=='nearbyHomes');lead.review=lead.missing.length>0;
            lead.score=scoreResult(lead,spec)-(lead.review?20:0);
          }
        }catch{lead.bag={state:'error'};}
      }));
      if(ticket!==advanced.ticket)return;showResults(spec);
    }
    advanced.results=advanced.results.filter(lead=>!(lead.bag?.state==='checked'&&lead.bag.count===0&&!lead.bag.partial)).sort((a,b)=>Number(a.review)-Number(b.review)||b.score-a.score);
    showResults(spec);
  }
  function dsoEvidence(r){
    if(r.dsoLoading)return `<span class="pv-legal-check">${safe(tr('Stage 2 · checking DSO rules at this point…','Stap 2 · DSO-regels op dit punt controleren…','Stufe 2 · DSO-Regeln am Punkt werden geprüft…'))}</span>`;
    if(r.dsoError)return `<span class="pv-legal-check">${safe(tr('DSO rule check unavailable; inspect this point for sources.','DSO-regelcontrole niet beschikbaar; open de locatie.','DSO-Regelprüfung nicht verfügbar; Standort öffnen.'))}</span>`;
    if(!r.dso)return `<span class="pv-legal-check">${safe(tr('DSO: open this point to check current rules.','DSO: open dit punt voor actuele regels.','DSO: Punkt öffnen, um aktuelle Regeln zu prüfen.'))}</span>`;
    const instruments=r.dso.instruments||[],usable=instruments.filter(item=>!item.error),names=[...new Set(usable.flatMap(item=>[...(item.designations||[]).map(a=>a.name),...(item.areas||[]).map(a=>a.name)]))].filter(Boolean).slice(0,3);
    if(!usable.length)return `<span class="pv-legal-check">${safe(tr('DSO point details unavailable; open the lead to retry.','DSO-puntdetails niet beschikbaar; open de locatie opnieuw.','DSO-Punktdetails nicht verfügbar; Treffer zur erneuten Prüfung öffnen.'))}</span>`;
    return `<span class="pv-legal-check"><strong>${safe(r.dso.complete?tr('Stage 2 · DSO point check','Stap 2 · DSO-puntcontrole','Stufe 2 · DSO-Punktprüfung'):tr('Stage 2 · partial DSO point check','Stap 2 · gedeeltelijke DSO-puntcontrole','Stufe 2 · teilweise DSO-Punktprüfung'))}</strong>${safe(names.length?names.join(' · '):tr('Only broad regulation areas returned','Alleen algemene regelgebieden gevonden','Nur allgemeine Regelgebiete geliefert'))}<small>${safe(tr('Rule references found; permission still requires review.','Regelverwijzingen gevonden; toestemming nog beoordelen.','Regelverweise gefunden; Zulässigkeit weiter zu prüfen.'))}</small></span>`;
  }
  function parcelEvidenceText(r){
    const e=r.parcelEvidence;if(!e)return '';
    const lines=[],fmt=n=>Number(n).toLocaleString(document.documentElement.lang||'en',{maximumFractionDigits:1});
    if(e.parcel?.areaM2!=null)lines.push(`${tr('Parcel','Perceel','Grundstück')} ${e.parcel.label||e.parcel.id} · ${fmt(e.parcel.areaM2)} m²${e.parcel.areaMethod==='geometry'?' ≈':''}`);
    else lines.push(tr('Parcel unavailable · checks open','Perceel niet beschikbaar · controles open','Grundstück nicht verfügbar · Prüfungen offen'));
    if(e.envelope?.areaM2!=null)lines.push(`Bouwvlak ${e.envelope.complete?'≈':'≥'} ${fmt(e.envelope.areaM2)} m² · ${e.envelope.complete?'≈':'≥'} ${fmt(e.envelope.coveragePct)}%`);
    if(e.buildings?.coveragePct!=null)lines.push(`BAG ${e.buildings.complete?'≈':'≥'} ${fmt(e.buildings.coveragePct)}% · ${e.buildings.count} ${tr('buildings','gebouwen','Gebäude')}`);
    if(e.buildings?.existing?.present===true)lines.push(tr('BAG · existing building on parcel','BAG · bestaand pand op het perceel','BAG · Bestandsgebäude auf dem Grundstück'));
    if(e.camping?.intersects===false&&e.camping.complete)lines.push(tr('TOP10NL · no mapped campsite overlap','TOP10NL · geen overlap met een ingetekende camping','TOP10NL · keine Überschneidung mit einem kartierten Campingplatz'));
    else if(e.camping?.intersects===true)lines.push(tr('TOP10NL · mapped campsite overlaps this parcel','TOP10NL · ingetekende camping overlapt dit perceel','TOP10NL · kartierter Campingplatz überschneidet dieses Grundstück'));
    const campingSnapshot=e.camping?.source?.snapshotRetrievedAt;
    if(campingSnapshot&&Number.isFinite(Date.parse(campingSnapshot)))lines.push(tr('Camping map retrieved','Campingkaart opgehaald','Campingkarte abgerufen')+' '+new Date(campingSnapshot).toLocaleDateString(document.documentElement.lang||'en'));
    if(e.natura2000?.intersects===true)lines.push('Natura 2000 (NL) · '+tr('overlap','overlap','Überschneidung'));
    else if(e.natura2000?.minDistanceM!=null)lines.push(`Natura 2000 (NL) · ≈ ${fmt(e.natura2000.minDistanceM/1000)} km`);
    else if(e.natura2000?.distanceLowerBoundM!=null)lines.push(`Natura 2000 (NL) · ≥ ${fmt(e.natura2000.distanceLowerBoundM/1000)} km`);
    if(e.checkedAt)lines.push(tr('Checked','Gecontroleerd','Geprüft')+' '+new Date(e.checkedAt).toLocaleString(document.documentElement.lang||'en'));
    return `<span class="pv-parcel-evidence">${lines.map(line=>`<small>${safe(line)}</small>`).join('')}</span>`;
  }
  function parcelSourceLinks(r,kindFilter=null){
    const e=r.parcelEvidence||{};
    const sources=[['BRK · Kadaster',e.parcel?.source?.featureUrl||e.parcel?.source]];
    for(const [kind,near] of Object.entries(r.distances||{})){
      if(!near?.item?.url||!nearbyTypes[kind]||(kindFilter&&!kindFilter.includes(kind)))continue;
      sources.push([tr(...nearbyTypes[kind].label)+' · '+(near.item.name||near.item.type||near.item.id||'PDOK'),near.item.url]);
    }
    if(!kindFilter)sources.push(['Bouwvlak',e.envelope?.source],['BAG',e.buildings?.source],['TOP10NL · Camping',e.camping?.source],['Natura 2000 (NL)',e.natura2000?.source]);
    const links=sources.map(([label,source])=>{
      const url=typeof source==='string'?source:source?.url||source?.href;
      return url&&/^https:\/\/(?:api|service|www)\.pdok\.nl\//.test(url)?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(label)} ↗</a>`:'';
    }).join('');
    const dates=window.planviewContext?.sourceEvidence?.(resultCriteria(r))||'';
    return dates+(links?`<div class="pv-parcel-links">${links}</div>`:'');
  }
  function openResult(r,{reviewHeight=false,zoom=17}={}){
    let point={...r.point,searchEvidence:{pointFindings:window.PlanViewJourneyCore?.pointFindings(r,r.searchCriteria,{contains:geometryContains}),query:advanced.lastQuery||$('advanced-query').value,letter:window.PlanViewJourneyCore?.letter(advanced.results.indexOf(r)),group:r.group,status:r.status,missing:r.missing,parcelEvidence:r.parcelEvidence,environmentEvidence:r.environmentEvidence,searchCriteria:r.searchCriteria,distances:window.PlanViewJourneyCore?.snapshotDistances?.(r)||Object.fromEntries(Object.entries({...r.nearFeatures,camping:r.camping,town:r.town,road:r.road}).map(([kind,near])=>[kind,near?{km:near.km,name:near.item?.name,source:near.item?.source,accuracy:near.accuracy}:null])),industry:r.industry?{km:r.industry.km,name:r.industry.item?.name,source:r.industry.item?.source,accuracy:r.industry.accuracy}:null,review:r.review,checkedAt:r.checkedAt||new Date().toISOString()}};
    Object.assign(point.searchEvidence.distances,r.distances);
    if(r.distances?.industry)point.searchEvidence.industry=r.distances.industry;
    Object.assign(point.searchEvidence,{heightEvidence:r.heightEvidence,heightAssessment:r.heightAssessment,permitEvidence:r.permitEvidence,permitAssessment:r.permitAssessment,planningRuleEvidence:r.planningRuleEvidence,newBuildAssessment:r.newBuildAssessment,discoveryLead:r.discoveryLead,planningStatus:r.planningStatus,planningConflict:r.planningConflict});
    const building=window.PlanViewHeightScreen?.buildingFor(r);
    if(reviewHeight&&building?.point){
      const evidence=point.searchEvidence;
      // A different point on the same parcel has its own zoning, distances and overlays.
      if(point.lat!==building.point.lat||point.lng!==building.point.lng){
        point={...building.point,searchEvidence:{query:evidence.query,letter:evidence.letter,searchCriteria:r.searchCriteria,parcelEvidence:r.parcelEvidence}};
      }
      point.heightBuilding={bagId:building.bagId,point:building.point};
      point.heightPlan=r.sourceId;
      point.heightEvidence=r.heightEvidence;
      point.heightMultiple=r.parcelEvidence?.buildings?.existing?.count>1;
    }
    if(!point.heightBuilding&&r.envelope&&r.envelopeId&&r.sourceId){
      point.searchEnvelope={id:r.envelopeId,plan:r.sourceId,date:r.envelopeDate||'',status:r.envelopeStatus||'',sourceUpdated:advanced.envelopeManifest?.sourceUpdated||''};
    }
    navigateToPoint(point,zoom);
    selectPoint(point);
    if(window.PlanViewDesktop?.enabled)setOpen(false);else if(innerWidth>=1360&&advanced.open)setSearchTab('results');else setOpen(false);
    if(reviewHeight)window.planviewRulesSearch?.prepareHeightReview(point,evidence=>{
      if(!advanced.results.includes(r))return;
      r.heightEvidence=evidence;showResults(r.searchCriteria||advanced.lastSpec);
    });
  }
  function missingText(code){if(code.startsWith('environment:'))return window.PlanViewCriteriaUI?.text(code.slice(12))||code.slice(12);if(code.startsWith('site:'))return window.PlanViewCriteriaUI?.text(code.slice(5))||code.slice(5);if(code.startsWith('distance:'))return tr('precise distance to ','precieze afstand tot ','genauer Abstand zu ')+({camping:tr('campsite','camping','Campingplatz'),town:tr('town','plaats','Ort'),industry:tr('industry','industrie','Industrie')}[code.slice(9)]||tr(...nearbyTypes[code.slice(9)].label));return code==='bouwvlak'?tr('building envelope at this point','bouwvlak op dit punt','Baufenster am Prüfpunkt'):code==='unbuilt'?tr('no mapped building at this point','geen gebouw op dit punt','kein Gebäude am Prüfpunkt'):code==='quiet'?tr('quietness','rust','Ruhe'):code==='nearbyHomes'?tr('residential buildings nearby','woongebouwen in de buurt','Wohngebäude im Umfeld'):tr('other requested condition','andere gevraagde voorwaarde','weitere Suchbedingung');}
  function planningCardSummary(result,spec){
    if(!planningActive(spec))return '';
    const title=result.planningStatus==='negative'?result.planningConflict==='permit-history'?tr('Poor fit · requested grant not supported by matched history','Ongeschikt signaal · gevraagde vergunning niet onderbouwd door dossier','Schwacher Kandidat · gewünschte Genehmigung nicht im Verfahrensverlauf belegt'):tr('Poor fit · cited planning evidence conflicts','Ongeschikt signaal · bronbewijs botst','Schwacher Kandidat · Planbefunde widersprechen'):result.planningStatus==='supported'?tr('Supporting evidence · legal review open','Ondersteunend bewijs · juridische controle open','Stützender Befund · Rechtsprüfung offen'):tr('Planning evidence unresolved','Planbewijs onopgelost','Planbefunde ungeklärt');
    const check=result.heightAssessment,current=result.heightEvidence?.model?.estimatedStoreys,parts=[];
    if(check?.requiredStoreys!=null)parts.push(tr('Required total','Benodigd totaal','Benötigte Gesamtzahl')+' '+check.requiredStoreys);
    if(check?.limit!=null)parts.push(tr('Cited maximum','Bronmaximum','Quellenmaximum')+' '+check.limit);
    if(current!=null)parts.push(tr('Existing ≈','Bestaand ≈','Bestand ≈')+' '+current);
    return `<strong class="pv-planning-card-summary">${safe(title)}</strong>${parts.length?`<small>${safe(parts.join(' · '))}</small>`:''}${result.discoveryLead?`<small>${safe(result.discoveryLead.address||result.discoveryLead.title)} · ${safe(result.discoveryLead.phase)} · ${safe(tr('Historical notice; applicability and execution open','Historische publicatie; geldigheid en uitvoering open','Historische Bekanntmachung; Geltung und Ausführung offen'))}</small>`:''}`;
  }
  function onlyParcelDistances(spec){
    const kinds=parcelDistanceKinds(spec);
    return kinds.length>0&&!needsPlanAtPoint(spec)&&!planningActive(spec)&&!siteNeeds(spec)&&!environmentNeeds(spec)
      &&!spec.nearbyHomes&&!spec.preferQuiet&&!spec.insideCamping&&!spec.nearCamping&&!spec.nearTown
      &&spec.accommodationIntent!=='accommodation'&&!spec.unsupported?.length
      &&(spec.nearFeatures||[]).every(kind=>kinds.includes(kind));
  }
  function resultCriteria(r,spec=r.searchCriteria||advanced.lastSpec){
    return window.PlanViewJourneyCore?.evidence(spec,r,{contains:geometryContains,labels:key=>window.PlanViewCriteriaUI?.text(key)||key,parcel:window.PlanViewParcelScreen,environment:window.PlanViewEnvironmentScreen})||[];
  }
  function mapCriteriaMet(r,rows=resultCriteria(r)){
    return !r.review&&r.planningStatus!=='negative'&&rows.length>0&&rows.every(row=>row.status==='pass');
  }
  function resultVisible(r){
    return advanced.filter==='matches'?mapCriteriaMet(r):advanced.filter==='review'?!mapCriteriaMet(r):true;
  }
  function resultStatus(r,rows=resultCriteria(r)){
    const conflict=r.planningStatus==='negative'||rows.some(row=>row.status==='fail');
    const verdict=conflict?tr('Conflicting evidence','Tegenstrijdig bewijs','Widersprechende Befunde'):mapCriteriaMet(r,rows)
      ?tr('Map criteria met','Kaartcriteria voldaan','Kartenkriterien erfüllt')
      :tr('Checks open','Controles open','Prüfungen offen');
    const permission=tr('Permission unverified','Toestemming niet getoetst','Zulässigkeit offen');
    const date=new Date(r.checkedAt);
    const checked=Number.isFinite(date.getTime())?date.toLocaleString(document.documentElement.lang,{dateStyle:'short',timeStyle:'short'}):'';
    const progress=advanced.resultProgress;
    const partial=['sources','point-errors'].includes(progress?.reason)||['incomplete','stopped','failed'].includes(progress?.phase)||Object.values(r.distances||{}).some(item=>item?.coverageComplete===false);
    const source=partial?tr('Partial source coverage','Onvolledige brondekking','Quellen unvollständig'):tr('Map sample','Kaartsteekproef','Kartenstichprobe');
    const dso=r.dsoLoading?tr('Checking DSO','DSO controleren','DSO wird geprüft')
      :r.dsoError||r.dso&&!r.dso.instruments?.some(item=>!item.error)?tr('DSO unavailable','DSO niet beschikbaar','DSO nicht verfügbar')
      :r.dso?.complete?tr('DSO checked','DSO gecontroleerd','DSO geprüft')
      :r.dso?tr('Partial DSO','DSO deels','DSO teilweise')
      :r.sourceId?tr('DSO unchecked','DSO niet getoetst','DSO ungeprüft'):'';
    const open=rows.filter(row=>row.status==='unknown').map(row=>row.label);
    return {verdict:verdict+' · '+permission,source:[source,checked,dso].filter(Boolean).join(' · '),open};
  }
  function parcelDistanceCard(r,i,spec){
    const kinds=parcelDistanceKinds(spec),parcel=r.parcelEvidence?.parcel;
    const readings=kinds.map(kind=>r.distances?.[kind]);
    const passed=readings.filter(near=>near?.status==='pass').length;
    const summary=tr(`${passed} of ${kinds.length} distance requirements met`,`${passed} van ${kinds.length} afstandseisen bevestigd`,`${passed} von ${kinds.length} Abstandsvorgaben erfüllt`);
    const id=parcel?.label||parcel?.id;
    const title=id?tr('Parcel ','Perceel ','Flurstück ')+id:r.name||tr('Parcel candidate','Perceelkandidaat','Flurstückskandidat');
    const location=[r.municipality,Number.isFinite(parcel?.areaM2)?parcel.areaM2.toLocaleString(document.documentElement.lang)+' m²':null].filter(Boolean).join(' · ');
    const data=kinds.map((kind,index)=>{
      const rule=spec.distanceRules[kind];
      const format=km=>(km*1000).toLocaleString(document.documentElement.lang,{maximumFractionDigits:2})+' m';
      const limits=[rule.minKm!=null?'≥ '+format(rule.minKm):'',rule.maxKm!=null?'≤ '+format(rule.maxKm):''].filter(Boolean).join(' · ');
      return `<small class="advanced-context-evidence">${safe(parcelDistanceText(kind,readings[index]))} · ${safe(tr('Requirement','Grenswaarde','Vorgabe')+' '+limits)}</small>`;
    }).join('');
    const method=readings.some(near=>['parcel-edge','upper-bound'].includes(near?.accuracy))
      ?`<small>${safe(tr('Shortest distance between the mapped parcel and feature areas.','Kortste afstand tussen het perceelvlak en het kaartobject.','Kürzester Abstand zwischen kartiertem Flurstück und Objektfläche.'))}</small>`:'';
    const status=resultStatus(r,resultCriteria(r,spec));
    return `<button class="advanced-result ${r.review?'review-result':''}" type="button" data-smart-result="${i}"><span class="advanced-result-num">${i+1}</span><span><strong>${safe(title)}</strong>${location?`<small>${safe(location)}</small>`:''}<span class="pv-result-verdict">${safe(summary)}</span><small>${safe(status.verdict)}</small><small>${safe(status.source)}</small>${data}${method}</span></button>${parcelSourceLinks(r,kinds)}`;
  }
  function resultCard(r,i,spec){
    if(window.PlanViewDesktop?.enabled)return window.PlanViewDesktop.resultCard(r,i,spec);
    if(onlyParcelDistances(spec))return parcelDistanceCard(r,i,spec);
    const rows=resultCriteria(r,spec),status=resultStatus(r,rows),open=status.open;
    const coverage=window.PlanViewJourneyCore?.criteriaCount(rows,tr)||'';
    const detail=open.length?`${safe(tr('Still open','Nog te controleren','Weiterhin offen'))} · ${safe(open.join(' · '))}`:`${safe(r.group)}${r.envelope?' · bouwvlak':''}${r.unbuilt?' · no mapped building at point':''}`;
    return `<button class="advanced-result ${r.review?'review-result':''} ${r.planningStatus==='negative'?'negative-result':''}" type="button" data-smart-result="${i}"><span class="advanced-result-num">${i+1}</span><span><strong>${safe(r.name)}</strong><small>${safe(r.municipality||'Nederland')}${r.sourceId?' · '+safe(r.status)+' · '+safe(planTitle(r.sourceId)):''}</small>${planningCardSummary(r,spec)}<span class="pv-result-verdict">${safe(status.verdict)}</span><small>${safe(status.source)}</small>${coverage?`<small>${safe(coverage)}</small>`:''}<em>${detail}</em>${r.envelopeId?`<small class="advanced-envelope-source">${safe(tr('Official bouwvlak','Officieel bouwvlak','Amtliches Baufenster'))} · ${safe(r.envelopeId)}${r.envelopeDate?` · ${safe(r.envelopeDate)}`:''}${r.envelopeStatus?` · ${safe(r.envelopeStatus)}`:''}</small>`:''}${evidenceText(r,spec)?`<small class="advanced-context-evidence">${safe(evidenceText(r,spec))}</small>`:''}${spec.nearbyHomes?`<small class="advanced-context-evidence">${safe(bagEvidence(r,spec))}</small>`:''}${spec.accommodationIntent==='accommodation'?`<small class="advanced-context-evidence">${safe(tr('Accommodation permission unverified. Check the linked plan rules, building envelope, use and occupancy conditions.','Verblijf niet geverifieerd. Controleer de planregels, bouwvlak en gebruiksvoorwaarden.','Unterkunft ungeprüft. Planregeln, Baufenster und Nutzung prüfen.'))}</small>`:''}${parcelEvidenceText(r)}${r.environmentEvidence?window.PlanViewEnvironmentScreen.render(r.environmentEvidence,document.documentElement.lang,{compact:true}):''}${dsoEvidence(r)}${r.sourceId?`<small class="advanced-imro">PDOK · ${safe(r.sourceId)}</small>`:''}</span></button>${parcelSourceLinks(r)}${r.environmentEvidence?`<details class="pv-env-summary"><summary>${safe(tr('Environmental evidence and sources','Milieugegevens en bronnen','Umweltwerte und Quellen'))}</summary>${window.PlanViewEnvironmentScreen.render(r.environmentEvidence,document.documentElement.lang)}</details>`:''}${spec.accommodationIntent==='accommodation'?`<a class="advanced-rule-link" href="${safe(officialPlanLink(r.sourceId,r.point))}" target="_blank" rel="noopener noreferrer">${safe(tr('Open applicable plan rules ↗','Toepasselijke planregels openen ↗','Geltende Planregeln öffnen ↗'))}</a>`:''}`;
  }
  function syncMarkerSelection(point=advanced.previewResult?.point||state.selectedPoint){
    advanced.markers?.eachLayer?.(marker=>{
      const element=marker.getElement?.();
      if(!element)return;
      const indices=element.dataset.pointIndices?.split(',')||[element.dataset.pointIndex];
      const selected=!!point&&indices.some(index=>{
        const origin=advanced.results[Number(index)]?.point;
        return origin&&origin.lat===point.lat&&origin.lng===point.lng;
      });
      if(selected)element.setAttribute('aria-current','location');
      else element.removeAttribute('aria-current');
    });
  }
  function chooseGroupedResult(group){
    const dialog=document.createElement('dialog'),heading=document.createElement('h2');
    dialog.className='pv-group-picker';dialog.dataset.pvManaged='';
    heading.id='pv-group-heading';
    heading.textContent=tr('Choose a result','Kies een resultaat','Treffer auswählen');
    dialog.setAttribute('aria-labelledby',heading.id);
    dialog.append(heading);
    for(const {r,i} of group){
      const choice=document.createElement('button');choice.type='button';
      const number=window.PlanViewDesktop?.enabled?window.PlanViewJourneyCore.letter(i):i+1;
      choice.textContent=[number,r.name,r.parcelEvidence?.parcel?.label||r.municipality].filter(Boolean).join(' · ');
      choice.onclick=()=>{dialog.close();if(advanced.results[i]===r)openResult(r,{zoom:state.map.getZoom()});};
      dialog.append(choice);
    }
    const close=document.createElement('button');close.type='button';
    close.textContent=tr('Close','Sluiten','Schließen');close.onclick=()=>dialog.close();
    dialog.append(close);
    dialog.onclose=()=>{if(advanced.groupPicker===dialog)advanced.groupPicker=null;dialog.remove();};
    dialog.onkeydown=event=>{if(event.key==='Escape')event.stopPropagation();};
    document.body.append(dialog);advanced.groupPicker=dialog;dialog.showModal();
  }
  function renderMarkers(){
    if(!advanced.markers)return;
    advanced.groupPicker?.close();advanced.markers.clearLayers();
    const cells=new Map();for(let i=0;i<advanced.results.length;i++){const r=advanced.results[i];if(!resultVisible(r))continue;const p=state.map.latLngToContainerPoint(r.point),key=`${Math.floor(p.x/58)}:${Math.floor(p.y/58)}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push({r,i});}
    for(const group of cells.values()){
      const count=group.length,center={lat:group.reduce((n,x)=>n+x.r.point.lat,0)/count,lng:group.reduce((n,x)=>n+x.r.point.lng,0)/count};
      const only=group[0],className=`smart-pin${count>1?' cluster-pin':only.r.planningStatus==='negative'?' negative-pin':only.r.review?' review-pin':''}`;
      const marker=L.marker(center,{icon:L.divIcon({className,html:`<span>${count>1?count:(window.PlanViewDesktop?.enabled?window.PlanViewJourneyCore.letter(only.i):only.i+1)}</span>`,iconSize:[count>1?36:31,count>1?36:31],iconAnchor:[count>1?18:15,count>1?18:15]}),zIndexOffset:900}).addTo(advanced.markers);
      const iconElement=marker.getElement?.(),maxZoom=state.map.getMaxZoom?.()??19;
      const zoomIn=state.map.getZoom()<maxZoom;
      const groupLabel=count+' '+(zoomIn?tr('results, zoom in','treffers, inzoomen','Treffer, vergrößern'):tr('results, choose one','treffers, kies er een','Treffer, auswählen'));
      function activate(){
        if(count===1)return openResult(only.r);
        const zoom=state.map.getZoom();
        if(zoom>=maxZoom)return chooseGroupedResult(group);
        state.map.setView(center,Math.min(maxZoom,zoom+2),{animate:!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches});
      }
      if(iconElement){
        if(count===1)iconElement.dataset.pointIndex=String(only.i);
        else{
          iconElement.dataset.pointIndices=group.map(item=>item.i).join(',');
          if(!zoomIn)iconElement.setAttribute('aria-haspopup','dialog');
        }
        iconElement.setAttribute('aria-label',count>1?groupLabel:[tr('Result','Treffer','Treffer'),iconElement.textContent,only.r.name].filter(Boolean).join(' '));
        iconElement.onkeydown=event=>{
          if(event.key!=='Enter'&&event.key!==' ')return;
          event.preventDefault();event.stopPropagation();if(!event.repeat)activate();
        };
      }
      marker.bindTooltip(count>1?groupLabel:`${safe(only.r.name)} · ${safe(planTitle(only.r.sourceId))}`,{direction:'top',className:'opportunity-tooltip'});
      marker.on('click',e=>{L.DomEvent.stopPropagation(e.originalEvent);activate();});
    }
    syncMarkerSelection();
  }
  function resultUiState(box){
    const opened=new Map(),roots=[...box.querySelectorAll('[data-result-key]')].filter(node=>!node.parentElement?.closest('[data-result-key]'));
    const signature=node=>[node.className||'',node.querySelector('summary')?.textContent?.trim()||''].join('|');
    for(const root of roots)for(const detail of resultDetails(root))opened.set(root.dataset.resultKey+'|'+signature(detail),detail.open);
    const active=document.activeElement,root=active?.closest?.('[data-result-key]');let focus=null;
    if(root&&box.contains(active)){
      const action=['data-smart-result','data-journey-save','data-journey-compare'].find(attribute=>active.hasAttribute(attribute));
      focus={key:root.dataset.resultKey,action,detail:active.tagName==='SUMMARY'?signature(active.parentElement):null,href:active.tagName==='A'?active.getAttribute('href'):null};
    }
    return {opened,focus,signature};
  }
  function resultDetails(root){return [...(root.tagName==='DETAILS'?[root]:[]),...root.querySelectorAll('details')];}
  function resultUiKey(result){return [result.parcelEvidence?.parcel?.id||result.parcelEvidence?.parcel?.localId||'',result.sourceId||'',result.point?.lat?.toFixed(6),result.point?.lng?.toFixed(6)].join('|');}
  function restoreResultUi(box,previous){
    const roots=[...box.querySelectorAll('[data-result-key]')].filter(node=>!node.parentElement?.closest('[data-result-key]'));
    for(const root of roots)for(const detail of resultDetails(root)){const key=root.dataset.resultKey+'|'+previous.signature(detail);if(previous.opened.has(key))detail.open=previous.opened.get(key);}
    const focus=previous.focus;if(!focus)return;let node=null;
    for(const root of roots.filter(root=>root.dataset.resultKey===focus.key)){
      node=focus.action?(root.hasAttribute(focus.action)?root:root.querySelector('['+focus.action+']')):focus.detail?resultDetails(root).find(detail=>previous.signature(detail)===focus.detail)?.querySelector('summary'):focus.href?[...(root.tagName==='A'?[root]:[]),...root.querySelectorAll('a[href]')].find(link=>link.getAttribute('href')===focus.href):null;if(node)break;
    }
    node?.focus({preventScroll:true});
  }
  function showResults(spec){
    const box=$('advanced-results'),previous=resultUiState(box);
    reconcilePlanningResults(spec);
    advanced.lastSpec=spec;const visible=resultVisible;
    box.innerHTML=discoveryNoticeMarkup()+advanced.results.map((r,i)=>visible(r)?resultCard(r,i,spec):'').join('');
    box.querySelectorAll('[data-smart-result]').forEach(button=>{
      const result=advanced.results[Number(button.dataset.smartResult)];
      const resultKey=resultUiKey(result);button.dataset.resultKey=resultKey;const card=button.closest('[data-journey-card]');if(card)card.dataset.resultKey=resultKey;
      button.onclick=()=>openResult(result);
      const height=window.planviewRulesSearch?.resultHeightReviewButton(result);
      if(height){
        const reason=button.closest('[data-journey-card]')?.querySelector('.journey-open-reason');
        (reason||button).after(height);
        if(result.heightEvidence)height.before(window.PlanViewHeightScreen.render(result.heightEvidence,{multiple:result.parcelEvidence?.buildings?.existing?.count>1}));
      }
      if(result.permitEvidence&&window.PlanViewPermitScreen?.render){const node=document.createElement('div');node.className='pv-planning-permits';node.dataset.resultKey=resultKey;node.innerHTML=window.PlanViewPermitScreen.render(result.permitEvidence,document.documentElement.lang);(card?.querySelector('.journey-card-evidence')||button).after(node);}
      if(result.planningRuleEvidence){const node=document.createElement('div');node.className='pv-planning-rules';node.dataset.resultKey=resultKey;node.innerHTML=ruleEvidenceMarkup(result.planningRuleEvidence,result.newBuildAssessment);(card?.querySelector('.journey-card-evidence')||button).after(node);}
      if(!card)for(let node=button.nextElementSibling;node&&!node.matches('.advanced-result,[data-journey-card]');node=node.nextElementSibling)node.dataset.resultKey=resultKey;
    });
    restoreResultUi(box,previous);
    advanced.overlay.clearLayers();
    for(let i=0;i<advanced.results.length;i++){const r=advanced.results[i];if(!visible(r))continue;const color=r.planningStatus==='negative'?'#ad4242':r.review?'#bf811c':'#087f70';if(r.feature?.geometry||r.parcelEvidence?.parcel?.geometry){const shape=(window.PlanViewDesktop?.enabled||!r.feature)&&r.parcelEvidence?.parcel?.geometry?r.parcelEvidence.parcel.geometry:geoToLatLng(r.feature);const polygon=L.geoJSON(shape,{style:{color,weight:window.PlanViewDesktop?.enabled?2:3.5,dashArray:r.review?'7 5':undefined,fillColor:color,fillOpacity:window.PlanViewDesktop?.enabled ? .12:r.review ? .24 : .42}}).addTo(advanced.overlay);polygon.on('click',e=>{L.DomEvent.stopPropagation(e.originalEvent);openResult(r);});}
      if(r.parcelEvidence?.parcel?.geometry)L.geoJSON(r.parcelEvidence.parcel.geometry,{style:{color:'#4777b0',weight:2,fillOpacity:.04,dashArray:'3 3'}}).addTo(advanced.overlay);
      if(r.envelopeGeometry){const bouwvlak=L.geoJSON({type:'Feature',properties:{id:r.envelopeId,plan:r.sourceId},geometry:r.envelopeGeometry},{style:{color:'#55efc0',weight:3,fillColor:'#70f4ca',fillOpacity:.34}}).addTo(advanced.overlay);bouwvlak.bindTooltip(`${safe(tr('Official bouwvlak','Officieel bouwvlak','Amtliches Baufenster'))} · ${safe(r.envelopeId)}`,{className:'opportunity-tooltip'});bouwvlak.on('click',e=>{L.DomEvent.stopPropagation(e.originalEvent);openResult(r);});}
    }
    const shown=new Set();for(const r of advanced.results){if(!visible(r))continue;for(const [kind,near,color] of [['camping',(spec.nearCamping||spec.insideCamping)&&r.camping,'#72e4c5'],['town',spec.nearTown&&r.town,'#9db8ff'],...spec.nearFeatures.map(type=>[type,r.nearFeatures[type],'#ffcf74'])]){const location=near?.to||near?.item?.point;if(!location||!near?.item||shown.has(near.item.id))continue;shown.add(near.item.id);L.circleMarker([location.lat,location.lng],{radius:5,color,weight:2,fillColor:color,fillOpacity:.9,interactive:true}).bindTooltip(`${safe(near.item.source||'PDOK TOP10NL')} · ${safe(near.item.name||near.item.id)}`).addTo(advanced.overlay);}}
    renderMarkers();updateResearchState();window.dispatchEvent(new CustomEvent('planview-search-results'));
    if (advanced.feedback?.phase === 'completed') searchFeedback('completed');
  }
  function reconcilePlanningResults(spec){
    if(!planningActive(spec))return;
    const core=window.PlanViewJourneyCore;
    for(const result of advanced.results){
      if(result.heightEvidence&&window.PlanViewHeightScreen?.assessment)result.heightAssessment=window.PlanViewHeightScreen.assessment(result.heightEvidence,spec.planningIntent);
      if(spec.planningIntent.project==='new_build'&&result.planningRuleEvidence&&window.PlanViewNewBuildRules?.assess)result.newBuildAssessment=window.PlanViewNewBuildRules.assess(result.planningRuleEvidence,result,{query:spec.queryText||advanced.lastQuery||'',planningIntent:spec.planningIntent,contains:geometryContains});
      if(result.permitEvidence&&window.PlanViewPermitScreen?.evaluate)result.permitAssessment=window.PlanViewPermitScreen.evaluate(result.permitEvidence,spec.planningIntent);
      const assessment=result.heightAssessment,findings=result.permitEvidence?.findings||{},checks=spec.planningIntent.checks,grantRequired=/\b(?:grant(?:ed)?|approv(?:ed|al)|accepted|vergund|verleend|goedgekeurd|genehmigt\w*|erteilt\w*)\b/i.test(spec.queryText||advanced.lastQuery||'');
      const grantsConflict=checks.includes('permit')&&grantRequired&&findings.permit==='negative';
      result.planningConflict=assessment?.status==='blocked'?'height':result.newBuildAssessment?.status==='blocked'?'new-build-rule':grantsConflict?'permit-history':null;
      const supports=checks.every(key=>key==='building_height'?assessment?.status==='supported':key==='permit'?findings.permit==='positive':false)&&(spec.planningIntent.project!=='new_build'||result.newBuildAssessment?.status==='supported');
      result.planningStatus=result.planningConflict?'negative':supports?'supported':'unknown';
      result.missing=(result.missing||[]).filter(key=>!key.startsWith('planning:'));
      const rows=core?.evidence(spec,result,{contains:geometryContains,parcel:window.PlanViewParcelScreen,environment:window.PlanViewEnvironmentScreen,height:window.PlanViewHeightScreen})||[];
      for(const row of rows)if(row.id.startsWith('planning:')&&row.status!=='pass')result.missing.push(row.id);
      result.review=result.missing.length>0||rows.some(row=>row.status!=='pass');
      result.score=scoreResult(result,spec)-(result.review?20:0)+(result.planningStatus==='negative'?-60:result.planningStatus==='supported'?8:0)+(result.discoveryLead?.phase==='granted'?12:0);
    }
    advanced.results.sort((a,b)=>Number(a.planningStatus==='negative')-Number(b.planningStatus==='negative')||b.score-a.score);
  }
  function planningCoverage(spec){
    const results=advanced.results,intent=spec.planningIntent||{},height=intent.checks?.includes('building_height'),permits=window.PlanViewPermitScreen?.needs(intent);
    const rulesAvailable=new Set(['evidence','conditional','conflict','missing','partial']);
    return {total:results.length,heightRequested:!!height,heightChecked:height?results.filter(result=>result.heightEvidence?.state==='checked'&&(result.heightEvidence?.plans?.rows?.length||Number.isFinite(result.heightEvidence?.model?.height))).length:0,rulesChecked:results.filter(result=>rulesAvailable.has(result.heightEvidence?.rules?.state)||['matches','no_matching_excerpt'].includes(result.planningRuleEvidence?.state)).length,permitRequested:!!permits,permitChecked:permits?results.filter(result=>result.permitEvidence?.coverage?.available===true).length:0,negative:results.filter(result=>result.planningStatus==='negative').length,discovery:advanced.planningDiscovery?.coverage||null};
  }
  function safeEvidenceUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}}
  function ruleEvidenceMarkup(evidence,assessment){
    const sources=(evidence.sources||[]).slice(0,6),title=tr('Applicable rule excerpts · scope and conditions need review','Toepasselijke regelteksten · bereik en voorwaarden beoordelen','Relevante Regeltexte · Geltung und Bedingungen prüfen');
    const findings=(assessment?.findings||[]).slice(0,8),meaning=assessment?assessment.status==='blocked'?tr('A specific cited condition conflicts with the proposal.','Een specifieke bronvoorwaarde botst met het voorstel.','Eine konkrete zitierte Bedingung widerspricht dem Vorhaben.'):assessment.status==='supported'?tr('A specific rule condition has supporting evidence; overall lawfulness remains unverified.','Een specifieke regelvoorwaarde is onderbouwd; de algehele toelaatbaarheid blijft ongecontroleerd.','Eine konkrete Regelbedingung wird gestützt; die gesamte Zulässigkeit bleibt ungeprüft.'):tr('Rule conditions cannot yet be matched conclusively to this proposal.','Regelvoorwaarden zijn nog niet sluitend aan dit voorstel gekoppeld.','Regelbedingungen lassen sich dem Vorhaben noch nicht eindeutig zuordnen.'):'';
    return `<details class="pv-rule-evidence"><summary>${safe(title)}</summary>${meaning?`<p class="pv-rule-meaning" data-state="${assessment.status}">${safe(meaning)}</p>`:''}${findings.map(finding=>{const url=safeEvidenceUrl(finding.url);return `<article data-state="${safe(finding.status)}"><strong>${finding.status==='blocked'?'×':finding.status==='supported'?'✓':'?'} ${safe(window.PlanViewCriteriaUI?.text(finding.kind)||finding.kind)}</strong><small>${safe(finding.article||finding.documentTitle||finding.documentId||'')}</small><p>${safe(String(finding.quote||'').slice(0,900))}</p>${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(tr('Cited rule','Geciteerde regel','Zitierte Regel'))} ↗</a>`:''}</article>`;}).join('')}<p>${safe(evidence.state==='matches'?tr('Excerpts found. This is not a buildability finding.','Teksten gevonden. Dit is geen bewijs van bouwrecht.','Auszüge gefunden. Dies ist kein Baurechtsnachweis.'):tr('No conclusive rule excerpt available.','Geen sluitende regeltekst beschikbaar.','Kein eindeutiger Regelauszug verfügbar.'))}</p>${evidence.checkedAt?`<small>${safe(tr('Checked','Gecontroleerd','Geprüft'))} ${safe(new Date(evidence.checkedAt).toLocaleString(document.documentElement.lang||'en'))}</small>`:''}${sources.map(source=>{const url=safeEvidenceUrl(source.url||source.sourceUrl);return `<article><strong>${safe(source.documentTitle||source.title||source.documentId||'DSO / Wro')}</strong>${source.article?`<small>${safe(source.article)}</small>`:''}<p>${safe(String(source.text||'').slice(0,1200))}</p>${source.conditions?.length?`<p>${safe(source.conditions.join(' · '))}</p>`:''}${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(tr('Source','Bron','Quelle'))} ↗</a>`:''}</article>`;}).join('')}<p>${safe(tr('Bounded excerpt search; not all rules or exceptions are covered.','Begrensde tekstzoekactie; niet alle regels of uitzonderingen zijn afgedekt.','Begrenzte Auszugssuche; nicht alle Regeln oder Ausnahmen sind erfasst.'))}</p></details>`;
  }
  function discoveryNoticeMarkup(){
    const discovery=advanced.planningDiscovery;if(!discovery)return '';
    const leads=(discovery.leads||[]).filter(lead=>!advanced.results.some(result=>result.discoveryLead?.id===lead.id)),coverage=discovery.coverage||{};
    return `<section class="pv-notice-leads"><h3>${safe(tr('Municipal permit notices','Gemeentelijke vergunningpublicaties','Kommunale Genehmigungsbekanntmachungen'))}</h3><p>${safe(tr('Separate notice leads, not verified matching parcels. A grant is historical evidence; finality, current applicability and execution remain unknown.','Afzonderlijke publicatie-aanwijzingen, geen geverifieerde passende percelen. Een vergunning is historisch bewijs; definitief karakter, actuele geldigheid en uitvoering blijven onbekend.','Separate Bekanntmachungshinweise, keine geprüften passenden Grundstücke. Eine Genehmigung ist historischer Befund; Bestandskraft, aktuelle Geltung und Ausführung bleiben offen.'))}</p><small>${safe(tr('Bounded municipal search · not every parcel or notice was checked','Begrensde gemeentelijke zoekactie · niet elk perceel of bericht gecontroleerd','Begrenzte Gemeindesuche · nicht jedes Grundstück und jede Meldung geprüft'))}${coverage.window?.from?` · ${safe(coverage.window.from)}–${safe(coverage.window.to||'')}`:''}</small>${leads.length?leads.map(lead=>{const url=safeEvidenceUrl(lead.url);return `<article><strong>${safe(lead.address||lead.title)}</strong><p>${safe(lead.title)}</p><small>${safe(lead.phase||'unknown')} · ${safe(lead.publicationDate||'')} · ${safe(lead.location?.state==='exact_address'?tr('Address located; spatial criteria not confirmed','Adres gevonden; ruimtelijke criteria niet bevestigd','Adresse lokalisiert; räumliche Kriterien nicht belegt'):tr('Address not located with certainty','Adres niet met zekerheid gevonden','Adresse nicht sicher lokalisiert'))}</small>${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(tr('Official notice','Officiële publicatie','Amtliche Bekanntmachung'))} ↗</a>`:''}</article>`;}).join(''):`<p>${safe(coverage.unsupportedUse?tr('The municipal discovery source covers housing proposals only; parcel-specific permit checks continue.','De gemeentelijke zoekbron dekt alleen woningbouw; vergunningcontroles per perceel gaan door.','Die kommunale Suche deckt nur Wohnvorhaben ab; grundstücksbezogene Genehmigungsprüfungen laufen weiter.'):coverage.available===false?tr('The municipal notice source is unavailable. Notice coverage is unknown.','De gemeentelijke publicatiebron is niet beschikbaar. Publicatiedekking is onbekend.','Die kommunale Bekanntmachungsquelle ist nicht verfügbar. Die Abdeckung ist unbekannt.'):tr('No additional notice leads in this bounded response.','Geen extra publicatie-aanwijzingen in dit begrensde antwoord.','Keine weiteren Bekanntmachungshinweise in dieser begrenzten Antwort.'))}</p>`}</section>`;
  }
  async function discoverPlanningLeads(ticket,spec,scope,signal){
    if(!planningActive(spec)||!scope.municipality)return [];
    const municipality=state.region?.municipalities?.find(item=>item.code===scope.municipality);if(!municipality?.name)return [];
    const query=spec.queryText||advanced.lastQuery||'';
    if(searchCore.isNonHousingProposal(query)){
      advanced.planningDiscovery={leads:[],coverage:{complete:false,available:true,skipped:true,unsupportedUse:true},warnings:['municipal_discovery_housing_only']};return [];
    }
    try{
      const response=await fetch('/api/permits/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({municipality:{name:municipality.name,code:String(municipality.code).replace(/^GM/i,'')},planningIntent:spec.planningIntent}),signal});
      if(!response.ok)throw Error('Permit discovery unavailable');const data=await response.json();if(ticket!==advanced.ticket||signal.aborted)return [];
      const leads=Array.isArray(data.leads)?data.leads.slice(0,12):[],match=window.PlanViewPermitScreen?.matchSubject;
      const relevant=match?leads.filter(lead=>match(lead,spec.planningIntent,query).relation==='matched_terms'):leads;
      advanced.planningDiscovery={...data,leads:relevant,coverage:{...data.coverage,subjectFiltered:leads.length-relevant.length}};
      return advanced.planningDiscovery.leads.filter(lead=>lead.location?.state==='exact_address'&&Number.isFinite(lead.point?.lat)&&Number.isFinite(lead.point?.lng)&&inScope(lead.point,scope));
    }catch(error){if(ticket===advanced.ticket&&!signal.aborted)advanced.planningDiscovery={leads:[],coverage:{complete:false,available:false},warnings:['source-unavailable']};return [];}
  }
  async function checkPlanningEvidence(ticket,spec,status,signal,failedSources){
    if(!planningActive(spec))return;
    const valid=()=>ticket===advanced.ticket&&!signal.aborted,progress=()=>{if(!valid())return;reconcilePlanningResults(spec);searchProgress({planning:planningCoverage(spec)});showResults(spec);};
    const screen=window.PlanViewHeightScreen;
    if(screen?.applies(spec)){
      status.textContent=tr('Checking height limits and roof models for retained candidates; rule excerpts for the first six…','Hoogtelimieten en dakmodellen voor kandidaten controleren; regelteksten voor de eerste zes…','Höhenlimits und Dachmodelle der Kandidaten prüfen; Regeltexte für die ersten sechs…');
      await screen.checkCandidates(advanced.results,spec,signal,{limit:40,rulesLimit:6,onProgress:progress});if(!valid())return;
      for(const result of advanced.results){if(result.heightEvidence?.plans?.state==='unavailable')failedSources.add('PDOK · Wro maatvoering');if(result.heightEvidence?.model?.state==='unavailable')failedSources.add('3DBAG');if(result.heightEvidence?.rules?.state==='unavailable')failedSources.add('DSO / Wro rule excerpts');}
    }
    if(spec.planningIntent.project==='new_build'){
      const leads=advanced.results.slice(0,6);for(let offset=0;offset<leads.length;offset+=2){
        await Promise.allSettled(leads.slice(offset,offset+2).map(async result=>{try{const [x,y]=wgs84ToRd(result.point),response=await fetch('/api/rules/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({point:{x,y},...(/^NL\.IMRO\.[a-z0-9._-]{1,160}$/i.test(result.sourceId)?{planId:result.sourceId}:{}),topic:'new_build'}),signal});if(!response.ok)throw Error('Rule excerpts unavailable');const data=await response.json();if(valid())result.planningRuleEvidence=data;}catch(error){if(valid()){result.planningRuleEvidence={state:'unavailable',sources:[],coverage:{complete:false}};failedSources.add('DSO / Wro rule excerpts');}}}));if(!valid())return;progress();
      }
    }
    const permit=window.PlanViewPermitScreen;
    if(permit?.needs(spec.planningIntent)){
      const visited=new Map();let attempted=0;
      for(const result of [...advanced.results]){
        signal.throwIfAborted();if(!valid())return;
        const parcel=result.parcelEvidence?.parcel,id=parcel?.id||parcel?.localId;
        if(id&&visited.has(id)){result.permitEvidence=visited.get(id);continue;}
        if(attempted>=6||!id||parcel.complete!==true){result.permitEvidence=permit.notChecked?.(attempted>=6?'not-screened-budget':'candidate-parcel-unconfirmed',spec.planningIntent)||{state:'not-checked',coverage:{complete:false,attempted:false},findings:{permit:'unknown',nearbyPrecedents:'unknown',grantedUnbuilt:'unknown'}};continue;}
        attempted++;
        status.textContent=tr(`Checking public permit evidence ${attempted} of at most 6 parcels…`,`Openbare vergunninggegevens voor perceel ${attempted} van maximaal 6 controleren…`,`Öffentliche Genehmigungsbefunde für Grundstück ${attempted} von höchstens 6 prüfen…`);
        try{const evidence=await permit.inspect(result.point,{parcelEvidence:result.parcelEvidence,planningIntent:spec.planningIntent,query:advanced.lastQuery,signal});if(valid())result.permitEvidence=evidence;}catch(error){if(valid()){result.permitEvidence={state:'unknown',coverage:{complete:false,attempted:true},findings:{permit:'unknown',nearbyPrecedents:'unknown',grantedUnbuilt:'unknown'}};failedSources.add('KOOP · public permit notices');}}
        if(result.permitEvidence)visited.set(id,result.permitEvidence);
        if(!valid())return;progress();
      }
    }
    if(valid())progress();
  }
  async function checkDsoLeads(ticket,spec,status){
    const service=window.planviewOfficialServices;
    const referencesReady=window.planviewRuntime?.isLocal===false?service?.ruleTextConfigured&&service?.dsoReferencesAvailable:service?.configured?.dso;
    if(!referencesReady||!advanced.results.length)return;
    const leads=advanced.results.slice(0,3),mapStatus=status.textContent;
    for(const lead of leads)lead.dsoLoading=true;
    showResults(spec);
    status.textContent=mapStatus+' '+tr('Checking DSO rule references for the first three candidates…','DSO-regelverwijzingen voor de eerste drie kandidaten controleren…','DSO-Regelverweise für die ersten drei Kandidaten prüfen…');
    await Promise.allSettled(leads.map(async lead=>{
      try{const [x,y]=wgs84ToRd(lead.point);const response=await fetch(`/api/dso/rules?x=${x.toFixed(3)}&y=${y.toFixed(3)}`,{cache:'no-store',signal:advanced.abortController?.signal});
        if(!response.ok)throw new Error(`DSO ${response.status}`);
        const data=await response.json();if(ticket!==advanced.ticket)return;lead.dso=data;
      }catch{if(ticket===advanced.ticket)lead.dsoError=true;}
      finally{if(ticket===advanced.ticket){lead.dsoLoading=false;showResults(spec);}}
    }));
    if(ticket!==advanced.ticket)return;
    const returned=leads.filter(lead=>lead.dso&&!lead.dsoError).length,failed=leads.length-returned;
    searchProgress({dsoChecked:returned,dsoTotal:leads.length,dsoFailed:failed});
    status.textContent=mapStatus+' '+tr(`DSO references returned for ${returned}/${leads.length} candidates.`,`DSO-verwijzingen ontvangen voor ${returned}/${leads.length} kandidaten.`,`DSO-Regelverweise für ${returned}/${leads.length} Kandidaten abgerufen.`)+(failed?' '+tr(`${failed} DSO queries unavailable; legal checks remain open.`,`${failed} DSO-vragen niet beschikbaar; juridische controles blijven open.`,`${failed} DSO-Abfragen nicht verfügbar; rechtliche Prüfungen bleiben offen.`):' '+tr('Open a site for its references; this is not a legal approval.','Open een locatie voor de verwijzingen; dit is geen juridische toestemming.','Standort für seine Verweise öffnen; dies ist keine rechtliche Freigabe.'));
  }
  function setSearchBusy(busy){advanced.busy=!!busy;window.dispatchEvent(new CustomEvent('planview-search-busy',{detail:{busy:advanced.busy}}));}
  function searchProgress(update){
    advanced.progress=update.phase==='preparing'?{...update}:{...advanced.progress,...update};
    if(advanced.screening)advanced.resultProgress=advanced.progress;
    window.dispatchEvent(new CustomEvent('planview-search-progress',{detail:advanced.progress}));
  }
  async function runSearch(manualSpec=null,retryPlan=null){
    const query=retryPlan?.query || (manualSpec?(manualSpec.queryText||'Manual criteria'):$('advanced-query').value.trim());if(!query){$('advanced-status').textContent='Describe the areas you want first.';$('advanced-query').focus();return;}
    if(!retryPlan&&!manualSpec&&wantsMarkedArea(query)){if(!advanced.bounds){startDrawing(true);return;}$('advanced-scope-select').value='drawn';}
    const scope=retryPlan?.scope||selectedScope(query),status=$('advanced-status'),button=$('advanced-run');if(scope?.error){status.textContent=scope.error;return;}if(!scope){status.textContent=tr('Choose a province or municipality, zoom in, or mark an area.','Kies een provincie of gemeente, zoom in of markeer een gebied.','Provinz oder Gemeinde wählen, hineinzoomen oder einen Bereich markieren.');return;}
    $('advanced-scope-label').textContent=scope.name;
    const scopeSignature=`${$('advanced-scope-select').value}:${scope.bounds.toBBoxString()}`;
    const pending=!retryPlan&&!manualSpec&&advanced.pending?.query===query&&advanced.pending?.scopeSignature===scopeSignature?advanced.pending:null;
    if(pending){for(const input of $('advanced-parsed').querySelectorAll('input'))if(!input.reportValidity())return;for(const input of $('advanced-parsed').querySelectorAll('[data-distance-kind]'))pending.spec.distanceRules[input.dataset.distanceKind][input.dataset.distanceBound]=input.value===''?null:Number(input.value);for(const kind of searchCore.kinds){const rule=pending.spec.distanceRules[kind];if(rule.minKm!==null&&rule.maxKm!==null&&rule.minKm>rule.maxKm){$('advanced-status').textContent=tr('Minimum distance must not exceed maximum distance.','Minimumafstand mag niet groter zijn dan maximumafstand.','Mindestabstand darf den Höchstabstand nicht überschreiten.');return;}}pending.spec.distanceKm=Object.fromEntries(searchCore.kinds.map(kind=>[kind,pending.spec.distanceRules[kind].maxKm??pending.spec.distanceRules[kind].minKm??distanceDefaults[kind]]));if($('advanced-parsed').querySelector('[data-home-radius]'))pending.spec.homeRadiusM=Number($('advanced-parsed').querySelector('[data-home-radius]').value);}
    if(pending){if([...$('advanced-parsed').querySelectorAll('input')].some(el=>!el.reportValidity()))return;if(window.PlanViewCriteriaUI)pending.spec.siteCriteria=window.PlanViewCriteriaUI.readSite($('advanced-parsed'));if(window.PlanViewCriteriaUI?.readEnvironment)pending.spec.environmentCriteria=window.PlanViewCriteriaUI.readEnvironment($('advanced-parsed'));if($('advanced-parsed').querySelector('[data-planning-project]'))pending.spec.planningIntent=window.PlanViewCriteriaUI.readPlanning($('advanced-parsed'));applyPlanningIntent(pending.spec);const errors=criteriaErrors(pending.spec);if(errors.length){status.textContent=errors.join(' ');return;}}
    stopHeightBatch();advanced.abortController?.abort();advanced.abortController=new AbortController();const signal=advanced.abortController.signal;
    const screening=Boolean(manualSpec||pending||retryPlan);
    const ticket=++advanced.ticket;
    // Preparing a draft leaves the last scan, its filters and its coverage intact.
    advanced.screening=screening;
    if(screening){
      advanced.lastScopeName=scope.name;advanced.resultScope=scope;
      advanced.lastSpec=null;advanced.lastQuery='';advanced.retryPlan=null;
      advanced.results=[];advanced.filter='all';advanced.hasSearched=true;advanced.planningDiscovery=null;
      advanced.groupPicker?.close();advanced.scopeOutline?.remove();advanced.scopeOutline=null;
      advanced.overlay.clearLayers();advanced.markers?.clearLayers();$('advanced-results').innerHTML='';
    }
    searchProgress({phase:'preparing',reason:null,detail:'',sources:[],open:[],completed:0,total:null,failed:0,shapeFailed:0,dsoChecked:0,dsoTotal:0,dsoFailed:0});button.disabled=true;setSearchBusy(true);setSearchTab(screening?'results':'request');window.dispatchEvent(new CustomEvent('planview-search-results'));if(!pending)$('advanced-parsed').hidden=true;
    let feedbackId=null,feedbackOutcome=null;
    try{
      // Search polygons and pins live in Leaflet. Freeze the visible 3D bounds
      // before switching cameras, and keep that exact footprint on the map.
      if(screening&&state.perspective){
        await togglePerspective();
        if(ticket!==advanced.ticket)return;
        state.map.fitBounds(scope.bounds,{padding:[22,22],animate:false});
        if(scope.perspective)advanced.scopeOutline=L.rectangle(scope.bounds,{interactive:false,color:'#167970',weight:2,dashArray:'8 6',fillOpacity:.035}).addTo(state.map);
      }else if(screening&&(scope.municipality||scope.province)&&!scope.bounds.contains(state.map.getBounds())){
        state.map.fitBounds(scope.bounds,{padding:[32,32],animate:false});
      }
      const rough=screening?null:completeInterpretation(localInterpret(query),query);
      const [sampledPlanFeatures,nearby]=await Promise.all([
        screening||!needsPlanAtPoint(rough)?[]:previewMap(scope,ticket,status),
        rough&&contextNeeds(rough)?loadContext(scope,rough,status).catch(()=>null):null
      ]);
      if(ticket!==advanced.ticket)return;
      status.textContent=tr('Understanding your purpose and the sampled plan areas…','Je vraag en de bemonsterde plangebieden begrijpen…','Suchziel und geprüfte Plangebiete abgleichen…');
      const spec=retryPlan?.spec || (manualSpec?{...normalize(manualSpec),engine:'manual',distanceKm:{...distanceDefaults,...manualSpec.distanceKm},nearbyHomes:!!manualSpec.nearbyHomes,homeRadiusM:manualSpec.homeRadiusM||250,distanceRules:searchCore.resolveRules(manualSpec.distanceRules,'',manualSpec)}:pending?.spec||completeInterpretation(await interpret(query,{scope:scope.name,interfaceLanguage:document.documentElement.lang,sampledPlanFeatures,nearbyFeatureCounts:nearby?{camping:nearby.camping.length,towns:nearby.towns.length,industry:nearby.industry.length,roads:nearby.roads.length,...Object.fromEntries(Object.entries(nearby.features).filter(([kind])=>kind!=='surface_water').map(([kind,items])=>[kind,items.length]))}:{},nearbyExamples:nearby?[...nearby.camping.slice(0,2),...nearby.towns.slice(0,2),...nearby.features.station.slice(0,2)].map(item=>item.name).filter(Boolean):[]},ticket,signal),query));if(ticket!==advanced.ticket||!manualSpec&&!retryPlan&&query!==$('advanced-query').value.trim())return;activateDistances(spec);renderInterpretation(spec);
      if(!screening){
        advanced.pending={query,scopeSignature,spec};
        // A named municipality in a country-wide map was easy to mistake for a nationwide scan.
        if(!state.perspective&&!advanced.hasSearched&&$('advanced-scope-select').value==='view' && (scope.municipality || scope.province) &&
           !scope.bounds.contains(state.map.getBounds())){
          state.map.fitBounds(scope.bounds,{padding:[32,32],animate:false});
        }
        button.textContent=tr('Search with these criteria','Zoeken met deze criteria','Mit diesen Kriterien suchen');status.textContent=tr('Review the distances and unverified conditions, then start the map search.','Controleer afstanden en open voorwaarden; start daarna de kaartzoekopdracht.','Entfernungen und offene Bedingungen prüfen, dann die Kartensuche starten.');return;}
      advanced.pending=null;advanced.lastQuery=query;advanced.lastSpec=spec;button.textContent=tr('Find areas','Gebieden vinden','Gebiete finden');
      if(spec.unsupported.length)status.textContent=tr('Some conditions need manual review; map-supported criteria will still be screened.','Sommige voorwaarden moeten handmatig worden beoordeeld; de kaartcriteria worden wel gecontroleerd.','Einige Bedingungen brauchen eine manuelle Prüfung; die kartierbaren Kriterien werden trotzdem geprüft.');
      const endBeforeSampling=(reason,detail)=>{status.textContent=detail;searchProgress({phase:'complete',reason,detail,open:spec.unsupported});};
      const errors=criteriaErrors(spec);if(errors.length){endBeforeSampling('criteria',errors.join(' '));return;}
      if(!siteNeeds(spec)&&!environmentNeeds(spec)&&!spec.planningIntent?.checks?.length&&!spec.excludeGroups.length&&!spec.excludeStatuses.length&&!spec.groups.length&&!spec.statuses.length&&!spec.requireEnvelope&&!spec.requireUnbuilt&&!spec.nearbyHomes&&!contextNeeds(spec)){endBeforeSampling('criteria',tr('Add a map criterion to start sampling sites.','Voeg een kaartcriterium toe om locaties te onderzoeken.','Ergänze ein Kartenkriterium, um Standorte zu prüfen.'));return;}
      // Preparing AI criteria is not a result search. Rate only a confirmed map screening.
      feedbackId=beginSearchFeedback();feedbackOutcome='empty';
      advanced.retryPlan={query,scope,spec};
      const baseContext=await readSearchSource('PDOK TOP10NL / ProRail',loadContext(scope,spec,status),signal);
      const context=await loadWaterContext(scope,spec,baseContext,signal);if(ticket!==advanced.ticket)return;
      const parcelKinds=parcelDistanceKinds(spec),waterCoverage=context.water?.coverage,waterSource='PDOK TOP10NL · waterdeel_vlak';
      if(parcelKinds.includes('surface_water')){
        searchProgress({proximityCoverage:waterCoverage||{available:false,complete:false}});
        if(!waterCoverage?.available){
          const detail=tr('The mapped water source was unavailable. Water distance could not be checked.','De bron met oppervlaktewater is niet beschikbaar. De waterafstand kon niet worden gecontroleerd.','Die Gewässerquelle ist nicht verfügbar. Der Gewässerabstand konnte nicht geprüft werden.');
          endBeforeSampling('sources',detail);searchProgress({sources:[waterSource]});feedbackOutcome='partial';return;
        }

      }
      if((spec.insideCamping||spec.nearCamping&&spec.distanceRules.camping.maxKm!==null)&&!context.camping.length){endBeforeSampling('context-empty',tr('No mapped campsites returned for this area. Try a smaller map view or another municipality.','Geen ingetekende campings gevonden. Kies een kleiner gebied of andere gemeente.','Keine erfassten Campingplätze gefunden. Kleineren Ausschnitt oder andere Gemeinde wählen.'));return;}
      if(spec.nearTown&&spec.distanceRules.town.maxKm!==null&&!context.towns.length){endBeforeSampling('context-empty',tr('No mapped towns returned for this area. Try a larger map view.','Geen plaatsen gevonden. Kies een groter gebied.','Keine Orte gefunden. Größeren Ausschnitt wählen.'));return;}for(const kind of spec.nearFeatures)if(!parcelKinds.includes(kind)&&spec.distanceRules[kind].maxKm!==null&&!context.features[kind].length){endBeforeSampling('context-empty',`${tr('No mapped','Geen ingetekend','Keine erfassten')} ${tr(...nearbyTypes[kind].label)} ${tr('found near this area. Choose a larger search area.','gevonden. Kies een groter zoekgebied.','nahe diesem Gebiet gefunden. Größeres Suchgebiet wählen.')}`);return;}
      const envelopes=spec.requireEnvelope?await readSearchSource('PDOK Wro · bouwvlak',loadEnvelopeIndex(scope,status),signal):[];if(ticket!==advanced.ticket)return;
      const noticeRequest=discoverPlanningLeads(ticket,spec,scope,signal);
      let buildingSample={seeds:[],unavailable:false};
      if(spec.siteCriteria.requireExistingBuilding){
        status.textContent=tr('Sampling registered BAG buildings in the search area…','Geregistreerde BAG-panden in het zoekgebied bemonsteren…','Registrierte BAG-Gebäude im Suchgebiet werden beprobt…');
        buildingSample=await sampleExistingBuildings(scope,signal);
        if(ticket!==advanced.ticket)return;
      }
      const noticeSeeds=await noticeRequest;if(ticket!==advanced.ticket)return;
      const seeded=noticeSeeds.map(lead=>{const candidate=candidateAtPoint(lead.point,spec,context);return candidate?{...candidate,discoveryLead:lead}:null;}).filter(Boolean),sampled=candidatePoints(scope,spec,context,envelopes,buildingSample.seeds),seenPoints=new Set();
      const candidates=[...seeded,...sampled].filter(candidate=>{const key=`${candidate.point.lat.toFixed(5)}:${candidate.point.lng.toFixed(5)}`;if(seenPoints.has(key))return false;seenPoints.add(key);return true;}).slice(0,spec.insideCamping?24:80),found=new Map(),reviewFound=new Map(),failedSources=new Set();let failed=0;
      if(advanced.planningDiscovery?.coverage?.available===false)failedSources.add('KOOP · municipal permit discovery');
      if(buildingSample.unavailable)failedSources.add('PDOK BAG · pand');
      if(waterCoverage?.reasons?.some(reason=>reason!=='water-scope-sampled'))failedSources.add(waterSource);
      if(!candidates.length){
        if(failedSources.size){
          endBeforeSampling('sources',tr('Some sources were incomplete. This sample could not establish any matching sites.','Enkele bronnen waren onvolledig. Deze steekproef kon geen passende locaties bevestigen.','Einige Quellen waren unvollständig. Diese Stichprobe konnte keine passenden Standorte bestätigen.'));
          searchProgress({sources:[...failedSources]});feedbackOutcome='partial';
        }else endBeforeSampling('sample-empty',tr('No sampled locations meet the surrounding-area conditions. Widen the search area or relax a distance condition.','Geen steekproefpunten voldoen aan de omgevingscriteria. Verruim het zoekgebied.','Keine Stichprobenpunkte erfüllen die Umgebungskriterien. Suchgebiet vergrößern.'));
        return;
      }
      searchProgress({phase:'sampling',total:candidates.length,completed:0});status.textContent=tr(`Checking ${candidates.length} locations against official plan geometry…`,`Officiële plangeometrie voor ${candidates.length} locaties controleren…`,`${candidates.length} Punkte anhand amtlicher Plangeometrie prüfen…`);
      const batchSize=spec.environmentCriteria.maxSlopeDeg!==null?2:environmentNeeds(spec)?3:6;
      for(let offset=0;offset<candidates.length;offset+=batchSize){
        const batch=await Promise.allSettled(candidates.slice(offset,offset+batchSize).map(async candidate=>{
          let prechecked=null;
          if(spec.siteCriteria.requireExistingBuilding&&!candidate.point.bagSeedId){
            const planNeedsEnvelope=spec.siteCriteria.minEnvelopeAreaM2!=null||spec.siteCriteria.minEnvelopePercent!=null;
            const criteria=planNeedsEnvelope?{requireExistingBuilding:true}:spec.siteCriteria;
            const screening=await window.PlanViewParcelScreen.inspect(candidate.point,{criteria,signal,includePlannedBuildings:spec.planningIntent?.checks?.includes('granted_unbuilt')});
            collectUnavailableSources(screening,failedSources);
            candidate=locateBuildingCandidate(candidate,screening,scope,spec,context);
            if(!candidate)return null;
            if(!planNeedsEnvelope)prechecked=screening;
          }
          const point=candidate.point,planRequired=needsPlanAtPoint(spec),features=planRequired?await readSearchSource('PDOK · Ruimtelijke plannen',fetchFeatures(PLAN_WMS,'enkelbestemming',point,signal),signal):[],exact=features.filter(f=>intersects(f,point));
          const direct=candidate.envelopeSource;
          const linked=direct&&exact.find(f=>f.properties?.plangebied===direct.plan&&f.properties?.identificatie===direct.designation&&!['1','true'].includes(String(f.properties?.historisch).toLowerCase()));
          const feature=linked|| (exact.length?choosePrimary(exact,point):null);if(planRequired&&!feature)return null;
          const props=feature?.properties||{},group=String(props.bestemmingshoofdgroep||'').toLowerCase().trim().replace(/^agrarisch met waarden$/,'agrarisch'),planStatus=String(props.planstatus||'').toLowerCase();
          if(spec.groups.length&&!spec.groups.includes(group)||spec.statuses.length&&!spec.statuses.includes(planStatus)||spec.excludeGroups.includes(group)||spec.excludeStatuses.includes(planStatus))return null;
          let envelope=false,unbuilt=false,envelopeGeometry=null,envelopeId='',envelopeDate='',envelopeStatus='';
          if(spec.requireEnvelope||spec.requireUnbuilt){
            const fromIndex=spec.requireEnvelope&&direct?.plan===props.plangebied&&direct?.designation===props.identificatie;
            const extra=await Promise.allSettled([spec.requireEnvelope&&!fromIndex?fetchFeatures(PLAN_WMS,'bouwvlak',point,signal):Promise.resolve([]),spec.requireUnbuilt?fetchFeatures(CAD_WMS,'Bebouwingvlak',point,signal):Promise.resolve([])]);
            const unavailable=extra.flatMap((entry,index)=>entry.status==='rejected'?[index===0?'PDOK Wro · bouwvlak':'PDOK · Kadastrale kaart']:[]);
            if(unavailable.length)throw Object.assign(new Error('Evidence unavailable'),{sources:unavailable});
            const returned=extra[0].value.find(f=>f.properties?.plangebied===props.plangebied&&(!f.properties?.bestemmingsvlak||String(f.properties.bestemmingsvlak).endsWith(props.identificatie))&&intersects(f,point));
            envelope=Boolean(fromIndex||returned);unbuilt=spec.requireUnbuilt?!extra[1].value.some(f=>intersects(f,point)):false;
            if(fromIndex){envelopeId=direct.id;envelopeDate=direct.date;envelopeStatus=direct.status;}
            else if(returned){envelopeGeometry=geoToLatLng(returned)?.geometry;envelopeId=returned.properties?.identificatie||'';envelopeDate=returned.properties?.datum||'';envelopeStatus=returned.properties?.dossierstatus||'';}
          }
          const geometryMissing=[];if(spec.requireEnvelope&&!envelope)geometryMissing.push('bouwvlak');if(spec.requireUnbuilt&&!unbuilt)geometryMissing.push('unbuilt');
          if(geometryMissing.length&&(!(spec.potentialBuildingLand||spec.includeReviewLeads)||!buildReviewGroups.has(group)))return null;
          let parcelEvidence=null,parcelAssessment=null;
          if(parcelKinds.length||siteNeeds(spec)||spec.environmentCriteria.maxSlopeDeg!==null||spec.planningIntent?.checks?.length){
            parcelEvidence=prechecked||await window.PlanViewParcelScreen.inspect(point,{criteria:spec.siteCriteria,signal,includePlannedBuildings:spec.planningIntent?.checks?.includes('granted_unbuilt'),getEnvelopeFeatures:parcel=>parcelEnvelopes(parcel,props.plangebied,signal)});
            collectUnavailableSources(parcelEvidence,failedSources);
            parcelAssessment=window.PlanViewParcelScreen.evaluate(parcelEvidence,spec.siteCriteria);
            if(!parcelAssessment.pass)return null;
          }
          if(parcelKinds.length){
            if(parcelEvidence.parcel?.reason==='no-parcel-at-point')return null;
            candidate=checkParcelDistances(candidate,spec,context,parcelEvidence.parcel);
            if(!candidate)return null;
          }
          const environmentEvidence=environmentNeeds(spec)?await window.PlanViewEnvironmentScreen.inspect(point,{criteria:spec.environmentCriteria,parcelEvidence,signal}):null;
          collectUnavailableSources(environmentEvidence,failedSources);
          const environmentAssessment=environmentEvidence?window.PlanViewEnvironmentScreen.evaluate(environmentEvidence,spec.environmentCriteria):null;if(environmentAssessment&&!environmentAssessment.pass)return null;
          const missing=[...geometryMissing,...(candidate.buildingLocationUnknown?['building-location']:[]),...candidate.distanceMissing,...(parcelAssessment?.missing||[]).map(key=>'site:'+key),...(environmentAssessment?.missing||[]).map(key=>'environment:'+key)];if(spec.preferQuiet)missing.push('quiet');if(spec.nearbyHomes)missing.push('nearbyHomes');if(spec.unsupported.length)missing.push('unsupported');const review=missing.length>0;
          const result={...candidate,checkedAt:new Date().toISOString(),parcelEvidence,parcelAssessment,environmentEvidence,environmentAssessment,searchCriteria:spec,feature,group,status:planStatus,name:props.naam||group||parcelEvidence?.parcel?.label||tr('Parcel candidate','Kandidaatperceel','Flurstückskandidat'),sourceId:props.plangebied||'',municipality:municipalityAt(point)?.name,envelope,unbuilt,envelopeGeometry,envelopeId,envelopeDate,envelopeStatus,review,missing};result.score=scoreResult(result,spec)-(review?20:0);return result;
        }));
        if(ticket!==advanced.ticket)return;
        for(const item of batch){if(item.status==='rejected'){failed++;for(const source of item.reason?.sources||[])failedSources.add(source);continue;}const r=item.value;if(!r)continue;const parcelId=r.parcelEvidence?.parcel?.id;const key=parcelId?`${spec.siteCriteria.requireExistingBuilding||spec.siteCriteria.excludeMappedCamping?'':r.sourceId}|parcel:${parcelId}`:searchCore.resultKey(r);const target=r.review?reviewFound:found;if(!target.has(key)||target.get(key).score<r.score)target.set(key,r);}
        advanced.results=[...found.values()].sort((a,b)=>b.score-a.score).concat([...reviewFound.entries()].filter(([key])=>!found.has(key)).map(([,r])=>r).sort((a,b)=>b.score-a.score)).slice(0,40);if(offset%12===0||offset+batchSize>=candidates.length)showResults(spec);
        const checked=Math.min(offset+batchSize,candidates.length);
        const counts=parcelKinds.length?{proximityResults:{matched:found.size,unresolved:[...reviewFound.keys()].filter(key=>!found.has(key)).length,displayed:advanced.results.length,limit:40}}:{};
        searchProgress({completed:checked,failed,...counts});status.textContent=tr(`Checked ${checked} of ${candidates.length} locations`,`${checked} van ${candidates.length} punten gecontroleerd`,`${checked} von ${candidates.length} Punkten geprüft`) + ' · ' + advanced.results.length + ' ' + (advanced.results.length === 1 ? tr('candidate site','kandidaatlocatie','Kandidatenfläche') : tr('candidate sites','kandidaatlocaties','Kandidatenflächen')) + '…';
      }
      searchProgress({phase:'evidence'});const toDraw=advanced.results.filter(r=>r.envelope&&r.envelopeSource&&!r.envelopeGeometry);
      let shapeFailed=0;
      if(toDraw.length){status.textContent=tr('Loading precise building-envelope outlines…','Precieze bouwvlakgrenzen laden…','Genaue Baufenster-Umrisse laden…');
        const shapeLoads=await Promise.allSettled(toDraw.map(async r=>{r.envelopeGeometry=await loadEnvelopeGeometry(r.envelopeSource);}));
        shapeFailed=shapeLoads.filter(item=>item.status==='rejected').length;
        if(ticket!==advanced.ticket)return;showResults(spec);
      }
      if(planningActive(spec)){
        await checkPlanningEvidence(ticket,spec,status,signal,failedSources);if(ticket!==advanced.ticket)return;
      }else if(window.PlanViewHeightScreen?.applies(spec)){
        status.textContent=tr('Checking mapped dimensions and roof models for up to three buildings…','Kaartmaten en dakmodellen van maximaal drie panden worden opgehaald…','Planmaße und Dachmodelle für bis zu drei Gebäude werden geprüft…');
        await window.PlanViewHeightScreen.enrich(advanced.results,spec,signal);
        if(ticket!==advanced.ticket)return;
        for(const result of advanced.results){
          if(result.heightEvidence?.plans?.state==='unavailable')failedSources.add('PDOK · Wro maatvoering');
          if(result.heightEvidence?.model?.state==='unavailable')failedSources.add('3DBAG');
        }
        showResults(spec);
      }
      await checkNearbyHomes(ticket,spec,status);if(ticket!==advanced.ticket)return;
      status.textContent=`${advanced.results.length} ${tr('candidate areas','kandidaatgebieden','Kandidatenflächen')} · ${resultSummary(advanced.results,spec)} · ${candidates.length} ${tr('sampled locations (not a complete parcel inventory)','steekproefpunten (geen volledige percelenlijst)','Stichprobenpunkte (kein vollständiges Flurstücksverzeichnis)')}${spec.requireEnvelope?` · ${envelopes.length} ${tr('indexed bouwvlak candidates','geïndexeerde bouwvlakken','indexierte Baufenster-Kandidaten')}`:''}.${failed?` ${failed} ${tr('map checks failed; coverage incomplete.','kaartcontroles mislukt; onvolledig.','Kartenabfragen fehlgeschlagen; Abdeckung unvollständig.')}`:''}${shapeFailed?` ${shapeFailed} ${tr('bouwvlak outlines missing.','bouwvlakgrenzen ontbreken.','Baufenster-Umrisse fehlen.')}`:''}`;
      const counts=advanced.progress.proximityResults;
      if(counts&&counts.matched+counts.unresolved>counts.displayed){
        status.textContent+=' '+tr(`Showing ${counts.displayed} of ${counts.matched+counts.unresolved} distinct sampled candidates (${counts.matched} matched, ${counts.unresolved} unresolved).`,`Er worden ${counts.displayed} van ${counts.matched+counts.unresolved} unieke steekproefkandidaten getoond (${counts.matched} passend, ${counts.unresolved} onduidelijk).`,`Angezeigt werden ${counts.displayed} von ${counts.matched+counts.unresolved} unterschiedlichen Stichprobenkandidaten (${counts.matched} passend, ${counts.unresolved} offen).`);
      }
      if(parcelKinds.length&&failedSources.size)status.textContent+=' '+tr('Partial source coverage: ','Gedeeltelijke brondekking: ','Teilweise Quellenabdeckung: ')+[...failedSources].join(', ')+'.';
      if(!planningActive(spec)&&needsPlanAtPoint(spec))await checkDsoLeads(ticket,spec,status);if(ticket!==advanced.ticket)return;
      if(shapeFailed)failedSources.add('PDOK Wro · bouwvlak');
      if(advanced.progress?.dsoFailed)failedSources.add('DSO');
      if(advanced.results.some(r=>r.bag?.state==='error'))failedSources.add('PDOK BAG');
      const reason=failedSources.size?'sources':failed?'point-errors':advanced.results.length?'results':'no-match';
      searchProgress({phase:'complete',reason,sources:[...failedSources],open:spec.unsupported,failed,shapeFailed});
      if(advanced.results.length&&reason!=='results')showResults(spec);
      updateResearchState();
      if(spec.requireEnvelope){const note=document.createElement('p');note.className='advanced-context-note';const updated=advanced.envelopeManifest?.sourceUpdated?.slice(0,10)||tr('date unknown','datum onbekend','Datum unbekannt'),total=advanced.envelopeManifest?.featureCount?.toLocaleString()||'?';note.textContent=tr(`PDOK Wro bouwvlak extract (${updated}): ${total} Netherlands polygons in the source index. Broad searches use spatial samples. Matches are linked to their IMRO plan; check current Omgevingsplan rules in Omgevingsloket.`,`PDOK Wro-bouwvlakextract (${updated}): ${total} Nederlandse polygonen in de bronindex. Brede zoekopdrachten gebruiken ruimtelijke steekproeven. Controleer het actuele omgevingsplan in het Omgevingsloket.`,`PDOK-Wro-Baufensterauszug (${updated}): ${total} Niederlande-Polygone im Quellenindex. Große Suchgebiete nutzen räumliche Stichproben. Aktuelle Omgevingsplan-Regeln im Omgevingsloket prüfen.`);$('advanced-results').prepend(note);}
      if(advanced.results.length){const bounds=L.latLngBounds(advanced.results.map(r=>[r.point.lat,r.point.lng]));state.map.fitBounds(bounds.pad(.15),{maxZoom:15,padding:[46,46],animate:!window.matchMedia?.('(max-width:900px), (prefers-reduced-motion: reduce)')?.matches});}
      if(spec.accommodationIntent==='accommodation'){const note=document.createElement('p');note.className='advanced-context-note';note.textContent=tr('A mapped campsite and recreation designation do not prove that tiny houses, new buildings or permanent residence are allowed. Open each linked plan and inspect use, building and accommodation rules. Current Omgevingsplan rules may supersede older Wro plans.','Een ingetekende camping of recreatiebestemming bewijst niet dat tiny houses, nieuwbouw of permanent wonen zijn toegestaan. Controleer per locatie de gekoppelde plan- en omgevingsplanregels.','Ein kartierter Campingplatz oder Erholungsgebiet beweist keine Zulässigkeit von Tiny Houses, Neubau oder Dauerwohnen. Die verlinkten Plan- und Omgevingsplan-Regeln je Ort prüfen.');$('advanced-results').prepend(note);}
      if(waterCoverage&&(!waterCoverage.complete||waterCoverage.sampled)){const note=document.createElement('p');note.className='advanced-context-note';note.textContent=tr('Water geometry was sampled in parts of the search area. Missing coverage leaves distances open.','Watergeometrie is in delen van het zoekgebied bemonsterd. Bij ontbrekende dekking blijft de afstand open.','Gewässergeometrien wurden in Teilgebieten geprüft. Bei fehlender Abdeckung bleibt der Abstand offen.');$('advanced-results').prepend(note);}
      if(contextNeeds(spec)&&!onlyParcelDistances(spec)){const note=document.createElement('p');note.className='advanced-context-note';note.textContent=tr('Surroundings: PDOK TOP10NL and ProRail snapshot. Distances to mapped features are approximate. Quietness needs a separate noise check; verify legal rights in Omgevingsloket.','Omgeving: PDOK TOP10NL en ProRail. Afstanden tot kaartobjecten zijn bij benadering. Stilte vraagt een aparte geluidscontrole; controleer rechten in het Omgevingsloket.','Umgebung: PDOK TOP10NL und ProRail. Abstände zu Kartenobjekten sind Näherungen. Ruhe erfordert eine gesonderte Lärmprüfung; Baurecht im Omgevingsloket prüfen.');$('advanced-results').prepend(note);}
      if(advanced.results.length&&!window.PlanViewDesktop?.enabled)status.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
      feedbackOutcome=failed||reason==='sources'?'partial':advanced.results.length?'complete':'empty';
    }catch(error){
      if(ticket!==advanced.ticket)return;
      feedbackOutcome='error';
      const reason=error.planviewAI?'interpretation':error.message==='Context feature limit reached'?'scope-limit':error.sources?.length?'sources':'unexpected';
      if(reason==='interpretation')status.textContent=window.planviewAIMessage?.(error.message)||tr('Check your AI connection in settings.','Controleer je AI-verbinding in de instellingen.','Prüfe deine KI-Verbindung in den Einstellungen.');
      else if(reason==='scope-limit')status.textContent=tr('Choose one municipality or draw a smaller area.','Kies één gemeente of teken een kleiner gebied.','Wähle eine Gemeinde oder markiere ein kleineres Gebiet.');
      else if(reason==='sources')status.textContent=error.sources.join(' · ');
      else status.textContent=tr('Open the search criteria to review this request and try again.','Open de zoekcriteria om deze vraag te bekijken en opnieuw te proberen.','Öffne die Suchkriterien, prüfe die Anfrage und versuche es erneut.');
      searchProgress({phase:'failed',reason,detail:status.textContent,sources:error.sources||[],open:screening?advanced.lastSpec?.unsupported||[]:[]});
      console.warn('Spatial search failed',error);
    }
    finally{if(ticket===advanced.ticket){if(['preparing','sampling','evidence'].includes(advanced.progress?.phase))searchProgress({phase:advanced.pending?'prepared':'incomplete'});button.disabled=false;setSearchBusy(false);if(screening&&advanced.retryPlan&&!signal.aborted)rememberSearch(query,scope,advanced.progress);if(feedbackId&&feedbackOutcome&&!signal.aborted)finishSearchFeedback(feedbackId,feedbackOutcome,feedbackOutcome==='error'?null:advanced.results.length);}}
  }
  async function readSearchSource(name,request,signal){
    try{return await request;}
    catch(error){
      // A source deadline also raises AbortError; only an aborted search is a user cancellation.
      if(signal.aborted||error.message==='Context feature limit reached')throw error;
      throw Object.assign(new Error('Search source unavailable',{cause:error}),{sources:[name]});
    }
  }
  function collectUnavailableSources(evidence,sources){
    if(!evidence)return;
    const names={parcel:'PDOK BRK',buildings:'PDOK BAG',camping:'PDOK TOP10NL · Camping',natura2000:'Natura 2000 (RVO)',envelope:'PDOK Wro · bouwvlak',noise:'RIVM',soil:'BRO',groundwater:'BRO',slope:'PDOK AHN'};
    for(const [key,name] of Object.entries(names)){
      const record=evidence[key];
      if(record&&/HTTP \d{3}|timed? ?out|unavailable|failed to fetch|networkerror|load failed|fetch failed|operation was aborted|operation is aborted/i.test(record.reason||''))
        sources.add(record.source?.dataset||record.source?.title||record.source?.label||name);
    }
  }
  function retrySources(){
    if(!advanced.busy && advanced.resultProgress?.reason==='sources' && advanced.retryPlan)return runSearch(null,advanced.retryPlan);
  }
  Object.assign(advanced,{retrySources,resultSummary,resultVisible,mapCriteriaMet,resultStatus,
    setOpen,setTab:setSearchTab,refreshBackendStatus,startDrawing,cancelDrawing,syncMarkerSelection,
    cancel:()=>{clearSearchFeedback();advanced.abortController?.abort();advanced.ticket++;searchProgress({phase:'stopped',reason:null,sources:[],open:[]});$('advanced-run').disabled=false;$('advanced-status').textContent=!advanced.screening?tr('Criteria preparation stopped.','Voorbereiding criteria gestopt.','Kriterienvorbereitung gestoppt.'):tr('Stopped. Any shown results are partial.','Gestopt. Getoonde resultaten zijn onvolledig.','Gestoppt. Angezeigte Ergebnisse sind unvollständig.');setSearchBusy(false);},
    runManual:spec=>runSearch(spec),run:()=>runSearch(),openResult,redraw:()=>{if(advanced.lastSpec)showResults(advanced.lastSpec);},getScope:()=>selectedScope($('advanced-query').value),
    filterResults:value=>{advanced.filter=['all','matches','review'].includes(value)?value:'all';if(advanced.lastSpec)showResults(advanced.lastSpec);},
    clearSearch:()=>{
      stopHeightBatch();clearSearchFeedback();
      advanced.abortController?.abort();advanced.ticket++;advanced.retryPlan=null;advanced.progress=null;advanced.resultProgress=null;advanced.resultScope=null;advanced.lastScopeName='';advanced.screening=false;
      advanced.groupPicker?.close();advanced.scopeOutline?.remove();advanced.scopeOutline=null;
      advanced.results=[];advanced.filter='all';advanced.lastSpec=null;advanced.lastQuery='';advanced.pending=null;advanced.interpretation=null;advanced.overlay?.clearLayers();advanced.markers?.clearLayers();advanced.hasSearched=false;
      exitDrawing();
      if(advanced.rectangle){state.map.removeLayer(advanced.rectangle);advanced.rectangle=null;}
      advanced.bounds=null;
      $('advanced-query').value='';$('advanced-results').replaceChildren();$('advanced-parsed').hidden=true;
      $('advanced-clear-area').hidden=true;$('advanced-scope-select').querySelector('[value="drawn"]').disabled=true;$('advanced-scope-select').value='view';$('advanced-scope-label').textContent=tr('Current map view','Huidige kaartweergave','Aktueller Kartenausschnitt');
      $('advanced-run').disabled=false;$('advanced-run').textContent=tr('Find areas','Gebieden vinden','Gebiete finden');$('advanced-status').textContent=tr('Search and map results cleared.','Zoekopdracht en kaartresultaten gewist.','Suche und Kartenergebnisse gelöscht.');
      window.dispatchEvent(new CustomEvent('planview-search-cleared'));setSearchTab('request');$('pv-clear-search')?.setAttribute('disabled','');window.dispatchEvent(new CustomEvent('planview-search-results'));setSearchBusy(false);
    }
  });
  async function init(){
    initResearchPanel();
    window.addEventListener('planview-search-busy',event=>{advanced.busy=event.detail.busy;updateResearchState();});
    window.addEventListener('planview-search-results',updateResearchState);
    window.addEventListener('planview-language-change',()=>requestAnimationFrame(translateResearchPanel));
    advanced.overlay=L.layerGroup().addTo(state.map);advanced.markers=L.layerGroup().addTo(state.map);state.map.on('zoomend',renderMarkers);initDrawing();
    renderHistory($('advanced-history-view'));
    $('advanced-toggle').onclick=()=>setOpen(!advanced.open);$('advanced-close').onclick=()=>setOpen(false);$('advanced-draw').onclick=()=>startDrawing(false);
    $('advanced-scope-select').onchange=()=>{advanced.pending=null;$('advanced-run').textContent=tr('Find areas','Gebieden vinden','Gebiete finden');const scope=selectedScope($('advanced-query').value);$('advanced-scope-label').textContent=scope?.name||tr('Choose a municipality on the left','Kies links een gemeente','Links eine Gemeinde wählen');};
    $('advanced-clear-area').onclick=()=>{if(advanced.rectangle)state.map.removeLayer(advanced.rectangle);advanced.rectangle=null;advanced.bounds=null;$('advanced-clear-area').hidden=true;$('advanced-scope-select').querySelector('[value="drawn"]').disabled=true;$('advanced-scope-select').value='view';$('advanced-scope-label').textContent=tr('Current map view','Huidige kaartweergave','Aktueller Kartenausschnitt');};
    $('advanced-run').onclick=()=>runSearch();$('advanced-query').addEventListener('input',()=>{advanced.pending=null;$('advanced-run').textContent=tr('Find areas','Gebieden vinden','Gebiete finden');$('advanced-parsed').hidden=true;});$('advanced-query').addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter')runSearch();});
    document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{$('advanced-query').value=b.dataset.example;$('advanced-query').focus();});
    $('search').addEventListener('focus',()=>setOpen(false));
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||event.defaultPrevented||document.querySelector('dialog[open],#services-dialog:not([hidden])'))return;
      if(advanced.drawing){cancelDrawing({restore:true});return;}
      setOpen(false);
    });
    await refreshBackendStatus();
  }
  window.addEventListener('load',init);
  window.addEventListener('planview-storage-change',()=>{
    advanced.history=loadSearchHistory();renderHistory($('advanced-history-view'));
  });
})();
