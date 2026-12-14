import { fetchPointCorpus } from './rule-sources.mjs';
import { evidenceInput, collectRuleEvidence } from './planning-rule-evidence.mjs';
import { cleanRuleInput, rankRuleSources, callRuleOpenAI } from './rule-answer.mjs';
import { RoutingError, cleanRouteInput, callRouting } from './routes.mjs';
import { PermitError, cleanPermitInput, fetchPermits } from './permits.mjs';
import { cleanPermitDiscoveryInput, fetchMunicipalityPermitLeads } from './permit-discovery.mjs';
import { RPError, cleanPlanId, fetchPlanMetadata } from './rp.mjs';
import { DSOReferenceError, fetchPointReferences } from './dso-references.mjs';
import { cleanPermitQuestionInput, retrievePermitQuestionSources, callPermitIntentOpenAI, callPermitOpenAI } from './permit-answer.mjs';
import { defaultSearchSettings, searchModels, validSearchSettings, searchSettingsOwner, hasSearchSettingsStore, searchMetadata } from './ai-search-settings.mjs';
// Server-only PlanView API. No prompts, keys or results are logged or cached.
export class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export const metadata = Object.freeze(searchMetadata());
const encoder = new TextEncoder();
const encode = bytes => btoa(String.fromCharCode(...bytes));
const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const credentialOwner=(env,user)=>env.PLANVIEW_CREDENTIAL_OWNER_UID||user;
const credentialMetadata=(env,user)=>env.PLANVIEW_CREDENTIAL_OWNER_UID?{credentialScope:'shared',canManageKeys:user===env.PLANVIEW_CREDENTIAL_OWNER_UID}:{};
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
});

async function loadSearchSettings(env) {
  // The Sites/D1 and local runtimes keep their existing default and storage path.
  if (!hasSearchSettingsStore(env)) return defaultSearchSettings;
  try {
    const value = await env.AI_SEARCH_SETTINGS.get();
    return validSearchSettings(value) ? { model: value.model, reasoning: value.reasoning } : defaultSearchSettings;
  } catch { throw new ApiError(503, 'model_settings_unavailable'); }
}

const modelSettingsResponse = (env, user, settings) => ({
  ...searchMetadata(settings), models: searchModels,
  canManageModel: hasSearchSettingsStore(env) && user === searchSettingsOwner(env)
});

function requireSameOriginJSON(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin || request.headers.get('Sec-Fetch-Site') === 'cross-site' || request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') throw new ApiError(403, 'same_origin_required');
}

async function cryptoKey(secret) {
  if (!secret) throw new ApiError(503, 'storage_unavailable');
  return crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encryptKey(value, user, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`planview:v1:${user}`) }, await cryptoKey(secret), encoder.encode(value));
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}
async function storedKey(env, user) {
  user=credentialOwner(env,user);
  const row = await env.DB.prepare('SELECT ciphertext, iv FROM ai_credentials WHERE user_id = ?').bind(user).first();
  if (!row) return null;
  const value = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(row.iv), additionalData: encoder.encode(`planview:v1:${user}`) }, await cryptoKey(env.PLANVIEW_CREDENTIAL_KEY), decode(row.ciphertext));
  return new TextDecoder().decode(value);
}
export function validateSchema(value,schema){
 const types=Array.isArray(schema.type)?schema.type:[schema.type];
 const type=value===null?'null':Array.isArray(value)?'array':typeof value==='number'&&Number.isInteger(value)&&types.includes('integer')?'integer':typeof value;
 if(!types.includes(type)||schema.enum&&!schema.enum.includes(value))throw new ApiError(502,'invalid_ai_response');
 if((type==='number'||type==='integer')&&(!Number.isFinite(value)||schema.minimum!==undefined&&value<schema.minimum||schema.maximum!==undefined&&value>schema.maximum))throw new ApiError(502,'invalid_ai_response');
 if(type==='string'&&(value.length>(schema.maxLength||3000)))throw new ApiError(502,'invalid_ai_response');
 if(type==='array'){if(value.length>(schema.maxItems||30))throw new ApiError(502,'invalid_ai_response');return value.map(x=>validateSchema(x,schema.items));}
 if(type==='object'){if((schema.required||[]).some(k=>!(k in value))||schema.additionalProperties===false&&Object.keys(value).some(k=>!(k in schema.properties)))throw new ApiError(502,'invalid_ai_response');return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,validateSchema(v,schema.properties[k])]));}
 return value;
}
export function validateFilters(value,schema){
 let input=value;
 if(value&&typeof value==='object'&&!Array.isArray(value)){
  if(schema.properties?.planningIntent&&!('planningIntent' in value))input={...input,planningIntent:{project:'none',checks:[],targetStoreys:null,addedStoreys:null}};
  const rules=value.distanceRules;
  if(schema.properties?.distanceRules?.properties?.surface_water&&rules&&typeof rules==='object'&&!Array.isArray(rules)&&!('surface_water' in rules)){
   input={...input,distanceRules:{...rules,surface_water:{minKm:null,maxKm:null}}};
  }
 }
 const clean=validateSchema(input,schema);
 for(const rule of Object.values(clean.distanceRules||{}))if(rule.minKm!==null&&rule.maxKm!==null&&rule.minKm>rule.maxKm)throw new ApiError(502,'invalid_ai_response');
 const site=clean.siteCriteria||{},planning=clean.planningIntent;
 if(site.parcelMinAreaM2!=null&&site.parcelMaxAreaM2!=null&&site.parcelMinAreaM2>site.parcelMaxAreaM2)throw new ApiError(502,'invalid_ai_response');
 if((clean.groups||[]).some(x=>(clean.excludeGroups||[]).includes(x))||(clean.statuses||[]).some(x=>(clean.excludeStatuses||[]).includes(x)))throw new ApiError(502,'invalid_ai_response');
 if(planning&&planning.targetStoreys!==null&&planning.project==='none')throw new ApiError(502,'invalid_ai_response');
 if(planning&&planning.addedStoreys!==null&&(planning.targetStoreys!==null||planning.project!=='additional_storey'))throw new ApiError(502,'invalid_ai_response');
 if(planning)planning.checks=[...new Set(planning.checks)];
 if(planning?.project==='additional_storey'){
  if(clean.requireUnbuilt||clean.potentialBuildingLand||site.maxBuildingCoveragePercent===0)throw new ApiError(502,'invalid_ai_response');
  clean.siteCriteria.requireExistingBuilding=true;
  if(!planning.checks.includes('building_height'))planning.checks.unshift('building_height');
 }
 if(clean.potentialBuildingLand||planning?.project==='new_build'){
  if(site.requireExistingBuilding)throw new ApiError(502,'invalid_ai_response');
  clean.potentialBuildingLand=clean.requireEnvelope=clean.requireUnbuilt=true;
 }
 return clean;
}
export function cleanInput(payload) {
  if (!payload || typeof payload.query !== 'string' || !payload.query.trim() || payload.query.length > 1200) throw new ApiError(400, 'invalid_query');
  const c = payload.context ?? {};
  if (!c || typeof c !== 'object' || Array.isArray(c) || JSON.stringify(c).length > 3200) throw new ApiError(400, 'invalid_context');
  const counts = c.nearbyFeatureCounts && typeof c.nearbyFeatureCounts === 'object' ? c.nearbyFeatureCounts : {};
  return { query: payload.query.trim(), context: {
    scope: String(c.scope || 'Nederland').slice(0, 100), interfaceLanguage: ['en', 'nl', 'de'].includes(c.interfaceLanguage) ? c.interfaceLanguage : 'en',
    sampledPlanFeatures: (Array.isArray(c.sampledPlanFeatures) ? c.sampledPlanFeatures : []).slice(0, 8).filter(x => x && typeof x === 'object').map(x => ({ designation: String(x.designation || '').slice(0, 100), group: String(x.group || '').slice(0, 40) })),
    nearbyFeatureCounts: Object.fromEntries(Object.entries(counts).filter(([k,v]) => ['camping','towns','industry','roads','station','park','sports','cemetery','swimming_pool','marina','hospital','allotments','recreation_area'].includes(k) && Number.isFinite(v)).map(([k,v]) => [k, Math.max(0, Math.min(3000, Math.trunc(v)))])),
    nearbyExamples: (Array.isArray(c.nearbyExamples) ? c.nearbyExamples : []).filter(x => typeof x === 'string').slice(0, 6).map(x => x.slice(0, 80))
  } };
}
// Validated model intent is preserved; no keyword-based server overrides.
const stabilize=(filters)=>filters;
export async function callOpenAI(key, payload, config, schema, fetcher = fetch, settings = defaultSearchSettings) {
  const { query, context } = cleanInput(payload);
  const selected = searchMetadata(settings);
  let response;
  try {
    response = await fetcher('https://api.openai.com/v1/responses', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: selected.model, reasoning: { effort: selected.reasoning }, store: false, max_output_tokens: 8192,
        input: [{ role: 'system', content: config.instructions }, { role: 'user', content: JSON.stringify({ mapSnapshot: context, searchText: query }) }],
        text: { format: { type: 'json_schema', name: 'planview_search_filters', strict: true, schema } } })
    });
  } catch { throw new ApiError(502, 'provider_unavailable'); }
  if (!response.ok) throw new ApiError(response.status === 429 ? 429 : 502, response.status === 401 ? 'invalid_api_key' : response.status === 403 || response.status === 404 ? 'model_access_denied' : response.status === 429 ? 'provider_limit' : 'provider_unavailable');
  const raw = await response.text();
  if (raw.length > 200000) throw new ApiError(502, 'invalid_ai_response');
  let filters;
  try {
    const result = JSON.parse(raw);
    if (result.status !== 'completed') throw new Error();
    const output = (result.output || []).filter(x => x.type === 'message').flatMap(x => x.content || []).filter(x => x.type === 'output_text').map(x => x.text).join('');
    filters = validateFilters(JSON.parse(output), schema);
  } catch { throw new ApiError(502, 'invalid_ai_response'); }
  return { ...stabilize(filters, query), ...selected, engine: selected.model };
}
async function readBody(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new ApiError(413, 'request_too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'invalid_request');
  let size = 0; const chunks = [];
  for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.length; if (size > limit) { await reader.cancel(); throw new ApiError(413, 'request_too_large'); } chunks.push(value); }
  try { const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; } return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new ApiError(400, 'invalid_request'); }
}
async function acquire(env, user, leaseMs=130000, requestLimit=12, errorCode='request_limit') {
  const now = Date.now(), lease = now + leaseMs;
  const result = await env.DB.prepare(`INSERT INTO ai_usage (user_id, window_start, requests, busy_until) VALUES (?, ?, 1, ?)
    ON CONFLICT(user_id) DO UPDATE SET window_start = CASE WHEN window_start < ? THEN ? ELSE window_start END,
      requests = CASE WHEN window_start < ? THEN 1 ELSE requests + 1 END, busy_until = ?
    WHERE busy_until < ? AND (window_start < ? OR requests < ?)`).bind(user, now, lease, now-300000, now, now-300000, lease, now, now-300000,requestLimit).run();
  if (!result.meta.changes) throw new ApiError(429, errorCode);
  return lease;
}
const publicRoutingUsage='__planview_global_osrm__';
async function acquirePublicRouting(env){
  const start=Date.now(),lease=start+25000;
  const result=await env.DB.prepare(`INSERT INTO ai_usage (user_id, window_start, requests, busy_until) VALUES (?, ?, 0, ?)
    ON CONFLICT(user_id) DO UPDATE SET window_start = excluded.window_start, busy_until = excluded.busy_until
    WHERE busy_until <= ?`).bind(publicRoutingUsage,start,lease,start).run();
  if(!result.meta.changes)throw new ApiError(429,'routing_limit');
  return {start,lease};
}
async function releasePublicRouting(env,{start,lease}){
  // Retain 1.1 seconds between starts even if the provider replies immediately.
  await env.DB.prepare('UPDATE ai_usage SET busy_until = ? WHERE user_id = ? AND busy_until = ?')
    .bind(Math.max(start+1100,Date.now()),publicRoutingUsage,lease).run();
}
async function storedSourceKey(env,user,provider){
 user=credentialOwner(env,user);
 const row=await env.DB.prepare('SELECT ciphertext, iv FROM source_credentials WHERE user_id = ? AND provider = ?').bind(user,provider).first();if(!row)return null;
 const value=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(row.iv),additionalData:encoder.encode(`planview:v1:${user}:${provider}`)},await cryptoKey(env.PLANVIEW_CREDENTIAL_KEY),decode(row.ciphertext));return new TextDecoder().decode(value);
}
async function sourceSettings(env,user,payload){
 const access=credentialMetadata(env,user);user=credentialOwner(env,user);
 if(payload!==undefined){if(!payload||Array.isArray(payload)||!Object.keys(payload).length||Object.keys(payload).some(k=>!['dso','rp','ors'].includes(k)))throw new ApiError(400,'invalid_source_settings');
  const updates=Object.entries(payload).map(([provider,value])=>{if(typeof value!=='string')throw new ApiError(400,'invalid_source_settings');const key=value.trim();if(key&&!new RegExp(`^[A-Za-z0-9_.~+/-]{8,${provider==='ors'?2048:256}}$`).test(key))throw new ApiError(400,'invalid_source_key');return [provider,key];});
  for(const [provider,key] of updates){if(!key)await env.DB.prepare('DELETE FROM source_credentials WHERE user_id = ? AND provider = ?').bind(user,provider).run();
   else{const encrypted=await encryptKey(key,user+':'+provider,env.PLANVIEW_CREDENTIAL_KEY);await env.DB.prepare('INSERT INTO source_credentials (user_id, provider, ciphertext, iv, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id,provider) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, updated_at=excluded.updated_at').bind(user,provider,encrypted.ciphertext,encrypted.iv,Date.now()).run();}}}
 const rows=await Promise.all(['dso','rp','ors'].map(provider=>env.DB.prepare('SELECT updated_at FROM source_credentials WHERE user_id = ? AND provider = ?').bind(user,provider).first()));return {configured:{dso:!!rows[0],rp:!!rows[1],ors:!!rows[2]},storage:'cloud-account',...access,capabilities:{ruleText:true,dsoReferences:true,dsoGeometry:false,rpMetadata:true,routing:true}};
}
async function rulesSearch(payload,env,user,fetcher,selection){
 let input;try{input=cleanRuleInput(payload);}catch(error){throw new ApiError(400,error.message);}
 const dso=await storedSourceKey(env,user,'dso');if(!dso)return json({state:'unavailable',error:'dso_key_missing',sources:[],coverage:{complete:false,documentsChecked:0,documentsAvailable:0,warnings:['dso_key_missing']}});
 const lease=await acquire(env,user,200000);
 try{const corpus=await fetchPointCorpus(input.point,dso,fetcher,{query:input.query}),ranked=rankRuleSources(corpus,input.query);const response={state:ranked.sources.length?'matches':'unavailable',sources:ranked.sources,coverage:ranked.coverage,point:input.point,checkedAt:corpus.availableAt};
  if(input.planId)response.coverage.warnings.push('The clicked PDOK IMRO source may contain transitional planning rules not included in the DSO text corpus: '+input.planId);
  if(!response.sources.length)return json(response);
  const key=await storedKey(env,user);if(!key){response.coverage.warnings.push('api_key_missing');return json(response);}
  try{const settings=await selection();response.answer=await callRuleOpenAI(key,input,response.sources,fetcher,settings);Object.assign(response,searchMetadata(settings));response.state=response.answer.citations.length?'answered':'matches';}catch{response.coverage.warnings.push('ai_unavailable');}
  return json(response);
 }catch{throw new ApiError(502,'rule_sources_unavailable');}finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(user,lease).run();}
}
async function permitsSearch(payload,env,user,fetcher,selection){
 const input=cleanPermitQuestionInput(payload),leaseUser=user+':permit-questions';
 const lease=await acquire(env,leaseUser,210000,12,'permit_question_limit');
 try{
  let key,intent=null,intentWarning=null,modelSettings;
  try{key=env.PLANVIEW_CREDENTIAL_KEY?await storedKey(env,user):null;}catch{intentWarning='ai_unavailable';}
  if(key){try{modelSettings=await selection();intent=await callPermitIntentOpenAI(key,input,fetcher,modelSettings);}catch{intentWarning='permit_intent_unavailable';}}
  else intentWarning=intentWarning||'permit_intent_unavailable';
  const response=await retrievePermitQuestionSources(input,fetcher,intent);
  if(modelSettings)Object.assign(response,searchMetadata(modelSettings));
  if(intentWarning)response.coverage.warnings.push(intentWarning);
  response.coverage.warnings.push('permit_documents_not_loaded');
  if(!response.sources.length)return json(response);
  if(!key){response.coverage.warnings.push('api_key_missing');return json(response);}
  try{modelSettings??=await selection();response.answer=await callPermitOpenAI(key,input,response.sources,fetcher,modelSettings);Object.assign(response,searchMetadata(modelSettings));response.state=response.answer?.citations?.length?'answered':'matches';}
  catch{response.coverage.warnings.push('ai_unavailable');}
  return json(response);
 }finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(leaseUser,lease).run();}
}
export async function handleApi(request, env, user, config, schema, fetcher = fetch) {
  try {
    if (!user) throw new ApiError(401, 'sign_in_required');
    const path = new URL(request.url).pathname;
    let selectionPromise;
    const selection = () => selectionPromise ??= loadSearchSettings(env);
    if (path === '/api/ai/model') {
      if (request.method === 'GET') return json(modelSettingsResponse(env, user, await selection()));
      if (request.method !== 'POST') throw new ApiError(404, 'unknown_endpoint');
      // Unlike per-user keys, shared model settings never fall back to caller ownership.
      if (!hasSearchSettingsStore(env) || user !== searchSettingsOwner(env)) throw new ApiError(403, 'model_managed_centrally');
      requireSameOriginJSON(request);
      const value = await readBody(request, 1024);
      if (!validSearchSettings(value)) throw new ApiError(400, 'invalid_ai_model_settings');
      const settings = { model: value.model, reasoning: value.reasoning };
      try { await env.AI_SEARCH_SETTINGS.set(settings); }
      catch { throw new ApiError(503, 'model_settings_unavailable'); }
      return json(modelSettingsResponse(env, user, settings));
    }
    const owner=credentialOwner(env,user),access=credentialMetadata(env,user);
    if(request.method==='POST'&&['/api/ai/settings','/api/settings'].includes(path)&&access.canManageKeys===false)throw new ApiError(403,'keys_managed_centrally');
    if (!env.DB || (!env.PLANVIEW_CREDENTIAL_KEY && !['/api/permits/point','/api/permits/search','/api/permits/discover'].includes(path))) throw new ApiError(503, 'storage_unavailable');
    if(request.method==='GET'&&path==='/api/settings')return json(await sourceSettings(env,user));
    if(request.method==='GET'&&path==='/api/dso/rules'){
      const params=new URL(request.url).searchParams;
      if(params.size!==2||!['x','y'].every(name=>/^-?\d{1,6}(?:\.\d{1,6})?$/.test(params.get(name)||'')))throw new ApiError(400,'invalid_rule_point');
      const point={x:Number(params.get('x')),y:Number(params.get('y'))};
      if(point.x< -10000||point.x>310000||point.y<300000||point.y>640000)throw new ApiError(400,'invalid_rule_point');
      const key=await storedSourceKey(env,user,'dso');if(!key)throw new ApiError(409,'dso_key_missing');
      // Three slots allow the first three search leads to be checked together.
      // Each has a caller-specific budget of 12 requests / five minutes.
      let leaseUser,lease;
      for(let slot=0;slot<3;slot++){
        const candidate=user+':dso-references:'+slot;
        try{lease=await acquire(env,candidate,65000,12,'dso_reference_limit');leaseUser=candidate;break;}
        catch(error){if(!(error instanceof ApiError)||error.code!=='dso_reference_limit')throw error;}
      }
      if(!leaseUser)throw new ApiError(429,'dso_reference_limit');
      try{return json(await fetchPointReferences(point,key,fetcher));}
      finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(leaseUser,lease).run();}
    }
    if(request.method==='GET'&&path==='/api/rp/plan'){
      const params=new URL(request.url).searchParams;
      if(params.size!==1||!params.has('id'))throw new ApiError(400,'invalid_plan_id');
      const id=cleanPlanId(params.get('id')),key=await storedSourceKey(env,user,'rp');
      if(!key)throw new ApiError(409,'rp_key_missing');
      const leaseUser=user+':rp',lease=await acquire(env,leaseUser,20000,40,'rp_limit');
      try{return json(await fetchPlanMetadata(id,key,fetcher));}
      finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(leaseUser,lease).run();}
    }
    if(request.method==='GET'&&path==='/api/routes/status'){const row=await env.DB.prepare('SELECT updated_at FROM source_credentials WHERE user_id = ? AND provider = ?').bind(owner,'ors').first();return json({configured:!!row,available:true,provider:row?'ors':'osrm',requiresKey:false,storage:'cloud-account',...access});}
    if (request.method === 'GET' && (path === '/api/status' || path === '/api/ai/settings')) {
      const row = await env.DB.prepare('SELECT updated_at FROM ai_credentials WHERE user_id = ?').bind(owner).first();
      return json({ app: 'planview', ...searchMetadata(await selection()), available: !!row, configured: !!row, storage: 'cloud-account', ...access, interpreterVersion: 11, updatedAt: row?.updated_at || null });
    }
    if (request.method !== 'POST') throw new ApiError(404, 'unknown_endpoint');
    requireSameOriginJSON(request);
    const payload = await readBody(request, path==='/api/settings'||path==='/api/routes'?4096:path==='/api/ai/settings'?2048:8192);
    if(path==='/api/permits/point'){
      const input=cleanPermitInput(payload),leaseUser=user+':permits';
      // Internal PlanView budget, not a claimed provider quota. No external key.
      const lease=await acquire(env,leaseUser,70000,40,'permit_request_limit');
      try{return json(await fetchPermits(input,fetcher));}
      finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(leaseUser,lease).run();}
    }
    if(path==='/api/permits/search')return await permitsSearch(payload,env,user,fetcher,selection);
    if(path==='/api/permits/discover'){
      cleanPermitDiscoveryInput(payload);
      const bucket=user+':permit-discovery',lease=await acquire(env,bucket,45000,12,'permit_discovery_limit');
      try{return json(await fetchMunicipalityPermitLeads(payload,fetcher));}
      finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(bucket,lease).run();}
    }
    if(path==='/api/settings')return json(await sourceSettings(env,user,payload));
    if(path==='/api/routes'){
      cleanRouteInput(payload);const key=await storedSourceKey(env,user,'ors');
      const leaseUser=user+':routing',lease=await acquire(env,leaseUser,25000);
      let publicLease;
      try{if(!key)publicLease=await acquirePublicRouting(env);return json(await callRouting(key,payload,fetcher));}
      finally{try{if(publicLease)await releasePublicRouting(env,publicLease);}finally{await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(leaseUser,lease).run();}}
    }
    if(path==='/api/rules/evidence'){
      let input;
      try { input=evidenceInput(payload); } catch(error) { throw new ApiError(400,error.message); }
      const key=await storedSourceKey(env,user,'dso');
      if(!key)return json(await collectRuleEvidence(input,null));
      for (let slot=0;slot<2;slot++){
        const bucket=user+':planning-rules:'+slot;
        let lease;
        try { lease=await acquire(env,bucket,75000,8,'rule_evidence_limit'); }
        catch(error){ if(error.code==='rule_evidence_limit')continue; throw error; }
        try { return json(await collectRuleEvidence(input,key,fetcher)); }
        catch { throw new ApiError(502,'rule_sources_unavailable'); }
        finally { await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(bucket,lease).run(); }
      }
      throw new ApiError(429,'rule_evidence_limit');
    }
    if(path==='/api/rules/search')return await rulesSearch(payload,env,user,fetcher,selection);
    if (path === '/api/ai/settings') {
      if (!payload || Object.keys(payload).length !== 1 || typeof payload.key !== 'string') throw new ApiError(400, 'invalid_api_key_format');
      const value = payload.key.trim();
      if (!value) { await env.DB.prepare('DELETE FROM ai_credentials WHERE user_id = ?').bind(owner).run(); return json({ configured: false, storage: 'cloud-account',...access }); }
      if (!/^sk-[A-Za-z0-9_-]{16,508}$/.test(value)) throw new ApiError(400, 'invalid_api_key_format');
      const encrypted = await encryptKey(value, owner, env.PLANVIEW_CREDENTIAL_KEY);
      await env.DB.prepare('INSERT INTO ai_credentials (user_id, ciphertext, iv, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, updated_at=excluded.updated_at').bind(owner, encrypted.ciphertext, encrypted.iv, Date.now()).run();
      return json({ configured: true, storage: 'cloud-account',...access });
    }
    if (path !== '/api/interpret' && path !== '/api/ai/test') throw new ApiError(404, 'unknown_endpoint');
    const input = path === '/api/ai/test' ? { query: 'Find residential zoning.', context: { interfaceLanguage: 'en' } } : payload;
    cleanInput(input);
    const key = await storedKey(env, user);
    if (!key) throw new ApiError(409, 'api_key_missing');
    const lease = await acquire(env, user);
    try {
      const settings = await selection();
      const result = await callOpenAI(key, input, config, schema, fetcher, settings);
      return json(path === '/api/ai/test' ? { ok: true, ...searchMetadata(settings) } : result);
    } finally { await env.DB.prepare('UPDATE ai_usage SET busy_until = 0 WHERE user_id = ? AND busy_until = ?').bind(user, lease).run(); }
  } catch (error) {
    const known=error instanceof ApiError||error instanceof RoutingError||error instanceof PermitError||error instanceof RPError||error instanceof DSOReferenceError;
    return json({ error: known ? error.code : 'service_unavailable' }, known ? error.status : 503);
  }
}
