/** Municipality-wide public grant leads supplement spatial sample points.
 * Publication evidence, exact address resolution, legal status and construction
 * state are independent facts. This module never establishes a building right. */
import {fetchMunicipalityPermitPage,PermitError} from './permits.mjs';

const LOCATION='https://api.pdok.nl/bzk/locatieserver/search/v3_1/free';
const MAX_PAGES=2,MAX_LEADS=12,TIMEOUT_MS=32000;
const checks=new Set(['building_height','permit','nearby_precedents','granted_unbuilt']);
const words=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('nl').replace(/[^\p{L}\p{N}]/gu,'');
const postcode=value=>String(value||'').replace(/\s/g,'').toUpperCase();
const municipalityCode=value=>String(value||'').replace(/^GM/i,'');
const dateOnly=time=>new Date(time).toISOString().slice(0,10);

export function cleanPermitDiscoveryInput(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['municipality','planningIntent'].includes(k)))throw new PermitError(400,'invalid_permit_discovery');
  const m=raw.municipality,p=raw.planningIntent;
  if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!['name','code'].includes(k))||typeof m.name!=='string'||m.name.length>100||!/^[\p{L}\p{M} .'-]{2,100}$/u.test(m.name)||!/[\p{L}]/u.test(m.name))throw new PermitError(400,'invalid_permit_discovery_municipality');
  const code=m.code===undefined?null:municipalityCode(m.code);
  if(code!==null&&!/^\d{4}$/.test(code))throw new PermitError(400,'invalid_permit_discovery_municipality');
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['project','checks','targetStoreys','addedStoreys'].includes(k))||!['none','additional_storey','new_build'].includes(p.project)||!Array.isArray(p.checks)||p.checks.length>4||p.checks.some(c=>!checks.has(c)))throw new PermitError(400,'invalid_permit_discovery_intent');
  if(p.project==='none'&&!p.checks.some(c=>['nearby_precedents','granted_unbuilt'].includes(c)))throw new PermitError(400,'invalid_permit_discovery_intent');
  return {municipality:{name:m.name.trim(),code},planningIntent:{project:p.project,checks:[...new Set(p.checks)]}};
}

async function locationJSON(params,fetcher,signal){
  const response=await fetcher(LOCATION+'?'+params,{method:'GET',redirect:'error',signal,headers:{Accept:'application/json'}});
  if(!response.ok)throw new PermitError(502,'permit_discovery_address_unavailable');
  if(Number(response.headers.get('Content-Length'))>120000)throw new PermitError(502,'permit_discovery_address_unavailable');
  const reader=response.body?.getReader(),chunks=[];let size=0;
  if(reader){
    try{
      for(;;){const value=await reader.read();if(value.done)break;size+=value.value.byteLength;if(size>120000)throw new Error();chunks.push(value.value);}
    }catch{await reader.cancel().catch(()=>{});throw new PermitError(502,'permit_discovery_address_unavailable');}
  }
  let text;
  if(reader){const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}text=new TextDecoder().decode(data);}
  else{text=await response.text();if(text.length>120000)throw new PermitError(502,'permit_discovery_address_unavailable');}
  try{const data=JSON.parse(text);if(!Array.isArray(data?.response?.docs)||data.response.docs.length>10)throw Error();return data.response;}catch{throw new PermitError(502,'permit_discovery_address_unavailable');}
}

async function resolveMunicipality(value,fetcher,signal){
  const params=new URLSearchParams({q:value.name,fq:'type:gemeente',rows:'10',fl:'id,type,gemeentenaam,gemeentecode'});
  const data=await locationJSON(params,fetcher,signal);
  const exact=data.docs.filter(doc=>doc.type==='gemeente'&&words(doc.gemeentenaam)===words(value.name)&&/^\d{4}$/.test(municipalityCode(doc.gemeentecode)));
  if(exact.length!==1||value.code&&municipalityCode(exact[0].gemeentecode)!==value.code)throw new PermitError(400,'permit_discovery_municipality_unresolved');
  return {name:exact[0].gemeentenaam,code:municipalityCode(exact[0].gemeentecode)};
}

function uniqueAddresses(addresses){
  const result=new Map();
  for(const a of addresses||[]){
    if(!a.street||!/^\d+$/.test(a.number)||!a.place||!/^\d{4}[A-Z]{2}$/.test(postcode(a.postcode)))continue;
    const key=[words(a.street),a.number,words(a.letter),words(a.addition),words(a.place),postcode(a.postcode)].join('|');
    result.set(key,a);
  }
  return [...result.values()];
}

// Only a single standalone official address line can seed a point. The point
// is subsequently resolved against BAG/PDOK and checked again at parcel level.
export function noticeAddress(title){
  const prefix=String(title||'').split(/\.\s+(?=[A-Z])/u)[0].trim();
  const match=/^([\p{L}][\p{L}\p{M} .’'-]{1,79}?)\s+(\d{1,5})([A-Za-z]?)\s*,\s*(\d{4}\s?[A-Za-z]{2})\s+([\p{L}][\p{L}\p{M} .’'-]{1,74})$/u.exec(prefix);
  if(!match||/\b(?:en omgeving|nabij|tegenover|en omstreken)\b/i.test(match[5])||/\b(?:tegenover|naast|nabij|bij|omgeving|achter|tussen|ter hoogte van)\b/i.test(match[1]))return null;
  return {street:match[1],number:match[2],letter:match[3],addition:'',postcode:postcode(match[4]),place:match[5]};
}

function noticeBodyAddress(body){
  const lines=String(body||'').split('\n').map(line=>line.trim()).filter(Boolean);
  const labels=lines.flatMap((line,index)=>/^adres\s*:\s*$/i.test(line)?[index]:[]);
  if(labels.length!==1)return null;
  const rest=lines.slice(labels[0]+1);
  const next=rest.findIndex(line=>/^(?:soort aanvraag|besluit|verzenddatum|datum ontvangst|zaaknummer|omschrijving)\s*:/i.test(line));
  if(next!==1)return null;
  return noticeAddress(rest[0].replace(/(\d{1,5}[A-Za-z]?)\s+(?=\d{4}\s?[a-zA-Z]{2}\s)/,'$1, '));
}

export function matchesDiscoveryProject(title,project){
  const source=String(title||'').normalize('NFKC').toLowerCase();
  if(project==='additional_storey')return /\b(?:optoppen|optopping|dakopbouw|extra (?:bouwlaag|verdieping)|toevoegen (?:van )?(?:een )?(?:\w+ )?(?:bouwlaag|verdieping)|(?:uitbreid\w*|verhog\w*|verhoog\w*)[^.;]{0,55}\bmet (?:een )?(?:\w+ )?(?:bouwlaag|verdieping))\b/u.test(source)
    && !/\b(?:vervangen|herstellen|onderhoud|wijzigen|renoveren|renovatie|verbouwen|slopen|sloop|verwijderen|verwijdering|isoleren|isolatie|zonnepanelen|dakraam|raamkozijnen)\b[^.;]{0,65}\bdakopbouw\b/u.test(source)
    && !/\bdakopbouw\b[^.;]{0,35}\b(?:slopen|verwijderen|isoleren|renoveren|repareren)\b/u.test(source);
  if(/\b(?:in|binnen) (?:een |het |de )?(?:bestaand\w*|voormalig\w*) (?:pand|woning|gebouw|woonhuis|kantoor)\b/u.test(source))return false;
  return /\b(?:nieuwbouw (?:van )?(?:\w+ ){0,3}(?:woning\w*|woonhuis|woongebouw|appartement\w*)|(?:nieuw(?:e)? |grondgebonden )?(?:woning(?:en)?|woonhuis|woongebouw|appartementen) (?:te )?(?:realiseren|bouwen|oprichten)|(?:realiseren|bouwen|oprichten) (?:van )?(?:(?:een|de|het|nieuw(?:e)?|grondgebonden|vrijstaande|\d+) ){0,5}(?:woning(?:en)?|woonhuis|woongebouw|appartementen))\b/u.test(source);
}

async function exactAddress(address,municipality,fetcher,signal){
  const text=[address.street,address.number+address.letter+(address.addition?'-'+address.addition:''),address.postcode,address.place].join(' ');
  const params=new URLSearchParams({q:text,fq:'type:adres',rows:'10',fl:'id,type,straatnaam,huisnummer,huisletter,huisnummertoevoeging,woonplaatsnaam,postcode,gemeentecode,centroide_ll'});
  params.append('fq','postcode:'+postcode(address.postcode));
  params.append('fq','huisnummer:'+address.number);
  const data=await locationJSON(params,fetcher,signal);
  const matches=data.docs.filter(doc=>doc.type==='adres'&&words(doc.straatnaam)===words(address.street)&&String(doc.huisnummer)===address.number&&words(doc.huisletter)===words(address.letter)&&words(doc.huisnummertoevoeging)===words(address.addition)&&words(doc.woonplaatsnaam)===words(address.place)&&postcode(doc.postcode)===postcode(address.postcode)&&municipalityCode(doc.gemeentecode)===municipality.code);
  if(matches.length!==1||data.numFound>10)return null;
  const match=/^POINT\(\s*([-\d.]+)\s+([-\d.]+)\s*\)$/.exec(matches[0].centroide_ll||'');
  if(!match)return null;
  const lng=+match[1],lat=+match[2];
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<50||lat>54||lng<3||lng>8)return null;
  return {point:{lat,lng},addressId:matches[0].id};
}

function topic(intent){
  if(intent.project==='additional_storey')return {kind:'storey_or_roof_change',terms:['dakopbouw','bouwlaag','verdieping','verhogen dak','optoppen']};
  return {kind:'new_build_or_housing',terms:['nieuwbouw','woning','woningen','woonhuis','woongebouw','appartementen']};
}

export async function fetchMunicipalityPermitLeads(raw,fetcher=fetch,externalSignal=null,{now=()=>Date.now()}={}){
  const input=cleanPermitDiscoveryInput(raw),asOf=dateOnly(now()),from=new Date(asOf+'T00:00:00Z');
  from.setUTCFullYear(from.getUTCFullYear()-5);
  const window={from:dateOnly(from),to:asOf},controller=new AbortController();
  const abort=()=>controller.abort(),timer=setTimeout(abort,TIMEOUT_MS);
  if(externalSignal?.aborted)abort();else externalSignal?.addEventListener('abort',abort,{once:true});
  const warnings=['municipality_discovery_not_exhaustive','grant_finality_unknown','execution_not_established','later_decisions_not_checked'];
  let municipality,pagesFetched=0,recordsFetched=0,total=null,next=1,documentsCapped=false;
  const items=[],seen=new Set();
  try{
    if(controller.signal.aborted)throw new PermitError(502,'permit_discovery_timeout');
    municipality=await resolveMunicipality(input.municipality,fetcher,controller.signal);
    if(input.planningIntent.project==='none'){
      const coverage={complete:false,available:true,partial:true,window,pagesFetched:0,recordsFetched:0,totalPublications:null,leadsReturned:0,locatedLeads:0,hasMore:false,warnings:['permit_discovery_unspecified_project']};
      return {version:1,municipality,leads:[],coverage,warnings:coverage.warnings};
    }
    const selectedTopic=topic(input.planningIntent);
    while(next&&pagesFetched<MAX_PAGES&&items.length<MAX_LEADS){
      let page;
      try{page=await fetchMunicipalityPermitPage({authority:municipality.name,terms:selectedTopic.terms,acceptTitle:title=>matchesDiscoveryProject(title,input.planningIntent.project),fromDate:window.from,asOf:window.to,start:next,maxDocuments:MAX_LEADS-items.length},fetcher,controller.signal);}
      catch(error){if(!pagesFetched)throw error;warnings.push('permit_discovery_page_unavailable');break;}
      pagesFetched++;recordsFetched+=page.recordsFetched;total=page.total;next=page.next;documentsCapped=documentsCapped||page.documentsCapped;warnings.push(...page.warnings);
      for(const item of page.items){
        const event=item.event;
        if(seen.has(event.id)||event.status!=='granted'||!event.sourceAvailable||!event.date||event.date<window.from||event.date>window.to)continue;
        seen.add(event.id);items.push(item);
      }
      // The scan supplements an interactive map search. Once a page yields
      // evidence, reserve the rest of the time for exact address resolution.
      if(items.length||controller.signal.aborted)break;
    }
    items.sort((a,b)=>b.event.date.localeCompare(a.event.date)||a.event.id.localeCompare(b.event.id));
    const candidates=items.slice(0,MAX_LEADS),leads=new Array(candidates.length);
    async function locate(item){
      const event=item.event,addresses=uniqueAddresses(item.addresses);let resolved=null;
      if(!item.addresses.length){
        const found=[noticeAddress(event.title),noticeBodyAddress(event.sourceText)].filter(Boolean);
        addresses.push(...uniqueAddresses(found));
      }
      if(addresses.length===1&&!controller.signal.aborted){try{resolved=await exactAddress(addresses[0],municipality,fetcher,controller.signal);}catch{warnings.push('permit_discovery_address_unavailable');}}
      const address=addresses.length===1?[addresses[0].street,addresses[0].number+addresses[0].letter+(addresses[0].addition?'-'+addresses[0].addition:''),addresses[0].postcode,addresses[0].place].join(' '):null;
      if(!resolved)warnings.push('permit_discovery_address_unresolved');
      return {id:event.id,point:resolved?.point||null,address,title:event.title,url:event.url,phase:'granted',relation:'municipality_notice',source:'koop',publicationDate:event.date,decisionDate:event.decisionDate,caseNumber:event.caseNumber,subjectKind:selectedTopic.kind,summary:event.summary,sourceAvailable:true,legalFinality:'unknown',execution:'unknown',currentPermitStatus:'unknown',location:{state:resolved?'exact_address':'unresolved',method:resolved?'pdok-address':null,municipalityCode:municipality.code,addressId:resolved?.addressId||null}};
    }
    let index=0;
    await Promise.all(Array.from({length:Math.min(3,candidates.length)},async()=>{
      while(index<candidates.length){const i=index++;leads[i]=await locate(candidates[i]);}
    }));
    if(controller.signal.aborted)warnings.push('permit_discovery_timeout');
    if(next||documentsCapped||items.length>MAX_LEADS)warnings.push('permit_discovery_retrieval_limited');
    return {version:1,municipality,leads,coverage:{complete:false,available:true,partial:warnings.some(w=>/unavailable|unresolved|timeout|limited/.test(w)),window,pagesFetched,recordsFetched,totalPublications:total,leadsReturned:leads.length,locatedLeads:leads.filter(l=>l.point).length,hasMore:!!next||documentsCapped,warnings:[...new Set(warnings)]},warnings:[...new Set(warnings)]};
  }catch(error){
    if(error instanceof PermitError)throw error;
    throw new PermitError(502,controller.signal.aborted?'permit_discovery_timeout':'permit_discovery_unavailable');
  }finally{clearTimeout(timer);externalSignal?.removeEventListener('abort',abort);}
}
