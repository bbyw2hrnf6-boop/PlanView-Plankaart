import {test} from 'node:test';import assert from 'node:assert/strict';
import {cleanRuleInput,rankRuleSources,validateRuleAnswer,callRuleOpenAI} from '../cloud/lib/rule-answer.mjs';
const source={id:'official#article',text:'De bouwhoogte bedraagt ten hoogste 5 meter. Voor een zwembad geldt artikel 22.36.',title:'Bouwen en zwembaden',article:'Artikel 3',applicability:'point',documentTitle:'Official fixture'};
test('client cannot supply rule evidence or URLs; NL coordinates required',()=>{assert.throws(()=>cleanRuleInput({query:'Pool?',point:{x:180000,y:330000},sources:[source]}));assert.throws(()=>cleanRuleInput({query:'Pool?',point:{x:1,y:2}}));assert.equal(cleanRuleInput({query:'Pool?',point:{x:180000,y:330000},language:'de'}).language,'de');});
test('citations and numeric claims must be grounded in real supplied text',()=>{const good={claims:[{statement:'Die Bauhöhe ist auf 5 Meter begrenzt.',sourceId:source.id,quote:'De bouwhoogte bedraagt ten hoogste 5 meter.'}],missingInformation:['Ausnahmen und gesamtes Grundstück prüfen.']};assert.equal(validateRuleAnswer(good,[source]).verdict,'review');assert.throws(()=>validateRuleAnswer({...good,claims:[{...good.claims[0],sourceId:'invented'}]},[source]));assert.throws(()=>validateRuleAnswer({...good,claims:[{...good.claims[0],quote:'Een zwembad is altijd toegestaan.'}]},[source]));assert.throws(()=>validateRuleAnswer({...good,claims:[{...good.claims[0],statement:'50 Meter sind erlaubt.'}]},[source]));assert.throws(()=>validateRuleAnswer({...good,claims:[{...good.claims[0],statement:'2 Meter sind erlaubt.'}]},[{...source,text:source.text.replace('5 meter','20 meter')}]));});
test('multilingual topic retrieval stays bounded and never claims complete legal coverage',()=>{const corpus={sources:[source,{id:'x',text:'De natuur dient te worden beschermd.',title:'Natuur',applicability:'document-context'}],coverage:{complete:true,warnings:[]}};const result=rankRuleSources(corpus,'Darf ich hier einen Pool bauen?');assert.ok(result.sources.some(s=>s.id===source.id));assert.equal(result.coverage.complete,false);assert.equal(rankRuleSources(corpus,'cryptocurrency').sources.length,0);});
test('AI answer uses fixed model/store:false/schema and validates its citations',async()=>{let called=false;const result=await callRuleOpenAI('fixture-key',{query:'Bauhöhe?',language:'de',point:{x:180000,y:330000}},[source],async(url,opt)=>{called=true;assert.equal(url,'https://api.openai.com/v1/responses');const b=JSON.parse(opt.body);assert.equal(b.model,'gpt-6-luna');assert.equal(b.reasoning.effort,'high');assert.equal(b.store,false);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({claims:[{statement:'5 Meter Bauhöhe.',sourceId:source.id,quote:'De bouwhoogte bedraagt ten hoogste 5 meter.'}],missingInformation:[]})}]}]});});assert.ok(called);assert.equal(result.citations[0],source.id);});

test('claims preserve the rule subject, polarity, and qualifying terms across translations',()=>{
 const validate=(statement,quote,text=quote)=>validateRuleAnswer({claims:[{statement,quote,sourceId:'A'}],missingInformation:[]},[{id:'A',text}]);
 const noHomes='Nieuwe woningen zijn niet toegestaan.',homes='Nieuwe woningen zijn toegestaan.';
 assert.equal(validate('Hier sind neue Wohnungen nicht zulässig.',noHomes).verdict,'review');
 assert.equal(validate('New homes are prohibited.',noHomes).verdict,'review');
 assert.equal(validate('Hier sind neue Wohnungen zulässig.',homes).verdict,'review');
 for(const [claim,quote,text] of [
  ['Hier sind neue Wohnungen zulässig.',noHomes],
  ['Hier sind neue Wohnungen nicht zulässig.',homes],
  ['Nieuwe zwembaden zijn niet toegestaan.',noHomes],
  ['Existing houses are not allowed.',noHomes],
  ['Hier sind neue Wohnungen zulässig.','Nieuwe woningen zijn alleen binnen het bouwvlak toegestaan.'],
  ['New homes are allowed.','Nieuwe woningen zijn toegestaan', 'Nieuwe woningen zijn toegestaan mits de bestaande bouwhoogte niet wordt overschreden.'],
  ['New homes are allowed.','nieuwe woningen zijn toegestaan.', 'Geen nieuwe woningen zijn toegestaan.'],
  ['Die Traufhöhe beträgt 5 Meter.','De bouwhoogte bedraagt ten hoogste 5 meter.']
 ]){
   const answer=validate(claim,quote,text);
   assert.equal(answer.verdict,'not-established',claim);
   assert.equal(answer.summary,'');assert.deepEqual(answer.claims,[]);assert.deepEqual(answer.citations,[]);
 }
 assert.throws(()=>validate('Hier sind 3 Wohnungen zulässig.',noHomes),/unverified_rule_number/);
});
