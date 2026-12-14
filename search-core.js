/* Pure search semantics shared by the browser and regression tests. */
(function (root) {
  'use strict';
  const kinds = ['camping','town','station','park','sports','cemetery','swimming_pool','marina','industry','hospital','allotments','recreation_area','surface_water'];
  const defaults = {camping:3,town:6,station:3,park:2,sports:2,cemetery:2,swimming_pool:2,marina:3,industry:1.2,hospital:2,allotments:2,recreation_area:3,surface_water:.5};
  const nearbyIndustryKm = .5;
  const terms = {
    camping:/\b(?:camp(?:ing|site|ground)?s?|(?:caravan|holiday|vacation|bungalow)\s*parks?|vakantiepark(?:en)?|ferienparks?|campingpl[aä]tze?n?|zeltpl[aä]tze?n?|kampeer\w*|campingterrein(?:en)?)\b/ig,
    town:/\b(?:towns?|villages?|cities|city|dorp(?:en)?|stad|steden|orte?|stadt|st[aä]dte|d[oö]rfer)\b/ig,
    station:/\b(?:train\s*stations?|rail(?:way)?\s*stations?|treinstations?|bahnh[oö]fe?|bahnhof)\b/ig,
    park:/\b(?:parks?|parken|parkanlagen?)\b/ig,
    sports:/\b(?:sports? (?:fields?|complex|grounds?)|sportterrein(?:en)?|sportcomplex(?:en)?|sportanlagen?|sportpl[aä]tze?)\b/ig,
    cemetery:/\b(?:cemeter(?:y|ies)|graveyards?|begraafplaats(?:en)?|friedh[oö]fe?|friedhof)\b/ig,
    swimming_pool:/\b(?:swimming pools?|zwembad(?:en)?|schwimmb[aä]der|schwimmbad)\b/ig,
    marina:/\b(?:marinas?|jachthavens?|yachth[aä]fen|yachthafen)\b/ig,
    industry:/\b(?:industr(?:y|ies|ial(?:\s+(?:areas?|estates?|sites?|zones?|land))?|ie(?:gebiet\w*|gel[aä]nde\w*|terrein\w*|gebieden?|gebied)?|i[eë]le(?:\s+gebieden?)?)|bedrijventerrein(?:en)?|gewerbe(?:gebiet\w*|gel[aä]nde\w*)?)\b/ig,
    surface_water:/\b(?:surface[ -]water|open\s+water|(?:bod(?:y|ies)\s+of\s+water)|water\s*bod(?:y|ies)|oppervlaktewater|oberfl[aä]chengew[aä]sser\w*|gew[aä]sser\w*|wasser|water|rivers?|rivier(?:en)?|fl[uü](?:ss(?:e|en)?|ß)|lakes?|seen?|meren|meer|canals?|kan[aä]le?n?|kanaal|kanalen|maas|meuse|rijn|rhein|rhine|ijssel|amstel|waal|schelde)\b/ig,
    hospital:/\b(?:hospitals?|ziekenhuis(?:complex)?|ziekenhuizen|krankenh[aä]user|krankenhaus)\b/ig,
    allotments:/\b(?:allotments?|allotment\s+gardens?|volkstuinen?|kleing[aä]rten|kleingarten(?:anlagen?)?|schreberg[aä]rten|schrebergarten)\b/ig,
    recreation_area:/\b(?:recreational?\s+areas?|recreatiegebieden?|recreatiegebied|(?:nah)?erholungsgebiete?)\b/ig
  };
  const emptyRules = () => Object.fromEntries(kinds.map(kind => [kind,{minKm:null,maxKm:null}]));
  function cleanRules(raw) {
    const rules=emptyRules();
    for(const kind of kinds)for(const bound of ['minKm','maxKm']) {
      const value=raw?.[kind]?.[bound];
      if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=50)rules[kind][bound]=value;
    }
    return rules;
  }
  const number='(\\d+(?:[.,]\\d+)?)',unit='(km|kilomet(?:er|re)s?|kilometer[n]?|m|met(?:er|re)s?|metern)';
  const toKm=(value,u)=>Number(value.replace(',','.'))*(/^k/i.test(u)?1:.001);
  const proximityKinds=['industry','surface_water'];
  const proximityJoin=/^\s*(?:,\s*(?:(?:and|und|en)\s+)?|(?:and|und|en|&)\s+)(?:(?:also|auch|ook|von|vom|van|of|to|the|an?|een|het|de|dem|der|ein(?:e[nmrs]?)?)\s+)*$/i;
  const nearWords=String.raw`(?:in\s+(?:der|de)\s+(?:n[aä]he|buurt)\s+(?:von|van)|in\s+proximity\s+to|near(?:by)?|close\s+to|next\s+to|beside|adjacent\s+to|along(?:side)?|by|an\s+(?:einem?|einer|dem|der)|am|nahe(?:\s+(?:bei|an))?|nah\s+(?:an|bei)|nahegelegen\w*|neben|dicht\s*bij|nabij|naast|vlak\s+bij|aan)`;
  const awayWords=String.raw`(?:far\s+(?:away\s+)?from|away\s+from|avoid(?:ing)?|without|no|fern(?:ab)?\s+von|(?:weit\s+)?(?:weg|entfernt)\s+von|weit\s+von|abseits\s+von|ohne|kein(?:e[nmrs]?)?|ver\s+(?:weg\s+)?van|weg\s+van|vermijd\w*|vermeid\w*|geen|zonder)`;
  const determiners=String.raw`(?:\s+(?:of|from|to|von|vom|zum|zu|van|vanaf|tot|the|any|an?|een|het|de|der|dem|ein(?:e[nmrs]?)?|both|beiden?|zowel|nearest|mapped|kartiert\w*))*\s*$`;
  const nearBefore=new RegExp(String.raw`\b`+nearWords+determiners,'i');
  const awayBefore=new RegExp(String.raw`\b(?:`+awayWords+String.raw`|(?:not|nicht|niet|kein\w*|geen)\s+`+nearWords+')'+determiners,'i');
  const numberedBefore=new RegExp(number+String.raw`\s*`+unit+String.raw`\b`+determiners,'i');
  const minimumWords=/(?:at\s+least|more\s+than|farther\s+than|further\s+than|(?:no|not)\s+(?:less|closer)\s+than|not\s+within|(?:a\s+)?minimum(?:\s+of)?|mindestens|wenigstens|mehr\s+als|weiter\s+als|nicht\s+(?:(?:n[aä]her|weniger)\s+als|unter|innerhalb(?:\s+von)?)|minimaal|minstens|ten\s*minste|meer\s+dan|niet\s+(?:(?:dichter|minder)\s+dan|binnen)|>=|≥|>)/;
  const maximumWords=/(?:within|at most|up to|(?:no|not) (?:more|farther|further) than|(?:a )?maximum(?: of)?|h[oö]chstens|maximal|bis zu|innerhalb von|nicht (?:mehr|weiter) als|maximaal|hoogstens|ten hoogste|binnen|niet (?:meer|verder) dan|<=|≤|<)/;
  const numberedAfter=new RegExp('^\\s*(?:(?:op\\s+)?(?:'+minimumWords.source+'|'+maximumWords.source+'|at a distance of)\\s*)?'+number+'\\s*'+unit+'\\b(?!²)','i');
  const minPrefix=new RegExp(minimumWords.source+'\\s*$','i');
  function isMinimumDistance(prefix){
    if(/(?:(?:no|not)\s+(?:more|farther|further)\s+than|nicht\s+(?:mehr|weiter)\s+als|niet\s+(?:meer|verder)\s+dan)\s*$/i.test(prefix))return false;
    return minPrefix.test(prefix);
  }
  const proximityAfter=/^\s+(?:nearby|close\s+by|in\s+der\s+n[aä]he|in\s+de\s+buurt|dichtbij)\b/i;
  const specificWater=/\b(?:rivers?|rivier(?:en)?|fl[uü](?:ss(?:e|en)?|ß)|lakes?|seen?|meren|meer|canals?|kan[aä]le?n?|kanaal|kanalen|maas|meuse|rijn|rhein|rhine|ijssel|amstel|waal|schelde)\b/i;
  const waterZoning=/\b(?:wasserwidmung|wasserfl[aä]chenwidmung|waterbestemming|(?:water|wasser)[ -](?:zoning|zone|designation|bestemming|widmung|nutzung)|(?:zoned|zoning|bestemming|widmung|nutzung)\s+(?:als\s+|as\s+)?["'„“”]?(?:water|wasser))\b/i;
  const industryZoning=/\b(?:industr(?:ial|ie)|gewerbe|bedrijventerrein)[ -](?:zoning|designation|bestemming|widmung|nutzung)\b/i;
  const explicitZoneAfter=/^\s+(?:zoning|designation|bestemming|widmung|nutzung)\b/i;
  const surfaceServiceAfter=/^\s*(?:quality|supply|pipes?|treatment|pollution|management|pressure|rights?|kwaliteit|voorziening|zuivering|versorgung|qualit[aä]t|leitung)\b/i;
  function isSurfaceMention(query,match) {
    const before=query.slice(0,match.index),after=query.slice(match.index+match[0].length);
    if(/^(?:water|wasser)$/i.test(match[0])&&(/\b(?:ground|drinking|waste|tap|potable|rain|drainage|running|hot|cold|bodem|drink|afval|trink|ab|grund)[ -]$/i.test(before)||surfaceServiceAfter.test(after)))return false;
    return !(/^meer$/i.test(match[0])&&/^\s+dan\b/i.test(after));
  }
  function proximityMentions(query) {
    const mentions=[];
    for(const kind of proximityKinds)for(const match of query.matchAll(terms[kind])){
      if(kind==='surface_water'&&!isSurfaceMention(query,match))continue;
      mentions.push({kind,start:match.index,end:match.index+match[0].length});
    }
    return mentions.sort((a,b)=>a.start-b.start);
  }
  function parseProximityIntent(query='',onRelativeMention) {
    query=String(query);
    const intent={industry:null,surface_water:null,zoningText:query};
    const ranges=[];
    let previous=null;
    for(const mention of proximityMentions(query)){
      const before=query.slice(0,mention.start),after=query.slice(mention.end);
      const numeric=before.match(numberedBefore),trailing=after.match(numberedAfter);
      let mode=null;
      if(!explicitZoneAfter.test(after)){
        if(awayBefore.test(before)||/^\s+(?:vermeiden|meiden|vermijden|avoid)\b/i.test(after))mode='away';
        else if(numeric)mode=isMinimumDistance(before.slice(0,numeric.index))?'away':'near';
        else if(trailing)mode=isMinimumDistance(trailing[0].slice(0,trailing[0].indexOf(trailing[1])))?'away':'near';
        else if(nearBefore.test(before)||proximityAfter.test(after))mode='near';
        else if(previous?.mode&&proximityJoin.test(query.slice(previous.end,mention.start)))mode=previous.mode;
      }
      if(mode){
        intent[mention.kind]=mode;
        ranges.push([mention.start,mention.end]);
        if(onRelativeMention)onRelativeMention(mention);
      }
      previous={...mention,mode};
    }
    for(const [start,end] of ranges.reverse())intent.zoningText=intent.zoningText.slice(0,start)+' '+intent.zoningText.slice(end);
    return intent;
  }
  function hasExplicitVacancy(query='') {
    const vacancy=/\b(?:unbuilt|undeveloped|vacant|empty\s+(?:plots?|parcels?|lots?)|without\s+(?:any\s+)?buildings?|onbebouwd\w*|(?:zonder|geen)\s+(?:een\s+)?(?:gebouw\w*|bebouwing)|unbebaut\w*|ohne\s+(?:ein\s+)?(?:geb[aä]ude\w*|gebaeude\w*|bebauung))\b/ig;
    return [...query.matchAll(vacancy)].some(match=>!/\b(?:not|no|nicht|kein(?:e[nmrs]?)?|niet|geen)\s+$/i.test(query.slice(0,match.index)));
  }
  function isNonHousingProposal(query=''){
    const uses=/\b(?:industrial|industr(?:ie|iegel[aä]nde)\w*|warehouse\w*|factory|fabriek\w*|gewerbe\w*|bedrijfspand\w*|hotel\w*|school\w*|hospital\w*|krankenh[aä]us\w*|ziekenhui\w*|office\w*|kantoor\w*|garage\w*|shed\w*|schuur|schuren|b[uü]ro\w*)\b/ig;
    for(const match of query.matchAll(uses)){
      const before=query.slice(0,match.index),after=query.slice(match.index+match[0].length);
      if(/\b(?:new|nieuwe?|neue\w*|build(?:ing)?|construct(?:ing)?|bauen|bouwen)\s+(?:an?\s+|een\s+|ein\w*\s+)?$/i.test(before))return true;
      if(nearBefore.test(before)||awayBefore.test(before)||numberedBefore.test(before)||numberedAfter.test(after)||proximityAfter.test(after))continue;
      return true;
    }
    return false;
  }
  function requestsSpecificWater(query='') {
    let specific=false;
    parseProximityIntent(query,mention=>{
      if(mention.kind==='surface_water'&&specificWater.test(query.slice(mention.start,mention.end)))specific=true;
    });
    return specific;
  }
  function applyFeatureProximity(spec,query='') {
    const intent=parseProximityIntent(query);
    const near=new Set(spec.nearFeatures||[]);
    if(!intent.industry&&industryZoning.test(query)){
      near.delete('industry');spec.avoidIndustry=false;
      if(spec.distanceRules)spec.distanceRules.industry={minKm:null,maxKm:null};
    }
    const designation=intent.zoningText.match(waterZoning);
    if(designation){
      if(!intent.surface_water){
        near.delete('surface_water');
        if(spec.distanceRules)spec.distanceRules.surface_water={minKm:null,maxKm:null};
      }
      const before=intent.zoningText.slice(0,designation.index),after=intent.zoningText.slice(designation.index+designation[0].length);
      const excluded=/\b(?:exclude|excluding|without|no|not|ohne|kein\w*|nicht|geen|niet|zonder)\s+(?:(?:the|die|der|de)\s+)?$/i.test(before)
        ||/^\s+(?:excluded|ausschlie(?:ß|ss)en|ausgeschlossen|uitsluiten|uitgesloten)\b/i.test(after);
      if(excluded){
        if(Array.isArray(spec.groups))spec.groups=spec.groups.filter(group=>group!=='water');
        spec.excludeGroups=[...new Set([...(spec.excludeGroups||[]),'water'])];
      }else if(Array.isArray(spec.groups)&&!spec.groups.includes('water')&&!spec.excludeGroups?.includes('water'))spec.groups.push('water');
    }
    for(const kind of proximityKinds){
      if(!intent[kind])continue;
      if(intent[kind]==='near')near.add(kind);
      else near.delete(kind);
      if(kind==='industry')spec.avoidIndustry=intent[kind]==='away';
      // Remove only site categories inferred from a relative clause. Preserve
      // separate requests such as "water zoning near industry and water".
      const zone=kind==='surface_water'?/\b(?:water|wasser|wasserwidmung|wasserfl[aä]che\w*|waterbestemming)\b/i:/\b(?:indust\w*|bedrijventerrein\w*|bedrijf|commercial|business|gewerbe\w*)\b/i;
      if(!zone.test(intent.zoningText)){
        const categories=kind==='surface_water'?['water']:['bedrijf','bedrijventerrein'];
        for(const key of ['groups','excludeGroups'])if(Array.isArray(spec[key]))spec[key]=spec[key].filter(group=>!categories.includes(group));
      }
    }
    if(intent.surface_water){
      // Older interpretations sometimes filled a nearby POI as a substitute.
      // Keep POIs only when the text also asks for them explicitly.
      for(const [kind,words] of [
        ['marina',/\b(?:marinas?|jachthaven\w*|yachth[aä]fen|yachthafen|(?:yacht|boat|pleasure)[ -]harbou?rs?)\b/i],
        ['swimming_pool',/\b(?:pools?|swim\w*|schwimm\w*|zwem\w*|hallenb[aä]d\w*|freib[aä]d\w*)\b/i],
        ['camping',/\b(?:camp\w*|caravan\w*|tent\w*|zelt\w*|kampeer\w*|ferienpark\w*|vakantiepark\w*|(?:holiday|vacation|bungalow)\s*parks?)\b/i]
      ]){
        if(words.test(query))continue;
        if(kind==='camping'){spec.nearCamping=false;spec.insideCamping=false;}
        else near.delete(kind);
        if(spec.distanceRules)spec.distanceRules[kind]={minKm:null,maxKm:null};
      }
    }
    spec.nearFeatures=[...near];
    return spec;
  }
  // Remove only negated campsite mentions before interpreting positive proximity.
  // A cadastral polygon overlap cannot be established from a sampled point.
  const campingNegative=/\b(?:no|not|without|avoid(?:ing)?|exclud(?:e|ing)|outside(?:\s+of)?|au(?:ß|ss)erhalb(?:\s+von)?|buiten|geen|zonder|niet|kein(?:e[nmrs]?)?|ohne|nicht)\s+(?:(?:inside|within|on|in|a|an|any|the|existing|mapped|operating|currently|een|het|de|bestaande?|der|dem|ein(?:e[nmrs]?)?|bestehende[nmrs]?|vorhandene[nmrs]?|bereits|al)\s+)*$/i;
  const excludeCampingLand=/\b(?:exclud(?:e|ing)|omit|skip|avoid|no|sluit|vermijd|geen|schlie(?:ß|ss)\w*|vermeide\w*|keine?)\s+(?:(?:all|any|the|de|alle|die)\s+)*(?:locations?|sites?|parcels?|plots?|properties|land|terreinen|percelen|locaties|kavels|grundst[uü]cke?|standorte|fl[aä]chen)\b[^;.!?]{0,65}\b(?:contain(?:s|ing)?|ha(?:s|ve|ving)|host(?:ing)?|overlap(?:ping|s)?|with|where|inside|on|occupied\s+by|met|waar|bevat\w*|mit|denen|enth[aä]lt)\s+(?:(?:there|is|a|an|any|existing|mapped|already|een|er|al|bestaande|ein(?:e[nmrs]?)?|sich|bereits|bestehende[nmrs]?)\s+)*$/i;
  const excludedRelative=/\b(?:ausschlie(?:ß|ss)en|uitsluiten)\s*,?\s*(?:auf\s+denen|die|waar(?:op)?)\s+(?:(?:sich|es|bereits|schon|ein(?:e[nmrs]?)?|al|een|er)\s+)*$/i;
  const noCampingOnSite=/\b(?:not|never|niet|nicht)\s+(?:(?:already|currently|al|bereits)\s+)?(?:contain|have|host|overlap|be|sein|bevatten)\s+(?:(?:a|an|any|currently|een|ein(?:e[nmrs]?)?|existing|mapped)\s+)*$/i;
  const campingListJoin='\\s*(?:,\\s*(?:(?:and|or|en|of|und|oder)\\s+)?|(?:and|or|nor|en|of|und|oder|noch)\\s+)(?:(?:a|an|any|een|ein(?:e[nmrs]?)?)\\s+)?';
  const campingList=new RegExp(terms.camping.source+'(?:'+campingListJoin+terms.camping.source+')*','ig');
  const negativeNearby=/\b(?:(?:no|without|avoid|not|kein(?:e[nmrs]?)?|ohne|nicht|geen|zonder|niet)\s+(?:in\s+der\s+n[aä]he\s+von|in\s+de\s+buurt\s+van|near(?:by)?|close\s+to|nahe(?:gelegene[nmrs]?)?|nabij(?:gelegen)?)|away\s+from|far\s+from|fern\s+von|weg\s+van)\s+(?:(?:a|an|any|een|einem|einer|the)\s+)?$/i;
  const radiusWords='(?:within|in\\s+a\\s+radius\\s+of|closer\\s+than|innerhalb(?:\\s+von)?|im\\s+umkreis\\s+von|n[aä]her\\s+als|binnen(?:\\s+een\\s+straal\\s+van)?|dichter\\s+dan)';
  const radiusAfter=new RegExp('^\\s*'+radiusWords+'\\s*'+number+'\\s*'+unit+'\\b(?!²)','i');
  const negativeRadiusBefore=new RegExp('\\b(?:not|no|nothing|without|avoid|exclud(?:e|ing)|geen|niets?|zonder|kein(?:e[nmrs]?)?|nicht|nichts|ohne)\\s+(?:(?:sites?|locations?|plots?|parcels?|fl[aä]chen|grundst[uü]cke?|percelen)\\s+)?'+radiusWords+'\\s*'+number+'\\s*'+unit+'\\s+(?:(?:of|from|to|van|vanaf|zu|von|einem|eines|een|a|an|the|the nearest|any)\\s+)*$','i');
  function campingExclusions(query) {
    const ranges=[],unhandledRadii=[];
    let parcel=false,unspecifiedDistance=false,minKm=null;
    for(const match of query.matchAll(campingList)) {
      const start=match.index,end=start+match[0].length;
      const before=query.slice(0,start).split(/(?:[;!?\n]|\.(?!\d)|\s+(?:and|und|en|but|aber|maar)\s+)/i).pop();
      const after=query.slice(end);
      const radiusBefore=before.match(negativeRadiusBefore),nearby=negativeNearby.test(before);
      const neutral=/\b(?:do\s+not|don['’]t|niet|nicht)\s+(?:exclude|avoid|uitsluiten|ausschlie(?:ß|ss)en)\s+(?:(?:a|an|any|existing|een|ein(?:e[nmrs]?)?)\s+)*$/i.test(before);
      if(neutral){ranges.push([start,end]);continue;}
      const trailing=/^\s+(?:(?:auf\s+dem\s+Grundstück|op\s+het\s+perceel)\s+)?(?:ausschlie(?:ß|ss)en|vermeiden|uitsluiten|vermijden)\b/i.test(after);
      if(!radiusBefore&&!nearby&&!trailing&&!campingNegative.test(before)&&!excludeCampingLand.test(before)&&!excludedRelative.test(before)&&!noCampingOnSite.test(before))continue;
      const radius=radiusBefore||after.match(radiusAfter);
      if(radius){
        const km=toKm(radius[1],radius[2]);
        if(km>0&&km<=50)minKm=Math.max(minKm??0,km);
        else unhandledRadii.push(radius[1]+' '+radius[2]);
      }else if(nearby||/^\s+(?:nearby|next\s+to|in\s+the\s+vicinity|in\s+der\s+n[aä]he|neben|in\s+de\s+buurt|naast)\b/i.test(after))unspecifiedDistance=true;
      else parcel=true;
      ranges.push([radiusBefore?start-radiusBefore[0].length:start,radius&&!radiusBefore?end+radius[0].length:end]);
    }
    if(!ranges.length)return null;
    let remaining=query;
    for(const [start,end] of ranges.reverse())remaining=remaining.slice(0,start)+';'+remaining.slice(end);
    return {remaining,parcel,unspecifiedDistance,minKm,unhandledRadii};
  }
  function withoutCampingMentions(query) {
    return query.replace(terms.camping, ' ');
  }
  function parseDistanceRules(query, exclusions=campingExclusions(query)) {
    if(exclusions)query=exclusions.remaining;
    const result=emptyRules(),expressions=[],occupied=[];
    const range=new RegExp('(?:\\b(?:between|zwischen|tussen)\\s+)?'+number+'\\s*'+unit+'?\\s*(?:-|–|\\bto\\b|\\bbis\\b|\\btot\\b|\\band\\b|\\bund\\b|\\ben\\b)\\s*'+number+'\\s*'+unit+'\\b(?!²)','ig');
    for(const match of query.matchAll(range)) {
      const minKm=toKm(match[1],match[2]||match[4]),maxKm=toKm(match[3],match[4]);
      if(minKm<=maxKm&&maxKm<=50) {expressions.push({start:match.index,end:match.index+match[0].length,minKm,maxKm});occupied.push([match.index,match.index+match[0].length]);}
    }
    const single=new RegExp(number+'\\s*'+unit+'\\b(?!²)','ig');
    for(const match of query.matchAll(single)) {
      if(occupied.some(([start,end])=>match.index>=start&&match.index<end))continue;
      const km=toKm(match[1],match[2]);if(km<0||km>50)continue;
      const prefix=query.slice(Math.max(0,match.index-45),match.index);
      const minimum=isMinimumDistance(prefix);
      expressions.push({start:match.index,end:match.index+match[0].length,minKm:minimum?km:null,maxKm:minimum?null:km});
    }
    const mentions=[];
    for(const [kind,pattern] of Object.entries(terms))for(const match of query.matchAll(pattern)){
      if(kind==='surface_water'&&!isSurfaceMention(query,match))continue;
      mentions.push({kind,start:match.index,end:match.index+match[0].length});
    }
    // "Holiday park" is one campsite mention, never an additional public park.
    const filtered=mentions.filter(mention=>mention.kind!=='park'||!mentions.some(other=>other.kind==='camping'&&mention.start>=other.start&&mention.end<=other.end));
    const best=new Map();
    for(const expression of expressions) {
      let selected=null;
      for(const mention of filtered) {
        const start=Math.min(expression.end,mention.end),end=Math.max(expression.start,mention.start);
        const between=query.slice(start,end),gap=expression.end<=mention.start?mention.start-expression.end:mention.end<=expression.start?expression.start-mention.end:0;
        if(gap>65||/[!?;\n]|\.(?!\d)|,(?!\d)|\b(?:and|und|en)\b/i.test(between))continue;
        if(filtered.some(other=>other!==mention&&other.start>=start&&other.end<=end))continue;
        if(!selected||gap<selected.gap)selected={kind:mention.kind,gap};
      }
      if(selected&&(!best.has(selected.kind)||selected.gap<best.get(selected.kind).gap))best.set(selected.kind,{...expression,gap:selected.gap});
    }
    for(const [kind,{minKm,maxKm}] of best)result[kind]={minKm,maxKm};
    // A single leading bound governs a plain coordinated list, for example
    // "within 800 m of industry and water". A fresh operator starts a new rule.
    const linked=proximityMentions(query);
    for(let i=1;i<linked.length;i++){
      const previous=linked[i-1],next=linked[i],source=best.get(previous.kind);
      if(previous.kind===next.kind||!source||source.end>previous.start||best.has(next.kind))continue;
      if(proximityJoin.test(query.slice(previous.end,next.start)))result[next.kind]={...result[previous.kind]};
    }
    if(exclusions?.minKm!=null)result.camping.minKm=Math.max(result.camping.minKm??0,exclusions.minKm);
    return result;
  }
  function resolveRules(raw,query,spec={},exclusions=campingExclusions(query),onConflict) {
    const rules=cleanRules(raw),explicit=parseDistanceRules(query,exclusions);
    const intent=parseProximityIntent(query);
    // A negated campsite mention must not inherit a model-supplied positive
    // distance. Keep distances explicitly associated with other campsite clauses.
    if(exclusions)rules.camping=explicit.camping;
    const active=new Set([...(spec.nearCamping?['camping']:[]),...(spec.nearTown?['town']:[]),...(spec.nearFeatures||[]),...(spec.avoidIndustry?['industry']:[])]);
    for(const kind of proximityKinds)if(intent[kind])active.add(kind);
    if(exclusions && withoutCampingMentions(exclusions.remaining)===exclusions.remaining)active.delete('camping');
    for(const kind of kinds) {
      // A validated semantic interpretation is authoritative. Regex is only a
      // fallback; it must never erase a range/operator understood by the model.
      const minimum=intent[kind]==='away'||kind==='industry'&&intent.industry!=='near'&&spec.avoidIndustry;
      const bound=minimum?'minKm':'maxKm';
      // Old interpretations used industry only for avoidance. A positive
      // request cannot inherit that minimum, or vice versa. Keep valid ranges.
      if(intent[kind]&&rules[kind][bound]===null){
        // An explicit semantic bound must never silently change direction.
        // Preserve the model value until the user confirms the operator.
        if((rules[kind].minKm!==null||rules[kind].maxKm!==null)&&(explicit[kind].minKm!==null||explicit[kind].maxKm!==null)){
          onConflict?.(kind);
          continue;
        }
        rules[kind]={minKm:null,maxKm:null};
      }
      if(rules[kind].minKm===null&&rules[kind].maxKm===null&&(explicit[kind].minKm!==null||explicit[kind].maxKm!==null)) {
        rules[kind]={...explicit[kind]};
        if(minimum&&rules[kind].minKm===null)rules[kind]={minKm:rules[kind].maxKm,maxKm:null};
      }
      const manual=spec.distanceKm?.[kind];
      if(!(kind==='camping'&&exclusions)&&active.has(kind)&&rules[kind].minKm===null&&rules[kind].maxKm===null&&typeof manual==='number'&&Number.isFinite(manual)&&manual>=0&&manual<=50)rules[kind][bound]=manual;
      if(active.has(kind)&&rules[kind].minKm===null&&rules[kind].maxKm===null)rules[kind][bound]=kind==='industry'&&!minimum?nearbyIndustryKm:defaults[kind];
    }
    return rules;
  }
  // Parcel thresholds describe mapped geometry, never the floor area or building
  // percentage allowed by a plan. Keep all fields explicit for AI/manual parity.
  const siteLimits={parcelMinAreaM2:Infinity,parcelMaxAreaM2:Infinity,minEnvelopeAreaM2:Infinity,minEnvelopePercent:100,maxBuildingCoveragePercent:100,minNaturaDistanceKm:50};
  const siteFlags=['excludeNatura2000','requireExistingBuilding','excludeMappedCamping'];
  const emptySiteCriteria=()=>({...Object.fromEntries(Object.keys(siteLimits).map(key=>[key,null])),...Object.fromEntries(siteFlags.map(key=>[key,false]))});
  function siteCriteriaErrors(raw={}) {
    const errors=[];
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return ['Site criteria must be an object.'];
    for(const [key,max] of Object.entries(siteLimits)) {
      const value=raw[key];
      if(value!==undefined&&value!==null&&(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max))errors.push(`Invalid ${key}: expected a finite number from 0${Number.isFinite(max)?` to ${max}`:''}.`);
    }
    for(const key of siteFlags)if(raw[key]!==undefined&&typeof raw[key]!=='boolean')errors.push(`Invalid ${key}: expected true or false.`);
    if(raw.requireExistingBuilding===true&&raw.maxBuildingCoveragePercent===0)errors.push('An existing building requires more than zero building coverage on the parcel.');
    if(typeof raw.parcelMinAreaM2==='number'&&typeof raw.parcelMaxAreaM2==='number'&&raw.parcelMinAreaM2>raw.parcelMaxAreaM2)errors.push('Minimum parcel area exceeds maximum parcel area.');
    return errors;
  }
  function cleanSiteCriteria(raw) {
    const clean=emptySiteCriteria();
    for(const [key,max] of Object.entries(siteLimits))if(typeof raw?.[key]==='number'&&Number.isFinite(raw[key])&&raw[key]>=0&&raw[key]<=max)clean[key]=raw[key];
    for(const key of siteFlags)clean[key]=raw?.[key]===true;
    return clean;
  }
  const areaNumber='(\\d+(?:[.,]\\d+)?)',areaUnit='(m²|m2|sqm|sq\\.?\\s*m|square\\s*met(?:er|re)s?|vierkante\\s*meters?|quadratmeter[n]?|ha|hectares?|hectaren|hektar)';
  const parcelTerm=/\b(?:parcels?|plots?|lots?|perce(?:el|len)|kavels?|grondstuk(?:ken)?|grundst[uü]ck\w*)\b/i;
  const envelopeTerm=/\b(?:bouwvlakk?\w*|baufenster\w*|building\s+envelopes?)\b/i;
  const coverageTerm=/\b(?:bag|building\s+(?:coverage|footprints?)|bebouwingsgraad|bebouwd\w*|bebouwing|[uü]berbaut\w*|bebaut\w*|geb[aä]ude(?:anteil|abdeckung|grundfl[aä]che))\b/i;
  const naturaTerm=/\bnatura\s*2000\b/i;
  const minOperator=/(?:at\s+least|minimum|min\.?|mindestens|minimaal|ten\s+minste|ab|>=|≥)\s*$/i;
  const maxOperator=/(?:at\s+most|up\s+to|no\s+more\s+than|not\s+more\s+than|maximum|max\.?|h[oö]chstens|maximal|maximaal|hoogstens|bis\s+zu|<=|≤)\s*$/i;
  const numberValue=value=>Number(value.replace(',','.'));
  const areaValue=(value,u)=>numberValue(value)*(/^(?:ha|hect|hekt)/i.test(u)?10000:1);
  function boundMode(before,after) {
    if(minOperator.test(before)||/^\s*(?:or\s+more|oder\s+mehr|of\s+meer)\b/i.test(after))return 'min';
    if(maxOperator.test(before)||/^\s*(?:or\s+less|oder\s+weniger|of\s+minder)\b/i.test(after))return 'max';
    if(/(?:exactly|precisely|genau|exakt|precies|exact|=)\s*$/i.test(before))return 'exact';
    return null;
  }
  function asksForExistingBuilding(query) {
    if(parsePlanningIntent(query).project==='additional_storey')return true;
    const building=/\b(?:(?:existing|standing) buildings?|(?:bestaand\w*|aanwezig\w*) (?:gebouw(?:en)?|pand(?:en)?)|(?:bestehend\w*|vorhanden\w*) (?:geb[aä]ude\w*|haus)|bestandsgeb[aä]ude\w*)\b/gi;
    for(const match of query.matchAll(building)){
      const before=query.slice(0,match.index);
      // Distances to other buildings and explicitly vacant sites are separate criteria.
      if(/\b(?:no|without|near(?:by)?|next to|close to|away from|from|within \d+[^;,.!?]{0,18} of|geen|zonder|nabij|naast|in de buurt van|afstand (?:van|tot)|keine?\w*|ohne|neben|nahe|in der n[aä]he von|abstand (?:von|zu))\s+(?:(?:an?|the|een|einem|dem|de|het)\s+)?$/i.test(before))continue;
      if(/\b(?:exclud\w*|avoid|ausschlie\w*|vermeid\w*|uitsluiten|vermijd\w*)[^;.!?]{0,45}\b(?:with|contain(?:ing)?|mit|met)\s+(?:an?|een|ein\w*)?\s*$/i.test(before))continue;
      return true;
    }
    const occupied=/\b(?:plots?|parcels?|sites?)\s+(?:already\s+)?(?:containing|with|that (?:contain|have))\s+(?:at least one |an? )?buildings?\b|\b(?:grundst[uü]cke?|fl[aä]chen) mit (?:einem )?geb[aä]ude\b|\b(?:percelen|kavels?) met (?:een )?(?:gebouw|pand)\b/gi;
    for(const match of query.matchAll(occupied)){
      if(!/\b(?:exclud\w*|avoid|no|without|keine?\w*|ohne|vermijd\w*|geen|zonder)\s*$/i.test(query.slice(0,match.index))
        &&!/(?:ausschlie(?:ß|ss)en|uitsluiten)\b/i.test(query.slice(match.index+match[0].length).split(/[,;.!?]/)[0]))return true;
    }
    return false;
  }
  function parseSiteCriteria(query='') {
    const siteCriteria=emptySiteCriteria(),unsupported=[];
    siteCriteria.requireExistingBuilding=asksForExistingBuilding(String(query));
    siteCriteria.excludeMappedCamping=campingExclusions(String(query))?.parcel===true;
    const addUnsupported=clause=>{const message=`Check requested site criterion: ${clause.trim()}`;if(!unsupported.includes(message))unsupported.push(message);};
    // Split only at explicit conjunctions that do not introduce the second
    // number of a range. A height/permission request cannot borrow a parcel noun
    // from the preceding independent condition.
    const clauses=String(query).split(/[;!?\n]|\.(?!\d)|,(?!\d)|\s+(?:and|und|en)\s+(?!\d)/i).filter(Boolean);
    function assign(key,value,clause) {
      if(!Number.isFinite(value)||value<0||value>siteLimits[key]){addUnsupported(clause);return;}
      if(siteCriteria[key]===null)siteCriteria[key]=value;
      else siteCriteria[key]=/^(?:parcelMax|maxBuilding)/.test(key)?Math.min(siteCriteria[key],value):Math.max(siteCriteria[key],value);
    }
    let previousKind=null;
    for(const clause of clauses) {
      let isEnvelope=envelopeTerm.test(clause),isParcel=parcelTerm.test(clause),isCoverage=coverageTerm.test(clause);
      const isNatura=naturaTerm.test(clause);
      if(!isNatura&&!isEnvelope&&!isParcel&&!isCoverage&&/^(?:\s*)(?:at\s+least|at\s+most|minimum|maximum|min\.?|max\.?|mindestens|h[oö]chstens|minimaal|maximaal|hoogstens|>=|<=|≥|≤)\s+\d/i.test(clause)) {
        isParcel=previousKind==='parcel';isEnvelope=previousKind==='envelope';isCoverage=previousKind==='coverage';
      }
      previousKind=isParcel&&!isEnvelope?'parcel':isEnvelope&&!isParcel?'envelope':isCoverage?'coverage':null;
      const guarded=/\b(?:floor\s*area|living\s*area|wohnfl[aä]che\w*|vloeroppervlak\w*|vergunning\w*|permit\w*|permission|allowed|toegestaan|zul[aä]ssig\w*|erlaub\w*|genehmig\w*|hoogte|height|h[oö]he)\b/i.test(clause);
      const hasArea=new RegExp(areaNumber+'\\s*'+areaUnit+'(?![\\p{L}\\p{N}])','iu').test(clause),hasPercent=/\d\s*%|\d\s*(?:percent|prozent|procent)/i.test(clause);
      // Environmental quantities have their own units and evidence adapter.
      // Keep legal/area/coverage clauses here; do not duplicate a supported
      // noise, slope or groundwater threshold as an unsupported parcel filter.
      if(!hasArea&&!isEnvelope&&!isCoverage&&Object.values(environmentTerms).some(term=>term.test(clause)))continue;
      const hasOr=/\b(?:or|oder|of)\b(?!\s+(?:more|less|mehr|weniger|meer|minder)\b)/i.test(clause.replace(/\bof\s+(?:a\s+|the\s+)?(?:parcel|plot|bouwvlak|building|natura)/ig,''));
      if(guarded&&/\d/.test(clause)||(hasOr&&(hasArea||hasPercent||isNatura))){addUnsupported(clause);continue;}
      if((hasArea||hasPercent)&&/(?:^|\s)[-−]\s*\d/.test(clause)){addUnsupported(clause);continue;}
      // A bare separator followed by three digits could be a decimal or a
      // thousands separator. Let the semantic interpreter/user disambiguate.
      if((hasArea||hasPercent)&&new RegExp('\\b[1-9]\\d*[.,]\\d{3}\\s*(?:'+areaUnit+'|%|percent|prozent|procent)','i').test(clause)){addUnsupported(clause);continue;}
      if(isNatura) {
        if(/\b(?:not|nicht|niet)\s+(?:outside|excluding|au(?:ß|ss)erhalb|buiten)|\b(?:without|ohne|zonder)\s+(?:excluding|ausschluss|uitsluiting)/i.test(clause)){addUnsupported(clause);continue;}
        const excluded=/(?:\b(?:outside|excluding|exclude|avoid|without|zonder|buiten|uitsluiten|vermeid\w*|ohne)\b|au(?:ß|ss)erhalb)/i.test(clause)||/\b(?:no|geen|keine?)\s+natura\s*2000\b/i.test(clause)||/\b(?:ausschlie(?:ß|ss)en|uitsluiten)\b/i.test(clause);
        if(excluded)siteCriteria.excludeNatura2000=true;
        const distance=clause.match(new RegExp('(?<![\\d.])'+areaNumber+'\\s*'+unit+'\\b','i'));
        if(distance) {
          const mode=boundMode(clause.slice(0,distance.index),clause.slice(distance.index+distance[0].length));
          const nearbyExclusion=excluded&&/\b(?:within|binnen|im\s+umkreis|innerhalb)\b/i.test(clause);
          const otherDistance=Object.values(parseDistanceRules(clause)).some(rule=>rule.minKm!==null||rule.maxKm!==null);
          if(!otherDistance&&(mode==='min'||nearbyExclusion))assign('minNaturaDistanceKm',toKm(distance[1],distance[2]),clause);else addUnsupported(clause);
        } else if(!excluded)addUnsupported(clause);
      }
      if(hasArea) {
        const range=clause.match(new RegExp('(?:\\b(?:between|zwischen|tussen)\\s+)?'+areaNumber+'\\s*'+areaUnit+'?\\s*(?:-|–|\\bto\\b|\\bbis\\b|\\btot\\b|\\band\\b|\\bund\\b|\\ben\\b)\\s*'+areaNumber+'\\s*'+areaUnit+'(?![\\p{L}\\p{N}])','iu'));
        if(range) {
          const min=areaValue(range[1],range[2]||range[4]),max=areaValue(range[3],range[4]);
          if(!isParcel||isEnvelope||min>max)addUnsupported(clause);
          else {assign('parcelMinAreaM2',min,clause);assign('parcelMaxAreaM2',max,clause);}
        } else {
          const matches=[...clause.matchAll(new RegExp('(?<![\\d.,-])'+areaNumber+'\\s*'+areaUnit+'(?![\\p{L}\\p{N}])','giu'))];
          if(!matches.length)addUnsupported(clause);
          for(const match of matches) {
            const mode=boundMode(clause.slice(0,match.index),clause.slice(match.index+match[0].length)),value=areaValue(match[1],match[2]);
            if(isEnvelope&&!isParcel&&mode==='min')assign('minEnvelopeAreaM2',value,clause);
            else if(isParcel&&!isEnvelope&&mode) {
              if(mode!=='max')assign('parcelMinAreaM2',value,clause);
              if(mode!=='min')assign('parcelMaxAreaM2',value,clause);
            } else addUnsupported(clause);
          }
        }
      }
      if(hasPercent) {
        const percentages=[...clause.matchAll(new RegExp('(?<![\\d.,-])'+areaNumber+'\\s*(?:%|percent|prozent|procent)','ig'))];
        if(!percentages.length)addUnsupported(clause);
        for(const match of percentages) {
          const mode=boundMode(clause.slice(0,match.index),clause.slice(match.index+match[0].length));
          if(isEnvelope&&mode==='min')assign('minEnvelopePercent',numberValue(match[1]),clause);
          else if(isCoverage&&mode==='max')assign('maxBuildingCoveragePercent',numberValue(match[1]),clause);
          else addUnsupported(clause);
        }
      }
      if(!hasArea&&!hasPercent&&!isNatura&&/\d+\s*(?:m\b|km\b|dB\b|decibel\w*|euro\w*|€|rooms?\b|zimmer\w*|kamers?\b|floors?\b|etagen?\b)/i.test(clause)&&!Object.values(parseDistanceRules(clause)).some(rule=>rule.minKm!==null||rule.maxKm!==null))addUnsupported(clause);
    }
    unsupported.push(...siteCriteriaErrors(siteCriteria));
    return {siteCriteria,unsupported:[...new Set(unsupported)]};
  }
  function resolveSiteCriteria(raw,query='',{includeParserUnsupported=true}={}) {
    const siteCriteria=cleanSiteCriteria(raw),parsed=parseSiteCriteria(query),unsupported=siteCriteriaErrors(raw??{});
    for(const key of Object.keys(siteLimits))if(siteCriteria[key]===null)siteCriteria[key]=parsed.siteCriteria[key];
    for(const key of siteFlags)siteCriteria[key]||=parsed.siteCriteria[key];
    // The local grammar deliberately rejects ambiguous wording. A validated AI
    // interpretation may already have resolved it and supplies its own complete
    // unsupported list; callers keep that list and suppress only grammar doubts.
    return {siteCriteria,unsupported:[...new Set([...unsupported,...(includeParserUnsupported?parsed.unsupported:[]),...siteCriteriaErrors(siteCriteria)])]};
  }
  const environmentLimits={maxNoiseDb:140,maxSlopeDeg:90,minGroundwaterDepthCm:10000};
  // BRO Soil Map main groups. These are map classifications, not a claim about
  // a sampled material, bearing capacity or soil contamination.
  const soilClasses=['peat','peaty','podzol','brik','thick_earth','sand','calcareous_silt','unripe_mineral','marine_clay','river_clay','old_river_clay','old_clay','loam','old_limburg'];
  const emptyEnvironmentCriteria=()=>({maxNoiseDb:null,maxSlopeDeg:null,soilClasses:[],minGroundwaterDepthCm:null});
  function environmentCriteriaErrors(raw={}) {
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return ['Environment criteria must be an object.'];
    const errors=[];
    for(const [key,max] of Object.entries(environmentLimits)) {
      const value=raw[key];
      if(value!==undefined&&value!==null&&(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max))errors.push(`Invalid ${key}: expected a finite number from 0 to ${max}.`);
    }
    if(raw.soilClasses!==undefined&&(!Array.isArray(raw.soilClasses)||raw.soilClasses.some(value=>!soilClasses.includes(value))))errors.push('Invalid soilClasses: use supported mapped soil classes.');
    return errors;
  }
  function cleanEnvironmentCriteria(raw) {
    const clean=emptyEnvironmentCriteria();
    for(const [key,max] of Object.entries(environmentLimits))if(typeof raw?.[key]==='number'&&Number.isFinite(raw[key])&&raw[key]>=0&&raw[key]<=max)clean[key]=raw[key];
    if(Array.isArray(raw?.soilClasses))clean.soilClasses=[...new Set(raw.soilClasses.filter(value=>soilClasses.includes(value)))];
    return clean;
  }
  const environmentTerms={
    noise:/\b(?:noise|sound\s*level|sound\s*exposure|l[aä]rm\w*|lautst[aä]rke|schall\w*|ger[aä]usch\w*|geluid\w*|decibels?|db(?:\(a\))?|lden)\b/i,
    slope:/\b(?:slope|incline|gradient|hangneigung|gel[aä]ndeneigung|gef[aä]lle|steigung|helling\w*|flat\s+(?:land|terrain)|level\s+(?:land|terrain)|eben\w*\s+(?:grundst[uü]ck|gel[aä]nde)|flach\w*\s+(?:grundst[uü]ck|gel[aä]nde)|vlak(?:ke)?\s+(?:grond|terrein))\b/i,
    groundwater:/\b(?:ground\s*water|groundwater|grundwasser\w*|grondwater\w*|ghg|glg|gvg)\b/i,
    soil:/\b(?:soil|boden\w*|bodem\w*|grondsoort\w*|sandb[oö]den|sandboden|lehmboden|tonboden|torfboden|zandgrond\w*|kleigrond\w*|veengrond\w*|podzol\w*|brik\w*|eerdgrond\w*|sand|zand|clay|klei)\b/i
  };
  const soilAliases={
    peat:/\b(?:peat(?:\s+soils?)?|torf(?:boden|b[oö]den)?|veen(?:gronden?)?)\b/ig,
    peaty:/\b(?:peaty(?:\s+soils?)?|torfig\w*|moerige(?:\s+gronden)?)\b/ig,
    podzol:/\b(?:podzol\w*)\b/ig,
    brik:/\b(?:brik\w*)\b/ig,
    thick_earth:/\b(?:thick\s+earth(?:\s+soils?)?|dikke\s+eerdgronden|dicke\s+eerdgronden)\b/ig,
    sand:/\b(?:zandgronden|sandboden|sandb[oö]den|sandy\s+soils?|sand\s+soils?)\b/ig,
    calcareous_silt:/\b(?:calcareous\s+silt|kalkhoudende\s+(?:bijzonder\s+)?lutumarme\s+gronden|kalkhaltige\s+schluffb[oö]den)\b/ig,
    unripe_mineral:/\b(?:unripe\s+mineral(?:\s+soils?)?|niet[- ]gerijpte\s+minerale\s+gronden|unreife\s+mineralb[oö]den)\b/ig,
    marine_clay:/\b(?:marine\s+clay(?:\s+soils?)?|zeeklei(?:gronden)?|meeres(?:ton|kleiboden))\b/ig,
    river_clay:/\b(?:river\s+clay(?:\s+soils?)?|rivierklei(?:gronden)?|fluss(?:ton|kleiboden))\b/ig,
    old_river_clay:/\b(?:old\s+river\s+clay(?:\s+soils?)?|oude\s+rivierkleigronden|alte\s+fluss(?:ton|kleib[oö]den))\b/ig,
    old_clay:/\b(?:old\s+clay(?:\s+soils?)?|oude\s+kleigronden|alte\s+tonb[oö]den)\b/ig,
    loam:/\b(?:loam(?:\s+soils?)?|lehm(?:boden|b[oö]den)?|leem(?:gronden)?)\b/ig,
    old_limburg:/\b(?:old\s+limburg(?:\s+soils?)?|oude\s+gronden\s+(?:in\s+)?zuid[- ]limburg|alte\s+b[oö]den\s+(?:in\s+)?s[uü]dlimburg)\b/ig
  };
  function soilAlternativePart(text) {
    // An OR exception is safe only when every word names a soil class or is a
    // soil-list label. Merely finding a soil word would hide mixed criteria.
    const spans=Object.values(soilAliases).flatMap(pattern=>[...text.matchAll(pattern)].map(match=>[match.index,match.index+match[0].length]));
    const generic=/\b(?:sand|zand|clay|klei|ton(?:boden|b[oö]den)?)\b/ig;
    spans.push(...[...text.matchAll(generic)].map(match=>[match.index,match.index+match[0].length]));
    if(!spans.length)return false;
    const rest=text.split('').map((char,index)=>spans.some(([start,end])=>index>=start&&index<end)?' ':char).join('')
      .replace(/\b(?:soils?|types?|classes?|boden(?:art|typ|klasse)?|b[oö]den|bodem(?:type|soort|klasse)?|grondsoort(?:en)?|gronden|either|entweder|only|nur|uitsluitend)\b/ig,'')
      .replace(/[\s:()[\]{}"'–—-]/g,'');
    return rest.length===0;
  }
  function hasUnsupportedAlternatives(query='') {
    // Do not split at AND: "noise X and sand or loam" has ambiguous scope.
    // Separate sentences/list clauses may contain other independent filters.
    return String(query).replace(campingList,'campsite').split(/[;!?\n]|\.(?!\d)|,(?!\d)/).some(clause=>{
      const explicit=[...clause.matchAll(/\b(?:or|oder)\b/ig)].some(match=>{
        const before=clause.slice(0,match.index),after=clause.slice(match.index+match[0].length);
        const numericSuffix=/\d(?:[.,]\d+)?\s*(?:m²|m2|sqm|ha|km|cm|m|dB(?:\(A\))?|°|degrees?|deg|grad(?:en)?|%|percent|prozent|procent)?\s*$/i.test(before)&&/^\s+(?:more|less|mehr|weniger)\b/i.test(after);
        const equalComparison=/\b(?:less|greater|smaller|more)\s+than\s*$/i.test(before)&&/^\s+equal\s+to\b/i.test(after);
        return !numericSuffix&&!equalComparison;
      });
      const dutch=[...clause.matchAll(/\bof\b/ig)].some(match=>{
        const before=clause.slice(0,match.index),after=clause.slice(match.index+match[0].length);
        // English "within 1 km of a hospital" is not an alternative. Dutch
        // soil lists and a following criterion are; keep their guard explicit.
        return /^\s*(?:binnen|nabij|dichtbij|maximaal|minimaal|geluid\w*|helling\w*|grondwater\w*|bodem\w*)\b/i.test(after)||soilAlternativePart(before)||soilAlternativePart(after);
      });
      if(!explicit&&!dutch)return false;
      const parts=clause.split(/\b(?:or|oder|of)\b/i);
      return parts.length<2||!parts.every(soilAlternativePart);
    });
  }
  function environmentMode(before,after) {
    const basic=boundMode(before,after);if(basic)return basic;
    if(/^\s*(?:maximum|max(?:imal|imaal)?\.?|h[oö]chstens|at\s+most|hoogstens)\b/i.test(after))return 'max';
    if(/^\s*(?:minimum|min(?:imaal)?\.?|mindestens|at\s+least|ten\s+minste)\b/i.test(after))return 'min';
    if(/(?:under|below|less\s+than|lower\s+than|unter|weniger\s+als|kleiner\s+als|minder\s+dan|onder|<)\s*$/i.test(before))return 'max';
    if(/(?:deeper\s+than|tiefer\s+als|dieper\s+dan|more\s+than|greater\s+than|mehr\s+als|groter\s+dan|>)\s*$/i.test(before))return 'min';
    return null;
  }
  function parseEnvironmentCriteria(query='') {
    const environmentCriteria=emptyEnvironmentCriteria(),unsupported=[],explanationNotes=[];
    const addUnsupported=clause=>{const message=`Check requested environmental criterion: ${clause.trim()}`;if(!unsupported.includes(message))unsupported.push(message);};
    const clauses=String(query).split(/[;!?\n]|\.(?!\d)|,(?!\d)|\s+(?:and|und|en)\s+(?!\d)/i).filter(Boolean);
    function assign(key,value,clause) {
      if(!Number.isFinite(value)||value<0||value>environmentLimits[key]){addUnsupported(clause);return;}
      if(environmentCriteria[key]===null)environmentCriteria[key]=value;
      else environmentCriteria[key]=key==='minGroundwaterDepthCm'?Math.max(environmentCriteria[key],value):Math.min(environmentCriteria[key],value);
    }
    for(const clause of clauses) {
      const soilMentions=Object.entries(soilAliases).flatMap(([kind,pattern])=>[...clause.matchAll(pattern)].map(match=>({kind,start:match.index,end:match.index+match[0].length})));
      const noise=environmentTerms.noise.test(clause),slope=environmentTerms.slope.test(clause),groundwater=environmentTerms.groundwater.test(clause),soil=soilMentions.length>0||environmentTerms.soil.test(clause)&&(!noise&&!slope&&!groundwater||/\b(?:sand|zand|clay|klei|ton)\b/i.test(clause));
      if(!noise&&!slope&&!groundwater&&!soil)continue;
      const alternatives=/\b(?:or|oder)\b(?!\s+(?:more|less|mehr|weniger))|\bof\s+(?:maximaal|minimaal|minder|meer)\b/i.test(clause);
      if(alternatives&&(!soil||noise||slope||groundwater)||/(?:^|\s)[-−]\s*\d/.test(clause)){addUnsupported(clause);continue;}
      if(noise) {
        const numbers=[...clause.matchAll(/(?<![\d.,-])(\d+(?:[.,]\d+)?)\s*(?:dB(?:\s*\(A\))?|decibels?)(?![\p{L}\p{N}])/giu)];
        const differentMeasure=/\b(?:lnight|lmax|laeq|night\w*|nacht\w*|piek\w*|peak\w*|innen\w*|indoor\w*|binnenhuis|facade|fassade|gevel|legal\w*|compliance|gesetzlich\w*|rechtlich\w*|wettelijk\w*|voorkeursgrenswaarde)\b/i.test(clause);
        if(differentMeasure||!numbers.length&&/\d/.test(clause))addUnsupported(clause);
        else for(const match of numbers) {
          const mode=environmentMode(clause.slice(0,match.index),clause.slice(match.index+match[0].length));
          if(mode==='max')assign('maxNoiseDb',numberValue(match[1]),clause);else addUnsupported(clause);
        }
      }
      if(slope) {
        const numbers=[...clause.matchAll(/(?<![\d.,-])(\d+(?:[.,]\d+)?)\s*(°|degrees?|deg|grad(?:en)?|%|percent|prozent|procent)(?![\p{L}\p{N}])/giu)];
        if(!numbers.length)addUnsupported(clause);
        for(const match of numbers) {
          const mode=environmentMode(clause.slice(0,match.index),clause.slice(match.index+match[0].length)),number=numberValue(match[1]);
          const degrees=/^(?:%|percent|prozent|procent)$/i.test(match[2])?Math.atan(number/100)*180/Math.PI:number;
          // A building-coverage percentage must not migrate into the terrain
          // condition when both are expressed in one ambiguous clause.
          if(mode==='max'&&!coverageTerm.test(clause)&&!envelopeTerm.test(clause))assign('maxSlopeDeg',degrees,clause);else addUnsupported(clause);
        }
      }
      if(groundwater) {
        const numbers=[...clause.matchAll(/(?<![\d.,-])(\d+(?:[.,]\d+)?)\s*(cm|centimet(?:er|re)s?|zentimeter[n]?|m|met(?:er|re)s?|metern)(?![\p{L}\p{N}²])/giu)];
        const differentMeasure=/\b(?:glg|gvg|nap|above|oberhalb|boven|water\s*quality|wasserqualit[aä]t|waterkwaliteit|contaminat\w*|vervuil\w*|schutzgebiet\w*|beschermingsgebied\w*)\b/i.test(clause);
        if(differentMeasure||!numbers.length)addUnsupported(clause);
        else for(const match of numbers) {
          const mode=environmentMode(clause.slice(0,match.index),clause.slice(match.index+match[0].length)),cm=numberValue(match[1])*(/^(?:cm|cent|zent)/i.test(match[2])?1:100);
          if(mode==='min')assign('minGroundwaterDepthCm',cm,clause);else addUnsupported(clause);
        }
      }
      if(soil) {
        const soilIntent=clause.replace(/\b(?:no|not)\s+more\s+than\b/ig,'at most');
        if(/\b(?:no|not|without|exclude|excluding|geen|niet|zonder|keine?[nrs]?|nicht|ohne|contaminat\w*|vervuil\w*|schadstoff\w*|tragf[aä]hig\w*|bearing\s+capacity)\b/i.test(soilIntent)||!noise&&!slope&&!groundwater&&/\d/.test(clause)||/\b(?:sand|zand|clay|klei|peat|veen|torf(?:boden)?|lehm|loam)(?:\s+soil)?\s+(?:on|over|above|under|auf|[uü]ber|unter|op|boven|onder)\s+(?:sand|zand|clay|klei|peat|veen|torf|lehm|loam)\b/i.test(clause)){addUnsupported(clause);continue;}
        const maximal=soilMentions.filter(m=>!soilMentions.some(other=>other!==m&&other.start<=m.start&&other.end>=m.end&&other.end-other.start>m.end-m.start));
        const selected=maximal.map(mention=>mention.kind);
        const uncovered=clause.split('').map((char,index)=>maximal.some(m=>index>=m.start&&index<m.end)?' ':char).join('');
        if(/\b(?:sand|zand|sandiger?\s+boden)\b/i.test(uncovered)||/\b(?:sandboden|sandb[oö]den|sandy\s+soils?|sand\s+soils?)\b/i.test(clause)) {
          selected.push('sand','podzol');explanationNotes.push('Sand is screened as the BRO main classes Zandgronden and Podzolgronden; this is not a subsurface-material test.');
        }
        if(/\b(?:clay|klei|ton(?:boden|b[oö]den)?)\b/i.test(uncovered)) {
          selected.push('marine_clay','river_clay','old_river_clay','old_clay');explanationNotes.push('Clay is screened as the BRO marine, river, old river and old clay main classes; this is not a subsurface-material test.');
        }
        if(selected.length)environmentCriteria.soilClasses=[...new Set([...environmentCriteria.soilClasses,...selected])];else addUnsupported(clause);
      }
    }
    return {environmentCriteria,unsupported:[...new Set([...unsupported,...environmentCriteriaErrors(environmentCriteria)])],explanationNotes:[...new Set(explanationNotes)]};
  }
  function resolveEnvironmentCriteria(raw,query='',{includeParserUnsupported=true}={}) {
    const environmentCriteria=cleanEnvironmentCriteria(raw),parsed=parseEnvironmentCriteria(query),unsupported=environmentCriteriaErrors(raw??{});
    for(const key of Object.keys(environmentLimits))if(environmentCriteria[key]===null)environmentCriteria[key]=parsed.environmentCriteria[key];
    if(!environmentCriteria.soilClasses.length)environmentCriteria.soilClasses=parsed.environmentCriteria.soilClasses;
    return {environmentCriteria,unsupported:[...new Set([...unsupported,...(includeParserUnsupported?parsed.unsupported:[]),...environmentCriteriaErrors(environmentCriteria)])],explanationNotes:parsed.explanationNotes};
  }
  const exclusionAliases={
    woongebied:'woongebieden?|residential areas?|wohngebiete?',wonen:'wonen|woningbouw|residential|housing|wohnen',gemengd:'gemengd|mixed[ -]?use|mischgebiet|gemischte',
    bedrijventerrein:'bedrijventerreinen?|industrial estates?|gewerbegebiete?',bedrijf:'bedrijf|business|commercial|gewerbe',centrum:'centrum|city centre|stadtzentrum|innenstadt',
    groen:'groen|green|gruen|grün',natuur:'natuur|nature|natur',water:'water|wasser',verkeer:'verkeer|traffic|transport|verkehr',
    maatschappelijk:'maatschappelijk|civic|public services|gemeinbedarf',agrarisch:'agrarisch|agriculture|agricultural|landwirtschaft(?:lich\\w*)?',bos:'bos|forests?|wald',
    kantoor:'kantoor|office|büro|buero',detailhandel:'detailhandel|retail|einzelhandel',horeca:'horeca|hospitality|gastronomie',recreatie:'recreatie|recreation(?:al)? zoning|freizeitgebiet'
  };
  function parseExclusions(query='') {
    const excludeGroups=[],excludeStatuses=[];
    const negative='(?:no|not|without|exclude|excluding|geen|niet|zonder|keine?[nrs]?|nicht|ohne)';
    for(const clause of String(query).split(/[;.!?\n]|\s+(?:but|aber|maar)\s+/i)) {
      const mentions=[];
      for(const [kind,words] of Object.entries({...exclusionAliases,vastgesteld:'vastgesteld|adopted|beschlossen',onherroepelijk:'onherroepelijk|final|rechtskr[aä]ftig|rechtskraeftig'})) {
        for(const match of clause.matchAll(new RegExp('\\b(?:'+words+')\\b','ig'))) {
          mentions.push({kind,start:match.index,end:match.index+match[0].length});
        }
      }
      const maximal=mentions.filter(m=>!mentions.some(other=>other!==m&&other.start<=m.start&&other.end>=m.end&&other.end-other.start>m.end-m.start)).sort((a,b)=>a.start-b.start);
      let previous=null;
      for(const mention of maximal) {
          const {kind,start,end}=mention,before=clause.slice(0,start),after=clause.slice(end);
          const immediate=new RegExp('\\b'+negative+'\\s+(?:(?:the|a|an|de|het|een|der|die|das|ein(?:e[nmrs]?)?)\\s+)?(?:(?:zoning|zone|bestemming|gebiet|nutzung|plannen?|plans?)\\s+)?$','i').test(before);
          const trailing=/^\s*(?:(?:zoning|zone|bestemming|nutzung|plannen?|plans?)\s+)?(?:uitsluiten|ausschlie(?:ß|ss)en|excluded)\b/i.test(after);
          const linked=previous&&/^\s*(?:(?:zoning|zone|bestemming|nutzung|plannen?|plans?)\s+)?(?:,|and|und|en|or|oder|of|nor|noch)\s*$/i.test(clause.slice(previous.end,start));
          if(!immediate&&!trailing&&!linked||/\b(?:not|nicht|niet)\s+(?:without|ohne|zonder)\s*$/i.test(before)){previous=null;continue;}
          // Surroundings avoidance belongs to distanceRules.industry, not a
          // zoning exclusion. Explicit category words still opt into exclusion.
          if(['bedrijf','bedrijventerrein'].includes(kind)&&/\b(?:nearby|near|within|in de buurt|nabij|n[aä]he|umkreis)\b/i.test(clause)&&!/\b(?:zoning|zone|bestemming|nutzung|category|kategorie)\b/i.test(clause)){previous=null;continue;}
          (kind in exclusionAliases?excludeGroups:excludeStatuses).push(kind);
          previous=mention;
      }
    }
    return {excludeGroups:[...new Set(excludeGroups)],excludeStatuses:[...new Set(excludeStatuses)]};
  }
  const rad=Math.PI/180,R=6371;
  function haversine(a,b){const lat=(b.lat-a.lat)*rad,lng=(b.lng-a.lng)*rad,h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lng/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));}
  function onSegment(p,a,b){const cross=(p.lng-a[0])*(b[1]-a[1])-(p.lat-a[1])*(b[0]-a[0]);return Math.abs(cross)<1e-12&&p.lng>=Math.min(a[0],b[0])-1e-12&&p.lng<=Math.max(a[0],b[0])+1e-12&&p.lat>=Math.min(a[1],b[1])-1e-12&&p.lat<=Math.max(a[1],b[1])+1e-12;}
  function inRing(p,ring){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[j],b=ring[i];if(onSegment(p,a,b))return true;if((a[1]>p.lat)!==(b[1]>p.lat)&&p.lng<(b[0]-a[0])*(p.lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
  function segmentDistance(p,a,b){const cos=Math.cos(p.lat*rad),ax=(a[0]-p.lng)*rad*R*cos,ay=(a[1]-p.lat)*rad*R,bx=(b[0]-p.lng)*rad*R*cos,by=(b[1]-p.lat)*rad*R,dx=bx-ax,dy=by-ay,t=dx*dx+dy*dy?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy))):0;return Math.hypot(ax+t*dx,ay+t*dy);}
  function geometryDistance(p,geometry) {
    if(geometry?.type==='Point')return haversine(p,{lng:geometry.coordinates[0],lat:geometry.coordinates[1]});
    if(!['Polygon','MultiPolygon'].includes(geometry?.type))return null;
    const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;let distance=Infinity;
    for(const polygon of polygons) {
      if(!polygon.length)continue;
      if(inRing(p,polygon[0])&&!polygon.slice(1).some(hole=>inRing(p,hole)))return 0;
      for(const ring of polygon)for(let i=0;i<ring.length;i++)distance=Math.min(distance,segmentDistance(p,ring[i],ring[(i+1)%ring.length]));
    }
    return Number.isFinite(distance)?distance:null;
  }
  const geometryExtents=new WeakMap();
  function polygonLowerBound(p,geometry) {
    if(!geometry||!['Polygon','MultiPolygon'].includes(geometry.type))return null;
    let extent=geometryExtents.get(geometry);
    if(!extent) {
      extent=[Infinity,Infinity,-Infinity,-Infinity];
      const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
      for(const polygon of polygons)for(const ring of polygon)for(const [lng,lat] of ring){extent[0]=Math.min(extent[0],lng);extent[1]=Math.min(extent[1],lat);extent[2]=Math.max(extent[2],lng);extent[3]=Math.max(extent[3],lat);}
      geometryExtents.set(geometry,extent);
    }
    if(!extent.every(Number.isFinite))return null;
    const [west,south,east,north]=extent,dx=(Math.max(west,Math.min(east,p.lng))-p.lng)*rad*R*Math.cos(p.lat*rad),dy=(Math.max(south,Math.min(north,p.lat))-p.lat)*rad*R;
    // Same local projection as segmentDistance: the full polygon lies inside
    // this box, so its distance can never be less than this cheap lower bound.
    return Math.hypot(dx,dy);
  }
  function nearest(p,items=[]) {
    let result=null;
    for(const item of items) {
      if(result?.km===0)return result;
      if(result){const lower=polygonLowerBound(p,item.geometry);if(lower!==null&&lower>=result.km)continue;}
      let km=geometryDistance(p,item.geometry),accuracy=km===null?'point':'geometry';
      if(km===null) {
        const [west,south,east,north]=item.extent||[item.point.lng,item.point.lat,item.point.lng,item.point.lat];
        const edge={lat:Math.max(south,Math.min(north,p.lat)),lng:Math.max(west,Math.min(east,p.lng))};
        km=haversine(p,edge);if(west!==east||south!==north)accuracy='extent';
      }
      if(!result||km<result.km)result={km,item,accuracy};
    }
    return result;
  }
  function checkDistance(near,rule) {
    if(!rule||rule.minKm===null&&rule.maxKm===null)return {pass:true,uncertain:false};
    if(!near)return {pass:true,uncertain:true};
    if(rule.maxKm!==null&&near.km>rule.maxKm)return {pass:false,uncertain:false};
    if(near.accuracy==='extent')return {pass:true,uncertain:true};
    if(rule.minKm!==null&&near.km<rule.minKm)return {pass:false,uncertain:false};
    return {pass:true,uncertain:false};
  }
  function resultKey(result){return `${result.sourceId||result.feature?.properties?.plangebied||''}|${result.envelopeId?'bouwvlak:'+result.envelopeId:'designation:'+(result.feature?.properties?.identificatie||`${result.point.lat.toFixed(5)}:${result.point.lng.toFixed(5)}`)}`;}
  function queryLocation(query,region) {
    if(!region)return null;
    const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const aliases=place=>[place.name,...(place.name==='Fryslân'?['Friesland']:place.name==="'s-Gravenhage"?['Den Haag']:place.name==="'s-Hertogenbosch"?['Den Bosch']:[])];
    const mentions=[];
    for(const [type,places] of [['municipality',region.municipalities],['province',region.provinces]])for(const place of places||[]) {
      const names=aliases(place);if(type==='municipality'&&/\s*\([^)]+\)$/.test(place.name))names.push(place.name.replace(/\s*\([^)]+\)$/,''));
      for(const name of names)for(const match of query.matchAll(new RegExp('(?<![\\p{L}\\p{N}_-])'+escape(name)+'(?![\\p{L}\\p{N}_-])','giu')))mentions.push({start:match.index,end:match.index+match[0].length,type,place});
    }
    // Prefer a complete official name (Bergen op Zoom) over its short prefix.
    const maximal=mentions.filter(m=>!mentions.some(other=>other.start<=m.start&&other.end>=m.end&&other.end-other.start>m.end-m.start));
    const spans=[...new Set(maximal.map(m=>`${m.start}:${m.end}`))].map(key=>{const [start,end]=key.split(':').map(Number);return {start,end,options:maximal.filter(m=>m.start===start&&m.end===end)};}).sort((a,b)=>a.start-b.start);
    const recognized=[],invalid=[];
    for(const span of spans) {
      const before=query.slice(0,span.start),after=query.slice(span.end),prefix=before.match(/(?:\b(?:in|within|inside|binnen|im|innerhalb von)\s+(?:(?:the|de|het|der|die|den)\s+)?(?:(provincie|province|provinz|gemeente|municipality|gemeinde)\s+(?:of\s+)?)?|\b(provincie|province|provinz|gemeente|municipality|gemeinde)\s+(?:of\s+)?)$/i);
      const suffix=after.match(/^\s+(provincie|province|provinz|gemeente|municipality|gemeinde)\b/i);
      const names=[query.slice(span.start,span.end)];
      const qualifier=prefix?before.slice(0,prefix.index):before;
      if(/\b(?:not(?:\s+located)?|except|excluding|outside(?:\s+of)?|avoid|exclude|nicht(?:\s+gelegen)?|au(?:ß|ss)er(?:halb)?(?:\s+von)?|ohne|niet(?:\s+gelegen)?|buiten|behalve|zonder|uitgezonderd)\s*$/i.test(qualifier)
        ||/^\s+(?:excluded|ausschlie(?:ß|ss)en|ausgeschlossen|uitsluiten|uitgesloten)\b/i.test(after))return {error:'excluded',names};
      if(/\b(?:around|near(?:by)?|close to|in the (?:area|vicinity) of|rund um|um|bei|nahe|n[aä]he von|im umkreis von|rond(?:om)?|nabij|dicht\s*bij|in de (?:buurt|omgeving) van|\d+\s*(?:k?m|kilomet\w*|met\w*)\s+(?:from|of|von|van))\s*$/i.test(qualifier))return {error:'radius',names};
      const previous=recognized.at(-1),linked=previous&&/^\s*(?:,|and|und|en|or|of|oder|&)\s*(?:(?:in|within|inside|binnen|im)\s+)?$/i.test(query.slice(previous.end,span.start));
      const heading=!before.trim()&&/^\s*:/.test(after);
      if(!prefix&&!suffix&&!linked&&!heading)continue;
      const cue=prefix?.[1]||prefix?.[2]||suffix?.[1]||linked&&previous.cue||'';
      const requestedType=/provincie|province|provinz/i.test(cue)?'province':/gemeente|municipality|gemeinde/i.test(cue)?'municipality':null;
      let options=requestedType?span.options.filter(m=>m.type===requestedType):span.options.some(m=>m.type==='municipality')?span.options.filter(m=>m.type==='municipality'):span.options;
      if(!options.length){invalid.push(...span.options.map(option=>option.place.name));continue;}
      options=[...new Map(options.map(option=>[`${option.type}:${option.place.code}`,option])).values()];
      recognized.push({...span,cue,options});
    }
    // Unknown named localities lack a boundary here. A map viewport elsewhere
    // cannot stand in for them. Leave ordinary phrases such as "in the area" alone.
    for(const match of query.matchAll(/\b(?:[Ii]n|[Ww]ithin|[Ii]nside|[Bb]innen|[Ii]m|[Rr]und um|[Aa]round|[Nn]ear|[Nn]abij|[Rr]ondom|[Ii]n de buurt van|[Ii]n der [Nn][aä]he von)\s+(\p{Lu}[\p{L}\p{M}'’-]+)/gu)){
      const name=match[1],start=match.index+match[0].length-name.length;
      if(spans.some(span=>start>=span.start&&start<span.end))continue;
      if(Object.values(terms).some(pattern=>name.match(pattern)))continue;
      if(/^(?:Provin\w+|Gemeinde|Gemeente|Municipality|The|De|Het|Der|Die|Den|Einem|Einer|N[aä]he|Umkreis|Umgebung|Gebiet\w*|Ortschaften|Wohn\p{L}*|(?:Industrie|Gewerbe|B[uü]ro|Geb[aä]ude|H[aä]us)\p{L}*|Map|Marked|Nederland|Netherlands|Niederlande\w*)$/iu.test(name))continue;
      return {error:'unresolved',names:[name]};
    }
    if(invalid.length)return {error:'type',names:[...new Set(invalid)]};
    if(recognized.some(m=>m.options.length>1))return {error:'ambiguous',names:[...new Set(recognized.flatMap(m=>m.options.map(option=>option.place.name)))]};
    const selected=[...new Map(recognized.map(m=>m.options[0]).map(option=>[`${option.type}:${option.place.code}`,option])).values()];
    if(selected.length>1)return {error:'multiple',names:selected.map(option=>option.place.name)};
    return selected.length?{type:selected[0].type,place:selected[0].place}:null;
  }
  const planningProjects=['none','additional_storey','new_build'];
  const planningChecks=['building_height','permit','nearby_precedents','granted_unbuilt'];
  const emptyPlanningIntent=()=>({project:'none',checks:[],targetStoreys:null,addedStoreys:null});
  function cleanPlanningIntent(raw) {
    const intent=emptyPlanningIntent();
    if(planningProjects.includes(raw?.project))intent.project=raw.project;
    intent.checks=[...new Set((Array.isArray(raw?.checks)?raw.checks:[]).filter(check=>planningChecks.includes(check)))];
    for(const key of ['targetStoreys','addedStoreys'])if(Number.isInteger(raw?.[key])&&raw[key]>0&&raw[key]<=100)intent[key]=raw[key];
    if(intent.targetStoreys!==null&&intent.addedStoreys!==null)intent.targetStoreys=intent.addedStoreys=null;
    if(intent.project==='additional_storey'&&!intent.checks.includes('building_height'))intent.checks.unshift('building_height');
    if(intent.project!=='additional_storey')intent.addedStoreys=null;
    if(intent.project==='none')intent.targetStoreys=null;
    return intent;
  }
  const planningText=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const storeyUnit='(?:(?:building\\s+)?(?:storeys?|stories|story|floors?|levels?|layers?\/storeys?|bouwla(?:ag|gen)|verdiepingen?|verdieping|geschoss(?:en?)?|stockwerk(?:en?)?|etagen?))';
  const planningNumbers={one:1,two:2,three:3,four:4,five:5,een:1,twee:2,drie:3,vier:4,vijf:5,ein:1,eine:1,einem:1,einen:1,zwei:2,drei:3,funf:5};
  const planningNumber=value=>/^\d+$/.test(value)?Number(value):planningNumbers[value]??null;
  const storeyCount=new RegExp('\\b('+Object.keys(planningNumbers).join('|')+'|\\d{1,3})[ -]+'+storeyUnit+'\\b','g');
  function newBuildTotal(value){
    for(const clause of planningText(value).split(/[;!?\n]|\.(?!\d)|\b(?:but|aber|maar)\b/)){
      for(const match of clause.matchAll(storeyCount)){
        const before=clause.slice(0,match.index);
        if(negatedPlanningMatch(clause,match.index,match.index+match[0].length)
          ||/\b(?:near|nearby|next to|neben|nabij|naast|in der nahe von|in de buurt van|existing|bestaande|bestehende\w*)\b[^,]{0,40}$/.test(before))continue;
        if(/\b(?:with|of|total of|met|van|in totaal|totaal|mit|insgesamt|build|bouwen|bauen)\s+$/.test(before)
          ||/^\s+(?:houses?|homes?|buildings?|woning\w*|wohnhaus\w*)\b/.test(clause.slice(match.index+match[0].length)))return planningNumber(match[1]);
      }
    }
    return null;
  }
  function negatedPlanningMatch(clause,start,end) {
    const before=clause.slice(0,start).split(/\b(?:and|en|und)\b/).pop();
    const after=clause.slice(end);
    return /\b(?:not|never|no|don['’]t|without|avoid|ignore|exclude|excluding|niet|geen|zonder|negeer|vermijd\w*|nicht|kein\w*|ohne|ignorier\w*|vermeid\w*)\b[^,;.!?]{0,40}$/.test(before)
      ||/^\s*(?:(?:is|are|ist|zijn|wordt)\s+)?(?:not requested|excluded|uitsluiten|niet gewenst|ausschliessen|nicht gesucht|does not count|doesn['’]t count|do not count|is insufficient|irrelevant|insufficient|telt niet|onvoldoende|zahlen nicht|zahlt nicht|irrelevant)\b/.test(after);
  }
  function parsePlanningExecutionState(value) {
    const query=planningText(value),states=[];
    const notStarted=/\b(?:still unbuilt|unbuilt|never built|not (?:yet )?(?:built|constructed|realized)|not built yet|yet to be built|(?:construction|building works?|work)\s+(?:(?:has|have|had|is|was)\s+)?(?:still\s+)?(?:not|never)\s+(?:yet\s+)?(?:started|begun|commenced)|(?:construction|building works?|work)\s+(?:hasn['’]t|haven['’]t)\s+(?:yet\s+)?(?:started|begun|commenced)|nog niet (?:gebouwd|gerealiseerd)|nog onbebouwd|(?:bouw|bouwwerkzaamheden)\s+(?:(?:is|zijn|was|waren)\s+)?(?:nog\s+)?niet\s+(?:gestart|begonnen|aangevangen)|noch (?:nicht (?:gebaut|bebaut|errichtet|realisiert|umgesetzt)\w*|unbebaut)|(?:bau|bauarbeiten)\s+(?:(?:hat|haben|ist|sind|wurde|wurden)\s+)?(?:noch\s+)?nicht\s+(?:begonnen|gestartet)|baubeginn\s+(?:steht\s+)?(?:noch\s+)?aus)\b/g;
    const started=/\b(?:(?:construction|building works?|work)\s+(?:(?:has|have|had|is|was)\s+)?(?:already\s+)?(?:started|begun|commenced)|(?:bouw|bouwwerkzaamheden)\s+(?:(?:is|zijn|was|waren)\s+)?(?:al\s+|reeds\s+)?(?:gestart|begonnen|aangevangen)|(?:bau|bauarbeiten)\s+(?:(?:hat|haben|ist|sind|wurde|wurden)\s+)?(?:bereits\s+|schon\s+)?(?:begonnen|gestartet))\b/g;
    for(const sentence of query.split(/[;!?\n]|\.(?!\d)/))for(const [pattern,state] of [[notStarted,'not_started'],[started,'started']])for(const match of sentence.matchAll(pattern)) {
      const before=sentence.slice(0,match.index);
      if(/\b(?:ignore|do not check|don['’]t check|not interested in|negeer|niet controleren|nicht prufen|ignorier\w*)\b[^,;.!?]{0,40}$/.test(before))continue;
      const negative=negatedPlanningMatch(sentence,match.index,match.index+match[0].length)
        ||/\b(?:exclude|excluding|avoid|zonder|vermijd\w*|ohne|vermeid\w*)\b[^;.!?]{0,80}\b(?:and|en|und)\s*$/.test(before);
      states.push(negative?(state==='started'?'not_started':'started'):state);
    }
    // Conflicting execution wording cannot establish a not-started criterion.
    return states.includes('started')?'started':states.includes('not_started')?'not_started':null;
  }
  function parsePlanningIntent(value) {
    const query=planningText(value),intent=emptyPlanningIntent();let hasGrantedProject=false;
    const addCheck=check=>{if(!intent.checks.includes(check))intent.checks.push(check);};
    const addition=new RegExp('\\b(?:(?:additional|extra|another|further|one more|bijkomende|aanvullende|zusatzliche\\w*|weitere\\w*)\\s+'+storeyUnit+'|(?:one|two|three|1|2|3|een|twee|drie|ein(?:e[nm]?)?|zwei|drei)\\s+(?:additional|extra|more|zusatzliche\\w*|weitere\\w*)\\s+'+storeyUnit+'|(?:add(?:ing)?|build(?:ing)?|construct(?:ing)?|put(?:ting)?)\\s+(?:(?:a|an|the|one|two|three|1|2|3|second|2nd|third|3rd|extra|additional|another)\\s+){0,3}'+storeyUnit+'|(?:een\\s+)?(?:tweede|derde|extra)\\s+(?:bouwlaag|verdieping)\\s+(?:bouwen|toevoegen|erop|erbij)|(?:ein(?:e[nm]?)?\\s+)?(?:zweite\\w*|dritte\\w*)\\s+(?:geschoss|stockwerk|etage)\\s+(?:bauen|aufsetzen|hinzufugen)|(?:bouwlaag|verdieping|geschoss|stockwerk|etage)\\s+(?:toevoegen|erbij|extra|hinzufugen|hinzufuegen|aufsetzen)|(?:roof\\s*top|roof|vertical)\\s+(?:extensions?|additions?)|dachaufbau\\w*|dachaufstock\\w*|aufstock\\w*|aufzustocken|aufgestockt\\w*|optop\\w*|opgetopt|dakopbouw\\w*)\\b','g');
    const height=/\b(?:building heights?|height limits? for (?:the |this )?building|bouwhoogte\w*|gebaudehohe\w*|gebaeudehoehe\w*|bauhohe\w*|geschosszahl\w*|aantal bouwlagen|number of (?:storeys|stories|floors))\b/g;
    const permit=/\b(?:permits?|planning permission|building permission|site-specific grant|(?:bouw|woningbouw)?vergunning\w*|vergund\w*|genehmigung\w*|baugenehmigung\w*|baubewilligung\w*)\b/;
    const nearby=/\b(?:nearby|near me|next door|in the (?:area|neighbou?rhood)|surrounding neighbou?rhood|precedents?|precedent\w*|in de buurt|in de omgeving|nabij|vergelijkbare|in der nahe|umgebung|ahnliche|prazedenz\w*)\b/;
    for(const clause of query.split(/[;!?\n]|\.(?!\d)|\b(?:but|aber|maar)\b/)) {
      for(const match of clause.matchAll(addition)) {
        if(negatedPlanningMatch(clause,match.index,match.index+match[0].length))continue;
        // A numbered apartment and another site's precedent do not request an
        // extension to the searched building itself.
        if(/^\s*(?:apartment|flat|wohnung|appartement)\b/.test(clause.slice(match.index+match[0].length)))continue;
        if(/\b(?:precedents?|examples?|voorbeelden|prazedenz\w*|beispiele)\b/.test(clause.slice(0,match.index)))continue;
        intent.project='additional_storey';addCheck('building_height');
        const total=match[0].match(/\b(second|2nd|tweede|zweite\w*|third|3rd|derde|dritte\w*)\s+(?:storey|story|level|floor|bouwlaag|geschoss)\b/);
        const count=match[0].match(new RegExp('\\b(one|two|three|1|2|3|een|twee|drie|ein(?:e[nm]?)?|zwei|drei)\\s+(?:(?:additional|extra|more|zusatzliche\\w*|weitere\\w*)\\s+)?'+storeyUnit+'\\b'));
        if(total)intent.targetStoreys=/^(?:third|3rd|derde|dritte)/.test(total[1])?3:2;
        else if(count)intent.addedStoreys=planningNumber(count[1]);
        else if(/\b(?:a|an|another|one more|extra|additional|further|bijkomende|aanvullende|zusatzliche\w*|weitere\w*)\s+(?:storey|story|floor|level|bouwlaag|verdieping|geschoss|stockwerk|etage)\b/.test(match[0]))intent.addedStoreys=1;
      }
      const total=clause.match(new RegExp('\\b(?:total of|in totaal|insgesamt|totaal)\\s+(one|two|three|four|five|een|twee|drie|ein|zwei|drei|\\d{1,3})\\s+'+storeyUnit+'\\b'));
      if(total&&!/\b(?:new[- ](?:houses?|homes?|housing|buildings?)|nieuw(?:e)? (?:woning\w*|woonhuis|woongebouw)|neue\w* (?:haus\w*|wohnhaus\w*|wohngebaude\w*))\b/.test(clause)&&!negatedPlanningMatch(clause,total.index,total.index+total[0].length)
        &&(intent.project==='additional_storey'||/\b(?:houses?|homes?|woningen|woonhuizen|wohnhaus\w*|wohnhauser\w*|hauser)\b/.test(clause)&&/\b(?:build|extend|bauen|erweitern|bouwen)\b/.test(clause))) {
        intent.project='additional_storey';intent.targetStoreys=planningNumber(total[1]);intent.addedStoreys=null;addCheck('building_height');
      }
      for(const match of clause.matchAll(height))if(!negatedPlanningMatch(clause,match.index,match.index+match[0].length))addCheck('building_height');
      const permitMatch=clause.match(permit);
      if(permitMatch&&!negatedPlanningMatch(clause,permitMatch.index,permitMatch.index+permitMatch[0].length))addCheck('permit');
      if(nearby.test(clause)&&(permit.test(clause)||/\b(?:precedents?|voorbeelden|prazedenz\w*|beispiele)\b/.test(clause)||intent.project==='additional_storey'&&/\b(?:granted|approved|verleend\w*|vergund\w*|genehmigt\w*|erteilt\w*)\b/.test(clause))) {
        const match=clause.match(nearby);
        if(!negatedPlanningMatch(clause,match.index,match.index+match[0].length)){addCheck('nearby_precedents');addCheck('permit');}
      }
      const vacantMatch=clause.match(/\b(?:vacant|unbuilt|empty|undeveloped|onbebouwd\w*|lege?|unbebaut\w*|unerschlossen\w*)\b/);
      const vacant=!!vacantMatch&&!negatedPlanningMatch(clause,vacantMatch.index,vacantMatch.index+vacantMatch[0].length);
      const land=/\b(?:land|plots?|parcels?|lots?|sites?|(?:bouw|woon)?kavels?|(?:woon)?percelen|(?:woon)?perceel|terreinen|(?:bouw)?grond|baugrund\w*|(?:wohn)?grundstuck\w*|flachen)\b/.test(clause);
      const development=/\b(?:developable|buildable|building land|building plots?|for (?:new )?(?:building|construction)|to build|for development|bouwgrond|bouwkavels?|bebouwbaar\w*|om te bouwen|baugrund\w*|bebaubar\w*|zum (?:bauen|bebauen)|bebauen)\b/;
      const buildMatch=clause.match(development);
      if(intent.project==='none'&&buildMatch&&(!vacant||land)&&!negatedPlanningMatch(clause,buildMatch.index,buildMatch.index+buildMatch[0].length))intent.project='new_build';
      if(intent.project==='none'&&vacant&&land&&(permit.test(clause)||/\b(?:new housing|housing|woningbouw|woonpercelen|woonkavels|wohngrundstuck\w*)\b/.test(clause)))intent.project='new_build';
      const newHouse=clause.match(/\b(?:new[- ](?:houses?|homes?|housing|residential buildings?)|nieuw(?:e)? (?:woning\w*|woonhuis|woongebouw)|neue\w* (?:haus\w*|wohnhaus\w*|wohngebaude\w*))\b/);
      if(intent.project==='none'&&newHouse&&!negatedPlanningMatch(clause,newHouse.index,newHouse.index+newHouse[0].length)
        &&(permit.test(clause)||land&&(vacant||/\b(?:may|can|allowed|built|build|building|bouwen|gebouwd|mag|mogen|errichtet|bauen|gebaut|darf|durfen)\b/.test(clause))))intent.project='new_build';
    }
    // "Granted but still unbuilt" joins two required facts across a contrast.
    // Keep that relationship within one sentence, including its negations.
    for(const sentence of query.split(/[;!?\n]|\.(?!\d)/)) {
      const granted=sentence.match(/\b(?:granted|approved|site-specific grant|verleend\w*|vergund\w*|genehmigt\w*|erteilt\w*|bewilligt\w*)\b/);
      const execution=parsePlanningExecutionState(sentence);
      if(granted&&!negatedPlanningMatch(sentence,granted.index,granted.index+granted[0].length))hasGrantedProject=true;
      if(granted&&execution==='not_started'&&!negatedPlanningMatch(sentence,granted.index,granted.index+granted[0].length)){
        addCheck('granted_unbuilt');addCheck('permit');
        if(intent.project==='none'&&/\b(?:housing plots?|new (?:housing|houses?|homes?)|nieuw(?:e)? woning\w*|neue\w* (?:haus\w*|wohnhaus\w*)|woningbouw|woonpercelen|woonkavels|wohngrundstuck\w*)\b/.test(sentence))intent.project='new_build';
      }
      const vacant=sentence.match(/\b(?:vacant|unbuilt|empty|undeveloped|onbebouwd\w*|unbebaut\w*)\b/);
      if(intent.project==='new_build'&&granted&&vacant&&execution!=='started'&&!nearby.test(sentence)
        &&!negatedPlanningMatch(sentence,granted.index,granted.index+granted[0].length)&&!negatedPlanningMatch(sentence,vacant.index,vacant.index+vacant[0].length)){addCheck('granted_unbuilt');addCheck('permit');}
    }
    const execution=parsePlanningExecutionState(query);
    if(intent.project==='new_build')intent.targetStoreys=newBuildTotal(query);
    if(intent.project==='new_build'&&hasGrantedProject&&execution==='not_started'&&!intent.checks.includes('nearby_precedents')){addCheck('granted_unbuilt');addCheck('permit');}
    if(execution==='started')intent.checks=intent.checks.filter(check=>check!=='granted_unbuilt');
    if(intent.project==='additional_storey'&&/\b(?:allowed|permitted|granted|approved|legally|permission|may (?:build|add|extend)|erlaub\w*|zulassig\w*|genehmigt\w*|erteilt\w*|darf|vergund\w*|toegestaan|mag|mogen)\b/.test(query))addCheck('permit');
    return cleanPlanningIntent(intent);
  }
  function resolvePlanningIntent(raw,query) {
    const intent=cleanPlanningIntent(raw),parsed=parsePlanningIntent(query);
    if(intent.project==='none')intent.project=parsed.project;
    intent.checks=[...new Set([...intent.checks,...parsed.checks])];
    if(intent.project==='additional_storey'&&intent.targetStoreys===null&&intent.addedStoreys===null){intent.targetStoreys=parsed.targetStoreys;intent.addedStoreys=parsed.addedStoreys;}
    if(intent.project==='new_build'&&intent.targetStoreys===null)intent.targetStoreys=parsed.project==='new_build'?parsed.targetStoreys:newBuildTotal(query);
    return cleanPlanningIntent(intent);
  }
  function requestsBuildingHeightReview(value) {return parsePlanningIntent(value).checks.includes('building_height');}
  const api={kinds,defaults,emptyRules,cleanRules,parseProximityIntent,applyFeatureProximity,isNonHousingProposal,hasExplicitVacancy,requestsSpecificWater,campingExclusions,withoutCampingMentions,asksForExistingBuilding,parseDistanceRules,resolveRules,emptySiteCriteria,cleanSiteCriteria,siteCriteriaErrors,parseSiteCriteria,resolveSiteCriteria,soilClasses,emptyEnvironmentCriteria,cleanEnvironmentCriteria,environmentCriteriaErrors,parseEnvironmentCriteria,resolveEnvironmentCriteria,hasUnsupportedAlternatives,parseExclusions,haversine,geometryDistance,nearest,checkDistance,resultKey,queryLocation,emptyPlanningIntent,cleanPlanningIntent,parsePlanningExecutionState,parsePlanningIntent,resolvePlanningIntent,requestsBuildingHeightReview};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PlanViewSearchCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
