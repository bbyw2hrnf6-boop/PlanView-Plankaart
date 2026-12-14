const {test}=require('node:test');
const assert=require('node:assert/strict');
const screen=require('../parcel-permit-screen.js');

const point={lng:5.002,lat:52.002};
const geometry={type:'Polygon',coordinates:[[[5,52],[5.01,52],[5.01,52.01],[5,52.01],[5,52]]]};
const parcelEvidence={parcel:{state:'checked',complete:true,id:'parcel-a',localId:'1234',label:'ABC00 A 1',geometry}};
const planningIntent={project:'additional_storey',checks:['permit','nearby_precedents','granted_unbuilt']};
const association={kind:'parcel',certain:true,label:'ABC00 A 1'};
const notice=(id,status,extra={})=>({id:'gmb-2026-'+id,title:'Dakopbouw woning',summary:'Een extra verdieping toevoegen aan een bestaande woning',status,
 date:'2026-11-23',decisionDate:status==='granted'?'2026-11-19':null,url:'https://zoek.officielebekendmakingen.nl/gmb-2026-'+id+'.html',sourceAvailable:true,association,...extra});
const caseFor=(event,extra={})=>({id:'case-'+event.id,title:event.title,summary:event.summary,latestDate:event.date,status:event.status,statusEventId:event.id,association:event.association,events:[event],...extra});
const response=(cases=[],extra={})=>({version:1,location:{point,parcelId:'ABC00-A-1'},retrievedAt:'2026-12-08T12:00:00Z',asOf:'2026-12-08',coverage:{partial:false,hasMore:false,warnings:[]},cases,...extra});
const opts=extra=>({parcelEvidence,planningIntent,...extra});
function client(raw=response(),options={}){
 const calls=[];
 const api=screen.createClient({fetch:async(url,init)=>{calls.push({url,init});return Response.json(raw);},...options});
 return {...api,calls};
}

test('only explicit planning evidence requests trigger a public-notice lookup',async()=>{
 const api=client();
 for(const planningIntent of [null,{project:'none',checks:[]},{project:'additional_storey',checks:['building_height']}]){
  assert.equal((await api.inspect(point,opts({planningIntent}))).state,'not-requested');
 }
 assert.equal(api.calls.length,0);
 await api.inspect(point,opts());
 assert.equal(api.calls.length,1);
 assert.equal(api.calls[0].url,'/api/permits/point');
 assert.deepEqual(JSON.parse(api.calls[0].init.body),{point,parcelId:'1234'});
 assert.doesNotMatch(api.calls[0].init.body,/query|model|api.key|OpenAI/i);
});

test('screening requires a complete unique parcel and strict linked interior point',async()=>{
 const api=client();
 for(const [p,e] of [
  [point,null],[point,{parcel:{...parcelEvidence.parcel,complete:false}}],
  [point,{parcel:{...parcelEvidence.parcel,id:'',localId:null}}],
  [{lng:5,lat:52.002},parcelEvidence],[{lng:5.02,lat:52.002},parcelEvidence]
 ]){
  const result=await api.inspect(p,opts({parcelEvidence:e}));
  assert.equal(result.state,'unknown');assert.equal(result.reason,'candidate-parcel-unconfirmed');
 }
 assert.equal(api.calls.length,0);
});

test('all publication outcomes remain distinct and never prove current permission or construction',async()=>{
 const statuses=['submitted','granted','refused','withdrawn','revoked','repealed'];
 const api=client(response(statuses.map((status,i)=>caseFor(notice(String(i+1),status)))));
 const result=await api.inspect(point,opts());
 assert.deepEqual(result.sameParcel.map(item=>item.status),statuses);
 assert.equal(result.findings.permit,'mixed');
 assert.equal(result.findings.grantedUnbuilt,'unknown');
 assert.equal(result.coverage.complete,false);
 assert.ok(result.cases.every(item=>item.constructionState==='unconfirmed'&&item.contextSimilarity==='unconfirmed'));
 const evaluated=screen.evaluate(result,planningIntent);
 assert.equal(evaluated.status,'unknown');assert.equal(evaluated.pass,true);
 assert.ok(evaluated.checks.every(check=>check.status==='unknown'));
 assert.ok(result.coverage.warnings.includes('notice_status_not_legal_finality'));
});

test('nearby, inferred and area cases remain context while subject and dates stay attached',async()=>{
 const cases=['nearby','title_address','area','mapped_location'].map((kind,i)=>caseFor(notice(String(i+10),'granted',{association:{kind,certain:false}})));
 const result=await client(response(cases)).inspect(point,opts());
 assert.equal(result.sameParcel.length,0);assert.equal(result.nearby.length,4);
 assert.equal(result.findings.permit,'unknown');assert.equal(result.findings.nearbyPrecedents,'context');
 assert.ok(result.nearby.every(item=>item.statusDate==='2026-11-19'&&item.statusEvent.url.startsWith('https://zoek.officielebekendmakingen.nl/')));
 assert.ok(result.nearby.every(item=>item.statusEvent.subject.relation==='matched_terms'));
});

test('a same-case application cannot lend its parcel link or subject to a nearby grant',async()=>{
 const application=notice('21','submitted'),grant=notice('22','granted',{association:{kind:'nearby',certain:false}});
 const result=await client(response([caseFor(application,{status:'granted',statusEventId:grant.id,events:[application,grant]})])).inspect(point,opts());
 assert.equal(result.sameParcel.length,1);assert.equal(result.findings.permit,'unknown');
 assert.match(screen.render(result,'en'),/Area \/ nearby context/);
 const unrelated=notice('23','granted',{title:'Bouwen van garage',summary:'Een garage bouwen'});
 const unconfirmed=await client(response([caseFor(unrelated)])).inspect(point,opts());
 assert.equal(unconfirmed.findings.permit,'unknown');
});

test('a refusal is an adverse historical signal while unrelated or unread evidence stays unconfirmed',async()=>{
 const result=await client(response([caseFor(notice('30','refused'))])).inspect(point,opts());
 assert.equal(result.findings.permit,'negative');
 assert.equal(screen.evaluate(result,planningIntent).status,'unknown');
 const unread=await client(response([caseFor(notice('31','granted',{sourceAvailable:false}))])).inspect(point,opts());
 assert.equal(unread.findings.permit,'unknown');
 const unsafe=await client(response([caseFor(notice('32','granted',{url:'https://evil.invalid/notice'}))])).inspect(point,opts());
 assert.equal(unsafe.cases.length,0);assert.equal(unsafe.findings.permit,'unknown');
});

test('a same-building new-build grant and dated BAG permitted-new-pand registration are explicit evidence only',async()=>{
 const bagId='0935100000000001';
 const event=notice('70','granted',{title:'Bouwen van een nieuwe woning',summary:'Nieuwbouw woning',sourceText:'Nieuwbouw woning. BAG pand '+bagId});
 const planningIntent={project:'new_build',checks:['permit','granted_unbuilt']};
 const observation={bagId,status:'Bouwvergunning verleend',overlapAreaM2:50,registeredAt:'2026-11-20T12:00:00Z',checkedAt:'2026-12-08T12:00:00Z',
  sourceUrl:'https://api.pdok.nl/kadaster/bag/ogc/v2/collections/pand/items/'+bagId+'?f=json'};
 const evidence={...parcelEvidence,buildings:{plannedBuildings:[observation]}};
 const api=client(response([caseFor(event)]),{now:()=>Date.parse('2026-12-08T12:01:00Z')});
 const result=await api.inspect(point,opts({planningIntent,parcelEvidence:evidence}));
 assert.equal(result.findings.grantedUnbuilt,'positive');assert.equal(result.registeredUnbuilt.length,1);
 assert.equal(result.registeredUnbuilt[0].bagId,bagId);assert.equal(result.registeredUnbuilt[0].noticeId,event.id);
 assert.equal(screen.evaluate(result,planningIntent).checks.find(check=>check.key==='granted_unbuilt').status,'pass');
 assert.equal(screen.evaluate(result,planningIntent).checks.find(check=>check.key==='permit').status,'unknown');
 for(const change of [{bagId:'0935100000000002'},{registeredAt:null},{status:'Pand in gebruik'},{overlapAreaM2:0},{sourceUrl:'https://evil.invalid/'+bagId},{checkedAt:'2026-01-01T00:00:00Z'},
  {checkedAt:'2026-12-09T00:00:00Z'},{registeredAt:'2026-01-01T00:00:00Z'}]){
  const parcelEvidence={...evidence,buildings:{plannedBuildings:[{...observation,...change}]}};
  assert.equal((await api.inspect(point,opts({planningIntent,parcelEvidence}))).findings.grantedUnbuilt,'unknown');
 }
 const extension=await api.inspect(point,opts({parcelEvidence:evidence}));assert.equal(extension.findings.grantedUnbuilt,'unknown');
});

test('planning subjects separate an added floor from an existing-floor extension or roof maintenance',async()=>{
 const cases=[
  ['Het woonhuis uitbreiden met een 2e verdieping','positive'],
  ['Uitbreiden van de 2e verdieping op de bestaande woning','unknown'],
  ['Vervangen van ramen in een dakopbouw','unknown'],
  ['Herstellen van de bestaande dakopbouw','unknown'],
  ['Plaatsen van een dakkapel op de woning','unknown'],
  ['Nieuwe dakbedekking op de woning','unknown'],
  ['Renoveren van de dakopbouw op het woonhuis','unknown'],
  ['Isoleren van de bestaande dakopbouw op de woning','unknown'],
  ['Plaatsen van zonnepanelen op de dakopbouw van de woning','unknown'],
  ['Slopen van de dakopbouw van de woning','unknown'],
  ['Verwijderen dakopbouw woning','unknown'],
  ['Plaatsen van een nieuwe dakopbouw op de woning','positive'],
  ['Bouwen van een nieuwe dakopbouw op de woning','positive']
 ];
 for(const [title,expected] of cases){
  const event=notice('80','granted',{title,summary:title});
  const result=await client(response([caseFor(event)])).inspect(point,opts({query:'Ik wil een extra verdieping op een woning'}));
  assert.equal(result.findings.permit,expected,title);
 }
});

test('one additional Dutch ordinal floor is not permission evidence for adding two or for two total storeys',async()=>{
 const title='Het woonhuis uitbreiden met een 2e verdieping',event=notice('81','granted',{title,summary:title});
 const api=client(response([caseFor(event)]));
 for(const extent of [{addedStoreys:2},{targetStoreys:2}]){
  const intent={...planningIntent,...extent};
  const result=await api.inspect(point,opts({planningIntent:intent,query:'Woning met extra bouwlagen'}));
  assert.equal(result.findings.permit,'unknown');assert.equal(result.sameParcel[0].status,'granted');
  assert.equal(result.sameParcel[0].statusEvent.subject.relation,'matched_terms');
  assert.equal(result.sameParcel[0].statusEvent.subject.extent.state,'unconfirmed');
  assert.equal(result.sameParcel[0].statusEvent.subject.extent.addedStoreys,1);
  assert.equal(result.sameParcel[0].statusEvent.subject.extent.targetStoreys,null);
  assert.match(screen.render(result,'en'),/does not verify the requested storey count/);
 }
 const one=await api.inspect(point,opts({planningIntent:{...planningIntent,addedStoreys:1}}));assert.equal(one.findings.permit,'positive');
 const total=screen.matchSubject({title:'Nieuwe dakopbouw op woonhuis met twee bouwlagen'}, {...planningIntent,addedStoreys:2});
 assert.equal(total.extent.addedStoreys,null);assert.equal(total.extent.state,'unconfirmed');
 const two=screen.matchSubject({title:'Woonhuis uitbreiden met twee bouwlagen'}, {...planningIntent,addedStoreys:2});
 assert.equal(two.extent.addedStoreys,2);assert.equal(two.extent.targetStoreys,null);assert.equal(two.extent.state,'matched');
});

test('new-house searches do not inherit garage, driveway or existing-house alteration permits',async()=>{
 for(const [title,expected] of [
  ['Bouwen van een nieuwe woning met garage','positive'],
  ['Bouwen van een garage bij een woning','unknown'],
  ['Realiseren van een oprit naar de woning','unknown'],
  ['Verbouwen van de bestaande woning','unknown'],
  ['Nieuwbouw woning in een bestaand pand','unknown']
 ]){
  const event=notice('90','granted',{title,summary:title});
  const result=await client(response([caseFor(event)])).inspect(point,opts({planningIntent:{project:'new_build',checks:['permit']},query:'Ik wil een nieuwe woning bouwen'}));
  assert.equal(result.findings.permit,expected,title);
 }
});

test('response location changes, ambiguity and stale parcel identity invalidate source associations',async()=>{
 for(const raw of [
  response([],{location:{point:{...point,lat:52.01},parcelId:'ABC00-A-1'}}),
  response([],{location:{point,parcelId:'ABC00-A-2'}}),
  response([],{location:{point:{lat:String(point.lat),lng:point.lng},parcelId:'ABC00-A-1'}}),
  response([],{coverage:{warnings:['parcel_identity_changed']}}),
  response([],{coverage:{warnings:['parcel_ambiguous']}})
 ]){
  const result=await client(raw).inspect(point,opts());
  assert.equal(result.reason,'permit-location-unconfirmed');assert.equal(result.coverage.available,false);
 }
});

test('one page remains partial with next cursor and never infers absent permission or unbuilt work',async()=>{
 const raw=response([],{nextCursor:'opaque-next',coverage:{partial:false,hasMore:true,warnings:['more_publications_available']}});
 const api=client(raw),result=await api.inspect(point,opts());
 assert.equal(api.calls.length,1);assert.equal(result.state,'partial');assert.equal(result.coverage.hasMore,true);
 assert.equal(result.findings.permit,'unknown');assert.equal(result.findings.grantedUnbuilt,'unknown');
 assert.match(screen.render(result,'de'),/Nur die erste Seite/);
 assert.equal(screen.notChecked('not-screened-budget',planningIntent).coverage.available,false);
});

test('cached retrieval is shared but subject is evaluated afresh for each intent',async()=>{
 let clock=100;
 const raw=response([caseFor(notice('40','granted',{title:'Nieuwbouw woning',summary:'Oprichten van een nieuwe woning'}))]);
 const api=client(raw,{now:()=>clock});
 const [a,b]=await Promise.all([api.inspect(point,opts()),api.inspect(point,opts({planningIntent:{project:'new_build',checks:['permit']}}))]);
 assert.equal(api.calls.length,1);assert.equal(a.findings.permit,'unknown');assert.equal(b.findings.permit,'positive');
 clock+=300001;await api.inspect(point,opts());assert.equal(api.calls.length,2);
});

test('different candidate requests serialize because the shared API has one user lease',async()=>{
 let active=0,peak=0,calls=0;
 const api=screen.createClient({fetch:async(url,init)=>{
  active++;peak=Math.max(active,peak);calls++;await new Promise(resolve=>setTimeout(resolve,10));active--;
  const body=JSON.parse(init.body);return Response.json(response([],{location:{point:body.point,parcelId:'ABC00-A-1'}}));
 }});
 await Promise.all([api.inspect(point,opts()),api.inspect({...point,lng:5.003},opts())]);
 assert.equal(calls,2);assert.equal(peak,1);
});

test('one cancelled consumer leaves a shared sibling intact, while final cancellation aborts transport',async()=>{
 let release,started,wasAborted=false;
 const loading=new Promise(resolve=>{started=resolve;});
 const api=screen.createClient({fetch:(url,init)=>new Promise((resolve,reject)=>{
  release=()=>resolve(Response.json(response()));started();
  init.signal.addEventListener('abort',()=>{wasAborted=true;reject(Object.assign(Error('stopped'),{name:'AbortError'}));});
 })});
 const controller=new AbortController();
 const a=api.inspect(point,opts({signal:controller.signal})),b=api.inspect(point,opts());
 await loading;controller.abort();await assert.rejects(a,{name:'AbortError'});
 assert.equal(wasAborted,false);release();assert.equal((await b).state,'checked');
 const secondController=new AbortController();
 const c=api.inspect({...point,lng:5.004},opts({signal:secondController.signal}));
 await new Promise(resolve=>setTimeout(resolve,0));secondController.abort();
 await assert.rejects(c,{name:'AbortError'});assert.equal(wasAborted,true);
});

test('timeouts and provider errors remain unknown and can be retried',async()=>{
 let calls=0;
 const api=screen.createClient({timeoutMs:100,fetch:(url,init)=>{
  calls++;
  if(calls===1)return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(Error('timeout'))));
  return Promise.resolve(Response.json(response()));
 }});
 assert.equal((await api.inspect(point,opts())).state,'unknown');
 assert.equal((await api.inspect(point,opts())).state,'checked');
 assert.equal(calls,2);
 const busy=client(null,{fetch:async()=>new Response('',{status:429})});
 assert.equal((await busy.inspect(point,opts())).reason,'permit-service-busy');
});

test('rendering escapes source text and preserves selected outcome event beyond the ten-event tail',async()=>{
 const grant=notice('50','granted',{title:'Dakopbouw <img src=x onerror=alert(1)>',summary:'Extra verdieping'});
 const later=Array.from({length:11},(_,i)=>notice(String(51+i),'extended'));
 const result=await client(response([caseFor(grant,{events:[grant,...later]})])).inspect(point,opts());
 assert.equal(result.sameParcel[0].status,'granted');
 assert.equal(result.sameParcel[0].statusDate,'2026-11-19');
 const html=screen.render(result,'en');assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img|javascript:/);
 assert.match(html,/gmb-2026-50\.html/);
});

test('the published grant is labelled with its own subject rather than a later objection',async()=>{
 const grant=notice('100','granted',{title:'Bouwen van garage',summary:'Een garage bouwen'});
 const objection=notice('101','unknown',{title:'Bezwaar tegen verleende omgevingsvergunning dakopbouw'});
 const row=caseFor(objection,{status:'granted',statusEventId:grant.id,events:[grant,objection]});
 const result=await client(response([row])).inspect(point,opts());
 assert.equal(result.findings.permit,'unknown');
 const html=screen.render(result,'en');
 assert.match(html,/Bouwen van garage/);assert.doesNotMatch(html,/Bezwaar tegen/);
});
