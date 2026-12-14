const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assess,requestedUse}=require('../new-build-rules');
const point={lat:50.85,lng:5.69},plan='NL.IMRO.fixture';
const source=(text,extra={})=>({id:'/akn/nl/act/gm0001/2026/test#article',documentId:'/akn/nl/act/gm0001/2026/test',article:'Bouwregels',documentTitle:'Omgevingsplan',text,applicability:'point',scope:'specific-area',legalRuleKinds:['regelsVoorIedereen'],url:'https://omgevingswet.overheid.nl/regels-op-de-kaart/',...extra});
const response=(sources,extra={})=>({sources,coverage:{complete:false,warnings:[]},...extra});
const candidate={point,sourceId:plan,envelopeGeometry:{type:'Polygon',coordinates:[]},envelopeComplete:true};
const options={query:'Build a new house',planningIntent:{project:'new_build',targetStoreys:null},contains:()=>true};

test('requested use distinguishes a dwelling from an unverified main-building role',()=>{
  assert.equal(requestedUse('build a house'),'dwelling');assert.equal(requestedUse('een woning bouwen'),'dwelling');
  assert.equal(requestedUse('ein Wohnhaus bauen'),'dwelling');assert.equal(requestedUse('hoofdgebouw bouwen'),'main_building');
  assert.equal(requestedUse('construct a building'),'building');
});

test('an explicit current point-scoped new-dwelling ban yields a grounded clause conflict',()=>{
  for(const text of ['Het bouwen van nieuwe woningen is niet toegestaan.','Nieuwe woningen mogen niet worden gebouwd.','Nieuwbouw van woningen is verboden.','Een nieuwe woning mag niet worden gebouwd.']){
    const result=assess(response([source(text)]),candidate,options);
    assert.equal(result.status,'blocked',text);assert.equal(result.basis,'explicit-clause');
    assert.equal(result.findings[0].quote,text);assert.ok(result.findings[0].sourceId);assert.ok(result.uncertainties.includes('other_building_requirements_unassessed'));
  }
  const existing=assess(response([source('Uitsluitend bestaande woningen zijn toegestaan.')]),candidate,options);
  assert.equal(existing.status,'unknown','legal existing status can include definitions and prior rights not established by BAG absence');
});

test('conditional, cross-referenced, broad or unmatched bans remain unknown',()=>{
  const text='Nieuwe woningen zijn niet toegestaan.';
  for(const extra of [{applicability:'document-context'},{scope:'authority-wide'},{legalRuleKinds:['instructieregels']},{conditions:['Binnen de specifieke aanduiding.']},{internalReferences:['art_4']},{externalReferences:['other-law']},{id:''},{excerpt:true}])assert.equal(assess(response([source(text,extra)]),candidate,options).status,'unknown',JSON.stringify(extra));
  for(const quote of ['Nieuwe woningen zijn niet toegestaan, tenzij een uitzondering geldt.','Nieuwe woningen mogen worden gebouwd als aan de voorwaarden wordt voldaan.'])assert.equal(assess(response([source(quote)]),candidate,options).status,'unknown');
});

test('purpose, dimensional, address, time and later-sentence qualifications cannot become blanket permission or bans',()=>{
  const cases=[
    'Nieuwe woningen mogen uitsluitend worden gebouwd voor de huisvesting van ouderen.',
    'Het bouwen van nieuwe woningen met meer dan drie bouwlagen is niet toegestaan.',
    'Nieuwe woningen mogen alleen op de hierna genoemde adressen worden gebouwd.',
    'Nieuwbouw van woningen is verboden na 22.00 uur.',
    'Nieuwe woningen mogen worden gebouwd. Dit geldt uitsluitend voor vervangende nieuwbouw.'
  ];
  for(const text of cases){
    const result=assess(response([source(text)]),candidate,options);
    assert.equal(result.status,'unknown',text);assert.ok(result.findings.length>0,text);
    assert.ok(result.findings.every(finding=>finding.status==='unknown'),text);
  }
  const dimensionQualified=assess(response([source('Nieuwe woningen mogen worden gebouwd.\nEr zijn maximaal 2 bouwlagen toegestaan voor studentenhuisvesting.')]),candidate,{...options,planningIntent:{targetStoreys:3}});
  assert.equal(dimensionQualified.status,'unknown');assert.equal(dimensionQualified.dimensions.maxStoreys,null);
  const laterQualifier=assess(response([source('Nieuwe woningen mogen worden gebouwd.\nEr zijn maximaal 2 bouwlagen toegestaan. Dit geldt uitsluitend voor vervangende nieuwbouw.')]),candidate,{...options,planningIntent:{targetStoreys:3}});
  assert.equal(laterQualifier.status,'unknown');assert.equal(laterQualifier.dimensions.maxStoreys,null);
});

test('a building-envelope clause requires observed point containment and a link to that exact plan or location',()=>{
  const text='Woningen mogen uitsluitend binnen het bouwvlak worden gebouwd.';
  const noLink=assess(response([source(text)]),candidate,options);
  assert.equal(noLink.status,'unknown');assert.ok(noLink.findings[0].reasons.includes('envelope_plan_link_unverified'));
  const linked=source(text,{planId:plan});
  const inside=assess(response([linked]),candidate,options);
  assert.equal(inside.status,'supported');assert.equal(inside.findings[0].kind,'envelope-condition');
  assert.ok(inside.findings[0].reasons.includes('point_inside_linked_envelope'));
  const outside=assess(response([linked]),candidate,{...options,contains:()=>false});
  assert.equal(outside.status,'blocked');
  assert.equal(assess(response([linked]),{...candidate,envelopeComplete:false},{...options,contains:()=>false}).status,'unknown');
  assert.equal(assess(response([linked]),{point,sourceId:plan,parcelEvidence:{envelope:{areaM2:200,complete:true}}},options).status,'unknown','parcel intersection area alone is not point containment');
});

test('a ban within the envelope is never turned into permission by observing that the point is inside',()=>{
  const insideBan=source('Binnen het bouwvlak zijn nieuwe woningen niet toegestaan.',{planId:plan});
  assert.equal(assess(response([insideBan]),candidate,options).status,'blocked');
  assert.equal(assess(response([insideBan]),candidate,{...options,contains:()=>false}).status,'unknown');
  const outsideBan=source('Buiten het bouwvlak mogen geen woningen worden gebouwd.',{planId:plan});
  assert.equal(assess(response([outsideBan]),candidate,options).status,'unknown');
  assert.equal(assess(response([outsideBan]),candidate,{...options,contains:()=>false}).status,'blocked');
});

test('unverified main-building, annex and non-building roles cannot establish a dwelling clause match',()=>{
  for(const text of ['Hoofdgebouwen mogen uitsluitend binnen het bouwvlak worden gebouwd.','Bijgebouwen mogen worden gebouwd.','Bouwwerken, geen gebouwen zijnde, mogen worden opgericht.'])assert.equal(assess(response([source(text,{planId:plan})]),candidate,options).status,'unknown',text);
  const main=assess(response([source('Hoofdgebouwen mogen uitsluitend binnen het bouwvlak worden gebouwd.',{planId:plan})]),candidate,{...options,query:'Een hoofdgebouw bouwen'});
  assert.equal(main.status,'supported');
});

test('opposing explicit point clauses are a conflict requiring review',()=>{
  const result=assess(response([source('Nieuwe woningen zijn toegestaan.'),source('Nieuwe woningen zijn niet toegestaan.',{id:'other'})]),candidate,options);
  assert.equal(result.status,'unknown');assert.ok(result.reasons.includes('conflicting_point_rules'));
});

test('land-use context and dimension-only passages do not establish construction rights',()=>{
  for(const text of ['De gronden zijn bestemd voor wonen.','Het maximum aantal woningen bedraagt 1.','Er zijn maximaal 2 bouwlagen toegestaan.']){
    const result=assess(response([source(text)]),candidate,options);assert.equal(result.status,'unknown',text);
    assert.ok(result.reasons.includes('no_explicit_construction_clause'));
  }
});

test('explicit dwelling dimensions are interpreted precisely and constrain a requested total count',()=>{
  const text='Nieuwe woningen mogen worden gebouwd.\nHet maximum aantal bouwlagen voor woningen bedraagt 2.\nDe bouwhoogte bedraagt maximaal 10 m boven peil.';
  // Use the ordinary explicit maximum grammar, preserving the dwelling context.
  const a=source('Nieuwe woningen mogen worden gebouwd.\nEr zijn maximaal 2 bouwlagen toegestaan.',{title:'Woningen'});
  const two=assess(response([a]),candidate,{...options,planningIntent:{project:'new_build',targetStoreys:2}});
  assert.equal(two.status,'supported');assert.equal(two.dimensions.maxStoreys,2);assert.equal(two.dimensions.assessment.status,'supported');
  const three=assess(response([a]),candidate,{...options,planningIntent:{project:'new_build',targetStoreys:3}});
  assert.equal(three.status,'blocked');assert.ok(three.reasons.includes('requested_dimension_exceeds_explicit_limit'));
  const noCount=assess(response([source(text)]),candidate,{...options,planningIntent:{project:'new_build',targetStoreys:2}});
  assert.equal(noCount.status,'unknown');assert.ok(noCount.reasons.includes('requested_dimension_unconfirmed'));
  const height=noCount.dimensions.rows.find(row=>row.kind==='height');assert.equal(height.reference,'peil');assert.equal(height.value,10);
});

test('floor definitions, exceptions, empty sources and truncation remain explicit uncertainty',()=>{
  const result=assess(response([source('Nieuwe woningen mogen worden gebouwd. Er zijn maximaal 2 verdiepingen toegestaan.')]),candidate,{...options,planningIntent:{targetStoreys:2}});
  assert.equal(result.status,'unknown');assert.equal(result.dimensions.maxStoreys,null);
  const none=assess(response([]),candidate,options);assert.equal(none.status,'unknown');assert.equal(none.findings.length,0);
  const long=assess(response([source('Nieuwe woningen mogen worden gebouwd. '+'Andere tekst. '.repeat(1800))]),candidate,options);
  assert.equal(long.status,'unknown');assert.ok(long.findings[0].reasons.includes('source_text_bounded'));
});
