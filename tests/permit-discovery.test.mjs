import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPermitDiscoveryInput,fetchMunicipalityPermitLeads,noticeAddress,matchesDiscoveryProject} from '../cloud/lib/permit-discovery.mjs';

const now=()=>Date.parse('2026-12-08T12:00:00Z');
const input={municipality:{name:'Maastricht',code:'0935'},planningIntent:{project:'additional_storey',checks:['permit','nearby_precedents']}};
const address={street:'Hubèr Jaminstraat',number:'26',letter:'',addition:'',postcode:'6226DK',place:'Maastricht'};
const doc={id:'address-26',type:'adres',straatnaam:address.street,huisnummer:26,huisletter:'',huisnummertoevoeging:'',woonplaatsnaam:'Maastricht',postcode:'6226DK',gemeentecode:'0935',centroide_ll:'POINT(5.715 50.848)'};
const xml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
function addressXML(value){
 return `<Adres><straatnaam>${xml(value.street)}</straatnaam><huisnummer>${xml(value.number)}</huisnummer><huisletter>${xml(value.letter||'')}</huisletter><huisnummertoevoeging>${xml(value.addition||'')}</huisnummertoevoeging><woonplaats>${xml(value.place)}</woonplaats><postcode>${xml(value.postcode)}</postcode></Adres>`;
}
function record(id='1',{title='Hubèr Jaminstraat 26, 6226DK Maastricht. Besluit omgevingsvergunning verleend, het woonhuis uitbreiden met een 2e verdieping',addresses=[],authority='Maastricht',publicationDate='2026-11-23'}={}){
 return `<sru:record><identifier>gmb-2026-${id}</identifier><title>${xml(title)}</title><authority>${xml(authority)}</authority><creator>${xml(authority)}</creator><date>${publicationDate}</date><activiteit>bouwen</activiteit><url>https://repository.overheid.nl/frbr/officielepublicaties/gmb/2026/gmb-2026-${id}/1/xml/gmb-2026-${id}.xml</url>${addresses.map(addressXML).join('')}</sru:record>`;
}
const page=(records,total=records.length,next=null)=>`<sru:searchRetrieveResponse xmlns:sru="urn:test:sru"><sru:numberOfRecords>${total}</sru:numberOfRecords><sru:records>${records.join('')}</sru:records>${next?`<sru:nextRecordPosition>${next}</sru:nextRecordPosition>`:''}</sru:searchRetrieveResponse>`;
const source='<officiele-publicatie><zakelijke-mededeling-tekst><al>Besluit: omgevingsvergunning verleend</al><al>Datum besluit: 2026-11-19</al><al>Omschrijving: Het woonhuis uitbreiden met een 2e verdieping</al></zakelijke-mededeling-tekst></officiele-publicatie>';
function network({pages={1:page([record()])},docs=[doc],numFound=docs.length,failSource,failAddress=false,failMunicipality=false}={}){
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});const u=new URL(url);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.ok(options.signal);
  assert.ok(['api.pdok.nl','repository.overheid.nl'].includes(u.hostname));
  assert.deepEqual(Object.keys(options.headers),['Accept']);
  if(u.hostname==='api.pdok.nl'){
   if(u.searchParams.getAll('fq').includes('type:gemeente'))return failMunicipality?new Response('',{status:503}):Response.json({response:{numFound:1,docs:[{id:'gm-0935',type:'gemeente',gemeentenaam:'Maastricht',gemeentecode:'0935'}]}});
   return failAddress?new Response('',{status:503}):Response.json({response:{numFound,docs}});
  }
  if(u.pathname==='/sru'){
   const result=pages[u.searchParams.get('startRecord')];
   return result===undefined?new Response('',{status:503}):new Response(result);
  }
  const id=/\/(gmb-2026-\d+)\.xml$/.exec(u.pathname)?.[1];assert.ok(id);
  return failSource?.(id)?new Response('',{status:503}):new Response(source);
 };
 return {fetcher,calls};
}

test('only strict single-address titles seed locations, keeping ranges, proximity and postcode suffixes unresolved',()=>{
 assert.deepEqual(noticeAddress('Hubèr Jaminstraat 26, 6226DK Maastricht. Besluit omgevingsvergunning verleend'),address);
 assert.deepEqual(noticeAddress('Hubèr Jaminstraat 26A, 6226 DK Maastricht'),{...address,letter:'A'});
 for(const title of [
  'Hubèr Jaminstraat 26-28, 6226DK Maastricht','Hubèr Jaminstraat 26 en 28, 6226DK Maastricht',
  'Nabij Hubèr Jaminstraat 26, 6226DK Maastricht','Ter hoogte van Hubèr Jaminstraat 26, 6226DK Maastricht',
  'Hubèr Jaminstraat 26, 6226DKX Maastricht','Hubèr Jaminstraat 26, Maastricht',
  'Hubèr Jaminstraat, 6226DK Maastricht','Hubèr Jaminstraat 26, 6226DK Maastricht en omgeving'
 ])assert.equal(noticeAddress(title),null,title);
});

test('added-floor topic accepts the real action phrasing and rejects existing-floor or maintenance changes',()=>{
 assert.equal(matchesDiscoveryProject('Het woonhuis uitbreiden met een 2e verdieping','additional_storey'),true);
 assert.equal(matchesDiscoveryProject('Bouwen van een nieuwe dakopbouw op de woning','additional_storey'),true);
 for(const title of [
  'Uitbreiden van de 2e verdieping op de bestaande woning',
  'Vervangen ramen in bestaande dakopbouw','Herstellen van bestaande dakopbouw',
  'Wijzigen ramen in bestaande dakopbouw','Renoveren bestaande dakopbouw',
  'Plaatsen van een dakkapel','Vervangen van dakbedekking op de woning'
 ])assert.equal(matchesDiscoveryProject(title,'additional_storey'),false,title);
});

test('new-building discovery keeps ancillary and existing-building work separate from a new home',()=>{
 assert.equal(matchesDiscoveryProject('Bouwen van een nieuwe woning','new_build'),true);
 for(const title of ['Bouwen van een garage bij een woning','Realiseren van een oprit naar de woning','Verbouwen bestaande woning','Bouwen van een nieuwe woning in een bestaand pand']){
  assert.equal(matchesDiscoveryProject(title,'new_build'),false,title);
 }
});

test('discovery resolves one validated official address and preserves grant, date and source without permission claims',async()=>{
 const net=network(),result=await fetchMunicipalityPermitLeads(input,net.fetcher,null,{now});
 assert.equal(result.leads.length,1);const lead=result.leads[0];
 assert.deepEqual(lead.point,{lat:50.848,lng:5.715});assert.equal(lead.location.state,'exact_address');
 assert.equal(lead.location.addressId,'address-26');assert.equal(lead.phase,'granted');
 assert.equal(lead.publicationDate,'2026-11-23');assert.equal(lead.decisionDate,'2026-11-19');
 assert.equal(lead.url,'https://zoek.officielebekendmakingen.nl/gmb-2026-1.html');
 assert.equal(lead.legalFinality,'unknown');assert.equal(lead.currentPermitStatus,'unknown');assert.equal(lead.execution,'unknown');
 assert.equal(result.coverage.complete,false);assert.equal(result.coverage.locatedLeads,1);
 assert.equal(net.calls.filter(call=>new URL(call.url).searchParams.getAll('fq').includes('type:adres')).length,1);
 assert.doesNotMatch(JSON.stringify(net.calls),/openai|Bearer|api-key/i);
});

test('address lookups require postcode, suffix, number, municipality and place equality',async()=>{
 for(const mismatch of [{postcode:'6226DL'},{huisnummer:260},{huisletter:'A'},{huisnummertoevoeging:'1'},{gemeentecode:'0772'},{woonplaatsnaam:'Eindhoven'}]){
  const result=await fetchMunicipalityPermitLeads(input,network({docs:[{...doc,...mismatch}]}).fetcher,null,{now});
  assert.equal(result.leads.length,1);assert.equal(result.leads[0].point,null,JSON.stringify(mismatch));
  assert.ok(result.coverage.warnings.includes('permit_discovery_address_unresolved'));
 }
 const ambiguous=await fetchMunicipalityPermitLeads(input,network({docs:[doc,{...doc,id:'address-duplicate'}]}).fetcher,null,{now});
 assert.equal(ambiguous.leads[0].point,null);
 const truncated=await fetchMunicipalityPermitLeads(input,network({numFound:11}).fetcher,null,{now});assert.equal(truncated.leads[0].point,null);
});

test('a range or contradictory structured location never falls back to a convenient address',async()=>{
 for(const addresses of [[{...address,number:'26-28'}],[address,{...address,number:'28'}]]){
  const net=network({pages:{1:page([record('1',{addresses})])}});
  const result=await fetchMunicipalityPermitLeads(input,net.fetcher,null,{now});
  assert.equal(result.leads[0].point,null);
  assert.equal(net.calls.filter(call=>new URL(call.url).searchParams.getAll('fq').includes('type:adres')).length,0);
 }
});

test('one productive page preserves its leads while explicitly limiting remaining collection coverage',async()=>{
 const net=network({pages:{1:page([record()],2,2)}});
 const result=await fetchMunicipalityPermitLeads(input,net.fetcher,null,{now});
 assert.equal(result.leads.length,1);assert.equal(result.coverage.partial,true);assert.equal(result.coverage.pagesFetched,1);
 assert.ok(result.coverage.warnings.includes('permit_discovery_retrieval_limited'));
 assert.equal(net.calls.filter(call=>new URL(call.url).pathname==='/sru').length,1);
});

test('a later collection failure leaves empty evidence explicitly incomplete and available',async()=>{
 const records=[record('1',{title:'Mockveld 14, 6226XX Maastricht. Verleend: uitbreiden van de 2e verdieping op de bestaande woning'})];
 const net=network({pages:{1:page(records,2,2)}});
 const result=await fetchMunicipalityPermitLeads(input,net.fetcher,null,{now});
 assert.equal(result.leads.length,0);assert.equal(result.coverage.partial,true);assert.equal(result.coverage.available,true);
 assert.equal(result.coverage.complete,false);assert.ok(result.coverage.warnings.includes('permit_discovery_page_unavailable'));
 await assert.rejects(fetchMunicipalityPermitLeads(input,network({pages:{}}).fetcher,null,{now}),error=>error.status===502);
});

test('individual source or address loss remains partial and keeps remaining evidence',async()=>{
 const sourceNet=network({pages:{1:page([record('1'),record('2')])},failSource:id=>id==='gmb-2026-2'});
 const sources=await fetchMunicipalityPermitLeads(input,sourceNet.fetcher,null,{now});
 assert.equal(sources.leads.length,1);assert.equal(sources.coverage.partial,true);
 assert.ok(sources.coverage.warnings.includes('notice_document_unavailable'));
 const addresses=await fetchMunicipalityPermitLeads(input,network({failAddress:true}).fetcher,null,{now});
 assert.equal(addresses.leads.length,1);assert.equal(addresses.leads[0].point,null);assert.equal(addresses.coverage.partial,true);
});

test('discovery budget caps source downloads and candidate locations',async()=>{
 const records=Array.from({length:20},(_,i)=>record(String(i+1)));
 const net=network({pages:{1:page(records,80,21)}});
 const result=await fetchMunicipalityPermitLeads(input,net.fetcher,null,{now});
 assert.equal(result.leads.length,12);assert.equal(result.coverage.hasMore,true);assert.equal(result.coverage.complete,false);
 assert.equal(net.calls.filter(call=>/\/gmb-2026-\d+\.xml$/.test(new URL(call.url).pathname)).length,12);
 assert.ok(result.coverage.warnings.includes('permit_discovery_retrieval_limited'));
});

test('municipality identity and caller input remain bounded before source discovery',async()=>{
 assert.throws(()=>cleanPermitDiscoveryInput({...input,query:'arbitrary source CQL'}),/invalid_permit_discovery/);
 assert.throws(()=>cleanPermitDiscoveryInput({...input,municipality:{name:'Maastricht OR all',code:'0935',url:'https://evil.invalid'}}),/invalid_permit_discovery/);
 await assert.rejects(fetchMunicipalityPermitLeads({...input,municipality:{name:'Maastricht',code:'0772'}},network().fetcher,null,{now}),error=>error.status===400);
 const controller=new AbortController();controller.abort();
 await assert.rejects(fetchMunicipalityPermitLeads(input,network().fetcher,controller.signal,{now}),error=>error.code==='permit_discovery_timeout');
});
