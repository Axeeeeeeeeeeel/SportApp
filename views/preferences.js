/* Sous-onglet « Personnalisation des séances » : questionnaire d'emploi du temps et de préférences (SPEC5).
   La partie haute est pure (testée par test-preferences.js), la vue n'est chargée que dans le navigateur. */
(function (root) {
  'use strict';

  var DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  var ORIENTATIONS = { velo: 'Vélo', trail: 'Trail', mixte: 'Mixte' };
  var MOMENTS = { matin: 'matin', midi: 'midi', soir: 'soir' };
  var INJURIES = {
    periostite: 'Périostite',
    genou: 'Genou',
    achille: 'Tendon d\'Achille',
    bandelette: 'Bandelette ilio-tibiale',
    plantaire: 'Aponévrose plantaire',
    cheville: 'Cheville',
    hanche: 'Hanche',
    dos: 'Dos',
    fracture_fatigue: 'Fracture de fatigue (antécédent)'
  };
  var EQUIPMENT = {
    homeTrainer: 'As-tu un home trainer ?',
    track: 'As-tu accès à une piste d\'athlétisme ?',
    hills: 'As-tu des côtes à portée de séance ?'
  };
  var TIMES = [30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360];
  var KNOWN = ['completed', 'hours', 'orientation', 'restDay', 'renfoDays', 'gymDays', 'doubleDays', 'maxMinutes',
    'longRideDay', 'longTrailDay', 'keyDays', 'moment', 'homeTrainer', 'track', 'hills', 'injuries'];

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isDay(v) { return Number.isInteger(v) && v >= 0 && v <= 6; }
  function dayList(v) {
    return v.filter(function (d, i) { return isDay(d) && v.indexOf(d) === i; }).sort();
  }
  function fmt(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }
  function names(list) { return list.map(function (d) { return DAYS[d].toLowerCase(); }).join(', '); }

  // Ne garde que les réponses valides : un champ absent veut dire « pas de réponse ».
  // `doubleDays: []` et `gymDays: []` sont des réponses (« jamais », « aucun accès »).
  function clean(raw) {
    var p = {};
    if (!isObject(raw)) return p;
    if (raw.completed === true) p.completed = true;
    if (typeof raw.hours === 'number' && isFinite(raw.hours)) p.hours = Math.min(25, Math.max(4, raw.hours));
    if (has(ORIENTATIONS, raw.orientation)) p.orientation = raw.orientation;
    if (isDay(raw.restDay)) p.restDay = raw.restDay;
    ['renfoDays', 'gymDays', 'doubleDays'].forEach(function (k) {
      if (Array.isArray(raw[k])) p[k] = dayList(raw[k]);
    });
    if (Array.isArray(raw.keyDays) && dayList(raw.keyDays).length) p.keyDays = dayList(raw.keyDays);
    ['longRideDay', 'longTrailDay'].forEach(function (k) { if (isDay(raw[k])) p[k] = raw[k]; });
    if (Array.isArray(raw.maxMinutes)) {
      var max = DAYS.map(function (n, i) {
        var v = Number(raw.maxMinutes[i]);
        return v > 0 ? Math.min(1440, Math.round(v)) : 0;
      });
      if (max.some(Boolean)) p.maxMinutes = max;
    }
    if (Array.isArray(raw.moment)) {
      var moment = DAYS.map(function (n, i) { return has(MOMENTS, raw.moment[i]) ? raw.moment[i] : ''; });
      if (moment.some(Boolean)) p.moment = moment;
    }
    Object.keys(EQUIPMENT).forEach(function (k) { if (typeof raw[k] === 'boolean') p[k] = raw[k]; });
    if (Array.isArray(raw.injuries)) {
      var injuries = Object.keys(INJURIES).filter(function (id) { return raw.injuries.indexOf(id) >= 0; });
      if (injuries.length) p.injuries = injuries;
    }
    return p;
  }

  // Contrôles de cohérence : des phrases à afficher, jamais un blocage.
  function check(raw) {
    var p = clean(raw);
    var out = [];
    var rest = p.restDay;
    var max = p.maxMinutes || [];
    var doubles = p.doubleDays || [];
    var key = p.keyDays || [];

    function onRest(list) { return isDay(rest) && list.indexOf(rest) >= 0; }
    [['longRideDay', 'La sortie longue vélo'], ['longTrailDay', 'La sortie longue trail']].forEach(function (pair) {
      var d = p[pair[0]];
      if (!isDay(d)) return;
      if (d === rest) out.push(pair[1] + ' tombe sur ton jour de repos (' + names([d]) + ') : le repos sera gardé.');
      else if (max[d] && max[d] < 90) {
        out.push(pair[1] + ' est prévue le ' + names([d]) + ', où tu n\'as que ' + fmt(max[d]) + '.');
      }
    });
    if (isDay(p.longRideDay) && p.longRideDay === p.longTrailDay && doubles.indexOf(p.longRideDay) < 0) {
      out.push('Les deux sorties longues sont le ' + names([p.longRideDay]) +
        ' sans double séance possible ce jour-là : une seule pourra y être placée.');
    }
    if (onRest(p.renfoDays || [])) out.push('Un renfo long tombe sur ton jour de repos : il ne sera pas gardé.');
    if (onRest(doubles)) out.push('Une double séance est autorisée ton jour de repos : le repos sera gardé.');
    if (onRest(key)) out.push('Un jour de séance clé est ton jour de repos : le repos sera gardé.');
    if (key.some(function (d) { return key.indexOf((d + 1) % 7) >= 0; })) {
      out.push('Deux jours de séances clés se suivent : garde au moins un jour entre elles.');
    }
    if (p.gymDays) {
      var without = (p.renfoDays || []).filter(function (d) { return d !== rest && p.gymDays.indexOf(d) < 0; });
      if (without.length) out.push('Renfo long sans accès à la salle : ' + names(without) + '.');
    }
    var train = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return d !== rest; });
    if (p.hours && max.length && train.every(function (d) { return max[d] > 0; })) {
      var total = train.reduce(function (t, d) { return t + max[d]; }, 0);
      if (total < p.hours * 60) {
        out.push('Tu vises ' + p.hours + ' h par semaine mais tes disponibilités n\'en font que ' + fmt(total) +
          ' : le volume sera réduit.');
      }
    }
    if (p.hills === false && p.orientation === 'trail') {
      out.push('Orientation trail sans côtes : le dénivelé ne sera pas travaillé.');
    }
    return out;
  }

  // Résumé de ce qui sera appliqué : [[rubrique, texte]].
  function summarize(raw) {
    var p = clean(raw);
    var none = 'pas de réponse';
    var lines = [];
    function line(label, value) { lines.push([label, value || none]); }
    line('Volume et orientation', [p.hours ? p.hours + ' h par semaine' : '',
      p.orientation ? ORIENTATIONS[p.orientation].toLowerCase() : ''].filter(Boolean).join(', '));
    line('Repos', isDay(p.restDay) ? names([p.restDay]) : '');
    var renfo = p.renfoDays && p.renfoDays.filter(function (d) { return d !== p.restDay; });
    line('Renfo long', renfo ? names(renfo) || 'aucun' : '');
    line('Accès à la salle', p.gymDays ? names(p.gymDays) || 'aucun' : '');
    line('Doubles séances', p.doubleDays ? names(p.doubleDays) || 'jamais' : '');
    line('Temps maximal', p.maxMinutes ? p.maxMinutes.map(function (m, i) {
      return m && i !== p.restDay ? SHORT[i].toLowerCase() + ' ' + fmt(m) : '';
    }).filter(Boolean).join(', ') : 'pas de limite');
    line('Créneaux', p.moment ? p.moment.map(function (m, i) {
      return m && i !== p.restDay ? SHORT[i].toLowerCase() + ' ' + m : '';
    }).filter(Boolean).join(', ') : 'au choix du planning');
    line('Sortie longue vélo', isDay(p.longRideDay) ? names([p.longRideDay]) : 'au choix du planning');
    line('Sortie longue trail', isDay(p.longTrailDay) ? names([p.longTrailDay]) : 'au choix du planning');
    line('Séances clés', p.keyDays ? 'de préférence ' + names(p.keyDays) : 'au choix du planning');
    Object.keys(EQUIPMENT).forEach(function (k) {
      var label = { homeTrainer: 'Home trainer', track: 'Piste', hills: 'Côtes' }[k];
      line(label, p[k] === undefined ? '' : p[k] ? 'oui' : 'non');
    });
    line('Blessures à ménager', p.injuries ? p.injuries.map(function (id) { return INJURIES[id]; }).join(', ') : 'aucune');
    return lines;
  }

  // Réponses à enregistrer et réglages de semaine à appliquer. Les champs inconnus sont conservés.
  function build(draft, previous) {
    var p = clean(draft);
    p.completed = true;
    if (p.renfoDays) p.renfoDays = p.renfoDays.filter(function (d) { return d !== p.restDay; });
    var preferences = {};
    if (isObject(previous)) {
      Object.keys(previous).forEach(function (k) { if (KNOWN.indexOf(k) < 0) preferences[k] = previous[k]; });
    }
    Object.keys(p).forEach(function (k) { preferences[k] = p[k]; });
    var settings = {};
    ['hours', 'orientation', 'restDay', 'renfoDays'].forEach(function (k) {
      if (p[k] !== undefined) settings[k] = Array.isArray(p[k]) ? p[k].slice() : p[k];
    });
    return { preferences: preferences, settings: settings };
  }

  // Valeurs initiales : les réglages de la semaine font foi pour les quatre champs partagés.
  function initial(preferences, settings) {
    var p = clean(preferences);
    var s = clean(settings);
    ['hours', 'orientation', 'restDay', 'renfoDays'].forEach(function (k) { if (s[k] !== undefined) p[k] = s[k]; });
    return p;
  }

  var api = { clean: clean, check: check, summarize: summarize, build: build, initial: initial, INJURIES: INJURIES };
  root.SportPreferences = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  var App = root.App, Store = root.Store;
  if (!App || !Store) return;

  // ---------- Vue ----------

  var draft = null;   // réponses en cours de saisie, conservées d'un rendu à l'autre
  var base = '';      // état enregistré dont le brouillon est parti
  var dirty = false;
  var flash = '';
  var live = null;    // zone résumé, seule redessinée pendant la saisie

  function el(tag, className, text) { return App.el(tag, className, text); }

  // Réglages de la semaine en cours, même si une autre semaine est affichée.
  function currentSettings() {
    var s = Store.get(), monday = Store.mondayOf();
    var kept = s.weekStart !== monday && s.history[monday];
    return (kept && kept.settings) || s.settings;
  }

  function changed() {
    dirty = true;
    flash = '';
    drawLive();
  }

  function set(key, value) {
    if (value === undefined) delete draft[key];
    else draft[key] = value;
    changed();
  }

  function card(title, help) {
    var node = el('section', 'card pref-card');
    node.appendChild(el('h2', 'card-title', title));
    if (help) node.appendChild(el('p', 'meta', help));
    return node;
  }

  function question(text) {
    var node = el('fieldset', 'pref-question');
    node.appendChild(el('legend', '', text));
    var chips = el('div', 'pref-chips');
    node.appendChild(chips);
    return { node: node, chips: chips };
  }

  function chip(parent, id, type, label, checked, onChange) {
    var box = el('label', 'pref-chip');
    var input = el('input');
    input.type = type;
    input.id = id;
    if (type === 'radio') input.name = id.replace(/-[^-]*$/, '');
    input.checked = checked;
    input.addEventListener('change', function () { onChange(input.checked); });
    box.appendChild(input);
    box.appendChild(el('span', '', label));
    parent.appendChild(box);
    return input;
  }

  // Jours à cocher. `noneLabel` ajoute une réponse explicite « aucun » (tableau vide).
  function dayChips(key, text, noneLabel) {
    var q = question(text);
    var inputs = [], none = null;
    function update() {
      var list = [];
      inputs.forEach(function (input, i) { if (input.checked) list.push(i); });
      set(key, list.length || (none && none.checked) || key === 'renfoDays' ? list : undefined);
    }
    SHORT.forEach(function (name, i) {
      var input = chip(q.chips, 'pref-' + key + '-' + i, 'checkbox', name, (draft[key] || []).indexOf(i) >= 0, function () {
        if (none) none.checked = false;
        update();
      });
      input.setAttribute('aria-label', DAYS[i]);
      inputs.push(input);
    });
    if (noneLabel) {
      none = chip(q.chips, 'pref-' + key + '-aucun', 'checkbox', noneLabel,
        Array.isArray(draft[key]) && !draft[key].length, function (on) {
          if (on) inputs.forEach(function (input) { input.checked = false; });
          update();
        });
    }
    return q.node;
  }

  function radios(key, text, options) {
    var q = question(text);
    options.forEach(function (o, i) {
      chip(q.chips, 'pref-' + key + '-' + i, 'radio', o[1], draft[key] === o[0], function () { set(key, o[0]); });
    });
    return q.node;
  }

  function select(id, options, value, onChange) {
    var node = el('select');
    node.id = id;
    options.forEach(function (o) {
      var option = el('option', '', o[1]);
      option.value = String(o[0]);
      node.appendChild(option);
    });
    node.value = String(value);
    node.addEventListener('change', function () { onChange(node.value); });
    return node;
  }

  function field(label, control) {
    var box = el('div', 'field');
    var name = el('label', '', label);
    name.htmlFor = control.id;
    box.appendChild(name);
    box.appendChild(control);
    return box;
  }

  function dayOptions(empty) {
    return [['', empty]].concat(DAYS.map(function (n, i) { return [i, n]; }));
  }

  function daySelect(key, label) {
    return field(label, select('pref-' + key, dayOptions('Peu importe'), isDay(draft[key]) ? draft[key] : '',
      function (v) { set(key, v === '' ? undefined : Number(v)); }));
  }

  function setAt(key, empty, index, value) {
    var list = (draft[key] || [empty, empty, empty, empty, empty, empty, empty]).slice();
    list[index] = value;
    set(key, list.some(Boolean) ? list : undefined);
  }

  function schedule() {
    var wrap = el('div', 'pref-days');
    var head = el('div', 'pref-day pref-day-head');
    ['Jour', 'Temps maximal', 'Créneau préféré'].forEach(function (t) { head.appendChild(el('span', '', t)); });
    head.setAttribute('aria-hidden', 'true');
    wrap.appendChild(head);
    DAYS.forEach(function (name, i) {
      var row = el('div', 'pref-day');
      row.appendChild(el('span', 'pref-day-name', name));
      var current = (draft.maxMinutes || [])[i] || 0;
      var values = current && TIMES.indexOf(current) < 0 ? TIMES.concat(current).sort(function (a, b) { return a - b; }) : TIMES;
      var time = select('pref-max-' + i, [[0, 'Pas de limite']].concat(values.map(function (m) { return [m, fmt(m)]; })),
        current, function (v) { setAt('maxMinutes', 0, i, Number(v)); });
      time.setAttribute('aria-label', 'Temps maximal le ' + name.toLowerCase());
      var moment = select('pref-moment-' + i, [['', 'Peu importe'], ['matin', 'Matin'], ['midi', 'Midi'], ['soir', 'Soir']],
        (draft.moment || [])[i] || '', function (v) { setAt('moment', '', i, v); });
      moment.setAttribute('aria-label', 'Créneau préféré le ' + name.toLowerCase());
      row.appendChild(time);
      row.appendChild(moment);
      wrap.appendChild(row);
    });
    return wrap;
  }

  function drawLive() {
    if (!live) return;
    live.textContent = '';
    var warnings = check(draft);
    if (warnings.length) {
      var list = el('ul', 'pref-warnings');
      warnings.forEach(function (w) { list.appendChild(el('li', 'warn', w)); });
      live.appendChild(el('h3', '', 'À vérifier'));
      live.appendChild(list);
    }
    live.appendChild(el('h3', '', 'Ce qui sera appliqué'));
    var dl = el('dl', 'pref-summary');
    summarize(draft).forEach(function (line) {
      dl.appendChild(el('dt', '', line[0]));
      dl.appendChild(el('dd', '', line[1]));
    });
    live.appendChild(dl);
    live.appendChild(el('p', 'pref-status', flash || (dirty ? 'Modifications non enregistrées.' : '')));
  }

  function save() {
    var result = build(draft, Store.get().preferences);
    draft = null;
    dirty = false;
    flash = 'Enregistré. La semaine en cours suit tes réponses.';
    // Les réglages vont à la semaine en cours, pas à une semaine passée ou future feuilletée.
    if (Store.get().weekStart !== Store.mondayOf()) Store.selectWeek(Store.mondayOf());
    Store.update(function (state) {
      state.preferences = result.preferences;
      Object.keys(result.settings).forEach(function (k) { state.settings[k] = result.settings[k]; });
    });
  }

  function reset() {
    if (!root.confirm('Effacer toutes tes réponses ? Les réglages de la semaine ne changent pas.')) return;
    draft = null;
    dirty = false;
    flash = 'Réponses effacées.';
    Store.update(function (state) { state.preferences = {}; });
  }

  function button(id, className, text, onClick) {
    var node = el('button', className, text);
    node.type = 'button';
    node.id = id;
    node.addEventListener('click', onClick);
    return node;
  }

  function render(container) {
    var state = Store.get();
    var settings = currentSettings();
    var signature = JSON.stringify([state.preferences, settings.hours, settings.orientation, settings.restDay,
      settings.renfoDays]);
    if (!draft || signature !== base) {
      draft = initial(state.preferences, settings);
      base = signature;
      dirty = false;
    }

    var intro = card('Personnalisation des séances',
      'Réponds à ce que tu veux : tout est facultatif et modifiable ensuite. Pense à enregistrer en bas de page.');
    container.appendChild(intro);

    var volume = card('Volume et objectif');
    var hours = el('input');
    hours.id = 'pref-hours';
    hours.type = 'number';
    hours.min = '4';
    hours.max = '25';
    hours.step = '0.5';
    hours.value = draft.hours === undefined ? '' : String(draft.hours);
    hours.addEventListener('input', function () {
      var v = Number(hours.value);
      set('hours', v >= 4 && v <= 25 ? v : undefined);
    });
    volume.appendChild(field('Heures par semaine (4 à 25)', hours));
    volume.appendChild(radios('orientation', 'Orientation', [['velo', 'Vélo'], ['mixte', 'Mixte'], ['trail', 'Trail']]));
    container.appendChild(volume);

    var week = card('Ma semaine type', 'Le temps maximal compte pour toute la journée, renfo long compris ou non selon le planning.');
    week.appendChild(radios('restDay', 'Quel est ton jour de repos ?', SHORT.map(function (n, i) { return [i, n]; })));
    week.appendChild(dayChips('doubleDays', 'Quels jours sont possibles pour les doubles séances ?', 'Jamais'));
    week.appendChild(schedule());
    container.appendChild(week);

    var keys = card('Sorties longues et séances clés');
    var row = el('div', 'row');
    row.appendChild(daySelect('longRideDay', 'Sortie longue vélo'));
    row.appendChild(daySelect('longTrailDay', 'Sortie longue trail'));
    keys.appendChild(row);
    keys.appendChild(dayChips('keyDays', 'Jours préférés pour les séances clés'));
    container.appendChild(keys);

    var gym = card('Renfo et salle');
    gym.appendChild(dayChips('renfoDays', 'Jours de renfo long'));
    gym.appendChild(dayChips('gymDays', 'Quels jours as-tu accès à la salle ?', 'Aucun'));
    container.appendChild(gym);

    var equipment = card('Terrain et matériel');
    Object.keys(EQUIPMENT).forEach(function (k) {
      equipment.appendChild(radios(k, EQUIPMENT[k], [[true, 'Oui'], [false, 'Non']]));
    });
    container.appendChild(equipment);

    var health = card('Blessures à ménager',
      'Le planning devient plus prudent, mais ne remplace pas un avis médical : consulte si une douleur persiste.');
    var q = question('Coche ce qui te concerne en ce moment ou revient souvent');
    Object.keys(INJURIES).forEach(function (id) {
      chip(q.chips, 'pref-injury-' + id, 'checkbox', INJURIES[id], (draft.injuries || []).indexOf(id) >= 0, function (on) {
        var list = (draft.injuries || []).filter(function (x) { return x !== id; });
        if (on) list.push(id);
        set('injuries', list.length ? list : undefined);
      });
    });
    health.appendChild(q.node);
    container.appendChild(health);

    var summary = card('Résumé');
    live = el('div');
    live.setAttribute('aria-live', 'polite');
    summary.appendChild(live);
    var actions = el('div', 'row');
    actions.appendChild(button('pref-save', 'btn primary', 'Enregistrer', save));
    actions.appendChild(button('pref-reset', 'btn danger', 'Effacer mes réponses', reset));
    summary.appendChild(actions);
    container.appendChild(summary);
    drawLive();
    flash = '';
  }

  App.registerView({ id: 'preferences', title: 'Personnalisation des séances', parent: 'profil', order: 6.1, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
