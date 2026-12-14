/* Public point-level evidence for a possible roof extension. Wro dimensions are
   planning records, while 3DBAG describes a surveyed building. Keep them separate. */
(function(root){
  'use strict';
  const T=(en,nl,de)=>({nl,de}[typeof document==='undefined'?'en':document.documentElement.lang]||en);
  const kinds={
    floors:()=>T('Maximum storeys','Maximum aantal bouwlagen','Maximale Geschosszahl'),
    height:()=>T('Maximum building height','Maximum bouwhoogte','Maximale Gebäudehöhe'),
    eaves:()=>T('Maximum eaves height','Maximum goothoogte','Maximale Traufhöhe')
  };
  const pdok='https://service.pdok.nl/kadaster/ruimtelijke-plannen/wms/v1_0';
  function parseMeasures(value){
    if(typeof value!=='string')return [];
    const measures=[];
    for(const [,key,raw] of value.matchAll(/"([^"]+)"\s*=\s*"([^"]+)"/g)){
      const label=key.trim().toLowerCase();
      const kind=/^maxim(?:um|aal|ale) aantal bouwlagen$/.test(label)?'floors':
        /^maxim(?:um|aal|ale) bouwhoogte \(m\)$/.test(label)?'height':
        /^maxim(?:um|aal|ale) goothoogte \(m\)$/.test(label)?'eaves':null;
      if(!kind||!/^\d+(?:[.,]\d+)?$/.test(raw.trim()))continue;
      const number=Number(raw.trim().replace(',','.'));
      if(Number.isFinite(number)&&(kind!=='floors'||Number.isInteger(number)))measures.push({kind,value:number});
    }
    return measures;
  }
  function liveRecord(p){
    return (String(p?.historisch)==='0'||p?.historisch===false)
      && typeof p.plangebied==='string' && p.plangebied.startsWith('NL.IMRO.')
      && /^(vastgesteld|onherroepelijk|geconsolideerd)$/i.test(p.planstatus||'')
      && !/ingetrokken|vervallen|geheel vernietigd/i.test(p.dossierstatus||'');
  }
  function readPlans(zones,dimensions,plan){
    // Both arrays must already be filtered to actual point-in-polygon hits.
    const zonesByPlan=new Map(),rows=[],history=new Set();
    for(const {properties:p} of zones){
      if(!liveRecord(p))continue;
      if(!zonesByPlan.has(p.plangebied))zonesByPlan.set(p.plangebied,new Set());
      zonesByPlan.get(p.plangebied).add(p.identificatie);
    }
    for(const {properties:p} of dimensions){
      if(!p||!parseMeasures(p.maatvoering).length)continue;
      if(!liveRecord(p)){if(String(p.historisch)==='1')history.add(p.plangebied);continue;}
      const zonesHere=zonesByPlan.get(p.plangebied);
      if(!zonesHere)continue;
      const linked=String(p.bestemmingsvlak||'').split('=');
      if(p.bestemmingsvlak&&!zonesHere.has(linked[linked.length-1]))continue;
      for(const measure of parseMeasures(p.maatvoering))rows.push({...measure,plan:p.plangebied,id:String(p.identificatie||''),date:p.datum||'',status:p.dossierstatus||p.planstatus||''});
    }
    const planIds=[...zonesByPlan.keys()];
    const selected=zonesByPlan.has(plan)?plan:planIds.length===1?planIds[0]:null;
    const values={};
    for(const row of rows.filter(r=>r.plan===selected))(values[row.kind]??=new Set()).add(row.value);
    const conflict=Object.values(values).some(set=>set.size>1);
    const state=conflict?'conflict':planIds.length>1?'multiple':rows.length?'mapped':history.size?'historical':'missing';
    return {state,selected,planIds,rows,history:[...history],maxStoreys:state==='mapped'&&values.floors?.size===1?[...values.floors][0]:null};
  }
  const finite=n=>typeof n==='number'&&Number.isFinite(n);
  function readModel(data,bagId){
    const id='NL.IMBAG.Pand.'+bagId,feature=data?.feature;
    const building=feature?.CityObjects?.[id];
    if(!/^\d{16}$/.test(bagId)||feature?.id!==id||building?.type!=='Building')return {state:'missing'};
    const a=building.attributes||{},ground=a.b3_h_maaiveld,roof=a.b3_h_dak_50p??a.b3_h_50p;
    if(!finite(roof)||!finite(ground)||roof<ground)return {state:'missing'};
    const floors=a.b3_bouwlagen;
    const state=a.b3_kwaliteitsindicator===true?'modelled':a.b3_kwaliteitsindicator===false?'low-quality':'quality-unknown';
    return {state,ground,roof,height:roof-ground,
      estimatedStoreys:Number.isInteger(floors)&&floors>=1&&floors<=5?floors:null,
      year:Number.isInteger(a.b3_pw_datum)?a.b3_pw_datum:null,source:a.b3_pw_bron||''};
  }
  function currentToLimit(plans,current){
    if(plans?.state!=='mapped'||!Number.isInteger(plans.maxStoreys)||!Number.isInteger(current)||current<1)return null;
    return plans.maxStoreys-current;
  }
  const numberWords={een:1,'één':1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10};
  const ruleNumber=value=>numberWords[value.toLowerCase()]??Number(value.replace(',','.'));
  const maxPhrase='(?:maximaal|maximum|maximale|ten hoogste|niet meer (?:bedragen )?dan|mag niet meer bedragen dan)';
  const ruleNumberPattern='(?:\\d{1,3}(?:[.,]\\d{1,2})?|één|een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien)';
  function explicitFloorClause(quote){
    const text=quote.trim().replace(/[.;]+$/,'').replace(/\s+/g,' '),n=ruleNumberPattern;
    return [
      `(?:er (?:is|zijn) )?(?:maximaal|ten hoogste) ${n} bouwla(?:ag|gen)(?: toegestaan)?`,
      `(?:het )?(?:maximum|maximale) (?:aantal )?bouwlagen (?:bedraagt |is |: ?|= ?)?${n}`,
      `(?:het )?(?:aantal )?bouwlagen (?:bedraagt |is )?(?:maximaal|ten hoogste|niet meer dan) ${n}`
    ].some(pattern=>new RegExp(`^(?:${pattern})$`,'i').test(text));
  }
  function readRules(response){
    const sources=Array.isArray(response?.sources)?response.sources:[],rows=[],warnings=[];
    let remaining=150000;
    for(const source of sources.slice(0,40)){
      if(typeof source?.text!=='string'||!source.text.trim())continue;
      const text=source.text.slice(0,Math.min(20000,remaining));remaining-=text.length;
      if(text.length<source.text.length)warnings.push('source_text_bounded');
      const normative=source.applicability==='point'&&source.legalRuleKinds?.includes('regelsVoorIedereen')&&['specific-area','authority-wide'].includes(source.scope);
      const sourceConditions=(Array.isArray(source.conditions)?source.conditions:[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,8).map(x=>x.slice(0,1000));
      // Retain full sentence/list context, including qualifications outside the
      // numeric phrase. A quote is always a continuous original substring.
      const passages=text.split(/\n+|(?<=[;!?])\s+|(?<=\.)\s+(?=[A-ZÀ-Þ])/u);
      for(const passage of passages){
        if(passage.length>2000)continue;
        const quote=passage.trim();if(!quote)continue;
        const candidates=[];
        for(const [kind,subject] of [['height','bouwhoogte'],['eaves','goothoogte']]){
          const patterns=[new RegExp(`(?:maximum|maximale)\\s+${subject}\\s*(?:bedraagt|is|:|=)?\\s*(${ruleNumberPattern})\\s*(?:m\\b|meter\\b)`,'gi'),
            new RegExp(`\\b${subject}\\b(?:(?!bouwhoogte|goothoogte)[^;!?\\n]){0,80}?${maxPhrase}\\s+(${ruleNumberPattern})\\s*(?:m\\b|meter\\b)`,'gi')];
          for(const pattern of patterns)for(const match of quote.matchAll(pattern)){
            const following=quote.slice(match.index+match[0].length),nextSubject=following.search(/\b(?:bouwhoogte|goothoogte)\b/i);
            const referenceText=match[0]+following.slice(0,nextSubject<0?80:Math.min(nextSubject,80));
            const reference=/\bNAP\b/i.test(referenceText)?'NAP':/\bmaaiveld\b/i.test(referenceText)?'ground':/\bpeil\b/i.test(referenceText)?'peil':'unknown';
            candidates.push({kind,value:ruleNumber(match[1]),reference});
          }
        }
        const floorPatterns=[new RegExp(`(?:maximum|maximale)\\s+(?:aantal\\s+)?(?:bouwlagen|verdiepingen)\\s*(?:bedraagt|is|:|=)?\\s*(${ruleNumberPattern})\\b`,'gi'),
          new RegExp(`(?:aantal\\s+)?(?:bouwlagen|verdiepingen)\\s+(?:bedraagt\\s+|is\\s+)?${maxPhrase}\\s+(${ruleNumberPattern})\\b`,'gi'),
          new RegExp(`${maxPhrase}\\s+(${ruleNumberPattern})\\s+(?:extra\\s+|aanvullende\\s+)?(?:bouwla(?:ag|gen)|verdieping(?:en)?)\\b`,'gi')];
        for(const pattern of floorPatterns)for(const match of quote.matchAll(pattern))candidates.push({kind:'floors',value:ruleNumber(match[1])});
        const conditions=[...sourceConditions];
        if(text.length<source.text.length)conditions.push('source_text_bounded');
        if(source.excerpt===true||source.truncated===true)conditions.push('source_excerpt_requires_review');
        const fullContext=source.text.slice(0,20000);
        if(/\b(?:tenzij|mits|indien|voor zover|in afwijking|afwijken|behoudens|uitgezonderd|uitzondering|voorwaarden|omgevingsvergunning|ter plaatse van de aanduiding)\b/i.test(fullContext))conditions.push('conditions_or_exceptions_require_review');
        if(source.internalReferences?.length||source.externalReferences?.length)conditions.push('cross_references_require_review');
        if(/\bverdieping(?:en)?\b/i.test(quote))conditions.push('storey_definition_requires_review');
        if(/\b(?:tussen|respectievelijk|verschillende|varieert)\b|\d\s*(?:tot|[-–]|of|en)\s*\d/i.test(quote))conditions.push('alternative_or_range_requires_review');
        const targetContext=[source.title,source.article,quote].filter(x=>typeof x==='string').join(' ');
        const target=/\b(?:bijgebouw\w*|bijbehorend\w*|erfafscheiding\w*|mast\w*|windturbine\w*|schoorsteen\w*|dakkapel\w*|bedrijfsgebouw\w*|nutsvoorziening\w*|hoofdgebouw\w*|woning\w*)\b/i.test(targetContext)||/bouwwerk\w*[^;.!?]{0,40}geen gebouwen/i.test(targetContext);
        if(target)conditions.push('building_type_or_role_unverified');
        const increase=/\b(?:extra|aanvullende|verhoogd|verhogen|verhoging|overschreden|overschrijden|hoger dan|lager dan)\b/i.test(quote);
        if(increase)conditions.push('increase_or_relative_limit');
        for(const candidate of candidates){
          if(!finite(candidate.value)||candidate.value<=0||candidate.value>300||(candidate.kind==='floors'&&(!Number.isInteger(candidate.value)||candidate.value>100)))continue;
          if(rows.some(row=>row.sourceId===source.id&&row.quote===quote&&row.kind===candidate.kind&&row.value===candidate.value))continue;
          const rowConditions=[...conditions];
          if(candidate.kind==='floors'&&!explicitFloorClause(quote))rowConditions.push('storey_clause_qualification_requires_review');
          const conditional=rowConditions.length>0;
          const reference=candidate.reference||'unknown';
          rows.push({...candidate,unit:candidate.kind==='floors'?'storeys':'m',reference:candidate.kind==='floors'?'count':reference,
            sourceId:String(source.id||''),quote,article:String(source.article||source.title||'').slice(0,300),documentId:String(source.documentId||'').slice(0,400),
            documentTitle:String(source.documentTitle||'').slice(0,400),url:source.url||null,sourceUrl:source.sourceUrl||null,
            applicability:source.applicability||'unknown',scope:source.scope||'unknown',conditions:[...new Set(rowConditions)],conditional,
            limitType:increase?'increase':'total',comparable:normative&&!conditional&&(candidate.kind==='floors'||reference==='NAP'||reference==='ground')});
          if(rows.length>=32)break;
        }
        if(rows.length>=32)break;
      }
      if(remaining<=0||rows.length>=32)break;
    }
    if(sources.length>40||remaining<=0||rows.length>=32)warnings.push('rule_extraction_bounded');
    const counts=[...new Set(rows.filter(r=>r.kind==='floors'&&r.comparable).map(r=>r.value))];
    const conditionalCounts=rows.some(r=>r.kind==='floors'&&!r.comparable);
    const conflict=counts.length>1;
    const state=conflict?'conflict':rows.some(r=>r.conditional)?'conditional':rows.length?(response?.coverage?.complete===false?'partial':'evidence'):'missing';
    return {state,rows,maxStoreys:counts.length===1&&!conditionalCounts?counts[0]:null,
      warnings:[...new Set([...warnings,...(Array.isArray(response?.coverage?.warnings)?response.coverage.warnings.filter(x=>typeof x==='string').slice(0,20):[])])],
      complete:response?.coverage?.complete===true,checkedAt:response?.checkedAt||null};
  }
  function assessment(evidence,intent={}){
    const result={status:'unknown',basis:'none',requiredStoreys:null,limit:null,reasons:[],uncertainties:[]};
    if(evidence?.state!=='checked'){result.reasons.push('building_evidence_unavailable');return result;}
    const plans=evidence.plans,rules=evidence.rules,model=evidence.model;
    if(plans?.state==='conflict'||plans?.state==='multiple'||rules?.state==='conflict'){result.reasons.push('conflicting_limits');return result;}
    const limits=[];
    if(plans?.state==='mapped'&&Number.isInteger(plans.maxStoreys))limits.push(plans.maxStoreys);
    if(Number.isInteger(rules?.maxStoreys))limits.push(rules.maxStoreys);
    if(new Set(limits).size>1){result.reasons.push('conflicting_limits');return result;}
    if(rules?.rows?.some(r=>r.kind==='floors'&&r.conditional)){result.reasons.push('conditional_rules');return result;}
    if(!limits.length){result.reasons.push('no_storey_limit');return result;}
    result.limit=limits[0];
    result.uncertainties.push('storey_definition_unverified');
    if(!rules?.complete)result.uncertainties.push('legal_rules_incomplete');
    if(!Number.isInteger(rules?.maxStoreys))result.uncertainties.push('mapped_count_only');
    const target=intent.targetStoreys,added=intent.addedStoreys;
    if(Number.isInteger(target)&&target>0&&target<=100&&!(Number.isInteger(added)&&added>0)){
      result.requiredStoreys=target;result.basis='documented';
      if(intent.project==='additional_storey'){
        if(model?.state!=='modelled'||!Number.isInteger(model.estimatedStoreys)){result.status='unknown';result.reasons.push('current_storeys_unknown');return result;}
        result.basis='estimated';result.uncertainties.push('current_storeys_estimated');
        if(model.estimatedStoreys>=target){
          result.status='blocked';result.reasons.push(model.estimatedStoreys>result.limit?'estimated_existing_exceeds_limit':'estimated_target_already_reached');return result;
        }
      }
    }else if(Number.isInteger(added)&&added>0&&added<=100&&!(Number.isInteger(target)&&target>0)){
      if(model?.state!=='modelled'||!Number.isInteger(model.estimatedStoreys)){result.reasons.push('current_storeys_unknown');return result;}
      result.requiredStoreys=model.estimatedStoreys+added;result.basis='estimated';result.uncertainties.push('current_storeys_estimated');
    }else{result.reasons.push('requested_storeys_unspecified');return result;}
    if(result.requiredStoreys>result.limit){result.status='blocked';result.reasons.push(result.basis==='estimated'?'estimated_addition_exceeds_limit':'requested_count_exceeds_limit');}
    else{result.status='supported';result.reasons.push(result.basis==='estimated'?'estimated_count_within_limit':'documented_count_within_limit');}
    return result;
  }
  function measurementUrl(point,layer){
    const x=point.lng*20037508.342789244/180;
    const y=6378137*Math.log(Math.tan((90+point.lat)*Math.PI/360));
    return pdok+'?'+new URLSearchParams({service:'WMS',version:'1.3.0',request:'GetFeatureInfo',layers:layer,query_layers:layer,CRS:'EPSG:3857',
      bbox:[x-4,y-4,x+4,y+4].join(','),width:'101',height:'101',i:'50',j:'50',feature_count:'100',info_format:'application/json; subtype=geojson'});
  }
  function buildingUrl(id){return 'https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.'+id;}
  async function request(url,signal){
    const timeout=AbortSignal.timeout(10000);
    const response=await fetch(url,{signal:signal?AbortSignal.any([timeout,signal]):timeout});
    return response;
  }
  async function planFeatures(point,layer,signal){
    const response=await request(measurementUrl(point,layer),signal);
    if(!response.ok)throw Error('PDOK '+response.status);
    const collection=await response.json();
    if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features))throw Error('PDOK returned no feature collection');
    const features=collection.features;
    if(features.length>=100)throw Error('PDOK response reached the feature limit');
    return features.filter(f=>{const g=geoToLatLng(f)?.geometry;return g&&['Polygon','MultiPolygon'].includes(g.type)&&geometryContains(g,point);});
  }
  async function pointRules(point,plan,signal){
    const toRD=typeof wgs84ToRd==='function'?wgs84ToRd:root.wgs84ToRd;
    if(typeof toRD!=='function')return {state:'not-configured',rows:[],maxStoreys:null,warnings:['rule_lookup_unavailable'],complete:false};
    const [x,y]=toRD(point);
    if(!finite(x)||!finite(y))throw Error('invalid_rule_point');
    const timeout=AbortSignal.timeout(70000);
    const response=await fetch('/api/rules/evidence',{method:'POST',cache:'no-store',credentials:'same-origin',
      headers:{'Content-Type':'application/json'},signal:signal?AbortSignal.any([timeout,signal]):timeout,
      body:JSON.stringify({topic:'height',point:{x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000},...(/^NL\.IMRO\.[A-Za-z0-9_.-]{1,180}$/.test(plan||'')?{planId:plan}:{})})});
    if(!response.ok){
      const code=response.status===401?'sign_in_required':response.status===429?'rule_request_limit':'rule_lookup_unavailable';
      return {state:'unavailable',rows:[],maxStoreys:null,warnings:[code],complete:false};
    }
    if(Number(response.headers?.get?.('content-length'))>1500000)throw Error('rule_response_limit');
    let raw;
    if(response.body?.getReader){
      const reader=response.body.getReader(),chunks=[];let size=0;
      for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>1500000){await reader.cancel();throw Error('rule_response_limit');}chunks.push(value);}
      const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}raw=new TextDecoder().decode(bytes);
    }else{raw=await response.text();if(raw.length>1500000)throw Error('rule_response_limit');}
    signal?.throwIfAborted();
    const data=JSON.parse(raw);
    if(data.error==='dso_key_missing')return {state:'not-configured',rows:[],maxStoreys:null,warnings:['dso_key_missing'],complete:false};
    return readRules(data);
  }
  async function inspect(building,plan,options={}){
    const {point,bagId}=building||{};
    if(!finite(point?.lat)||!finite(point?.lng)||!/^\d{16}$/.test(bagId||''))return {state:'no-building'};
    const {signal}=options;
    const read=options.features||planFeatures;
    async function dimensions(){
      const [zones,values]=await Promise.all([read(point,'enkelbestemming',signal),read(point,'maatvoering',signal)]);
      return readPlans(zones,values,plan);
    }
    async function roof(){
      const response=await (options.request||request)(buildingUrl(bagId),signal);
      if(response.status===404)return {state:'missing'};
      if(!response.ok)throw Error('3DBAG '+response.status);
      return readModel(await response.json(),bagId);
    }
    const old=options.previous;
    const same=old?.bagId===bagId&&old.point?.lat===point.lat&&old.point?.lng===point.lng;
    const [plans,model,rules]=await Promise.allSettled([
      same&&old.planId===plan&&old.plans?.state&&old.plans.state!=='unavailable'?old.plans:dimensions(),
      same&&old.model?.state&&old.model.state!=='unavailable'?old.model:roof(),
      same&&old.planId===plan&&old.rules?.state&&!['unavailable','not-configured','not-checked'].includes(old.rules.state)?old.rules:
        options.includeRules===false?{state:'not-checked',rows:[],maxStoreys:null,warnings:['candidate-budget'],complete:false}:(options.rules||pointRules)(point,plan,signal)
    ]);
    signal?.throwIfAborted();
    return {state:'checked',bagId,planId:plan||null,point:{lat:point.lat,lng:point.lng},
      plans:plans.status==='fulfilled'?plans.value:{state:'unavailable',rows:[],planIds:[]},
      model:model.status==='fulfilled'?model.value:{state:'unavailable'},
      rules:rules.status==='fulfilled'?rules.value:{state:'unavailable',rows:[],maxStoreys:null,warnings:['rule_lookup_unavailable'],complete:false},
      checkedAt:new Date().toISOString()};
  }
  function applies(spec){return !!spec?.planningIntent?.checks?.includes('building_height')||!!spec?.unsupported?.some(value=>root.PlanViewSearchCore?.requestsBuildingHeightReview?.(value));}
  function buildingFor(result){return result?.parcelEvidence?.buildings?.representativeBuilding;}
  function candidates(results){
    return results.filter(r=>{const b=buildingFor(r);return /^\d{16}$/.test(b?.bagId||'')&&finite(b?.point?.lat)&&finite(b.point.lng);});
  }
  function sourceFailed(e){return e?.plans?.state==='unavailable'||e?.model?.state==='unavailable'||e?.rules?.state==='unavailable';}
  function coverage(results){
    const valid=candidates(results);
    const gaps=valid.map(r=>{
      const e=r.heightEvidence;
      return e?.state==='checked'&&e.model?.state==='modelled'?currentToLimit(e.plans,e.model.estimatedStoreys):null;
    }).filter(gap=>gap!==null);
    return {total:valid.length,checked:valid.filter(r=>r.heightEvidence?.state==='checked').length,
      failed:valid.filter(r=>sourceFailed(r.heightEvidence)).length,
      comparable:gaps.length,indicativeRoom:gaps.filter(gap=>gap>0).length};
  }
  const completedRules=new Set(['evidence','conditional','conflict','missing','partial']);
  function ruleCoverage(results){
    const valid=candidates(results);
    return {total:valid.length,checked:valid.filter(r=>completedRules.has(r.heightEvidence?.rules?.state)).length,
      unavailable:valid.filter(r=>r.heightEvidence?.rules?.state==='unavailable').length,
      notChecked:valid.filter(r=>!completedRules.has(r.heightEvidence?.rules?.state)&&r.heightEvidence?.rules?.state!=='unavailable').length};
  }
  async function checkCandidates(results,spec,signal,{limit=40,rulesLimit=6,onProgress,inspectBuilding=inspect}={}){
    if(!applies(spec))return;
    const queue=candidates(results).filter(r=>r.heightEvidence?.state!=='checked'||sourceFailed(r.heightEvidence)).slice(0,Math.max(0,Math.min(40,limit)));
    const ruleKey=(point,plan)=>[point.lat,point.lng,plan||''].join('|'),ruleCache=new Map();
    for(const result of candidates(results)){
      const e=result.heightEvidence;
      if(completedRules.has(e?.rules?.state))ruleCache.set(ruleKey(e.point||buildingFor(result).point,e.planId??result.sourceId),Promise.resolve(e.rules));
    }
    const ruleBudget=Math.max(0,Math.min(6,Number.isFinite(rulesLimit)?Math.trunc(rulesLimit):6));
    const reservedRules=new Set(ruleCache.keys());
    const loadRules=(point,plan,signal)=>{
      const key=ruleKey(point,plan);
      if(!ruleCache.has(key))ruleCache.set(key,pointRules(point,plan,signal));
      return ruleCache.get(key);
    };
    async function phase(items,includeRules){
      let next=0;
      async function worker(){
        while(next<items.length){
          signal?.throwIfAborted();
          const result=items[next++],building=buildingFor(result),key=ruleKey(building.point,result.sourceId);
          if(includeRules){if(!reservedRules.has(key)&&reservedRules.size>=ruleBudget)continue;reservedRules.add(key);}
          const evidence=await inspectBuilding(building,result.sourceId,{signal,previous:result.heightEvidence,includeRules,rules:loadRules});
          signal?.throwIfAborted();
          result.heightEvidence=evidence;result.heightAssessment=assessment(evidence,spec.planningIntent);onProgress?.();
        }
      }
      await Promise.all(Array.from({length:Math.min(2,items.length)},worker));
    }
    // Complete cheap Wro/3DBAG checks first, so slow legal text retrieval cannot
    // hold the rest of the candidate list behind its first two requests.
    await phase(queue,false);
    const legalQueue=candidates(results).filter(r=>r.heightEvidence?.state==='checked'&&['not-checked','not-configured','unavailable'].includes(r.heightEvidence?.rules?.state)).slice(0,40);
    if(ruleBudget)await phase(legalQueue,true);
  }
  function enrich(results,spec,signal,inspectBuilding=inspect){
    return checkCandidates(results,spec,signal,{limit:3,inspectBuilding});
  }
  function element(tag,text){
    const e=document.createElement(tag);if(text)e.textContent=text;return e;
  }
  function fmt(n){return n.toLocaleString(document.documentElement.lang||'en',{maximumFractionDigits:1});}
  function headline(e){
    const p=e.plans, rows=p?.rows||[];
    if(e.state==='no-building')return T('Building identity unresolved','Pand nog niet vastgesteld','Gebäudezuordnung offen');
    if(p?.state==='conflict')return T('Conflicting measurements in the plan','Tegenstrijdige maten in het plan','Widersprüchliche Maße im Plan');
    if(p?.state==='multiple'){
      const several=T('Multiple Wro plans','Meerdere Wro-plannen','Mehrere Wro-Pläne');
      const counts=[...new Set(rows.filter(r=>r.kind==='floors').map(r=>r.value))];
      if(counts.length)return several+' · '+kinds.floors()+' '+counts.map(fmt).join(' / ');
      if(!rows.length)return several+' · '+T('no mapped height limit found','geen hoogtemaat gevonden','kein kartiertes Höhenmaß gefunden');
      return several+' · '+T('see recorded dimensions','bekijk de kaartmaten','Maßangaben ansehen');
    }
    if(p?.state==='historical')return T('Historical map records only','Alleen historische kaartgegevens','Nur historische Kartenangaben');
    if(p?.state==='unavailable')return T('PDOK dimensions unavailable','PDOK-maatvoering niet beschikbaar','PDOK-Planmaße nicht abrufbar');
    if(!rows.length&&e.rules?.rows?.length){
      const row=e.rules.rows.find(r=>r.kind==='floors')||e.rules.rows[0];
      return 'DSO · '+kinds[row.kind]()+' '+fmt(row.value)+(row.kind==='floors'?'':' m')+' · '+T('read conditions','lees voorwaarden','Bedingungen prüfen');
    }
    if(!rows.length)return T('No mapped height limit found at this point','Geen hoogtemaat gevonden op dit punt','Kein kartiertes Höhenmaß am Gebäudepunkt gefunden');
    const fs=rows.find(r=>r.kind==='floors'),h=rows.find(r=>r.kind==='height'),m=fs||h||rows[0];
    let lead='Wro · '+kinds[m.kind]()+' '+fmt(m.value)+(m.kind==='floors'?'':' m');
    if(m.kind==='floors'&&e.model?.state==='modelled'&&e.model.estimatedStoreys)
      lead+=' · '+T('estimated existing','geschat bestaand','Bestand geschätzt')+' ≈ '+fmt(e.model.estimatedStoreys);
    return lead;
  }
  function link(url,name){
    const a=element('a',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function render(e,{multiple=false,onPermits}={}){
    const details=element('details');details.className='pv-height-evidence';details.append(element('summary',headline(e)));
    if(e.state==='no-building'){
      details.append(element('p',T('Select a point inside a registered building to check its planning dimensions and roof model.','Selecteer een punt binnen een geregistreerd pand voor de kaartmaten en het dakmodel.','Wähle einen Punkt innerhalb eines registrierten Gebäudes, um dessen Planmaße und Dachmodell zu prüfen.')));
      return details;
    }
    const p=e.plans,m=e.model;
    if(multiple)details.append(element('p',T('Several registered buildings intersect this parcel. The figures refer to the building identified below.','Meerdere panden overlappen dit perceel. De maten gelden voor het hieronder genoemde pand.','Mehrere Gebäude überschneiden dieses Grundstück. Die Maße gehören zum unten genannten Gebäude.')));
    details.append(element('p','BAG '+e.bagId+' · '+e.point.lat.toFixed(5)+'°, '+e.point.lng.toFixed(5)+'°'));
    if(p.rows?.length){
      const list=element('ul');for(const row of p.rows){
        const item=element('li',kinds[row.kind]()+' '+fmt(row.value)+(row.kind==='floors'?'':' m')+' · ');
        item.append(typeof officialPlanLink==='function'?link(officialPlanLink(row.plan,e.point),row.plan):row.plan);
        if(row.date)item.append(' · '+row.date);
        list.append(item);
      }details.append(list);
    }
    const rules=e.rules;
    if(rules?.rows?.length){
      const block=element('details');block.className='pv-height-rule-passages';
      block.append(element('summary',T('Official dimensional rule passages','Officiële maatvoeringsregels','Amtliche Vorschriften zu Abmessungen')));
      for(const row of rules.rows){
        const label=kinds[row.kind]()+' '+fmt(row.value)+(row.kind==='floors'?'':' m')+(row.reference==='NAP'?' NAP':row.reference==='peil'?' · peil':row.reference==='ground'?' · '+T('above ground','boven maaiveld','über Gelände'):'');
        block.append(element('p',label+' · '+row.article));
        block.append(element('blockquote',row.quote));
        if(!row.comparable)block.append(element('p',T('Conditional or contextual passage. Its building type, scope and exceptions require review.','Voorwaardelijke of contextuele passage. Gebouwtype, reikwijdte en uitzonderingen moeten worden gecontroleerd.','Bedingter oder kontextueller Auszug. Gebäudetyp, Geltungsbereich und Ausnahmen müssen geprüft werden.')));
        try{const u=new URL(row.url);if(u.protocol==='https:'&&(u.hostname==='overheid.nl'||u.hostname.endsWith('.overheid.nl'))&&!u.username&&!u.password)block.append(link(u.href,row.documentTitle||row.documentId||T('Official source','Officiële bron','Amtliche Quelle')));}catch{}
      }
      block.append(element('p',T('These bounded point excerpts do not establish permission to extend. Definitions, reference level, exceptions and transitional plans remain to be checked.','Deze begrensde puntfragmenten stellen geen toestemming voor optoppen vast. Definities, peil, uitzonderingen en overgangsplannen moeten nog worden gecontroleerd.','Diese begrenzten Auszüge am Prüfpunkt stellen keine Erlaubnis zur Aufstockung fest. Definitionen, Höhenbezug, Ausnahmen und Übergangspläne müssen geprüft werden.')));
      details.append(block);
    }else if(rules)details.append(element('p',rules.state==='unavailable'?T('Current rule passages are unavailable; no legal height limit is inferred.','Actuele regelpassages zijn niet beschikbaar; er wordt geen juridische hoogtegrens afgeleid.','Aktuelle Vorschriften sind nicht abrufbar; daraus wird keine rechtliche Höhengrenze abgeleitet.'):rules.state==='not-checked'?T('Current rule passages have not been checked for this candidate within the automatic lookup budget. Open its height review to retrieve them.','Actuele regelpassages voor deze kandidaat zijn niet binnen het automatische ophaalbudget gecontroleerd. Open de hoogtecontrole om ze op te halen.','Aktuelle Vorschriften für diesen Kandidaten wurden innerhalb des automatischen Abrufbudgets noch nicht geprüft. Zum Abruf die Höhenprüfung öffnen.'):rules.state==='not-configured'?T('The current-rule lookup is not configured for this session.','Het opzoeken van actuele regels is voor deze sessie niet geconfigureerd.','Der Abruf aktueller Vorschriften ist für diese Sitzung nicht eingerichtet.'):T('No explicit usable storey or height maximum was extracted from the retrieved rule passages.','Uit de opgehaalde regelpassages is geen expliciet bruikbaar maximum voor bouwlagen of hoogte gehaald.','Aus den abgerufenen Vorschriften wurde kein ausdrücklich verwertbares Geschoss- oder Höhenmaximum gewonnen.')));
    if(['modelled','low-quality','quality-unknown'].includes(m.state)){
      details.append(element('p',T('Modelled roof height above surrounding ground','Gemodelleerde dakhoogte boven maaiveld','Modellierte Dachhöhe über Gelände')+' ≈ '+fmt(m.height)+' m · '+T('roof P50','dak P50','Dach P50')+' '+fmt(m.roof)+' m NAP · '+T('ground','maaiveld','Gelände')+' '+fmt(m.ground)+' m NAP'+(m.year?' · '+m.year:'')+(m.state==='low-quality'?' · '+T('limited model quality','beperkte modelkwaliteit','eingeschränkte Modellqualität'):'')));
      if(m.estimatedStoreys){
        details.append(element('p',T('3DBAG estimate of existing storeys','3DBAG-schatting van bestaande bouwlagen','3DBAG-Schätzung der Bestandsgeschosse')+' ≈ '+fmt(m.estimatedStoreys)+'. '+T('Verify the actual floor count and how the plan counts storeys.','Controleer het werkelijke aantal en de plandefinitie van een bouwlaag.','Tatsächliche Anzahl und Zählweise des Plans anhand der Bauunterlagen prüfen.')));
      }
      if(m.state==='quality-unknown')details.append(element('p',T('3DBAG supplies no model quality flag.','3DBAG levert geen kwaliteitsindicatie.','3DBAG liefert keine Qualitätsangabe zum Modell.')));
    }else details.append(element('p',m.state==='unavailable'?T('3DBAG is unavailable.','3DBAG is niet beschikbaar.','3DBAG ist nicht abrufbar.'):T('3DBAG returned no usable roof and ground heights for this building.','3DBAG heeft geen bruikbare dak- en maaiveldhoogten voor dit pand geleverd.','3DBAG liefert für dieses Gebäude keine verwertbaren Dach- und Geländehöhen.')));
    if(Number.isInteger(p.maxStoreys)){
      const label=element('label',T('Verified current storeys under the plan definition','Gecontroleerd aantal bouwlagen volgens de plandefinitie','Belegte Geschosszahl im Bestand laut Plandefinition'));
      const input=element('input');input.type='number';input.min='1';input.step='1';label.append(input);details.append(label);
      const output=element('output');output.setAttribute('aria-live','polite');details.append(output);
      input.oninput=()=>{
        const gap=currentToLimit(p,input.valueAsNumber);
        output.textContent=gap===null?'':gap>0?T('With your entry, one more storey fits within the mapped count.','Met jouw invoer past één extra bouwlaag binnen het gekarteerde aantal.','Nach deiner Eingabe passt ein zusätzliches Geschoss in die kartierte Geschosszahl.'):T('With your entry, another storey exceeds the mapped count.','Met jouw invoer overschrijdt een extra bouwlaag het gekarteerde aantal.','Nach deiner Eingabe überschreitet ein weiteres Geschoss die kartierte Geschosszahl.');
      };
    }
    details.append(element('p',T('Check the current plan, its reference level and storey definition. The mapped dimensions apply at this point. Roof height alone cannot establish the number of storeys or permission to extend.','Controleer het actuele plan, het peil en de definitie van een bouwlaag. De kaartmaten gelden op dit punt. De dakhoogte alleen bewijst het aantal bouwlagen of toestemming voor optoppen niet.','Prüfe den aktuellen Plan, seinen Höhenbezug und die Definition eines Geschosses. Die Kartenmaße gelten am Prüfpunkt. Aus der Dachhöhe allein lassen sich Geschosszahl und Zulässigkeit einer Aufstockung nicht ableiten.')));
    const sources=element('div');sources.className='pv-height-links';sources.append(link(measurementUrl(e.point,'maatvoering'),'PDOK · Wro'),link(buildingUrl(e.bagId),'3DBAG · BAG '+e.bagId));
    const plan=p.selected||p.planIds?.[0];
    if(plan&&typeof officialPlanLink==='function')sources.append(link(officialPlanLink(plan,e.point),'Omgevingsloket'));
    else if(typeof wgs84ToRd==='function'){
      const [x,y]=wgs84ToRd(e.point);
      sources.append(link('https://omgevingswet.overheid.nl/regels-op-de-kaart/zoeken?'+new URLSearchParams({'locatie-stelsel':'RD','locatie-x':x.toFixed(1),'locatie-y':y.toFixed(1)}),'Omgevingsloket'));
    }
    details.append(sources);
    if(onPermits){
      const button=element('button',T('View permit history at this point','Bekijk vergunninghistorie op dit punt','Bauanträge an diesem Punkt öffnen'));
      button.type='button';button.className='pv-button';button.addEventListener('click',onPermits);details.append(button);
    }
    return details;
  }
  const api={parseMeasures,readPlans,readModel,readRules,assessment,currentToLimit,measurementUrl,pointRules,inspect,enrich,checkCandidates,coverage,ruleCoverage,applies,buildingFor,headline,render};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PlanViewHeightScreen=api;
})(typeof globalThis!=='undefined'?globalThis:this);
