/* Layout preferences only. Map engines, search state and account access have their own owners. */
(() => {
  const storageKey = 'planview.workspace.layout.v1';
  const $ = id => document.getElementById(id);
  const tr = (en, nl, de) => ({nl, de}[document.documentElement.lang] || en);
  const layouts = {
    team: {
      name: ['Team','Team','Team'],
      description: ["Read maps and source evidence as chapters in a planning dossier.", "Lees kaart en bronmateriaal per hoofdstuk in een plandossier.", "Karte und Quellen kapitelweise in einer Planungsakte prüfen."]
    },
    atlas: {
      name: ['Atlas','Atlas','Atlas'],
      description: ["Browse locations in a photo catalogue linked to the map.", "Verken locaties in een fotocatalogus naast de kaart.", "Orte in einem bebilderten Katalog neben der Karte entdecken."]
    },
    studio: {
      name: ['Studio','Studio','Studio'],
      description: ["Run commands and screen sites in a GIS workbench.", "Werk met opdrachten en een locatieregister in een GIS-werkbank.", "Standorte mit Befehlen und Ergebnistabelle am GIS-Arbeitsplatz untersuchen."]
    },
    focus: {
      name: ['Focus','Focus','Fokus'],
      description: ["Explore a full map with a glass dock and one task sheet.", "Gebruik de schermvullende kaart met een glazen dock en één taakblad.", "Auf der Vollbildkarte mit Glas-Dock und einem Aufgabenblatt arbeiten."]
    }
  };
  const resolveLayout = value => Object.hasOwn(layouts, value) ? value : 'team';
  let initialLayout;
  try { initialLayout = localStorage.getItem(storageKey); } catch {}
  document.body.dataset.mapLayout = resolveLayout(initialLayout);

  function setPalette(open) {
    document.body.dataset.focusTools = open ? 'open' : 'closed';
    $('focus-tools-toggle').setAttribute('aria-expanded', String(open));
  }

  function syncSelection() {
    const active = document.body.dataset.mapLayout;
    $('map-layout-brand').textContent = tr(...layouts[active].name);
    document.querySelectorAll('#map-layout-choices input').forEach(input => {
      input.checked = input.value === active;
    });
  }

  function applyLayout(value, save) {
    const layout = resolveLayout(value);
    document.body.dataset.mapLayout = layout;
    if (save) {
      try { localStorage.setItem(storageKey, layout); } catch {}
    }
    setPalette(false);
    syncSelection();
  }

  function mount() {
    const group = document.createElement('fieldset');
    group.id = 'map-layout-choices';
    group.innerHTML = '<legend></legend><div class="map-layout-options"></div>';
    for (const key of Object.keys(layouts)) {
      const label = document.createElement('label');
      label.className = 'map-layout-option';
      label.innerHTML = `<input type="radio" name="map-layout" value="${key}" data-map-layout="${key}"><span class="layout-sketch sketch-${key}" aria-hidden="true"><i></i><i></i><i></i></span><span class="map-layout-copy"><strong></strong><small></small></span>`;
      group.lastElementChild.append(label);
    }
    group.addEventListener('change', event => {
      if (event.target.name === 'map-layout') applyLayout(event.target.value, true);
    });
    $('workspace-appearance').prepend(group);

    const plan = document.createElement('section');
    plan.className = 'map-subscription-preview';
    plan.innerHTML = '<h3></h3><p></p><dl><div><dt></dt><dd></dd></div><div><dt></dt><dd></dd></div></dl><p class="subscription-availability"></p><button class="subscription-book" type="button" disabled></button>';
    const subscription = window.PlanViewSettings.registerTab('subscription', '', plan);
    const brand = document.createElement('span');
    brand.id = 'map-layout-brand';
    brand.dataset.pvManaged = '';
    document.querySelector('.brand').append(brand);

    const paletteButton = document.createElement('button');
    paletteButton.id = 'focus-tools-toggle';
    paletteButton.type = 'button';
    paletteButton.dataset.pvManaged = '';
    paletteButton.setAttribute('aria-controls','pv-toolbar');
    paletteButton.innerHTML = icon('layers2') + '<span></span>' + icon('chevron-down');
    const toolbar = $('pv-toolbar');
    toolbar.before(paletteButton);
    paletteButton.addEventListener('click', () => setPalette(paletteButton.getAttribute('aria-expanded') !== 'true'));
    toolbar.addEventListener('click', event => {
      if (document.body.dataset.focusTools === 'open' && event.target.closest('button, a')) {
        setPalette(false);
        if (toolbar.contains(document.activeElement)) paletteButton.focus();
      }
    });
    document.addEventListener('pointerdown', event => {
      if (document.body.dataset.focusTools === 'open' && !toolbar.contains(event.target) && !paletteButton.contains(event.target)) setPalette(false);
    });
    document.addEventListener('focusin', event => {
      if (document.body.dataset.focusTools === 'open' && !toolbar.contains(event.target) && !paletteButton.contains(event.target)) setPalette(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.body.dataset.focusTools === 'open') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setPalette(false);
        paletteButton.focus();
      }
    }, true);
    function translate() {
      group.querySelector('legend').textContent = tr('Map workspace','Kaartwerkruimte','Kartenansicht');
      group.querySelectorAll('label').forEach(label => {
        const entry = layouts[label.querySelector('input').value];
        label.querySelector('strong').textContent = tr(...entry.name);
        label.querySelector('small').textContent = tr(...entry.description);
      });
      subscription.button.textContent = tr('Subscription','Abonnement','Abonnement');
      const scope = document.body.dataset.accountScope || 'local';
      const exempt = ['admin','tester','member'].includes(scope);
      const active = scope === 'trial';
      const title = exempt ? tr('Your account access','Je accounttoegang','Dein Kontozugang') :
        active ? tr('Your Google trial','Je Google-proefperiode','Deine Google-Testphase') :
        tr('Google trial','Google-proefperiode','Google-Testphase');
      plan.querySelector('h3').textContent = title;
      const copy = {
        admin:tr('Your administrator account has permanent access and is exempt from subscriptions.','Je beheerdersaccount heeft permanente toegang en is vrijgesteld van abonnementen.','Dein Administratorkonto hat dauerhaften Zugang und ist vom Abonnement ausgenommen.'),
        tester:tr('Your existing test account keeps its independent allowance of 150 AI searches per week.','Je bestaande testaccount behoudt zijn eigen tegoed van 150 AI-zoekopdrachten per week.','Dein bestehendes Testkonto behält sein eigenes Kontingent von 150 KI-Suchen pro Woche.'),
        member:tr('Your approved account keeps its existing access.','Je vrijgegeven account behoudt de bestaande toegang.','Dein freigeschaltetes Konto behält seinen bisherigen Zugang.')
      };
      plan.querySelector('p').textContent = copy[scope] || tr('New Google accounts get 30 days to explore Planview.','Nieuwe Google-accounts krijgen 30 dagen om Planview te verkennen.','Für neue Google-Konten beginnt eine 30-tägige Testphase.');
      plan.querySelector('dl').hidden = exempt;
      plan.querySelector('.subscription-availability').hidden = exempt;
      plan.querySelector('.subscription-book').hidden = exempt;
      const [period,limit] = plan.querySelectorAll('dt');
      const [periodValue,limitValue] = plan.querySelectorAll('dd');
      period.textContent = active ? tr('Trial ends','Einde proefperiode','Ende der Testphase') : tr('Free trial','Gratis proefperiode','Kostenlose Testphase');
      const expiry = Date.parse(document.body.dataset.trialEndsAt);
      periodValue.textContent = active && Number.isFinite(expiry) ? new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium'}).format(expiry) : tr('30 days','30 dagen','30 Tage');
      limit.textContent = tr('Daily allowance','Dagelijks tegoed','Tageskontingent');
      limitValue.textContent = tr('5 AI searches','5 AI-zoekopdrachten','5 KI-Suchen');
      plan.querySelector('.subscription-availability').textContent = tr('AI searches renew at midnight in Amsterdam. Access ends after the trial. Paid plans are coming soon.','AI-tegoed wordt om middernacht in Amsterdam vernieuwd. Toegang stopt na de proefperiode. Betaalde abonnementen volgen binnenkort.','Das KI-Kontingent erneuert sich um Mitternacht in Amsterdam. Der Zugang endet mit der Testphase. Bezahlabos folgen demnächst.');
      plan.querySelector('.subscription-book').textContent = tr('Subscribe · Coming soon', 'Abonnement afsluiten · Binnenkort', 'Abo buchen · Demnächst');
      paletteButton.querySelector('span').textContent = tr('Map tools','Kaartgereedschap','Kartenwerkzeuge');
      syncSelection();
    }
    translate();
    setPalette(false);
    window.addEventListener('planview-language-change', translate);
    window.addEventListener('planview-account-scope', translate);
    window.addEventListener('storage', event => {
      if (event.key === storageKey || event.key === null) applyLayout(event.newValue, false);
    });
  }
  window.addEventListener('planview-settings-ready', mount, {once:true});
})();
