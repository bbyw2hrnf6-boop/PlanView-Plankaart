/* Bounded public-notice evidence for a validated candidate parcel.
 * Publication outcomes are historical signals. They do not establish current
 * permission, comparable planning circumstances, or whether work was built.
 */
(function (root, factory) {
  const parcelScreen = typeof module === 'object' && module.exports ? require('./parcel-screen.js') : root.PlanViewParcelScreen;
  const api = factory(parcelScreen);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlanViewPermitScreen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (parcelScreen) {
  'use strict';
  const endpoint = '/api/permits/point';
  const checks = ['permit', 'nearby_precedents', 'granted_unbuilt'];
  const statuses = new Set(['submitted', 'granted', 'refused', 'withdrawn', 'revoked', 'repealed', 'draft', 'extended', 'amended', 'mixed', 'unknown']);
  const statusText = {
    submitted: ['Application published', 'Aanvraag gepubliceerd', 'Antrag veröffentlicht'],
    granted: ['Grant published', 'Verlening gepubliceerd', 'Genehmigung veröffentlicht'],
    refused: ['Refusal published', 'Weigering gepubliceerd', 'Ablehnung veröffentlicht'],
    withdrawn: ['Application withdrawn', 'Aanvraag ingetrokken', 'Antrag zurückgezogen'],
    revoked: ['Permit revoked', 'Vergunning ingetrokken', 'Genehmigung widerrufen'],
    repealed: ['Decision repealed', 'Besluit vernietigd', 'Bescheid aufgehoben'],
    draft: ['Draft decision', 'Ontwerpbesluit', 'Entscheidungsentwurf'],
    extended: ['Procedure extended', 'Procedure verlengd', 'Verfahren verlängert'],
    amended: ['Amendment published', 'Wijziging gepubliceerd', 'Änderung veröffentlicht'],
    mixed: ['Mixed decision', 'Gemengd besluit', 'Gemischter Bescheid'],
    unknown: ['Outcome unconfirmed', 'Uitkomst onbevestigd', 'Ergebnis unbestätigt']
  };
  const text = value => typeof value === 'string' ? value : '';
  const clip = (value, limit) => text(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, limit);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const translate = (language, values) => values[{nl:1, de:2}[language] || 0];
  const abortError = () => Object.assign(new Error('Permit screening cancelled'), {name:'AbortError'});
  function aborted(signal) { if (signal?.aborted) throw abortError(); }
  function requested(intent) { return checks.filter(key => Array.isArray(intent?.checks) && intent.checks.includes(key)); }
  function needs(intent) { return requested(intent).length > 0; }
  function date(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(value))) return null;
    const time = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : null;
  }
  function officialURL(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port
        && ['zoek.officielebekendmakingen.nl', 'repository.overheid.nl'].includes(url.hostname) ? url.href : null;
    } catch { return null; }
  }
  function officialBagURL(value, bagId) {
    try {
      const url=new URL(value),id=decodeURIComponent(url.pathname.split('/').at(-1));
      return url.protocol==='https:' && url.hostname==='api.pdok.nl' && !url.username && !url.password && !url.port
        && url.pathname.startsWith('/kadaster/bag/ogc/v2/collections/pand/items/')
        && new RegExp('(?:^|[.])'+bagId+'$').test(id);
    } catch {return false;}
  }
  function projectExtent(source, intent) {
    const quantity=value=>({een:1,'één':1,one:1,twee:2,two:2,drie:3,three:3}[value?.toLowerCase()] || Number(value) || null);
    const added=/(?:toevoeg\w*(?:\s+van)?|uitbreid\w*.{0,55}met)\s+(een|één|twee|drie|1|2|3)\s+(?:extra\s+|nieuwe\s+)?(?:(?:\d+(?:e|de)|tweede|derde|eerste)\s+)?(?:bouwla(?:ag|gen)|verdieping(?:en)?)/i.exec(source)
      || /\b(een|één|twee|drie|one|two|three|1|2|3)\s+(?:extra|additional|aanvullende)\s+(?:bouwla(?:ag|gen)|verdieping(?:en)?|storeys?|stories|floors?)\b/i.exec(source);
    const total=intent?.project==='additional_storey'
      ? /\b(?:totaal|na (?:uitvoering|uitbreiding))\s+(een|één|twee|drie|one|two|three|1|2|3)\s+(?:bouwla(?:ag|gen)|storeys?|stories|geschosse?)\b/i.exec(source)
      : /\b(?:woning(?:en)?|woonhuis|gebouw|huis|house|building)\s+(?:van|met|bestaande uit|with|of)\s+(een|één|twee|drie|one|two|three|1|2|3)\s+(?:bouwla(?:ag|gen)|storeys?|stories|geschosse?)\b/i.exec(source);
    const addedStoreys=quantity(added?.[1]),targetStoreys=quantity(total?.[1]);
    const requestedAdded=Number.isInteger(intent?.addedStoreys)&&intent.addedStoreys>0?intent.addedStoreys:null;
    const requestedTotal=Number.isInteger(intent?.targetStoreys)&&intent.targetStoreys>0?intent.targetStoreys:null;
    const verified=(!requestedAdded||requestedAdded===addedStoreys)&&(!requestedTotal||requestedTotal===targetStoreys);
    return {state:!requestedAdded&&!requestedTotal?'not_requested':verified?'matched':'unconfirmed',
      requestedAddedStoreys:requestedAdded,requestedTotalStoreys:requestedTotal,addedStoreys,targetStoreys};
  }
  function subject(value, intent) {
    // The title and extracted project description carry the subject. Full notice
    // text may contain unrelated legal boilerplate and is used only for IDs below.
    const source = [value.title, value.summary, value.activity].map(text).join(' ').slice(0, 3000);
    const pattern = intent?.project === 'additional_storey'
      ? /\b(?:dakopbouw\w*|optopp\w*|extra (?:bouwlaag|verdieping)\w*|toevoeg\w*.{0,30}(?:bouwlaag|verdieping)|uitbreid\w*.{0,60}(?:met|middels|door middel van)\s+(?:een\s+)?(?:extra|nieuwe|tweede|2e)\s+(?:bouwlaag|verdieping)|additional stor(?:e?y|ies)|aufstock\w*|zus[aä]tzliche.{0,15}geschoss\w*)\b/gi
      : intent?.project === 'new_build'
        ? /\b(?:nieuwbouw\w*|new build\w*|neubau\w*|(?:oprichten|bouwen|realiseren)\s+(?:(?:van|een|de|het|\d+|nieuwe?)\s+){0,5}(?:woning(?:en)?|woonhuis|woonhuizen|woongebouw(?:en)?|appartement(?:en)?|huis|huizen|gebouw(?:en)?|pand(?:en)?|school|kantoor|bedrijfspand(?:en)?|loods|hal|hotel))\b/gi
        : /\b(?:bouw\w*|omgevingsvergunning|aanvraag|vergunning|construction|permit|baugenehmigung)\b/gi;
    const terms = [...new Set((source.match(pattern) || []).map(value => value.toLowerCase()))].slice(0, 5);
    const uses={housing:/\b(?:woning\w*|woon\w*|appartement\w*|huis|huizen|houses?|homes?|dwell\w*|residential|wohn\w*|h[aä]user)\b/i,
      accommodation:/\b(?:hotel\w*|accommodat\w*|logies|verblijf\w*|onderkom\w*|unterkunft\w*|herberg\w*)\b/i,
      industrial:/\b(?:bedrijfspand\w*|industrie\w*|industrial|warehouse\w*|factory|fabriek\w*|gewerbe\w*)\b/i};
    let useMatches=!uses[intent?.subjectUse] || uses[intent.subjectUse].test(source);
    const ancillary=/\b(?:garage\w*|schuur|schuren|berging\w*|bijgebouw\w*|sheds?)\b/i.test(source);
    const mainHousing=/(?:nieuwbouw|bouwen|oprichten|realiseren)\s+(?:(?:van|een|de|het|\d+|nieuwe?)\s+){0,5}(?:woning\w*|appartement\w*|woongebouw\w*|huis|huizen)\b/i.test(source);
    if(intent?.subjectUse==='housing' && intent.project==='new_build' && ancillary && !mainHousing)useMatches=false;
    if(intent?.project==='additional_storey') {
      const title=text(value.title);
      const existingFloor=/\b(?:uitbreid\w*|vergrot\w*|aanpass\w*)\s+(?:van\s+)?(?:(?:de|een|bestaande)\s+)*(?:\d+(?:e|de)|tweede|derde|eerste)\s+verdieping\b/i.test(title);
      const maintenance=/\b(?:vervang\w*|herstel\w*|onderhoud\w*|repar\w*|renov\w*|wijzig\w*|isole\w*|slop\w*|sloop\w*|verwijder\w*|zonnepane\w*|zonnecollect\w*|dakbedekk\w*|dakpann\w*|kozijnen?|ramen)\b/i.test(title);
      if(existingFloor || maintenance)useMatches=false;
    }
    if(intent?.project==='new_build' && /\b(?:in|binnen)\s+(?:(?:de|een|het)\s+)?bestaand\w*\s+(?:pand|gebouw|schuur|woning)\b/i.test(source))useMatches=false;
    return {project: ['additional_storey', 'new_build'].includes(intent?.project) ? intent.project : 'unspecified',
      requestedUse:intent?.subjectUse || 'unspecified', relation: terms.length && useMatches ? 'matched_terms' : 'unconfirmed', terms,
      extent:projectExtent(source,intent)};
  }
  function subjectUse(query) {
    if(/\b(?:woning\w*|woon\w*|huis|huizen|houses?|homes?|dwell\w*|residential|wohn\w*|h[aä]user)\b/i.test(text(query)))return 'housing';
    if(/\b(?:hotel\w*|accommodat\w*|logies|verblijf\w*|onderkom\w*|unterkunft\w*|herberg\w*)\b/i.test(text(query)))return 'accommodation';
    if(/\b(?:bedrijfspand\w*|industrie\w*|industrial|warehouse\w*|factory|fabriek\w*|gewerbe\w*)\b/i.test(text(query)))return 'industrial';
    return 'unspecified';
  }
  function relation(association) {
    if (association?.certain === true && association.kind === 'parcel') return 'same_parcel';
    if (association?.certain === true && association.kind === 'address') return 'same_parcel_address';
    return {title_address:'inferred_address', area:'area', mapped_location:'mapped_location', nearby:'nearby'}[association?.kind] || 'unconfirmed';
  }
  function notice(value, intent) {
    const url = officialURL(value?.url);
    if (!value || !/^(?:gmb|stcrt|prb|wsb|bgr)-\d{4}-\d{1,9}$/.test(text(value.id)) || !url) return null;
    return {id:value.id, title:clip(value.title, 700), status:statuses.has(value.status) ? value.status : 'unknown',
      date:date(value.date), decisionDate:date(value.decisionDate), url,
      relation:relation(value.association), associationLabel:clip(value.association?.label, 240),
      subject:subject(value, intent), sourceAvailable:value.sourceAvailable === true,
      bagIds:[...new Set(([value.title,value.summary,value.sourceText].map(text).join(' ').match(/\b\d{16}\b/g)||[]))].slice(0,20),
      excerpt:clip(value.summary || value.sourceText, 620), constructionState:'unconfirmed'};
  }
  function empty(reason, intent, state = 'unknown') {
    return {version:1, state, reason, project:intent?.project || 'none', cases:[], sameParcel:[], nearby:[],
      findings:{permit:'unknown', nearbyPrecedents:'unknown', grantedUnbuilt:'unknown'},
      coverage:{complete:false, available:false, checked:0, hasMore:false, warnings:[reason]}, source:null};
  }
  function validatedLocation(point, evidence) {
    const parcel = evidence?.parcel;
    if (parcel?.state !== 'checked' || parcel.complete !== true || !parcel.geometry || !parcelScreen?.geometry?.pointRelation) return null;
    if (![point?.lat, point?.lng].every(Number.isFinite) || point.lat < 50 || point.lat > 54 || point.lng < 3 || point.lng > 8) return null;
    try { if (parcelScreen.geometry.pointRelation(point, parcel.geometry) !== 1) return null; } catch { return null; }
    const parcelId = parcel.localId || parcel.id;
    if (!/^[A-Za-z0-9_.:\/-]{1,160}$/.test(text(parcelId))) return null;
    return {point:{lat:+point.lat.toFixed(6), lng:+point.lng.toFixed(6)}, parcelId,
      canonicalId: text(parcel.label).trim().split(/\s+/).length === 3 ? parcel.label.trim().replace(/\s+/g, '-') : null};
  }
  function summarize(raw, location, intent, parcelEvidence, currentTime = Date.now()) {
    const warnings = Array.isArray(raw?.coverage?.warnings) ? raw.coverage.warnings.filter(value => /^[a-z_]{1,80}$/.test(text(value))) : [];
    const returned = raw?.location;
    const samePoint = [returned?.point?.lat, returned?.point?.lng].every(Number.isFinite)
      && Math.abs(returned.point.lat - location.point.lat) < .000001 && Math.abs(returned.point.lng - location.point.lng) < .000001;
    const identity = typeof returned?.parcelId === 'string' && returned.parcelId
      && (!location.canonicalId || returned.parcelId === location.canonicalId);
    const invalidLocation = warnings.some(code => /parcel_(?:identity_changed|unavailable|ambiguous|not_found|query_truncated)/.test(code));
    if (raw?.version !== 1 || !Array.isArray(raw.cases) || !raw.coverage || !samePoint || !identity || invalidLocation) return empty('permit-location-unconfirmed', intent);
    const cases = raw.cases.slice(0, 25).map(item => {
      if (!item || !Array.isArray(item.events)) return null;
      const selectedEvent = item.events.find(event => event?.id === item.statusEventId);
      const retained = item.events.slice(-10);
      if (selectedEvent && !retained.includes(selectedEvent)) retained.unshift(selectedEvent);
      const events = retained.map(event => notice(event, intent)).filter(Boolean);
      if (!events.length) return null;
      // Use the source-selected status event rather than the newest publication.
      const statusEvent = events.find(event => event.id === item.statusEventId) || null;
      return {id:clip(item.id, 240), title:clip(item.title, 700), authority:clip(item.authority, 240),
        status:statusEvent ? statusEvent.status : 'unknown', statusDate:statusEvent?.decisionDate || statusEvent?.date || null,
        latestDate:date(item.latestDate), relation:relation(item.association),
        subject:subject(item, intent), statusEvent, events, contextSimilarity:'unconfirmed', constructionState:'unconfirmed'};
    }).filter(Boolean);
    const sameParcel = cases.filter(item => ['same_parcel', 'same_parcel_address'].includes(item.relation));
    const nearby = cases.filter(item => !sameParcel.includes(item));
    const relevantDirect = sameParcel.filter(item => item.statusEvent?.subject.relation === 'matched_terms'
      && item.statusEvent.subject.extent.state!=='unconfirmed'
      && item.statusEvent.sourceAvailable && ['same_parcel', 'same_parcel_address'].includes(item.statusEvent.relation));
    const grants = relevantDirect.filter(item => item.status === 'granted');
    const adverse = relevantDirect.filter(item => ['refused', 'withdrawn', 'revoked', 'repealed'].includes(item.status));
    const permit = grants.length && adverse.length ? 'mixed' : grants.length ? 'positive' : adverse.length ? 'negative' : 'unknown';
    const planned = Array.isArray(parcelEvidence?.buildings?.plannedBuildings) ? parcelEvidence.buildings.plannedBuildings : [];
    const registeredUnbuilt = intent?.project === 'new_build' ? grants.flatMap(item => planned.filter(building => {
      const registeredAt=Date.parse(building.registeredAt), checkedAt=Date.parse(building.checkedAt),grantDate=Date.parse(item.statusDate);
      return /^\d{16}$/.test(text(building.bagId)) && item.statusEvent.bagIds.includes(building.bagId)
        && building.status==='Bouwvergunning verleend' && Number.isFinite(registeredAt) && Number.isFinite(checkedAt)
        && Number.isFinite(grantDate) && registeredAt>=grantDate && registeredAt<=checkedAt
        && checkedAt<=currentTime+60000 && currentTime-checkedAt<=86400000
        && new Date(checkedAt).toISOString().slice(0,10)===raw.asOf
        && building.overlapAreaM2>0 && officialBagURL(building.sourceUrl, building.bagId);
    }).map(building => ({caseId:item.id,noticeId:item.statusEvent.id,bagId:building.bagId,status:building.status,
      registeredAt:building.registeredAt,checkedAt:building.checkedAt,sourceUrl:building.sourceUrl,noticeUrl:item.statusEvent.url,
      definitionUrl:'https://catalogus.kadaster.nl/bag/nl/page/BouwvergunningVerleend'}))) : [];
    const hasMore = raw.nextCursor != null || raw.coverage.hasMore === true;
    return {version:1, state:raw.coverage.partial === true || hasMore ? 'partial' : 'checked', reason:'', project:intent?.project || 'none',
      cases, sameParcel, nearby,
      findings:{permit, nearbyPrecedents:nearby.some(item => item.subject.relation === 'matched_terms' || item.statusEvent?.subject.relation === 'matched_terms') ? 'context' : 'unknown', grantedUnbuilt:registeredUnbuilt.length?'positive':'unknown'},
      registeredUnbuilt,
      coverage:{complete:false, available:true, checked:cases.length, hasMore, warnings:[...new Set([...warnings, 'historical_coverage_unknown', 'notice_status_not_legal_finality', 'construction_state_unconfirmed', 'nearby_context_not_comparable'])]},
      source:{dataset:'KOOP official publications', endpoint, point:location.point, parcelId:returned.parcelId,
        retrievedAt:clip(raw.retrievedAt, 40), asOf:date(raw.asOf)}};
  }
  function createClient(settings = {}) {
    const request = settings.fetch || ((...args) => fetch(...args)), now = settings.now || (() => Date.now());
    const timeoutMs = Math.max(100, Math.min(60000, settings.timeoutMs || 50000));
    const cache = new Map(), pending = new Map();
    let tail = Promise.resolve();
    function wait(job, signal) {
      job.users++;
      return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (fn, value) => {
          if (settled) return;
          settled = true; signal?.removeEventListener('abort', stop); job.users--;
          if (!job.users) job.controller.abort();
          fn(value);
        };
        const stop = () => finish(reject, abortError());
        if (signal?.aborted) { stop(); return; }
        signal?.addEventListener('abort', stop, {once:true});
        job.promise.then(value => finish(resolve, value), error => finish(reject, error));
      });
    }
    async function retrieve(location, signal) {
      const key = location.parcelId + '|' + location.point.lat + '|' + location.point.lng;
      const saved = cache.get(key);
      if (saved && saved.until > now()) return saved.value;
      let job = pending.get(key);
      if (!job) {
        job = {users:0, controller:new AbortController()};
        const run = async () => {
          aborted(job.controller.signal);
          const timer = setTimeout(() => job.controller.abort(), timeoutMs);
          try {
            const response = await request(endpoint, {method:'POST', credentials:'same-origin', cache:'no-store',
              headers:{'Content-Type':'application/json'}, body:JSON.stringify({point:location.point, parcelId:location.parcelId}), signal:job.controller.signal});
            if (!response.ok) throw Error(response.status === 429 ? 'permit-service-busy' : 'permit-service-unavailable');
            if (Number(response.headers?.get?.('Content-Length')) > 2000000) throw Error('permit-response-too-large');
            const body = await response.text();
            if (body.length > 2000000) throw Error('permit-response-too-large');
            const raw = JSON.parse(body); aborted(job.controller.signal);
            if (raw?.version !== 1 || !Array.isArray(raw.cases) || raw.cases.length > 25) throw Error('permit-response-unreadable');
            cache.set(key, {value:raw, until:now() + 300000});
            while (cache.size > 24) cache.delete(cache.keys().next().value);
            return raw;
          } finally { clearTimeout(timer); }
        };
        job.promise = tail.then(run).finally(() => pending.delete(key));
        // The authenticated public-notice endpoint permits one lease per user.
        tail = job.promise.catch(() => {}); pending.set(key, job);
      }
      return wait(job, signal);
    }
    async function inspect(point, options = {}) {
      const intent = {...options.planningIntent,subjectUse:subjectUse(options.query)};
      if (!needs(intent)) return empty('not-requested', intent, 'not-requested');
      aborted(options.signal);
      const location = validatedLocation(point, options.parcelEvidence);
      if (!location) return empty('candidate-parcel-unconfirmed', intent);
      try { return summarize(await retrieve(location, options.signal), location, intent, options.parcelEvidence, now()); }
      catch (error) { aborted(options.signal); return empty(/^permit-/.test(error.message) ? error.message : 'permit-service-unavailable', intent); }
    }
    return {inspect, clearCache:() => cache.clear()};
  }
  function evaluate(evidence, intent) {
    const result = requested(intent).map(key => ({key, status:key==='granted_unbuilt'&&evidence?.findings?.grantedUnbuilt==='positive'?'pass':'unknown', actual:key === 'permit' ? evidence?.findings?.permit || 'unknown'
      : key === 'nearby_precedents' ? evidence?.findings?.nearbyPrecedents || 'unknown' : evidence?.findings?.grantedUnbuilt || 'unknown', expected:'verified'}));
    const missing=result.filter(item=>item.status==='unknown').map(item=>item.key);
    return {pass:true, status:missing.length ? 'unknown' : 'pass', checks:result, failed:[], missing, unknown:missing};
  }
  function render(evidence, language = 'en', {compact = false} = {}) {
    if (!evidence || evidence.state === 'not-requested') return '';
    const heading = translate(language, ['Permit history screening', 'Vergunningenonderzoek', 'Bauantragsscreening']);
    const note = translate(language, ['A published decision does not establish current permission or whether the work was built. Nearby cases have unverified comparability.', 'Een gepubliceerd besluit stelt huidige toestemming of uitvoering niet vast. Vergelijkbaarheid van nabijgelegen zaken is onbevestigd.', 'Ein veröffentlichter Bescheid belegt weder aktuelle Zulässigkeit noch Bauausführung. Vergleichbarkeit benachbarter Fälle ist ungeprüft.']);
    const unavailable = evidence.reason==='not-screened-budget'
      ? translate(language, ['Not screened within the automatic request budget.', 'Niet onderzocht binnen het automatische aanvraagbudget.', 'Im begrenzten automatischen Abruf noch nicht geprüft.'])
      : translate(language, ['Publication evidence unavailable for this candidate.', 'Publicatiebewijs voor deze kandidaat niet beschikbaar.', 'Veröffentlichungsbelege für diesen Kandidaten nicht verfügbar.']);
    const emptyText = translate(language, ['No matching case in this retrieved page. Historical coverage remains incomplete.', 'Geen passende zaak op deze opgehaalde pagina. Historische dekking blijft onvolledig.', 'Kein passender Fall auf dieser abgerufenen Seite. Historische Abdeckung bleibt unvollständig.']);
    const label = item => translate(language, ['Same parcel', 'Zelfde perceel', 'Gleiches Flurstück']) + (item.relation === 'same_parcel_address' ? ' · ' + translate(language, ['address linked', 'adres gekoppeld', 'Adresse zugeordnet']) : '');
    const items = [...(evidence.sameParcel || []), ...(evidence.nearby || [])].slice(0, compact ? 2 : 8);
    const list = items.map(item => {
      const source = item.statusEvent || item.events?.[0];
      const outcomeRelation = source?.relation || item.relation;
      const association = ['same_parcel', 'same_parcel_address'].includes(outcomeRelation) ? label({...item, relation:outcomeRelation})
        : translate(language, ['Area / nearby context · parcel link unconfirmed', 'Gebied / omgeving · perceelkoppeling onbevestigd', 'Flächen-/Umgebungskontext · Grundstücksbezug unbestätigt']);
      const outcome = translate(language, statusText[item.status] || statusText.unknown);
      const extent=source?.subject?.extent;
      const extentNote=extent?.state==='unconfirmed' ? `<span>${escape(translate(language,['The published project extent does not verify the requested storey count.','De gepubliceerde projectomvang bevestigt het gevraagde aantal bouwlagen niet.','Der veröffentlichte Projektumfang bestätigt die gewünschte Geschosszahl nicht.']))}</span>` : '';
      return `<li><strong>${escape(outcome)}</strong> · ${escape(association)}${item.statusDate ? ' · ' + escape(item.statusDate) : ''}<span>${escape(source?.title||item.title)}</span>${extentNote}${source ? `<a href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(translate(language, ['Official notice', 'Officiële publicatie', 'Amtliche Veröffentlichung']))} ↗</a>` : ''}</li>`;
    }).join('');
    const observations=(evidence.registeredUnbuilt||[]).map(item=>`<p>${escape(translate(language,['Same new building: BAG still records “Bouwvergunning verleend” as checked on','Zelfde nieuwe pand: BAG vermeldt nog “Bouwvergunning verleend”, gecontroleerd op','Dasselbe neue Gebäude ist laut BAG zum Prüfzeitpunkt noch als „Bouwvergunning verleend“ registriert']))} ${escape(item.checkedAt)} · <a href="${escape(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">BAG ${escape(item.bagId)} ↗</a></p>`).join('');
    return `<section class="pv-permit-screen"><strong>${escape(heading)}</strong>${list ? `<ul>${list}</ul>` : `<p>${escape(evidence.coverage?.available ? emptyText : unavailable)}</p>`}${observations}<p>${escape(note)}</p>${evidence.coverage?.hasMore ? `<p>${escape(translate(language, ['More publications are available; only the first page was screened.', 'Meer publicaties beschikbaar; alleen de eerste pagina is onderzocht.', 'Weitere Veröffentlichungen vorhanden. Nur die erste Seite wurde geprüft.']))}</p>` : ''}</section>`;
  }
  const client = createClient();
  return {needs, inspect:client.inspect, clearCache:client.clearCache, createClient, evaluate, render, summarize,
    matchSubject:(value, intent, query='') => subject(value, {...intent,subjectUse:subjectUse(query)}),
    limits:Object.freeze({maxCandidates:6, requestsPerCandidate:1, cacheTtlMs:300000}),
    notChecked:(reason, intent) => empty(reason || 'not-screened-budget', intent)};
});
