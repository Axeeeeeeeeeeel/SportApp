/* Onglet Suivi : connexion à intervals.icu (lecture seule), import du profil et courbes. */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SPORTS = [['velo', 'Vélo'], ['trail', 'Trail'], ['autre', 'Autre']];

  // En mémoire seulement : rien de ce qui vient d'intervals.icu n'est écrit dans le stockage.
  var cache = { key: '', status: 'idle', data: null, errors: [] };
  var profileImport = { status: 'idle', values: null, choice: null, message: '' };
  var showSample = false;
  var generation = 0; // ignore les réponses arrivées après une déconnexion ou une actualisation

  function el(tag, className, text) { return root.App.el(tag, className, text); }
  function fmt(min) { return root.App.formatMinutes(min); }
  function round(x) { return String(Math.round(x)); }
  function signed(x) { var n = Math.round(x); return (n > 0 ? '+' : '') + n; }
  function shortDate(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

  function today() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function credentials() {
    var i = root.Store.get().intervals || {};
    return {
      athleteId: typeof i.athleteId === 'string' ? i.athleteId : '',
      apiKey: typeof i.apiKey === 'string' ? i.apiKey : ''
    };
  }

  function refreshIfVisible() {
    if (root.location.hash === '#suivi') root.App.refresh();
  }

  function button(id, label, className, onClick) {
    var b = el('button', className || 'btn', label);
    b.id = id;
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function card(title, sample, extraClass) {
    var section = el('section', 'card' + (extraClass ? ' ' + extraClass : ''));
    var heading = el('h2', 'card-title', title);
    if (sample) heading.appendChild(el('span', 'badge sample-badge', 'exemple'));
    section.appendChild(heading);
    return section;
  }

  function stat(label, value, rating) {
    var box = el('div', 'stat');
    box.appendChild(el('span', 'stat-label', label));
    box.appendChild(el('span', 'stat-value' + (rating ? ' zone-text z-' + rating.key : ''), value));
    if (rating) box.appendChild(root.Charts.chip(rating));
    return box;
  }

  // ---------- Chargement ----------

  function resetData() {
    generation++;
    cache = { key: '', status: 'idle', data: null, errors: [] };
    profileImport = { status: 'idle', values: null, choice: null, message: '' };
  }

  function load() {
    var c = credentials();
    var mine = ++generation;
    var now = today();
    // Un aperçu d'import en cours serait ignoré : on le remet au repos.
    if (profileImport.status === 'loading') profileImport = { status: 'idle', values: null, choice: null, message: '' };
    cache ={ key: c.athleteId + '|' + c.apiKey, status: 'loading', data: null, errors: [] };
    var requests;
    try {
      var client = root.Intervals.create(c);
      requests = [
        client.wellness(root.Analysis.addDays(now, -96), now),
        client.activities(root.Analysis.addDays(now, -90), now),
        client.powerCurve('90d'),
        client.paceCurve('90d')
      ];
    } catch (e) {
      cache.status = 'done';
      cache.errors = [e.message];
      return;
    }
    Promise.allSettled(requests).then(function (results) {
      if (mine !== generation) return;
      var errors = [];
      results.forEach(function (r) {
        var message = r.status === 'rejected' && (r.reason && r.reason.message || 'Erreur inattendue.');
        if (message && errors.indexOf(message) < 0) errors.push(message);
      });
      var value = function (i) { return results[i].status === 'fulfilled' ? results[i].value : null; };
      cache.status = 'done';
      cache.errors = errors;
      cache.data = { wellness: value(0), activities: value(1), power: value(2), pace: value(3) };
      refreshIfVisible();
    });
  }

  // ---------- Connexion ----------

  function inputField(id, label, type, placeholder) {
    var box = el('div', 'field');
    var l = el('label', '', label);
    l.htmlFor = id;
    var input = el('input');
    input.id = id;
    input.type = type;
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('autocapitalize', 'off');
    if (placeholder) input.placeholder = placeholder;
    box.appendChild(l);
    box.appendChild(input);
    return { box: box, input: input };
  }

  function loginCard() {
    var section = card('Relier mon compte intervals.icu');
    section.appendChild(el('p', '',
      'Une fois relié, tu retrouves ici ta forme, ta fatigue, ta charge et ta courbe de puissance. L\'application ne fait que lire : elle ne modifie rien sur ton compte.'));
    var help = el('p', 'meta', 'Ta clé API et ton identifiant se trouvent sur ');
    var link = el('a', '', 'intervals.icu/settings');
    link.href = 'https://intervals.icu/settings';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    help.appendChild(link);
    help.appendChild(root.document.createTextNode(', tout en bas, dans « Developer Settings ».'));
    section.appendChild(help);

    var form = el('form', 'row');
    var athlete = inputField('suivi-athlete', 'Identifiant athlète (facultatif)', 'text', 'ex. i12345');
    var key = inputField('suivi-cle', 'Clé API', 'password');
    var error = el('p', 'warn');
    error.setAttribute('role', 'alert');
    var submit = el('button', 'btn primary', 'Connecter');
    submit.id = 'suivi-connecter';
    submit.type = 'submit';
    form.appendChild(athlete.box);
    form.appendChild(key.box);
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var values = { athleteId: athlete.input.value.trim(), apiKey: key.input.value.trim() };
      try {
        root.Intervals.create(values); // valide le format, sans rien envoyer
      } catch (e) {
        error.textContent = e.message;
        return;
      }
      resetData();
      showSample = false;
      root.Store.update(function (state) { state.intervals = values; });
    });
    section.appendChild(form);
    section.appendChild(error);
    section.appendChild(el('p', 'meta',
      'La clé est enregistrée dans ce navigateur uniquement (stockage local, en clair) et envoyée seulement à intervals.icu. Évite de te connecter sur un ordinateur partagé.'));
    section.appendChild(button('suivi-exemple', showSample ? 'Masquer l\'exemple' : 'Voir un exemple', 'btn', function () {
      showSample = !showSample;
      root.App.refresh();
    }));
    return section;
  }

  function disconnect() {
    resetData();
    root.Store.update(function (state) { state.intervals = { athleteId: '', apiKey: '' }; });
  }

  function statusCard() {
    var section = card('intervals.icu');
    var status = el('p', 'meta', cache.status === 'loading' ? 'Chargement des données…'
      : 'Compte enregistré sur ce navigateur. Lecture seule.');
    status.setAttribute('role', 'status');
    section.appendChild(status);
    cache.errors.forEach(function (message) {
      var p = el('p', 'warn', message);
      p.setAttribute('role', 'alert');
      section.appendChild(p);
    });
    section.appendChild(el('p', 'meta', 'Ici, l’habitude est la moyenne des 3 semaines d’avant. « Où j’en suis » compare à tes 6 dernières semaines : les deux avis peuvent différer, par exemple après des semaines allégées.'));
    var row = el('div', 'row');
    var refresh = button('suivi-actualiser', 'Actualiser', 'btn', function () { root.TrainingLog.reload(); load(); root.App.refresh(); });
    refresh.disabled = cache.status === 'loading';
    row.appendChild(refresh);
    row.appendChild(button('suivi-deconnecter', 'Déconnecter et effacer la clé', 'btn danger', disconnect));
    section.appendChild(row);
    return section;
  }

  // ---------- Import du profil ----------

  // Une valeur n'est proposée que si la page Profil l'accepterait.
  function usable(field, value) {
    if (typeof value !== 'number') return false;
    var profile = {};
    profile[field] = value;
    try { root.SportZones.compute(profile); return true; } catch (e) { return false; }
  }

  function fetchProfile() {
    var mine = generation;
    profileImport = { status: 'loading', values: null, choice: null, message: '' };
    var request;
    try { request = root.Intervals.create(credentials()).profile(); }
    catch (e) { request = Promise.reject(e); }
    request.then(function (values) {
      if (mine !== generation) return;
      profileImport = { status: 'preview', values: values, choice: null, message: '' };
      refreshIfVisible();
    }, function (e) {
      if (mine !== generation) return;
      profileImport = { status: 'idle', values: null, choice: null, message: e && e.message || 'Import impossible.' };
      refreshIfVisible();
    });
    root.App.refresh();
  }

  function importLines(values) {
    var zones = root.SportZones;
    var lines = [
      { field: 'ftp', label: 'FTP', unit: ' W', options: [['FTP vélo', values.ftp]] },
      { field: 'fcSeuil', label: 'FC seuil', unit: ' bpm',
        options: [['réglage course', values.fcCourse], ['réglage vélo', values.fcVelo]] },
      { field: 'allure10k', label: 'Allure 10 km', unit: ' /km',
        options: [['meilleur 10 km des 90 derniers jours', values.allure10k],
          ['allure seuil, approximation', values.allureSeuil]] }
    ];
    lines.forEach(function (line) {
      line.options = line.options.filter(function (o) { return usable(line.field, o[1]); }).map(function (o) {
        var text = line.field === 'allure10k' ? zones.formatPace(o[1]) : String(Math.round(o[1]));
        return { value: text, text: text + line.unit + ' (' + o[0] + ')', approx: o[1] === values.allureSeuil && line.field === 'allure10k' };
      });
    });
    return lines;
  }

  function importCard() {
    var section = card('Importer mon profil');
    section.appendChild(el('p', 'meta',
      'Reprends ta FTP, ta FC seuil et ton allure. Rien ne change avant que tu valides l\'aperçu.'));
    if (profileImport.message) {
      var message = el('p', 'warn', profileImport.message);
      message.setAttribute('role', 'status');
      section.appendChild(message);
    }
    if (profileImport.status !== 'preview') {
      var start = button('suivi-import', profileImport.status === 'loading' ? 'Lecture…' : 'Voir l\'aperçu', 'btn', fetchProfile);
      start.disabled = profileImport.status === 'loading';
      section.appendChild(start);
      return section;
    }

    var lines = importLines(profileImport.values);
    var current = root.Store.get().profile;
    if (!profileImport.choice) {
      profileImport.choice = {};
      lines.forEach(function (line) {
        // Une allure seuil n'est qu'une approximation du 10 km : jamais cochée d'office.
        var first = line.options[0];
        profileImport.choice[line.field] = first && !first.approx ? first.value : '';
      });
    }
    lines.forEach(function (line) {
      var box = el('fieldset', 'import-line');
      box.appendChild(el('legend', '', line.label + ' (actuel : ' + (current[line.field] || 'vide') + ')'));
      if (!line.options.length) {
        box.appendChild(el('p', 'meta', 'Aucune valeur exploitable sur intervals.icu.'));
      } else {
        line.options.concat([{ value: '', text: 'Ne pas changer' }]).forEach(function (option, i) {
          var label = el('label', 'import-choice');
          var radio = el('input');
          radio.type = 'radio';
          radio.name = 'import-' + line.field;
          radio.id = 'suivi-import-' + line.field + '-' + i;
          radio.checked = profileImport.choice[line.field] === option.value;
          radio.addEventListener('change', function () { profileImport.choice[line.field] = option.value; });
          label.appendChild(radio);
          label.appendChild(el('span', '', option.text));
          box.appendChild(label);
        });
      }
      section.appendChild(box);
    });
    var row = el('div', 'row');
    row.appendChild(button('suivi-import-appliquer', 'Appliquer au profil', 'btn primary', function () {
      var choice = profileImport.choice;
      var changed = Object.keys(choice).filter(function (field) { return choice[field]; });
      profileImport = { status: 'idle', values: null, choice: null,
        message: changed.length ? 'Profil mis à jour.' : 'Rien n\'a été changé.' };
      root.Store.update(function (state) {
        changed.forEach(function (field) { state.profile[field] = choice[field]; });
      });
    }));
    row.appendChild(button('suivi-import-annuler', 'Annuler', 'btn', function () {
      profileImport = { status: 'idle', values: null, choice: null, message: '' };
      root.App.refresh();
    }));
    section.appendChild(row);
    return section;
  }

  // ---------- Graphiques SVG ----------

  var W = 340, H = 180, LEFT = 34, RIGHT = 8, TOP = 8, BOTTOM = 22;

  function svg(tag, attrs, text) {
    var node = root.document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function frame(description, min, max) {
    var graph = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'chart', role: 'img', 'aria-label': description });
    var y = function (v) { return TOP + (H - TOP - BOTTOM) * (max - v) / (max - min || 1); };
    var ticks = [min, (min + max) / 2, max];
    if (min < 0 && max > 0) ticks = [min, 0, max];
    ticks.forEach(function (v) {
      graph.appendChild(svg('line', { x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v), 'class': v === 0 ? 'axis-zero' : 'gridline' }));
      graph.appendChild(svg('text', { x: LEFT - 4, y: y(v) + 3, 'text-anchor': 'end' }, round(v)));
    });
    return { node: graph, y: y };
  }

  function xLabel(graph, x, text, anchor) {
    graph.appendChild(svg('text', { x: x, y: H - 6, 'text-anchor': anchor || 'middle' }, text));
  }

  function polyline(graph, points, className) {
    graph.appendChild(svg('polyline', { points: points.join(' '), 'class': 'line ' + className }));
  }

  function legend(items) {
    var row = el('div', 'legend');
    items.forEach(function (item) {
      var entry = el('span', 'legend-item');
      entry.appendChild(el('span', 'swatch ' + item[0]));
      entry.appendChild(el('span', '', item[1]));
      row.appendChild(entry);
    });
    return row;
  }

  function emptyCard(title, sample) {
    var section = card(title, sample);
    section.appendChild(el('p', 'meta', 'Pas de données à afficher.'));
    return section;
  }

  function formCards(wellness, sample) {
    var series = root.Analysis.formSeries(wellness);
    if (!series.length) return [emptyCard('Forme, fatigue et fraîcheur', sample)];
    var last = series[series.length - 1];
    var reading = root.Analysis.freshness(series);
    var shown = series.slice(-90);

    var now = card('Où j\'en suis (' + shortDate(last.date) + ')', sample);
    var stats = el('div', 'stats');
    stats.appendChild(stat('Forme (CTL)', round(last.ctl)));
    stats.appendChild(stat('Fatigue (ATL)', round(last.atl), root.Analysis.rate('fatigue', last.atl, last.ctl)));
    stats.appendChild(stat('Fraîcheur (TSB)', signed(last.tsb), root.Analysis.rate('tsb', last.tsb)));
    now.appendChild(stats);
    now.appendChild(el('h3', '', reading.title));
    now.appendChild(el('p', '', reading.text));

    var load = card('Forme, fatigue et fraîcheur', sample, 'card-wide');
    var dates = shown.map(function (p) { return shortDate(p.date); });
    var column = function (k) { return shown.map(function (p) { return p[k]; }); };
    load.appendChild(root.Charts.draw({
      id: 'suivi-graph-forme',
      label: 'Forme, fatigue et fraîcheur sur ' + shown.length + ' jours. Dernière forme ' + round(last.ctl) +
        ', dernière fatigue ' + round(last.atl) + ', dernière fraîcheur ' + signed(last.tsb) + '.',
      heads: dates,
      panels: [
        { h: 160, fmt: round, series: [
          { name: 'Forme (CTL)', cls: 'ctl', type: 'line', values: column('ctl') },
          { name: 'Fatigue (ATL)', cls: 'atl', type: 'line', values: column('atl') }] },
        root.Charts.formPanel(column('tsb'))
      ]
    }));
    load.appendChild(legend([['ctl', 'Forme (CTL, moyenne longue)'], ['atl', 'Fatigue (ATL, moyenne courte)']]));
    load.appendChild(el('p', 'meta', 'Bandeau du bas : fraîcheur = forme − fatigue. Zones de Joe Friel, reprises par intervals.icu : des repères, pas un avis médical.'));
    return [now, load];
  }

  // Charge et effort relatif des 7 derniers jours, comparés à l'habitude.
  function habitLines(section, activities) {
    [['load', 'Charge'], ['effort', 'Effort relatif (estimation)']].forEach(function (f) {
      var h = root.Analysis.habit(activities, f[0], today());
      var p = el('p', 'meta', f[1] + ', 7 derniers jours : ' + (h ? round(h.value) : 'indisponible sans capteur cardio'));
      if (h && h.rating) {
        p.appendChild(root.Charts.chip(h.rating));
        p.appendChild(el('span', '', ' · moyenne des 3 semaines d’avant : ' + round(h.usual)));
      }
      section.appendChild(p);
    });
    section.appendChild(el('p', 'meta', 'Ici, l’habitude est la moyenne des 3 semaines d’avant. « Où j’en suis » compare à tes 6 dernières semaines : les deux avis peuvent différer, par exemple après des semaines allégées.'));
  }

  function weeklyCard(activities, sample) {
    var weeks = root.Analysis.weeklyLoad(activities, { today: today(), weeks: 12 });
    var top = Math.max.apply(null, weeks.map(function (w) { return w.load; }).concat([0]));
    if (!top) return emptyCard('Charge hebdomadaire', sample);
    var section = card('Charge hebdomadaire', sample);
    var last = weeks[weeks.length - 1];
    var f = frame('Charge des 12 dernières semaines. Semaine en cours : ' + round(last.load) + '.', 0, Math.ceil(top / 50) * 50);
    var step = (W - LEFT - RIGHT) / weeks.length;
    weeks.forEach(function (week, i) {
      var y = f.y(week.load);
      var bar = svg('rect', { x: LEFT + i * step + 2, y: y, width: step - 4, height: H - BOTTOM - y,
        'class': i === weeks.length - 1 ? 'bar current' : 'bar' });
      bar.appendChild(svg('title', {}, 'Semaine du ' + shortDate(week.start) + ' : charge ' + round(week.load) + ', ' + fmt(week.minutes)));
      f.node.appendChild(bar);
      if ((weeks.length - 1 - i) % 3 === 0) xLabel(f.node, LEFT + i * step + step / 2, shortDate(week.start));
    });
    section.appendChild(f.node);
    section.appendChild(el('p', 'meta', 'Semaine en cours (incomplète) : charge ' + round(last.load) + ', ' + fmt(last.minutes) + '.'));
    habitLines(section, activities);
    return section;
  }

  function splitCard(activities, sample) {
    var split = root.Analysis.sportSplit(activities, { today: today(), days: 42 });
    if (!split.totalMinutes) return emptyCard('Répartition (6 semaines)', sample);
    var section = card('Répartition (6 semaines)', sample);
    var bar = el('div', 'split-bar');
    var stats = el('div', 'stats');
    SPORTS.forEach(function (sport) {
      var part = split[sport[0]];
      if (!part.minutes) return;
      var share = Math.round(100 * part.minutes / split.totalMinutes);
      var segment = el('span', 'split-segment ' + 'seg-' + sport[0]);
      segment.style.flexGrow = String(part.minutes);
      bar.appendChild(segment);
      var box = stat(sport[1], share + ' %');
      box.appendChild(el('span', 'meta', fmt(part.minutes) + ' · charge ' + round(part.load)));
      box.className += ' split-stat seg-' + sport[0];
      stats.appendChild(box);
    });
    section.appendChild(bar);
    section.appendChild(stats);
    return section;
  }

  function duration(secs) {
    if (secs < 60) return secs + ' s';
    if (secs < 3600) return Math.round(secs / 60) + ' min';
    return fmt(secs / 60);
  }

  function powerCard(power, sample) {
    var points = (power || []).filter(function (p) { return p.secs > 0 && p.watts > 0; });
    if (points.length < 2) return emptyCard('Courbe de puissance vélo', sample);
    var section = card('Courbe de puissance vélo', sample);
    var first = points[0].secs, last = points[points.length - 1].secs;
    var top = Math.max.apply(null, points.map(function (p) { return p.watts; }));
    var f = frame('Meilleure puissance moyenne selon la durée, de ' + duration(first) + ' à ' + duration(last) + '.',
      0, Math.ceil(top / 100) * 100);
    var x = function (secs) { return LEFT + (W - LEFT - RIGHT) * Math.log(secs / first) / Math.log(last / first); };
    polyline(f.node, points.map(function (p) { return x(p.secs).toFixed(1) + ',' + f.y(p.watts).toFixed(1); }), 'power');
    [5, 60, 300, 1200, 3600].forEach(function (secs) {
      if (secs >= first && secs <= last) xLabel(f.node, x(secs), duration(secs));
    });
    section.appendChild(f.node);

    var stats = el('div', 'stats');
    [5, 60, 300, 1200, 3600].forEach(function (secs) {
      // Premier point au moins aussi long que la durée visée, à 10 % près.
      var point = points.filter(function (p) { return p.secs >= secs; })[0];
      if (point && point.secs <= secs * 1.1) stats.appendChild(stat(duration(secs), Math.round(point.watts) + ' W'));
    });
    section.appendChild(stats);
    section.appendChild(el('p', 'meta', sample ? 'Valeurs inventées pour l\'exemple.' : 'Courbe fournie par intervals.icu : tes meilleurs efforts des 90 derniers jours.'));
    return section;
  }

  function paceCard(pace, sample) {
    var points = (pace || []).filter(function (p) { return p.secs > 0 && p.distance >= 200; });
    if (points.length < 2) return emptyCard('Courbe d\'allure course', sample);
    var section = card('Courbe d\'allure course', sample);
    var first = points[0].distance, last = points[points.length - 1].distance;
    var speeds = points.map(function (p) { return p.distance / p.secs * 3.6; });
    var low = Math.floor(Math.min.apply(null, speeds)), top = Math.ceil(Math.max.apply(null, speeds));
    var f = frame('Meilleure vitesse moyenne selon la distance, de ' + Math.round(first) + ' à ' + Math.round(last) +
      ' mètres, en kilomètres par heure.', low, top > low ? top : low + 1);
    var x = function (m) { return LEFT + (W - LEFT - RIGHT) * Math.log(m / first) / Math.log(last / first); };
    polyline(f.node, points.map(function (p, i) { return x(p.distance).toFixed(1) + ',' + f.y(speeds[i]).toFixed(1); }), 'power');
    var marks = [[400, '400 m'], [1000, '1 km'], [5000, '5 km'], [10000, '10 km'], [21097, 'Semi']];
    marks.forEach(function (m) { if (m[0] >= first && m[0] <= last) xLabel(f.node, x(m[0]), m[1]); });
    section.appendChild(f.node);
    var stats = el('div', 'stats');
    marks.forEach(function (m) {
      var secs = root.Records.timeAt(points, m[0]);
      if (secs) stats.appendChild(stat(m[1], root.Records.formatTime(secs / m[0] * 1000) + ' /km'));
    });
    section.appendChild(stats);
    section.appendChild(el('p', 'meta', sample ? 'Valeurs inventées pour l\'exemple.'
      : 'Courbe fournie par intervals.icu (90 jours), en km/h. Des activités indisponibles peuvent y manquer.'));
    return section;
  }

  function dashboard(data, sample) {
    var grid = el('div', 'grid');
    if (data.wellness) formCards(data.wellness, sample).forEach(function (c) { grid.appendChild(c); });
    if (data.activities) {
      grid.appendChild(weeklyCard(data.activities.list, sample));
      grid.appendChild(splitCard(data.activities.list, sample));
    }
    if (data.power) grid.appendChild(powerCard(data.power, sample));
    if (data.pace) grid.appendChild(paceCard(data.pace, sample));
    return grid;
  }

  function render(container) {
    var c = credentials();
    if (!c.apiKey) {
      container.appendChild(loginCard());
      if (showSample) {
        container.appendChild(el('p', 'warn', 'Données d\'exemple : ce ne sont pas les tiennes.'));
        container.appendChild(dashboard(root.Analysis.sample(today()), true));
      }
      return;
    }
    if (cache.status === 'idle' || cache.key !== c.athleteId + '|' + c.apiKey) load();
    container.appendChild(statusCard());
    container.appendChild(importCard());
    if (cache.data) {
      var hidden = cache.data.activities && cache.data.activities.hidden;
      if (hidden) {
        container.appendChild(el('p', 'warn', root.TrainingLog.hiddenText(hidden)));
      }
      container.appendChild(dashboard(cache.data, false));
    }
  }

  root.App.registerView({ id: 'suivi', title: 'Suivi', sub: 'Courbes', order: 2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
