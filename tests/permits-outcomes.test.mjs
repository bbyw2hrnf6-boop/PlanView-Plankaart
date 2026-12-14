import test from 'node:test';
import assert from 'node:assert/strict';
import {permitStatus,groupPermitEvents} from '../cloud/lib/permits.mjs';

test('explicit repeal of a decision stays separate from withdrawal of an application or permit',()=>{
 for(const title of ['Omgevingsvergunning vernietigd','Herroeping besluit omgevingsvergunning','De rechtbank heeft het besluit vernietigd']){
  assert.equal(permitStatus(title),'repealed');
 }
 assert.equal(permitStatus('Intrekking aanvraag omgevingsvergunning'),'withdrawn');
 assert.equal(permitStatus('Intrekking omgevingsvergunning'),'revoked');
 assert.equal(permitStatus('Besluit omgevingsvergunning','Besluit: omgevingsvergunning herroepen'),'repealed');
 for(const title of ['Omgevingsvergunning niet vernietigd','Besluit is niet herroepen','Gedeeltelijk vernietigd besluit omgevingsvergunning'])assert.equal(permitStatus(title),'unknown');
 assert.equal(permitStatus('Voornemen tot herroepen besluit omgevingsvergunning'),'draft');
});

test('a precise application-withdrawal body heading resolves an abbreviated official title',()=>{
 // gmb-2025-198273, Alzira 36: the official body specifies withdrawal of the application.
 assert.equal(permitStatus('Ingetrokken omgevingsvergunning: uitbreiden van de woning middels een dakopbouw','Intrekken aanvraag omgevingsvergunning.\nDe aanvraag betreft:'),'withdrawn');
 assert.equal(permitStatus('Ingetrokken omgevingsvergunning','U kunt de aanvraag omgevingsvergunning intrekken.'),'revoked');
 assert.equal(permitStatus('Ingetrokken omgevingsvergunning','De aanvraag is niet ingetrokken.'),'revoked');
 assert.equal(permitStatus('Omgevingsvergunning','Intrekken aanvraag omgevingsvergunning.\nBesluit: vergunning verleend'),'granted');
 assert.equal(permitStatus('Ontwerpbesluit omgevingsvergunning','Intrekken aanvraag omgevingsvergunning.'),'draft');
});

test('a later procedural notice cannot replace an explicit repeal outcome',()=>{
 const association={kind:'address',certain:true};
 const item=(id,status,date)=>({event:{id,status,date,title:id},association,authority:'Maastricht'});
 const cases=groupPermitEvents([item('grant','granted','2026-01-01'),item('repeal','repealed','2026-02-01'),item('procedure','extended','2026-03-01')]);
 // The same case identity is needed to join a chronology.
 for(const event of cases)assert.ok(event.events.length===1);
 const joined=groupPermitEvents([item('grant','granted','2026-01-01'),item('repeal','repealed','2026-02-01'),item('procedure','extended','2026-03-01')].map(value=>({...value,event:{...value.event,caseNumber:'2026-001'}})));
 assert.equal(joined.length,1);assert.equal(joined[0].status,'repealed');assert.equal(joined[0].statusEventId,'repeal');
});

test('a submitted amendment referring to an earlier grant is not a newly granted decision',()=>{
 for(const title of [
  'Ingediende aanvraag omgevingsvergunning: aanvulling van verleende vergunning bouwen woning',
  'Ingediende aanvraag omgevingsvergunning: aanpassing van verleende vergunning dakopbouw',
  'Ingediende aanvraag omgevingsvergunning: aanpassen van een ingetrokken vergunning',
  'Hoogstraat 93, 5615PB Eindhoven. Ingediende aanvraag omgevingsvergunning: aanpassing van verleende vergunning'
 ])assert.equal(permitStatus(title,'Burgemeester en wethouders geven kennis dat onderstaande aanvraag omgevingsvergunning is ingediend.'),'submitted');
 assert.equal(permitStatus('Besluit op aanvraag omgevingsvergunning: aanpassing van verleende vergunning','Besluit: Verleend'),'granted');
 assert.equal(permitStatus('Ingediende aanvraag omgevingsvergunning: aanpassing van verleende vergunning','Besluit: vergunning geweigerd'),'refused');
});

test('objections and partial outcomes never supply an independent positive building signal',async()=>{
 const {default:screen}=await import('../parcel-permit-screen.js');
 const association={kind:'parcel',certain:true,label:'ABC00 A 1'};
 const location={point:{lng:5.002,lat:52.002},parcelId:'ABC00-A-1'};
 for(const [heading,expected,signal] of [
  ['Aanvraag omgevingsvergunning ingetrokken','withdrawn','negative'],
  ['Aanvraag omgevingsvergunning geweigerd','refused','negative'],
  ['Bezwaar tegen verleende omgevingsvergunning','unknown','unknown'],
  ['Beroep tegen verleende omgevingsvergunning','unknown','unknown'],
  ['Omgevingsvergunning gedeeltelijk verleend','unknown','unknown'],
  ['Gedeeltelijk verleende omgevingsvergunning','unknown','unknown'],
  ['Omgevingsvergunning verleend','granted','positive']
 ]){
   const title=heading+' voor het bouwen van een woning';
   const status=permitStatus(title);
   assert.equal(status,expected,title);
   const event={id:'gmb-2026-1',title,status,date:'2026-11-07',association,sourceAvailable:true,url:'https://zoek.officielebekendmakingen.nl/gmb-2026-1.html'};
   const cases=groupPermitEvents([{event,association,authority:'A'}]);
   const raw={version:1,location,asOf:'2026-12-14',coverage:{partial:false,hasMore:false,warnings:[]},cases};
   const findings=screen.summarize(raw,{...location,canonicalId:location.parcelId},{project:'new_build',checks:['permit'],subjectUse:'housing'},null).findings;
   assert.equal(findings.permit,signal);
 }
 assert.equal(permitStatus('Omgevingsvergunning voor het bouwen van een woning gedeeltelijk verleend'),'unknown');
 assert.equal(permitStatus('Bezwaar tegen verleende omgevingsvergunning','Besluit: bezwaar ongegrond tegen de verleende vergunning'),'unknown');
 assert.equal(permitStatus('Aanvraag omgevingsvergunning','Besluit: vergunning gedeeltelijk verleend'),'unknown');
});
