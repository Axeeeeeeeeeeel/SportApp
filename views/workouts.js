/* Onglet « Mes séances » : liste, éditeur par blocs, modèles de départ et ajout à un jour.
   Store.update réaffiche tout l'onglet : le brouillon et les messages vivent donc ici. */
(function () {
  'use strict';

  var DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

  var draft = null;       // copie de la séance en cours d'édition
  var editId = null;      // null = nouvelle séance
  var opened = '';        // brouillon tel qu'ouvert, pour détecter les saisies non enregistrées
  var errors = [];
  var notice = '';        // message général
  var messages = {};      // message par séance (id -> texte)
  var picked = {};        // jour choisi par séance (id -> '0'..'6')
  var openKeys = {};      // groupes et fiches de la base restés ouverts
  var query = '';         // recherche dans la base
  var wizard = null;      // création guidée : { step: 1 } puis { step: 2, sport }
  var cameFrom = null;    // sport choisi, pour revenir de l'éditeur à l'étape 2

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function el(tag, cls, text) { return App.el(tag, cls, text); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function str(v) { return typeof v === 'string' || typeof v === 'number' ? String(v) : ''; }

  function workouts() { return Workouts.valid(Store.get().workouts, Workouts.validate); }

  function button(id, label, cls, onClick) {
    var b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function field(id, label, control, cls) {
    var wrap = el('div', 'field' + (cls ? ' ' + cls : ''));
    var lab = el('label', '', label);
    lab.htmlFor = id;
    control.id = id;
    wrap.appendChild(lab);
    wrap.appendChild(control);
    return wrap;
  }

  function select(options, value, onChange) {
    var s = el('select');
    options.forEach(function (o) {
      var opt = el('option', '', o[1]);
      opt.value = o[0];
      s.appendChild(opt);
    });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }

  // Saisie : on met à jour le brouillon sans réafficher.
  function input(type, value, onValue) {
    var node = el(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') node.type = type;
    node.value = value;
    function read() { onValue(node.value); }
    node.addEventListener('input', read);
    node.addEventListener('change', read);
    return node;
  }

  /* ---------- Zones ---------- */

  function computeZones() {
    if (typeof SportZones === 'undefined') return [];
    var profile = isObject(Store.get().profile) ? Store.get().profile : {};
    var values = {
      fcSeuil: profile.fcSeuil,
      ftp: profile.ftp,
      allure10k: undefined
    };
    try { values.allure10k = SportZones.parsePace(profile.allure10k); } catch (e) { /* allure ignorée */ }
    // Chaque métrique est vérifiée seule : un champ invalide ne masque pas les autres.
    var ok = {};
    Object.keys(values).forEach(function (k) {
      var one = {};
      one[k] = values[k];
      try { SportZones.compute(one); ok[k] = values[k]; } catch (e) { /* champ ignoré */ }
    });
    try { return SportZones.compute(ok); } catch (e) { return []; }
  }

  /* ---------- Actions ---------- */

  function mayDrop() {
    return !draft || JSON.stringify(draft) === opened ||
      window.confirm('Abandonner la séance en cours, sans l\'enregistrer ?');
  }

  function openEditor(source, id, from) {
    if (!mayDrop()) return;
    wizard = null;
    cameFrom = from || null;
    draft = {
      name: str(source.name),
      sport: source.sport === 'trail' ? 'trail' : 'velo',
      key: source.key === true,
      objective: str(source.objective),
      description: str(source.description) || str(source.notes),
      steps: copy(source.steps).map(function (s) {
        return {
          repeat: str(s.repeat), unit: Workouts.hasMeters(s) ? 'm' : 'min', minutes: str(s.minutes),
          meters: str(s.meters), phase: Workouts.phaseOf(s), zone: s.zone, label: str(s.label),
          restMinutes: str(s.restMinutes), restZone: s.restZone
        };
      })
    };
    opened = JSON.stringify(draft);
    editId = id || null;
    errors = [];
    notice = '';
    App.refresh();
    focus('seances-name');
  }

  function focus(id) {
    var node = document.getElementById(id);
    if (node && node.focus) node.focus();
  }

  function closeEditor() {
    draft = null;
    editId = null;
    errors = [];
    cameFrom = null;
  }

  function newStep() {
    return { repeat: '1', phase: 'corps', unit: 'min', minutes: '10', meters: '', zone: 'Z2', label: '', restMinutes: '0', restZone: 'Z1' };
  }

  function number(text) {
    var t = String(text).trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
  }

  // Convertit le brouillon (textes) en séance ; une récupération vide vaut 0.
  function fromDraft() {
    return {
      name: draft.name.trim(),
      sport: draft.sport,
      key: draft.key,
      notes: '',
      objective: draft.objective.trim(),
      description: draft.description,
      steps: draft.steps.map(function (s) {
        var out = {
          phase: s.phase, repeat: number(s.repeat), zone: s.zone, label: s.label.trim(),
          restMinutes: String(s.restMinutes).trim() === '' ? 0 : number(s.restMinutes), restZone: s.restZone
        };
        if (s.unit === 'm') out.meters = number(s.meters);
        else out.minutes = number(s.minutes);
        return out;
      })
    };
  }

  function hasDistance(w) { return w.steps.some(Workouts.hasMeters); }

  // « Durée totale : 55 min », précédée de « estimée » quand un bloc est en mètres.
  function draftDuration() {
    var w = fromDraft();
    if (!hasDistance(w)) return 'Durée totale : ' + App.formatMinutes(Workouts.duration(w));
    return 'Durée totale estimée : ' + App.formatMinutes(Workouts.duration(w)) + paceNote();
  }

  function loadText(w) {
    var l = Workouts.load(w.steps, w.sport);
    return 'Charge ' + l.score + ' (' + l.label + '), estimation';
  }

  function paceNote() {
    return Workouts.pace10k() ? '' : ' (allure 10 km supposée de 5:00 /km : indique la tienne dans Profil)';
  }

  // Le vélo ne se compte pas en mètres : on remplace chaque distance par sa durée estimée.
  function toMinutes() {
    fromDraft().steps.forEach(function (w, i) {
      var s = draft.steps[i];
      if (s.unit !== 'm') return;
      var minutes = Math.round(Workouts.effortMinutes(w) * 4) / 4;
      s.unit = 'min';
      s.minutes = minutes ? String(minutes) : '';
      s.meters = '';
    });
  }

  function save() {
    var w = fromDraft();
    errors = Workouts.validate(w);
    if (errors.length) {
      App.refresh();
      focus('seances-save');
      return;
    }
    var id = editId || Store.newId('w');
    w.id = id;
    closeEditor();
    notice = 'Séance « ' + w.name + ' » enregistrée.';
    Store.update(function (state) {
      var list = Array.isArray(state.workouts) ? state.workouts : [];
      var found = false;
      list = list.map(function (item) {
        if (!isObject(item) || item.id !== id) return item;
        found = true;
        return w;
      });
      if (!found) list.push(w);
      state.workouts = list;
    });
  }

  function duplicate(w) {
    var clone = copy(w);
    clone.id = Store.newId('w');
    clone.name = (w.name.slice(0, 72) + ' (copie)');
    notice = 'Séance dupliquée : « ' + clone.name + ' ».';
    Store.update(function (state) { state.workouts.push(clone); });
  }

  function remove(w) {
    if (!window.confirm('Supprimer la séance « ' + w.name + ' » ?')) return;
    if (editId === w.id) closeEditor();
    delete messages[w.id];
    delete picked[w.id];
    notice = 'Séance « ' + w.name + ' » supprimée.';
    Store.update(function (state) {
      state.workouts = state.workouts.filter(function (item) { return !isObject(item) || item.id !== w.id; });
      var added = isObject(state.week) ? state.week.added : null;
      if (!added || typeof added !== 'object') return;
      for (var day = 0; day < 7; day++) {
        if (Array.isArray(added[day])) added[day] = added[day].filter(function (id) { return id !== w.id; });
      }
    });
  }

  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function shortDate(iso) {
    var day = Number(iso.slice(8, 10));
    return (day === 1 ? '1er' : day) + ' ' + MONTHS[Number(iso.slice(5, 7)) - 1];
  }

  // « semaine du 28 déc. au 3 janv. » : la semaine affichée dans l'onglet Semaine, qui reçoit les ajouts.
  function weekLabel() {
    var monday = Store.get().weekStart || Store.mondayOf();
    return 'semaine du ' + shortDate(monday) + ' au ' + shortDate(Store.addDays(monday, 6)) +
      (monday === Store.mondayOf() ? ' (cette semaine)' : '');
  }

  function dayDate(day) {
    return shortDate(Store.addDays(Store.get().weekStart || Store.mondayOf(), day));
  }

  function addedIds(state, day) {
    var added = isObject(state.week) ? state.week.added : null;
    var list = added && typeof added === 'object' ? added[day] : null;
    return Array.isArray(list) ? list : [];
  }

  function setAdded(w, day, present) {
    messages[w.id] = (present ? 'Ajoutée au ' : 'Retirée du ') + DAYS[day].toLowerCase() + ' ' + dayDate(day) + '.';
    Store.update(function (state) {
      if (!isObject(state.week)) state.week = {};
      // Un tableau (ou autre valeur) stocké à la place de l'objet est reconstruit.
      if (!isObject(state.week.added)) {
        var old = state.week.added, next = {};
        if (Array.isArray(old)) old.forEach(function (v, i) { if (Array.isArray(v)) next[i] = v; });
        state.week.added = next;
      }
      var list = addedIds(state, day).filter(function (id) { return id !== w.id; });
      if (present) list.push(w.id);
      state.week.added[day] = list;
    });
  }

  /* ---------- Éditeur ---------- */

  function renderStep(s, i, updateTotal) {
    var box = el('fieldset', 'tr-block');
    box.appendChild(el('legend', '', 'Bloc ' + (i + 1)));
    var form = el('div', 'tr-form');
    var prefix = 'seances-step' + i + '-';

    function num(key, label, step, min) {
      var node = input('number', s[key], function (v) { s[key] = v; updateTotal(); });
      node.step = step;
      node.min = min;
      node.className = 'tr-num';
      node.inputMode = 'decimal';
      return field(prefix + key, label, node);
    }
    function zone(key, label) {
      var options = Workouts.ZONES.map(function (z) { return [z, z]; });
      return field(prefix + key, label, select(options, s[key], function (v) { s[key] = v; updateTotal(); }));
    }

    var roles = Object.keys(Workouts.PHASES).map(function (k) { return [k, Workouts.PHASES[k]]; });
    form.appendChild(field(prefix + 'phase', 'Rôle du bloc', select(roles, s.phase, function (v) { s.phase = v; })));

    form.appendChild(num('repeat', 'Répétitions', '1', '1'));
    if (draft.sport === 'trail') {
      form.appendChild(field(prefix + 'unit', 'Effort en', select([['min', 'Minutes'], ['m', 'Mètres']], s.unit,
        function (v) { s.unit = v; errors = []; App.refresh(); focus(prefix + 'unit'); })));
    }
    form.appendChild(s.unit === 'm' ? num('meters', 'Mètres', '1', '50') : num('minutes', 'Minutes', 'any', '0.25'));
    form.appendChild(zone('zone', 'Zone'));
    var label = input('text', s.label, function (v) { s.label = v; });
    label.maxLength = 80;
    form.appendChild(field(prefix + 'label', 'Intitulé', label));
    form.appendChild(num('restMinutes', 'Récup (min)', 'any', '0'));
    form.appendChild(zone('restZone', 'Zone de récup'));
    box.appendChild(form);

    function move(delta, id) {
      var other = i + delta;
      draft.steps.splice(i, 1);
      draft.steps.splice(other, 0, s);
      errors = [];
      App.refresh();
      focus('seances-step' + other + '-' + id);
    }
    var actions = el('div', 'tr-actions');
    var up = button(prefix + 'up', 'Monter', '', function () { move(-1, 'up'); });
    up.disabled = i === 0;
    var down = button(prefix + 'down', 'Descendre', '', function () { move(1, 'down'); });
    down.disabled = i === draft.steps.length - 1;
    var del = button(prefix + 'del', 'Retirer le bloc', 'danger', function () {
      draft.steps.splice(i, 1);
      errors = [];
      App.refresh();
      focus('seances-add-step');
    });
    del.disabled = draft.steps.length <= 1;
    actions.appendChild(up);
    actions.appendChild(down);
    actions.appendChild(del);
    box.appendChild(actions);
    return box;
  }

  function renderEditor() {
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', editId ? 'Modifier la séance' : 'Nouvelle séance'));

    var total = el('p', 'meta');
    total.id = 'seances-total';
    total.setAttribute('aria-live', 'polite');
    function updateTotal() { total.textContent = draftDuration() + ' · ' + loadText(fromDraft()); }

    var head = el('div', 'tr-form');
    var name = input('text', draft.name, function (v) { draft.name = v; });
    name.maxLength = 80;
    head.appendChild(field('seances-name', 'Nom', name));
    head.appendChild(field('seances-sport', 'Sport', select([['velo', 'Vélo'], ['trail', 'Trail']], draft.sport,
      function (v) {
        if (v !== 'trail') toMinutes();
        draft.sport = v;
        App.refresh();
        focus('seances-sport');
      })));
    card.appendChild(head);
    if (isBlocked(draft.sport)) card.appendChild(blockedWarning(draft.sport));

    var check = el('div', 'tr-check');
    var key = el('input');
    key.type = 'checkbox';
    key.id = 'seances-key';
    key.checked = draft.key;
    key.addEventListener('change', function () { draft.key = key.checked; });
    var keyLabel = el('label', '', 'Séance clé');
    keyLabel.htmlFor = 'seances-key';
    check.appendChild(key);
    check.appendChild(keyLabel);
    card.appendChild(check);

    var objective = input('text', draft.objective, function (v) { draft.objective = v; });
    objective.maxLength = 200;
    card.appendChild(field('seances-objective', 'Objectif visé', objective, 'tr-wide'));
    var description = input('textarea', draft.description, function (v) { draft.description = v; });
    description.maxLength = 1000;
    description.rows = 3;
    card.appendChild(field('seances-description', 'Description', description, 'tr-wide'));

    draft.steps.forEach(function (s, i) { card.appendChild(renderStep(s, i, updateTotal)); });

    var add = button('seances-add-step', 'Ajouter un bloc', '', function () {
      draft.steps.push(newStep());
      errors = [];
      App.refresh();
      focus('seances-step' + (draft.steps.length - 1) + '-repeat');
    });
    add.disabled = draft.steps.length >= 30;
    card.appendChild(add);

    updateTotal();
    card.appendChild(total);

    if (errors.length) {
      var list = el('ul', 'warn tr-list');
      list.setAttribute('role', 'alert');
      errors.forEach(function (e) { list.appendChild(el('li', '', e)); });
      card.appendChild(list);
    }

    var actions = el('div', 'tr-actions');
    actions.appendChild(button('seances-save', 'Enregistrer', 'primary', save));
    if (cameFrom) {
      actions.appendChild(button('seances-back', 'Retour', '', function () {
        if (!mayDrop()) return;
        var sport = cameFrom;
        closeEditor();
        goTo({ step: 2, sport: sport }, 'seances-blank');
      }));
    }
    actions.appendChild(button('seances-cancel', 'Annuler', '', function () {
      closeEditor();
      App.refresh();
      focus('seances-new');
    }));
    card.appendChild(actions);
    return card;
  }

  /* ---------- Liste ---------- */

  function renderDays(w) {
    var state = Store.get();
    var box = el('div');
    var today = picked[w.id] || '0';
    var form = el('div', 'tr-form');
    var options = DAYS.map(function (d, i) { return [String(i), d + ' ' + dayDate(i)]; });
    box.appendChild(el('p', 'meta', 'Ajout à la ' + weekLabel() + '.'));
    form.appendChild(field('seances-day-' + w.id, 'Jour', select(options, today, function (v) {
      picked[w.id] = v;
      App.refresh();
    })));
    form.appendChild(button('seances-addday-' + w.id, 'Ajouter à ce jour', '', function () {
      var day = Number(picked[w.id] || 0);
      if (addedIds(Store.get(), day).indexOf(w.id) >= 0) {
        messages[w.id] = 'Elle est déjà ajoutée au ' + DAYS[day].toLowerCase() + '.';
        App.refresh();
        return;
      }
      setAdded(w, day, true);
    }));
    box.appendChild(form);

    var rest = isObject(state.settings) ? state.settings.restDay : null;
    if (rest !== null && rest !== '' && Number(rest) === Number(today)) {
      box.appendChild(el('p', 'warn', DAYS[Number(today)] + ' est ton jour de repos.'));
    }

    var days = [];
    for (var i = 0; i < 7; i++) if (addedIds(state, i).indexOf(w.id) >= 0) days.push(i);
    if (days.length) {
      box.appendChild(el('p', 'meta', 'Déjà ajoutée cette semaine-là : ' + days.map(function (d) {
        return DAYS[d].toLowerCase() + (rest !== null && rest !== '' && Number(rest) === d ? ' (jour de repos)' : '');
      }).join(', ') + '.'));
      var actions = el('div', 'tr-actions');
      days.forEach(function (d) {
        actions.appendChild(button('seances-remday-' + w.id + '-' + d, 'Retirer du ' + DAYS[d].toLowerCase(), '',
          function () { setAdded(w, d, false); }));
      });
      box.appendChild(actions);
    }

    if (messages[w.id]) {
      var msg = el('p', 'meta', messages[w.id]);
      msg.setAttribute('role', 'status');
      box.appendChild(msg);
    }
    return box;
  }

  // Téléchargement de la séance pour un compteur ou une montre (module export.js, facultatif).
  function renderExport(w) {
    if (typeof WorkoutExport === 'undefined') return null;
    var profile = isObject(Store.get().profile) ? Store.get().profile : {};
    var session = { name: w.name, sport: w.sport, steps: w.steps };
    var options;
    try { options = WorkoutExport.options(session, profile); } catch (e) { return null; }
    if (!Array.isArray(options) || !options.length) return null;
    var box = el('div');
    box.appendChild(el('p', 'meta', 'Télécharger pour tes appareils :'));
    options.forEach(function (o) {
      var row = el('div', 'tr-export');
      row.appendChild(button('seances-export-' + w.id + '-' + o.id, o.label, '', function () {
        try {
          WorkoutExport.download(o.id, session, profile);
        } catch (e) {
          messages[w.id] = 'Téléchargement impossible : ' + (e && e.message ? e.message : 'erreur inconnue') + '.';
          App.refresh();
        }
      }));
      if (o.hint) row.appendChild(el('span', 'meta', o.hint));
      box.appendChild(row);
    });
    return box;
  }

  function renderWorkout(w, zones) {
    var sport = w.sport === 'trail' ? 'trail' : 'velo';
    var card = el('article', 'card ' + sport);
    card.appendChild(el('h3', 'card-title', w.name));
    var head = el('div', 'row');
    head.appendChild(el('span', 'badge', Workouts.SPORTS[w.sport]));
    if (w.key) head.appendChild(el('span', 'badge key', 'Séance clé'));
    head.appendChild(el('span', 'meta', (hasDistance(w) ? '≈ ' : '') + App.formatMinutes(Workouts.duration(w))));
    card.appendChild(head);
    var line = el('p', 'meta', loadText(w));
    if (window.Charts) window.Charts.mark(line, 'charge', Workouts.load(w.steps, w.sport).score);
    card.appendChild(line);
    if (w.objective) card.appendChild(el('p', 'tr-lines', 'Objectif : ' + w.objective));
    card.appendChild(el('p', 'tr-lines', Workouts.describe(w)));
    if (hasDistance(w) && paceNote()) card.appendChild(el('p', 'meta', 'Durée estimée' + paceNote() + '.'));
    var about = w.description || w.notes;
    if (about) card.appendChild(el('p', 'meta tr-lines', about));

    var targets = el('ul', 'tr-list meta');
    Workouts.zonesUsed(w).forEach(function (z) {
      var text = '';
      try { text = SportZones.describe(zones, w.sport, z); } catch (e) { /* id seul */ }
      targets.appendChild(el('li', '', text ? z + ' : ' + text : z));
    });
    card.appendChild(targets);

    var downloads = renderExport(w);
    if (downloads) card.appendChild(downloads);

    card.appendChild(renderDays(w));

    var actions = el('div', 'tr-actions');
    actions.appendChild(button('seances-edit-' + w.id, 'Modifier', '', function () { openEditor(w, w.id); }));
    actions.appendChild(button('seances-dup-' + w.id, 'Dupliquer', '', function () { duplicate(w); }));
    actions.appendChild(button('seances-del-' + w.id, 'Supprimer', 'danger', function () { remove(w); }));
    card.appendChild(actions);
    return card;
  }

  /* ---------- Base de séances (library.js) ---------- */

  var BASE_SPORTS = { velo: 'Vélo', trail: 'Trail / course' };

  function plain(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Même recherche que « Personnalisation » si elle est là.
  function searchBase(q) {
    var list = typeof SessionLibrary === 'undefined' ? [] : SessionLibrary;
    if (typeof MyWeek !== 'undefined' && MyWeek.search) return MyWeek.search(list, { q: q });
    var words = plain(q).split(/\s+/).filter(Boolean);
    return list.filter(function (s) {
      var text = plain([s.name, s.category, s.objective, BASE_SPORTS[s.sport]].join(' '));
      return words.every(function (w) { return text.indexOf(w) >= 0; });
    });
  }

  function isBlocked(sport) {
    var state = Store.get();
    var injury = state.injury;
    return isObject(injury) && Array.isArray(injury.blocked) && injury.blocked.indexOf(sport) >= 0 &&
      (state.weekStart || Store.mondayOf()) >= Store.mondayOf();
  }

  // Groupe repliable dont le contenu n'est construit qu'à la première ouverture.
  function group(key, label, cls, forced, fill) {
    var node = el('details', cls);
    node.open = forced || !!openKeys[key];
    var head = el('summary', '', label);
    head.id = 'seances-sum-' + key;
    node.appendChild(head);
    var done = false;
    function build() {
      if (done) return;
      done = true;
      fill(node);
    }
    if (node.open) build();
    node.addEventListener('toggle', function () {
      if (!forced) openKeys[key] = node.open;
      if (node.open) build();
    });
    return node;
  }

  function copyId(s) { return 'w-base-' + s.id; }

  // La copie dans « mes séances » : créée une fois, ensuite c'est elle (même modifiée) qui sert.
  function ownCopy(s) {
    var found = workouts().filter(function (w) { return w.id === copyId(s); })[0];
    if (found) return { workout: found, created: false };
    var w = {
      id: copyId(s), name: s.name, sport: s.sport, key: false, notes: '', objective: s.objective,
      description: s.description, steps: copy(s.steps)
    };
    return { workout: w, created: true };
  }

  function store(w) {
    Store.update(function (state) {
      if (!Array.isArray(state.workouts)) state.workouts = [];
      state.workouts = state.workouts.filter(function (item) { return !isObject(item) || item.id !== w.id; });
      state.workouts.push(w);
    });
  }

  function copyFromBase(s) {
    var own = ownCopy(s);
    var key = 'lib-' + s.id;
    if (!own.created) {
      messages[key] = 'Elle est déjà dans tes séances.';
      App.refresh();
      return;
    }
    messages[key] = 'Copiée dans tes séances : tu peux la modifier.';
    store(own.workout);
  }

  function addFromBase(s, day) {
    var own = ownCopy(s);
    var key = 'lib-' + s.id;
    var when = DAYS[day].toLowerCase() + ' ' + dayDate(day);
    if (addedIds(Store.get(), day).indexOf(own.workout.id) >= 0) {
      messages[key] = 'Elle est déjà ajoutée au ' + when + '.';
      App.refresh();
      return;
    }
    if (own.created) store(own.workout);
    setAdded(own.workout, day, true);
    messages[key] = 'Ajoutée au ' + when + (own.created ? ' (et copiée dans tes séances).' : '.');
    App.refresh();
  }

  function fillSheet(box, s) {
    var key = 'lib-' + s.id;
    if (isBlocked(s.sport)) box.appendChild(el('p', 'warn', 'Sport bloqué par ta blessure.'));
    var session = { sport: s.sport, duration: s.duration, objective: s.objective, steps: s.steps };
    var shared = typeof WeekPlan !== 'undefined' && WeekPlan.detail ? WeekPlan.detail(session) : null;
    if (shared) box.appendChild(shared);
    else {
      box.appendChild(el('p', 'tr-lines', 'Objectif : ' + s.objective));
      box.appendChild(el('p', 'tr-lines', Workouts.describe(s)));
    }
    box.appendChild(el('p', 'meta tr-lines', s.description));

    var form = el('div', 'tr-form');
    var options = DAYS.map(function (d, i) { return [String(i), d + ' ' + dayDate(i)]; });
    form.appendChild(field('seances-day-' + key, 'Jour (' + weekLabel() + ')', select(options, picked[key] || '0',
      function (v) { picked[key] = v; })));
    form.appendChild(button('seances-addday-' + key, 'Ajouter à ce jour', '', function () {
      addFromBase(s, Number(picked[key] || 0));
    }));
    form.appendChild(button('seances-copy-' + s.id, 'Copier dans mes séances', '', function () { copyFromBase(s); }));
    box.appendChild(form);

    if (messages[key]) {
      var msg = el('p', 'meta', messages[key]);
      msg.setAttribute('role', 'status');
      box.appendChild(msg);
    }
    var downloads = renderExport({ id: key, name: s.name, sport: s.sport, steps: s.steps });
    if (downloads) box.appendChild(downloads);
  }

  function fillBase(box) {
    box.textContent = '';
    var found = searchBase(query);
    var searching = !!query.trim();
    var count = el('p', 'meta', found.length + (found.length > 1 ? ' séances' : ' séance'));
    count.setAttribute('role', 'status');
    box.appendChild(count);
    Object.keys(BASE_SPORTS).forEach(function (sport) {
      var list = found.filter(function (s) { return s.sport === sport; });
      if (!list.length) return;
      var label = BASE_SPORTS[sport] + ' (' + list.length + ')' + (isBlocked(sport) ? ' · bloqué : blessure' : '');
      box.appendChild(group(sport, label, 'tr-sport', searching, function (into) {
        var themes = [];
        list.forEach(function (s) { if (themes.indexOf(s.category) < 0) themes.push(s.category); });
        themes.forEach(function (theme) {
          var same = list.filter(function (s) { return s.category === theme; });
          var key = sport + '-' + plain(theme).replace(/[^a-z0-9]+/g, '-');
          into.appendChild(group(key, theme + ' (' + same.length + ')', 'tr-theme', searching, function (cards) {
            same.forEach(function (s) {
              var load = Workouts.load(s.steps, s.sport);
              var title = s.name + ' · ' + App.formatMinutes(s.duration) + ' · charge ' + load.score + ' (' + load.label + ')';
              cards.appendChild(group('lib-' + s.id, title, 'tr-sheet ' + s.sport, false,
                function (sheet) { fillSheet(sheet, s); }));
            });
          }));
        });
      }));
    });
  }

  function renderBase() {
    var total = searchBase('').length;
    if (!total) return null;
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', 'Base de séances (' + total + ')'));
    var list = el('div');
    var search = input('search', query, function (v) {
      if (v === query) return;
      query = v;
      fillBase(list);
    });
    card.appendChild(field('seances-search', 'Rechercher', search, 'tr-wide'));
    card.appendChild(list);
    fillBase(list);
    return card;
  }

  /* ---------- Création guidée : sport, puis type ---------- */

  function goTo(next, focusId) {
    wizard = next;
    App.refresh();
    if (focusId) focus(focusId);
  }

  function blockedWarning(sport) {
    return el('p', 'warn', (sport === 'velo' ? 'Vélo' : 'Course à pied') + ' bloqué par ta blessure : ' +
      'tu peux préparer la séance, mais pas la faire avant d\'être rétabli.');
  }

  // Thème d'un modèle : le même que dans la base quand il existe sous un autre nom.
  function modelTheme(m) {
    if (m.category === 'Côtes') return 'Côtes et descentes';
    if (m.category === 'Seuil et tempo' && m.sport === 'velo') return 'Seuil';
    return m.category;
  }

  // Types proposés pour un sport : [{ theme, items: [{ id, name, source, model }] }].
  function themes(sport) {
    var out = [];
    function add(theme, item) {
      var group = out.filter(function (g) { return g.theme === theme; })[0];
      if (!group) out.push(group = { theme: theme, items: [] });
      group.items.push(item);
    }
    searchBase('').forEach(function (s) {
      if (s.sport !== sport) return;
      add(s.category, { id: 'seances-from-' + s.id, name: s.name, source: {
        name: s.name, sport: s.sport, key: false, objective: s.objective, description: s.description, steps: s.steps
      } });
    });
    Workouts.models.forEach(function (m, i) {
      if (m.sport === sport) add(modelTheme(m), { id: 'seances-model-' + i, name: m.name, source: m, model: true });
    });
    return out;
  }

  function renderWizard() {
    var card = el('section', 'card');
    var sport = wizard.sport;
    card.appendChild(el('h2', 'card-title', wizard.step === 1 ? 'Nouvelle séance : quel sport ?' :
      'Nouvelle séance ' + (sport === 'velo' ? 'à vélo' : 'de course') + ' : quel type ?'));
    card.appendChild(el('p', 'meta', 'Étape ' + wizard.step + ' sur 3'));

    if (wizard.step === 1) {
      var choices = el('div', 'tr-choices');
      Object.keys(BASE_SPORTS).forEach(function (key) {
        var label = BASE_SPORTS[key] + (isBlocked(key) ? ' · bloqué : blessure' : '');
        choices.appendChild(button('seances-pick-' + key, label, 'tr-choice ' + key, function () {
          goTo({ step: 2, sport: key }, 'seances-blank');
        }));
      });
      card.appendChild(choices);
    } else {
      if (isBlocked(sport)) card.appendChild(blockedWarning(sport));
      card.appendChild(button('seances-blank', 'Séance vide', 'primary', function () {
        openEditor({ name: '', sport: sport, key: false, steps: [newStep()] }, null, sport);
      }));
      themes(sport).forEach(function (g) {
        var key = 'new-' + sport + '-' + plain(g.theme).replace(/[^a-z0-9]+/g, '-');
        card.appendChild(group(key, g.theme + ' (' + g.items.length + ')', 'tr-theme', false, function (into) {
          var list = el('div', 'tr-actions');
          g.items.forEach(function (item) {
            list.appendChild(button(item.id, item.name + (item.model ? ' (modèle)' : ''), '', function () {
              openEditor(item.source, null, sport);
            }));
          });
          into.appendChild(list);
        }));
      });
    }

    var actions = el('div', 'tr-actions');
    actions.appendChild(button('seances-wizard-back', 'Retour', '', function () {
      if (wizard.step === 2) goTo({ step: 1 }, 'seances-pick-' + sport);
      else goTo(null, 'seances-new');
    }));
    actions.appendChild(button('seances-wizard-cancel', 'Annuler', '', function () { goTo(null, 'seances-new'); }));
    card.appendChild(actions);
    return card;
  }

  function render(container) {
    var top = el('div', 'row');
    top.appendChild(button('seances-new', 'Créer une séance', 'primary', function () {
      goTo({ step: 1 }, 'seances-pick-velo');
    }));
    container.appendChild(top);

    if (notice) {
      var status = el('p', 'meta', notice);
      status.setAttribute('role', 'status');
      container.appendChild(status);
    }

    // Pendant le choix, une séance en cours reste en mémoire et revient avec « Annuler ».
    if (wizard) container.appendChild(renderWizard());
    else if (draft) container.appendChild(renderEditor());
    var base = renderBase();
    if (base) container.appendChild(base);

    var list = workouts();
    if (!list.length) {
      container.appendChild(el('p', 'meta', 'Tu n\'as pas encore de séance. Crée la tienne avec « Créer une séance ».'));
      return;
    }
    var zones = computeZones();
    var grid = el('div', 'grid');
    list.forEach(function (w) { grid.appendChild(renderWorkout(w, zones)); });
    container.appendChild(grid);
  }

  App.registerView({ id: 'seances', title: 'Séances', order: 3, render: render });
})();
