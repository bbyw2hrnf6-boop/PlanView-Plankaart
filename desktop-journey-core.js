/* Shared desktop criteria and evidence presentation. Never infer legal permission. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PlanViewJourneyCore=factory();})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const finite=n=>typeof n==='number'&&Number.isFinite(n);
  const parcelDistance=kind=>kind==='industry'||kind==='surface_water';
  const sourceText=value=>typeof value==='string'?value.slice(0,320):null;
  function sourceURL(value){
    if(typeof value!=='string')return null;
    try{
      const url=new URL(value);
      if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&['api.pdok.nl','service.pdok.nl','www.pdok.nl'].includes(url.hostname))return url.href;
    }catch{}
    return null;
  }
  function witness(point){
    return finite(point?.lat)&&Math.abs(point.lat)<=90&&finite(point?.lng)&&Math.abs(point.lng)<=180?{lat:point.lat,lng:point.lng}:null;
  }
  function contextSource(near){
    const importedAt=sourceText(near.importedAt),sourceDate=sourceText(near.item?.sourceDate??near.sourceDate);
    const sourceUrl=sourceURL(near.item?.sourceUrl??near.sourceUrl);
    return {...(importedAt&&{importedAt}),...(sourceDate&&{sourceDate}),...(sourceUrl&&{sourceUrl})};
  }
  function parcelDistanceEvidence(row,near){
    const measured=['parcel-edge','upper-bound'].includes(near?.accuracy);
    const km=measured&&finite(near.km)&&near.km>=0?near.km:null;
    // Older cases contain point/extent distances. Only a parcel assessment can
    // certify this requirement, including a complete scan with no nearby item.
    const bound=near?.bounds?.[row.id?.split(':')[2]],rawStatus=bound?.limitKm===row.value&&bound?.status?bound.status:near?.status;
    const status=(km!==null||near?.coverageComplete===true||bound?.limitKm===row.value&&bound!=null)&&['pass','fail'].includes(rawStatus)?rawStatus:'unknown';
    const item=measured?near.item:null;
    return {...row,status,actual:km,distanceM:km===null?null:km*1000,
      accuracy:measured?near.accuracy:'unavailable',coverageComplete:near?.coverageComplete===true,
      method:sourceText(near?.method),reason:sourceText(near?.reason),checkedAt:sourceText(near?.checkedAt),
      from:measured?witness(near.from):null,to:measured?witness(near.to):null,
      item:item?{id:sourceText(item.id),name:sourceText(item.name),type:sourceText(item.type),source:sourceText(item.source),
        url:sourceURL(item.url),date:sourceText(item.date),registeredAt:sourceText(item.registeredAt)}:null};
  }
  function snapshotDistances(result){
    const sources={...result.nearFeatures,camping:result.camping,town:result.town,road:result.road,...result.distances};
    if(result.industry&&!sources.industry&&['parcel-edge','upper-bound','unavailable'].includes(result.industry.accuracy))sources.industry=result.industry;
    return Object.fromEntries(Object.entries(sources).map(([kind,near])=>{
      if(!near)return [kind,null];
      if(!parcelDistance(kind)||!['parcel-edge','upper-bound','unavailable'].includes(near.accuracy))
        return [kind,{km:near.km,name:near.item?.name||near.name,source:near.item?.source||near.source,accuracy:near.accuracy,...contextSource(near)}];
      const {actual,...safe}=parcelDistanceEvidence({},near),bounds={};
      for(const bound of ['minKm','maxKm']){
        const check=near.bounds?.[bound];
        if(finite(check?.limitKm)&&check.limitKm>=0&&['pass','fail','unknown'].includes(check.status))
          bounds[bound]={limitKm:check.limitKm,status:check.status};
      }
      return [kind,{...safe,km:actual,bounds,verifiedRadiusM:finite(near.verifiedRadiusM)&&near.verifiedRadiusM>=0?near.verifiedRadiusM:null}];
    }));
  }
  const letter=index=>{let n=index+1,out='';while(n>0){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}return out;};
  const fmt=(value,lang='en')=>finite(value)?value.toLocaleString(lang,{maximumFractionDigits:2}):'—';
  function proposalLocked(spec,id){
    if(spec.planningIntent?.project==='new_build')return ['flag:requireEnvelope','flag:requireUnbuilt','site:maxBuildingCoveragePercent','site:requireExistingBuilding','planning:new_build_rules'].includes(id);
    return spec.planningIntent?.project==='additional_storey'&&['site:requireExistingBuilding','flag:requireUnbuilt'].includes(id);
  }
  function describe(spec={},labels=key=>key){
    const rows=[],add=(id,key,label,value,operator='',unit='',scope='point')=>rows.push({id,key,label,value,operator,unit,scope});
    for(const [key,value] of Object.entries(spec.siteCriteria||{})){
      if(value==null||value===false)continue;
      const unit=/AreaM2$/.test(key)?'m²':/Percent$/.test(key)?'%':/DistanceKm$/.test(key)?'km':'';
      add('site:'+key,key,labels(key),value,typeof value==='boolean'?'':/Max|maxBuilding/.test(key)?'≤':'≥',unit,'parcel');
    }
    for(const [key,value] of Object.entries(spec.environmentCriteria||{})){
      if(value==null||Array.isArray(value)&&!value.length)continue;
      const unit=key==='maxNoiseDb'?'dB Lden':key==='maxSlopeDeg'?'°':key==='minGroundwaterDepthCm'?'cm':'';
      add('environment:'+key,key,labels(key),value,key==='soilClasses'?'':key.startsWith('max')?'≤':'≥',unit,key==='maxSlopeDeg'?'parcel':'point');
    }
    for(const [kind,rule] of Object.entries(spec.distanceRules||{}))for(const bound of ['minKm','maxKm'])if(rule?.[bound]!=null)add('distance:'+kind+':'+bound,kind,labels(kind),rule[bound],bound==='minKm'?'≥':'≤','km',parcelDistance(kind)?'parcel':'point');
    for(const [field,prefix] of [['groups','group'],['excludeGroups','excludeGroup'],['statuses','status'],['excludeStatuses','excludeStatus']])if(spec[field]?.length)add(prefix+':all',field,labels(field),spec[field],prefix.startsWith('exclude')?'≠':'=');
    for(const [key,label] of [['requireEnvelope','envelope'],['requireUnbuilt','unbuilt'],['insideCamping','insideCamping'],['nearbyHomes','nearbyHomes'],['preferQuiet','quiet']])if(spec[key])add('flag:'+key,key,labels(label),true);
    const intent=spec.planningIntent||{},checks=intent.checks||[];
    if(checks.includes('building_height'))add('planning:building_height','building_height',labels('building_height'),intent.targetStoreys??intent.addedStoreys??null,intent.targetStoreys!=null?'≥':intent.addedStoreys!=null?'+':'',labels('storeys'),'building');
    for(const key of ['permit','nearby_precedents','granted_unbuilt'])if(checks.includes(key))add('planning:'+key,key,labels(key),true,'','','planning');
    if(intent.project==='new_build')add('planning:new_build_rules','new_build_rules',labels('new_build_rules'),intent.targetStoreys??true,intent.targetStoreys!=null?'≥':'',intent.targetStoreys!=null?labels('storeys'):'','planning');
    // A numeric height comparison or an earlier permit is evidence, not a
    // determination of the lawfulness of the user's present proposal.
    if(intent.project&&intent.project!=='none')add('planning:permission','planning_permission',labels('planning_permission'),true,'','','planning');
    for(const [index,value] of (spec.unsupported||[]).entries())add('unsupported:'+index,'unsupported',value,null);
    if(spec.accommodationIntent==='accommodation')add('flag:accommodation','accommodation',labels('accommodation'),true);
    for(const row of rows){
      if(proposalLocked(spec,row.id))row.proposalLocked=true;
      if(row.id.startsWith('distance:')&&spec.distanceConflicts?.includes(row.key))row.label+=' · '+labels('confirmDistance');
    }
    return rows;
  }
  function evidence(spec,result={},dependencies={}){
    const findings=result.pointFindings||pointFindings(result,spec,dependencies);const rows=describe(spec,dependencies.labels),site=(dependencies.parcel?.evaluate(result.parcelEvidence,spec.siteCriteria)||result.parcelAssessment)?.checks||[],environment=(dependencies.environment?.evaluate(result.environmentEvidence||{},spec.environmentCriteria)||result.environmentAssessment)?.checks||[];
    return rows.map(row=>{
      let status='unknown',actual=null;
      if(row.id.startsWith('site:')){const check=site.find(c=>c.key===row.key);if(check){status=check.status;actual=typeof row.value==='boolean'&&status==='unknown'?null:['excludeNatura2000','excludeMappedCamping'].includes(row.key)&&typeof check.actual==='boolean'?!check.actual:check.actual;}}
      else if(row.id.startsWith('environment:')){const check=environment.find(c=>c.key===row.key);if(check){status=check.status;actual=check.value;}}
      else if(row.id.startsWith('distance:')){
        const kind=row.key,near=result.distances?.[kind]||result.nearFeatures?.[kind]||result[kind];
        if(parcelDistance(kind)){
          const reading=parcelDistanceEvidence(row,near);
          if(kind==='industry'&&near)reading.context={sourceDate:reading.item?.date,sourceUrl:reading.item?.url,importedAt:reading.checkedAt};
          return reading;
        }
        if(near)row.context=contextSource(near);
        if(near&&finite(near.km)){actual=near.km;status=near.accuracy==='extent'?'unknown':(row.operator==='≤'?actual<=row.value:actual>=row.value)?'pass':'fail';}
      }
      else if(row.key==='groups'||row.key==='excludeGroups'){actual=findings.buildingLocationUnknown?null:result.group||null;if(actual)status=(row.key==='groups'?row.value.includes(actual):!row.value.includes(actual))?'pass':'fail';}
      else if(row.key==='statuses'||row.key==='excludeStatuses'){actual=result.status||null;if(actual)status=(row.key==='statuses'?row.value.includes(actual):!row.value.includes(actual))?'pass':'fail';}
      else if(row.key==='requireEnvelope'&&typeof findings.envelope==='boolean'){actual=findings.envelope;status=actual?'pass':'unknown';}
      else if(row.key==='requireUnbuilt'&&typeof findings.unbuilt==='boolean'){actual=findings.unbuilt;status=actual?'pass':'unknown';}
      else if(row.key==='insideCamping'&&typeof findings.insideCamping==='boolean'){
        actual=findings.insideCamping;status=actual?'pass':'fail';
        const camping=result.camping||result.distances?.camping;
        if(camping)row.context=contextSource(camping);
      }
      else if(row.key==='nearbyHomes'&&findings.bag?.state==='checked'){actual=findings.bag.count;status=actual>0?'pass':'unknown';}
      else if(row.key==='building_height'){
        const check=result.heightAssessment||dependencies.height?.assessment(result.heightEvidence,spec.planningIntent);
        if(check){status=check.status==='blocked'?'fail':check.status==='supported'?'pass':'unknown';actual=check.limit;return {...row,status,actual,basis:check.basis,requiredStoreys:check.requiredStoreys,reasons:check.reasons||[],uncertainties:check.uncertainties||[]};}
      }else if(row.key==='new_build_rules'){
        const check=result.newBuildAssessment;if(check){status=check.status==='blocked'?'fail':check.status==='supported'?'pass':'unknown';const kinds=[...new Set((check.findings||[]).filter(finding=>finding.status==='supported'||finding.status==='blocked').map(finding=>finding.kind))];actual=check.dimensions?.assessment?.status==='blocked'?['storey-limit-conflict']:kinds.length?kinds:null;}
      }else if(row.id.startsWith('planning:')){
        const key={nearby_precedents:'nearbyPrecedents',granted_unbuilt:'grantedUnbuilt'}[row.key]||row.key;
        const signal=result.permitEvidence?.findings?.[key],check=result.permitAssessment?.checks?.find(check=>check.key===row.key);
        // Historical cases remain a review criterion, even when a grant was found.
        actual=signal&&signal!=='unknown'?signal:null;status=check?.status==='fail'||row.key==='permit'&&result.planningConflict==='permit-history'?'fail':'unknown';
      }
      return {...row,status,actual};
    });
  }
  function pointFindings(result={},spec={},dependencies={}){
    const out={};if(result.buildingLocationUnknown)out.buildingLocationUnknown=true;if(spec.requireEnvelope&&typeof result.envelope==='boolean')out.envelope=result.envelope;if(spec.requireUnbuilt&&typeof result.unbuilt==='boolean')out.unbuilt=result.unbuilt;
    if(spec.insideCamping&&result.camping?.item?.geometry&&result.point&&dependencies.contains)out.insideCamping=!!dependencies.contains(result.camping.item.geometry,result.point);
    if(result.bag)out.bag={state:result.bag.state,count:result.bag.count,partial:result.bag.partial};return out;
  }
  function remove(spec,id){
    const out=structuredClone(spec),[section,key,bound]=id.split(':');
    if(proposalLocked(spec,id))return out;
    if(section==='site')out.siteCriteria[key]=typeof out.siteCriteria[key]==='boolean'?false:null;
    else if(section==='environment')out.environmentCriteria[key]=key==='soilClasses'?[]:null;
    else if(section==='distance'){
      if(out.distanceConflicts)out.distanceConflicts=out.distanceConflicts.filter(kind=>kind!==key);
      out.distanceRules[key][bound]=null;
      const rule=out.distanceRules[key];
      if(parcelDistance(key)){
        out.nearFeatures=(out.nearFeatures||[]).filter(kind=>kind!==key);
        if(rule.maxKm!=null)out.nearFeatures.push(key);
        if(key==='industry')out.avoidIndustry=rule.minKm!=null;
      }else if(rule.minKm==null&&rule.maxKm==null){if(key==='camping')out.nearCamping=false;else if(key==='town')out.nearTown=false;else out.nearFeatures=(out.nearFeatures||[]).filter(k=>k!==key);}
    }else if(['group','excludeGroup','status','excludeStatus'].includes(section)){const field={group:'groups',excludeGroup:'excludeGroups',status:'statuses',excludeStatus:'excludeStatuses'}[section];out[field]=key==='all'?[]:(out[field]||[]).filter(v=>v!==key);}
    else if(section==='flag')out[key]=key==='accommodation'?'none':false;
    else if(section==='planning'){
      out.planningIntent=out.planningIntent||{project:'none',checks:[],targetStoreys:null,addedStoreys:null};
      if(key==='permission'){out.planningIntent.project='none';out.planningIntent.targetStoreys=null;out.planningIntent.addedStoreys=null;}
      else{out.planningIntent.checks=(out.planningIntent.checks||[]).filter(value=>value!==key);if(key==='building_height'){out.planningIntent.project='none';out.planningIntent.targetStoreys=null;out.planningIntent.addedStoreys=null;}}
    }
    else if(section==='unsupported')out.unsupported=(out.unsupported||[]).filter((v,i)=>i!==Number(key));
    return out;
  }
  function criteriaCount(rows,translate){
    if(!rows.length)return '';
    const supported=rows.filter(row=>row.status==='pass').length,failed=rows.filter(row=>row.status==='fail').length,total=rows.length,open=total-supported-failed;
    const parts=[translate(`${supported} of ${total} criteria supported`,`${supported} van ${total} criteria onderbouwd`,`${supported} von ${total} Kriterien belegt`)];
    if(failed)parts.push(translate(`${failed} conflicting`,`${failed} tegenstrijdig`,`${failed} widersprüchlich`));
    if(open)parts.push(translate(`${open} open`,`${open} open`,`${open} offen`));
    return parts.join(' · ');
  }
  function resultState(rows){return rows.some(row=>row.status==='fail')?'negative':rows.length&&rows.every(row=>row.status==='pass')?'strong':'unknown';}
  return {letter,fmt,describe,evidence,pointFindings,remove,finite,criteriaCount,resultState,parcelDistance,parcelDistanceEvidence,snapshotDistances};
});
