/* Deterministic findings about individual new-building clauses. A matched
   condition is never a finding of a general right to build. No network or AI. */
(function(root){
  'use strict';
  const height=typeof module==='object'&&module.exports?require('./height-screen'):root.PlanViewHeightScreen;
  function requestedUse(query){
    const text=String(query||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if(/\b(?:hoofdgebouw|main building|hauptgebaude)\b/.test(text))return 'main_building';
    if(/\b(?:woning(?:en)?|woonhuizen?|woonhuis|huis|huizen|houses?|dwellings?|wohnhaus|wohnhauser|haus|hauser)\b/.test(text))return 'dwelling';
    return 'building';
  }
  const warningsFor=source=>{
    const reasons=[];
    if(typeof source.id!=='string'||!source.id||typeof source.documentId!=='string'||!source.documentId)reasons.push('source_identity_missing');
    if(source.applicability!=='point'||source.scope!=='specific-area'||!source.legalRuleKinds?.includes('regelsVoorIedereen'))reasons.push('point_building_scope_unconfirmed');
    if(source.conditions?.length)reasons.push('inherited_conditions_require_review');
    if(source.excerpt===true||source.truncated===true)reasons.push('source_excerpt_requires_review');
    if(source.internalReferences?.length||source.externalReferences?.length)reasons.push('cross_references_require_review');
    if(/\b(?:tenzij|mits|indien|als|wanneer|nadat|zodra|voor zover|in afwijking|afwijken|behoudens|uitgezonderd|uitzondering|voorwaarden|omgevingsvergunning|ter plaatse van de aanduiding|in beginsel|in principe)\b/i.test(String(source.text||'').slice(0,20000)))reasons.push('exceptions_or_qualifiers_require_review');
    if(/\b(?:uitsluitend|alleen)\s+(?!binnen\s+(?:het|een)\s+bouwvlak\b|bestaande\s+(?:woning|hoofdgebouw|gebouw))|\b(?:huisvesting|vervangende?\s+nieuwbouw|hierna\s+genoemde|genoemde\s+adressen|ten behoeve van|gedurende|na\s+\d|voor\s+\d)/i.test(String(source.text||'').slice(0,20000)))reasons.push('unresolved_subject_place_or_time_qualification');
    return reasons;
  };
  function understoodClause(quote,kind){
    const text=quote.trim().replace(/[.;]+$/,'').replace(/\s+/g,' ');
    const noun='(?:woning(?:en)?|hoofdgebouw(?:en)?|gebouw(?:en)?)';
    const subject=`(?:(?:een|de|het) )?(?:nieuwe? )?${noun}`;
    const activity=`(?:(?:het )?(?:bouwen|oprichten|realiseren) van ${subject}|nieuwbouw van ${noun}|${subject})`;
    const modal='(?:mag|mogen)',built='(?:gebouwd|opgericht)';
    const templates=kind==='construction-ban'?[
      `${activity} (?:is|zijn) (?:niet toegestaan|niet toegelaten|verboden)`,
      `${subject} ${modal} niet (?:worden )?${built}`,
      `het is verboden (?:om )?${subject} (?:te bouwen|op te richten)`,
      `(?:uitsluitend|alleen) bestaande ${noun} (?:is|zijn) toegestaan`,
      `(?:binnen|buiten) (?:het|een) bouwvlak (?:is|zijn) ${subject} niet (?:toegestaan|toegelaten)`,
      `(?:binnen|buiten) (?:het|een) bouwvlak ${modal} geen (?:nieuwe? )?${noun} (?:worden )?${built}`
    ]:kind==='envelope-condition'?[
      `${subject} ${modal} (?:uitsluitend |alleen )?binnen (?:het|een) bouwvlak (?:worden )?${built}`,
      `binnen (?:het|een) bouwvlak ${modal} ${subject} (?:worden )?${built}`,
      `${subject} (?:moet|moeten|dient|dienen) (?:uitsluitend |alleen )?binnen (?:het|een) bouwvlak (?:worden )?${built}(?: worden)?`
    ]:[`${subject} (?:is|zijn) toegestaan`,`${subject} ${modal} (?:worden )?${built}`];
    return templates.some(template=>new RegExp(`^(?:${template})$`,'i').test(text));
  }
  function subjectFor(quote,source){
    const context=[source.title,source.article,quote].filter(x=>typeof x==='string').join(' ');
    if(/bouwwerk\w*[^;.!?]{0,40}geen gebouwen|geen gebouwen zijnde/i.test(context))return 'specific_other_type';
    if(/\b(?:bijgebouw\w*|bijbehorend\w*|bedrijfswoning\w*|recreatiewoning\w*|nutsvoorziening\w*)\b/i.test(context))return 'specific_other_type';
    if(/\bwoning(?:en)?\b/i.test(context))return 'dwelling';
    if(/\bhoofdgebouw(?:en)?\b/i.test(context))return 'main_building';
    if(/\bgebouw(?:en)?\b/i.test(context))return 'building';
    return 'unknown';
  }
  function envelopeCondition(source,candidate,contains){
    const geometry=candidate?.envelopeGeometry,point=candidate?.point;
    if(!geometry||!point||typeof contains!=='function')return {status:'unknown',reason:'point_envelope_geometry_unconfirmed'};
    const sourcePlan=source.planId||source.geometryPlanId||(String(source.documentId||'').startsWith('NL.IMRO.')?source.documentId:null);
    const envelopePlan=candidate.envelopePlanId||candidate.parcelEvidence?.envelope?.source?.planId||candidate.sourceId;
    const samePlan=!!sourcePlan&&sourcePlan===envelopePlan;
    const matchedLocation=!!candidate.envelopeLocationId&&source.locationIds?.includes(candidate.envelopeLocationId);
    if(!samePlan&&!matchedLocation)return {status:'unknown',reason:'envelope_plan_link_unverified'};
    try{
      const inside=contains(geometry,point);
      if(inside===true)return {status:'supported',reason:'point_inside_linked_envelope'};
      // Outside can be concluded only with an exhaustive point-envelope lookup;
      // one observed noncontaining polygon does not exclude another envelope.
      if(inside===false&&candidate.envelopeComplete===true)return {status:'blocked',reason:'point_outside_linked_envelope'};
    }catch{}
    return {status:'unknown',reason:'point_envelope_geometry_unconfirmed'};
  }
  function dimensionsFor(response,target,intent){
    const result=height?.readRules?.(response)||{state:'missing',rows:[],maxStoreys:null,complete:false,warnings:[]};
    // For a requested dwelling/main building, that exact textual subject may be
    // matched. This does not resolve other conditions, peil or floor definitions.
    const rows=result.rows.map(row=>{
      const source=response.sources?.find(item=>item.id===row.sourceId),subject=source?subjectFor(row.quote,source):'unknown';
      let conditions=[...row.conditions,...(source?warningsFor(source):['source_identity_missing'])];
      if(subject===target&&['dwelling','main_building'].includes(target))conditions=conditions.filter(code=>code!=='building_type_or_role_unverified');
      conditions=[...new Set(conditions)];
      const normative=source?.applicability==='point'&&source.scope==='specific-area'&&source.legalRuleKinds?.includes('regelsVoorIedereen');
      return {...row,conditions,conditional:conditions.length>0,comparable:normative&&!conditions.length&&row.kind==='floors'};
    });
    const counts=[...new Set(rows.filter(row=>row.kind==='floors'&&row.comparable).map(row=>row.value))];
    const conditionalCounts=rows.some(row=>row.kind==='floors'&&!row.comparable);
    const dimensions={...result,rows,maxStoreys:counts.length===1&&!conditionalCounts?counts[0]:null,state:counts.length>1?'conflict':rows.some(row=>row.conditional)?'conditional':rows.length?(result.complete?'evidence':'partial'):'missing'};
    dimensions.assessment=height?.assessment?.({state:'checked',plans:{state:'missing'},rules:dimensions,model:{state:'missing'}},{...intent,project:'new_build'})||{status:'unknown'};
    return dimensions;
  }
  function assess(response,candidate,{query='',planningIntent={},contains,target=requestedUse(query)}={}){
    const sources=Array.isArray(response?.sources)?response.sources:[],findings=[],reasons=[],uncertainties=['bounded_sources','other_building_requirements_unassessed'];
    const dimensions=dimensionsFor({...response,sources},target,planningIntent);
    let remaining=150000;
    for(const source of sources.slice(0,40)){
      if(typeof source?.text!=='string')continue;
      const text=source.text.slice(0,Math.min(20000,remaining));remaining-=text.length;
      const scopeWarnings=warningsFor(source);
      if(text.length<source.text.length)scopeWarnings.push('source_text_bounded');
      for(const passage of text.split(/\n+|(?<=[;!?])\s+|(?<=\.)\s+(?=[A-ZÀ-Þ])/u)){
        const quote=passage.trim();if(!quote||quote.length>1600)continue;
        const subject=subjectFor(quote,source);
        if(subject==='unknown')continue;
        const relevant=subject==='building'||subject===target;
        const localReasons=[...scopeWarnings];
        if(!relevant)localReasons.push('requested_building_type_unconfirmed');
        const construction=/\b(?:bouwen|gebouwd|oprichten|opgericht|nieuwbouw|nieuwe\s+(?:woning(?:en)?|hoofdgebouw(?:en)?|gebouw(?:en)?))\b/i.test(quote);
        const envelope=/\b(?:binnen|buiten)\s+(?:het|een)\s+bouwvlak\b/i.test(quote),outside=/\bbuiten\s+(?:het|een)\s+bouwvlak\b/i.test(quote);
        const onlyExisting=/\b(?:uitsluitend|alleen)\s+bestaande\s+(?:woning(?:en)?|hoofdgebouw(?:en)?|gebouw(?:en)?)\b[^;!?\n]{0,80}\btoegestaan\b/i.test(quote);
        if(onlyExisting)localReasons.push('legal_existing_status_definition_unverified');
        const banned=onlyExisting||construction&&(/\b(?:is|zijn)\s+(?:nieuwe\s+)?(?:woning(?:en)?|hoofdgebouw(?:en)?|gebouw(?:en)?)\s+niet\s+(?:toegestaan|toegelaten)\b/i.test(quote)||/\b(?:is|zijn)\s+(?:niet\s+toegestaan|niet\s+toegelaten|verboden)\b/i.test(quote)||/\b(?:mag|mogen)\s+niet\s+(?:worden\s+)?(?:gebouwd|opgericht)\b/i.test(quote)||/\bgeen\s+(?:nieuwe\s+)?(?:woning(?:en)?|hoofdgebouw(?:en)?|gebouw(?:en)?)\s+(?:worden\s+)?(?:gebouwd|opgericht)\b/i.test(quote));
        const allowed=construction&&(/\b(?:is|zijn)\s+toegestaan\b/i.test(quote)||/\b(?:mag|mogen)\b[^;!?\n]{0,100}\b(?:gebouwd|opgericht)\b/i.test(quote));
        let kind,status='unknown';
        if(banned&&envelope){
          kind='construction-ban';const spatial=envelopeCondition(source,candidate,contains);localReasons.push(spatial.reason);
          if(!scopeWarnings.length&&relevant&&((outside&&spatial.status==='blocked')||(!outside&&spatial.status==='supported')))status='blocked';
          else if(!scopeWarnings.length&&relevant)localReasons.push('ban_subarea_not_confirmed');
        }else if(envelope&&construction){
          kind='envelope-condition';const spatial=envelopeCondition(source,candidate,contains);localReasons.push(spatial.reason);
          if(!scopeWarnings.length&&relevant&&!outside)status=spatial.status;
        }else if(banned){kind='construction-ban';if(!localReasons.length)status='blocked';}
        else if(allowed){kind='construction-clause';if(!localReasons.length)status='supported';}
        else continue;
        if(!understoodClause(quote,kind)){status='unknown';localReasons.push('clause_grammar_or_qualification_requires_review');}
        findings.push({kind,status,subject,sourceId:String(source.id||''),quote,article:String(source.article||source.title||''),documentId:String(source.documentId||''),documentTitle:String(source.documentTitle||''),url:source.url||source.sourceUrl||null,reasons:[...new Set(localReasons)]});
        if(findings.length>=24)break;
      }
      if(remaining<=0||findings.length>=24)break;
    }
    const opposing=findings.some(f=>f.kind==='construction-ban'&&f.status==='blocked')&&findings.some(f=>f.kind==='construction-clause'&&f.status==='supported');
    let status='unknown';
    if(opposing){reasons.push('conflicting_point_rules');}
    else if((findings.some(f=>f.status==='blocked')||dimensions.assessment.status==='blocked')&&findings.some(f=>f.status==='unknown'))reasons.push('unresolved_point_clause_qualification');
    else if(findings.some(f=>f.status==='blocked')||dimensions.assessment.status==='blocked'){status='blocked';reasons.push(dimensions.assessment.status==='blocked'?'requested_dimension_exceeds_explicit_limit':'explicit_clause_conflict');}
    else if(findings.some(f=>f.status==='supported')&&!findings.some(f=>f.status==='unknown')){
      if(planningIntent.targetStoreys&&dimensions.assessment.status!=='supported')reasons.push('requested_dimension_unconfirmed');
      else{status='supported';reasons.push('specific_clause_condition_matched');}
    }else reasons.push(findings.length?'conditional_or_contextual_clauses':'no_explicit_construction_clause');
    if(sources.length>40||remaining<=0||findings.length>=24)uncertainties.push('interpretation_bounded');
    if(response?.coverage?.complete!==true)uncertainties.push('rule_coverage_incomplete');
    return {status,basis:status==='unknown'?'none':'explicit-clause',target,findings,dimensions,reasons,uncertainties};
  }
  const api={requestedUse,assess};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PlanViewNewBuildRules=api;
})(typeof globalThis!=='undefined'?globalThis:this);
