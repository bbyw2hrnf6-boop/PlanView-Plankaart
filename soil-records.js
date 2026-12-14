/* BRO SLD publishes legal decisions and mapped areas submitted by authorities. */
(() => {
  'use strict';
  const endpoint = 'https://service.pdok.nl/tno/bro-overheidsbesluit-bodemverontreiniging/wms/v1_0';
  const registry = 'https://www.pdok.nl/-/nieuwe-bro-dataset-overheidsbesluit-bodemverontreiniging-sld-bij-pdok-beschikbaar';
  const tr = (en,nl,de) => ({nl,de}[document.documentElement.lang] || en);
  const categories = [
    ['sld_contaminated_area','Recorded contamination area','Geregistreerd verontreinigd gebied','Registrierte Verunreinigungsfläche'],
    ['sld_handled_area','Treated area','Aangepakt gebied','Sanierte oder behandelte Fläche'],
    ['sld_aftercare_area','Aftercare area','Nazorggebied','Nachsorgefläche'],
    ['sld_soil_location','Soil decision site','Bodemlocatie','Standort eines Bodenbescheids']
  ];

  function render(selected) {
    if (state.selected !== selected) return;
    const summary = document.querySelector('#detail-content .detail-section[data-pv-tab="summary"]:not(.pv-location-context)');
    if (!summary) return;
    const old = summary.querySelector('#pv-soil-records');
    const section = document.createElement('section');
    section.id = 'pv-soil-records';
    const add = (tag, label) => {
      const el = document.createElement(tag);
      el.textContent = label;
      section.append(el);
      return el;
    };
    add('h3',tr('Soil contamination records','Dossiers bodemverontreiniging','Amtliche Altlastenregister'));
    const result = selected.soilDecisions;
    const hits = result?.some(row => row.count > 0);
    const partial = result?.some(row => row.count === null);
    const message = selected.soilRecordsBusy ? tr('Checking BRO SLD…','BRO SLD wordt bevraagd…','BRO SLD wird abgefragt…') :
      !result ? tr('Check the Dutch register of soil decisions at this point.','Raadpleeg het Nederlandse register van bodembesluiten op dit punt.','Niederländische Bodenbescheide am gewählten Kartenpunkt abrufen.') :
      hits ? tr('A soil decision overlaps the mapped point.','Een bodembesluit overlapt het kaartpunt.','Ein Bodenbescheid überdeckt den Kartenpunkt.') :
      partial ? tr('Register check incomplete.','Registercontrole onvolledig.','Registerprüfung unvollständig.') :
      tr('No registered area returned at this point.','Geen geregistreerd gebied gevonden op dit punt.','Am Prüfpunkt wurde keine registrierte Fläche gefunden.');
    const status = add('p',message);
    status.className = 'pv-soil-state';
    status.setAttribute('role','status');
    if (result) {
      const details = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = tr('Source results','Bronresultaten','Quellenergebnisse') + ' · BRO SLD / PDOK';
      details.append(title);
      const list = document.createElement('ul');
      result.forEach(({count,records}, index) => {
        const [layer,...labels] = categories[index];
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = featureUrl(endpoint,layer,selected.point);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = tr(...labels);
        li.append(a, ' · ', count === null ? tr('Unavailable','Niet beschikbaar','Nicht verfügbar') : String(count));
        for (const record of records || []) {
          const info = document.createElement('small');
          const medium = {
            grondwater:tr('groundwater','grondwater','Grundwasser'),
            grond:tr('soil','grond','Boden')
          }[record.compartment] || record.compartment;
          const values = [medium, record.activityEndDate && tr('Treatment ended ','Aanpak afgerond ','Behandlung abgeschlossen ') + record.activityEndDate,
            record.dossierIdLocalAuthority && tr('Municipal file ','Gemeentedossier ','Kommunale Akte ') + record.dossierIdLocalAuthority].filter(Boolean);
          if (values.length) {info.textContent=values.join(' · ');li.append(info);}
        }
        list.append(li);
      });
      details.append(list); section.append(details);
      add('p',tr('Coverage is growing. For present-day soil quality or a full parcel history, request the municipal soil file.','De dekking groeit. Vraag het gemeentelijke bodemdossier op voor actuele bodemkwaliteit of de geschiedenis van het hele perceel.','Die Datenabdeckung wächst. Zur heutigen Bodenqualität und zur Historie des ganzen Grundstücks das kommunale Bodendossier anfordern.'));
      const a = add('a',tr('About the national register ↗','Over het landelijke register ↗','Zum nationalen Register ↗'));
      a.href=registry; a.target='_blank'; a.rel='noopener noreferrer';
    }
    const button=add('button',result ? tr('Refresh register','Register vernieuwen','Register aktualisieren') : tr('Check soil records','Bodemdossiers controleren','Altlasten prüfen'));
    button.type='button'; button.dataset.soilCheck=''; button.className='pv-button'; button.disabled=!!selected.soilRecordsBusy;
    button.onclick=()=>load(selected);
    if (old) old.replaceWith(section);
    else {
      const env = summary.querySelector('.pv-env-summary');
      if (env) env.after(section); else summary.append(section);
    }
  }
  async function load(selected) {
    if(selected.soilRecordsBusy) return;
    selected.soilRecordsBusy=true; render(selected);
    try {
      const results = await Promise.allSettled(categories.map(([layer]) => fetchFeatures(endpoint,layer,selected.point,selected.signal)));
      if (state.selected !== selected || selected.signal?.aborted) return;
      selected.soilDecisions=results.map(row=>row.status==='fulfilled'
        ? {count:row.value.length,records:row.value.map(feature=>feature.properties || {})}
        : {count:null,records:[]});
    } finally {
      selected.soilRecordsBusy=false; render(selected);
    }
  }
  const original=renderDetails;
  renderDetails=function(){original();if(state.selected)render(state.selected);};
  window.addEventListener('planview-environment-updated',()=>{if(state.selected)render(state.selected);});
  window.addEventListener('planview-language-change',()=>{if(state.selected)render(state.selected);});
})();
