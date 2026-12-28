/* Onglet « Créer un renfo » : composer une séance à partir de bouts, et personnaliser un bout.
   Les brouillons et messages vivent ici : Store.update réaffiche tout l'onglet. */
(function () {
  'use strict';

  var session = emptySession();   // {id, name, brickIds}
  var brick = null;               // brouillon de bout, null si l'éditeur est fermé
  var pick = '';                  // bout choisi dans la liste d'ajout
  var message = '';
  var errors = [];                // erreurs de la séance
  var brickErrors = [];
  var source = '';                // bout choisi comme point de départ
  var browsing = false;           // liste des blocs dépliée
  var sessionBase = JSON.stringify(session);  // états tels qu'ouverts : détectent les saisies
  var brickBase = '';             // non enregistrées

  function sessionDirty() { return JSON.stringify(session) !== sessionBase; }
  function brickDirty() { return !!brick && JSON.stringify(brick) !== brickBase; }

  function emptySession() { return { id: null, name: '', brickIds: [] }; }
  function obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function text(v) { return typeof v === 'string' ? v : ''; }
  function el(tag, cls, content) { return App.el(tag, cls, content); }

  function bricks() { return Workouts.valid(Store.allBricks(), Workouts.validateBrick); }
  function find(list, id) { return list.filter(function (b) { return b.id === id; })[0]; }
  function templates() { return Workouts.valid(Store.get().renfoTemplates, Workouts.validateTemplate); }
  function isCustom(id) {
    return arr(Store.get().customBricks).some(function (b) { return obj(b) && b.id === id; });
  }

  function button(id, label, cls, onClick, disabled) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.id = id;
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function field(id, label, control, cls) {
    var wrap = el('div', 'field' + (cls ? ' ' + cls : ''));
    var l = el('label', '', label);
    l.htmlFor = id;
    control.id = id;
    wrap.appendChild(l);
    wrap.appendChild(control);
    return wrap;
  }

  // Champ texte ou nombre : met à jour le brouillon sans réafficher.
  function input(id, label, value, onInput, type, cls) {
    var i = el(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') i.type = type || 'text';
    i.value = value;
    i.addEventListener('input', function () { onInput(i.value); });
    return field(id, label, i, cls);
  }

  function select(id, label, pairs, value, onChange) {
    var s = el('select');
    pairs.forEach(function (p) {
      var o = el('option', '', p[1]);
      o.value = p[0];
      s.appendChild(o);
    });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); });
    return field(id, label, s);
  }

  function move(list, i, delta) {
    var item = list.splice(i, 1)[0];
    list.splice(i + delta, 0, item);
  }

  // Boutons monter / descendre / retirer d'une ligne.
  function rowActions(prefix, key, list, i, what) {
    var row = el('div', 'tr-actions');
    function act(suffix, label, cls, disabled, fn) {
      var b = button(prefix + '-' + suffix + '-' + key, label, cls, function () { fn(); message = ''; App.refresh(); }, disabled);
      b.setAttribute('aria-label', label + ' ' + what);
      row.appendChild(b);
    }
    act('up', 'Monter', 'btn', i === 0, function () { move(list, i, -1); });
    act('down', 'Descendre', 'btn', i === list.length - 1, function () { move(list, i, 1); });
    act('del', 'Retirer', 'btn danger', false, function () { list.splice(i, 1); });
    return row;
  }

  function errorList(box, list) {
    list.forEach(function (e) {
      var p = el('p', 'warn', e);
      p.setAttribute('role', 'alert');
      box.appendChild(p);
    });
  }

  /* --- Composer --- */

  function saveSession(asCopy) {
    var known = bricks();
    var draft = {
      name: session.name.trim(),
      brickIds: session.brickIds.filter(function (id) { return find(known, id); })
    };
    errors = Workouts.validateTemplate(draft);
    message = '';
    if (errors.length) { App.refresh(); return; }
    var existing = !asCopy && session.id && find(templates(), session.id);
    if (asCopy) {
      var old = session.id && find(templates(), session.id);
      if (old && old.name === draft.name) draft.name = draft.name.slice(0, 72) + ' (copie)';
    }
    var saved = { id: existing ? session.id : Store.newId('r'), name: draft.name, brickIds: draft.brickIds };
    session = { id: saved.id, name: saved.name, brickIds: saved.brickIds.slice() };
    sessionBase = JSON.stringify(session);
    message = 'Séance « ' + saved.name + ' » enregistrée.';
    Store.update(function (s) {
      var list = arr(s.renfoTemplates).slice();
      var at = -1;
      list.forEach(function (t, i) { if (obj(t) && t.id === saved.id) at = i; });
      if (at < 0) list.push(saved); else list[at] = saved;
      s.renfoTemplates = list;
    });
  }

  function composer(known) {
    // Séance supprimée depuis la bibliothèque : on repart à zéro, sauf saisies en cours.
    if (session.id && !find(templates(), session.id)) {
      if (sessionDirty()) session.id = null;
      else { session = emptySession(); sessionBase = JSON.stringify(session); }
    }
    var card = el('section', 'card renfo');
    card.appendChild(el('h2', 'card-title', session.id ? 'Modifier ma séance de renfo' : 'Composer une séance de renfo'));

    var saved = templates();
    if (saved.length) {
      var load = [['', 'Nouvelle séance']].concat(saved.map(function (t) { return [t.id, t.name]; }));
      card.appendChild(select('mk-load', 'Séance à modifier', load, session.id && find(saved, session.id) ? session.id : '', function (id) {
        loadTemplate(id);
        App.refresh();
      }));
    }

    card.appendChild(input('mk-name', 'Nom de la séance', session.name, function (v) { session.name = v; }, 'text', 'tr-wide'));

    if (!find(known, pick)) pick = known.length ? known[0].id : '';
    var add = el('div', 'tr-form');
    add.appendChild(select('mk-pick', 'Bout à ajouter', known.map(function (b) {
      return [b.id, b.name + ' (' + App.formatMinutes(b.duration) + ', ' + Workouts.LIEUX[b.lieu] + ')' +
        (isCustom(b.id) ? ' · perso' : '')];
    }), pick, function (v) { pick = v; }));
    add.appendChild(button('mk-add', 'Ajouter', 'btn', function () { addBrick(pick); }, !known.length));
    card.appendChild(add);
    card.appendChild(browser(known));

    var chosen = session.brickIds.map(function (id) { return find(known, id); });
    var total = chosen.reduce(function (n, b) { return n + (b ? b.duration : 0); }, 0);
    var sum = el('p', 'meta', 'Durée totale : ' + App.formatMinutes(total) + ' (repère ≈ 1 h)');
    sum.setAttribute('aria-live', 'polite');
    card.appendChild(sum);
    var found = chosen.filter(Boolean);
    if (found.length) card.appendChild(window.RenfoInfo.kneeBadge(window.RenfoInfo.kneeOf(found)));
    if (chosen.length && total < 45) card.appendChild(el('p', 'warn', 'Séance courte : moins de 45 min.'));
    if (total > 75) card.appendChild(el('p', 'warn', 'Séance longue : plus de 75 min.'));

    if (!chosen.length) card.appendChild(el('p', 'meta', 'Aucun bout pour l\'instant.'));
    var seen = {};
    chosen.forEach(function (b, i) {
      var id = session.brickIds[i];
      seen[id] = (seen[id] || 0) + 1;
      var key = id + '-' + seen[id];
      var block = el('div', 'tr-block');
      var name = b ? b.name : 'Bout disparu';
      block.appendChild(el('strong', '', (i + 1) + '. ' + name + (b ? ' · ' + App.formatMinutes(b.duration) : '')));
      if (b) {
        var ul = el('ol', 'tr-list');
        b.exercises.forEach(function (e) {
          ul.appendChild(el('li', '', e.name + (e.dose ? ' : ' + e.dose : '')));
        });
        block.appendChild(ul);
      } else {
        block.appendChild(el('p', 'warn', 'Ce bout n\'existe plus : il ne sera pas enregistré.'));
      }
      block.appendChild(rowActions('mk', key, session.brickIds, i, name));
      card.appendChild(block);
    });

    errorList(card, errors);
    var actions = el('div', 'tr-actions');
    actions.appendChild(button('mk-save', session.id ? 'Enregistrer les modifications' : 'Enregistrer la séance',
      'btn primary', function () { saveSession(false); }));
    if (session.id) actions.appendChild(button('mk-copy', 'Enregistrer comme copie', 'btn', function () { saveSession(true); }));
    actions.appendChild(button('mk-reset', 'Nouvelle séance', 'btn', function () {
      loadTemplate('');
      App.refresh();
    }));
    card.appendChild(actions);
    return card;
  }

  function addBrick(id) {
    if (!id) return;
    message = '';
    errors = [];
    // La semaine coche chaque bout une seule fois : pas de doublon ici non plus.
    if (session.brickIds.indexOf(id) >= 0) errors = ['Ce bout est déjà dans la séance.'];
    else session.brickIds.push(id);
    App.refresh();
  }

  // Blocs d'abord, avec but, matériel, durée et genoux, pour choisir sans les connaître par cœur.
  function browser(known) {
    var d = el('details');
    d.open = browsing;
    d.addEventListener('toggle', function () { browsing = d.open; });
    d.appendChild(el('summary', '', 'Parcourir les blocs'));
    known.slice().sort(function (a, b) {
      return (a.id.indexOf('bloc-') === 0 ? 0 : 1) - (b.id.indexOf('bloc-') === 0 ? 0 : 1);
    }).forEach(function (b) {
      var block = el('div', 'tr-block');
      block.appendChild(el('strong', '', b.name));
      block.appendChild(el('p', 'meta', App.formatMinutes(b.duration) + ' · ' + Workouts.LIEUX[b.lieu] +
        (b.material ? ' · ' + b.material : '')));
      if (b.goal) block.appendChild(el('p', 'meta', b.goal));
      block.appendChild(window.RenfoInfo.kneeBadge(b.knee));
      var inside = session.brickIds.indexOf(b.id) >= 0;
      var row = el('div', 'tr-actions');
      row.appendChild(button('mk-add-' + b.id, inside ? 'Ajouté' : 'Ajouter', 'btn', function () { addBrick(b.id); }, inside));
      block.appendChild(row);
      d.appendChild(block);
    });
    return d;
  }

  function loadTemplate(id) {
    if (sessionDirty() && !window.confirm('Abandonner la séance de renfo en cours, sans l\'enregistrer ?')) return;
    var t = id && find(templates(), id);
    session = t ? { id: t.id, name: t.name, brickIds: t.brickIds.slice() } : emptySession();
    sessionBase = JSON.stringify(session);
    errors = [];
    message = '';
  }

  /* --- Personnaliser un bout --- */

  var rowSerial = 0;
  function exercise(e) {
    return { key: ++rowSerial, name: obj(e) ? text(e.name) : '', dose: obj(e) ? text(e.dose) : '' };
  }

  // Sans source : bout vide. Source du catalogue : copie. Source perso : modification.
  function openBrick(from) {
    if (brickDirty() && !window.confirm('Abandonner le bout en cours, sans l\'enregistrer ?')) return;
    var b = obj(from) ? from : null;
    var own = !!b && isCustom(b.id);
    brick = {
      id: own ? b.id : null,
      from: b && !own ? text(b.name) : '',
      name: b ? (own ? text(b.name) : text(b.name).slice(0, 72) + ' (perso)') : '',
      duration: b && typeof b.duration === 'number' ? String(b.duration) : '',
      lieu: b ? text(b.lieu) : 'partout',
      legLoad: b ? text(b.legLoad) : 'faible',
      knee: b ? text(b.knee) : '',
      material: b ? text(b.material) : '',
      goal: b ? text(b.goal) : '',
      areas: b ? arr(b.areas).filter(function (a) { return Object.prototype.hasOwnProperty.call(Workouts.AREAS, a); }) : [],
      exercises: b && arr(b.exercises).length ? b.exercises.map(exercise) : [exercise()]
    };
    brickBase = JSON.stringify(brick);
    brickErrors = [];
    message = '';
  }

  function saveBrick() {
    var saved = {
      id: brick.id || Store.newId('b'),
      name: brick.name.trim(),
      duration: Number(String(brick.duration).replace(',', '.')),
      lieu: brick.lieu,
      legLoad: brick.legLoad,
      goal: brick.goal.trim(),
      areas: brick.areas.slice(),
      exercises: brick.exercises.filter(function (e) { return e.name.trim() || e.dose.trim(); }).map(function (e) {
        return { name: e.name.trim(), dose: e.dose.trim() };
      })
    };
    if (brick.knee) saved.knee = brick.knee;
    if (brick.material.trim()) saved.material = brick.material.trim().slice(0, 120);
    brickErrors = Workouts.validateBrick(saved);
    message = '';
    if (brickErrors.length) { App.refresh(); return; }
    brick = null;
    pick = saved.id;
    message = 'Bout « ' + saved.name + ' » enregistré.';
    Store.update(function (s) {
      var list = arr(s.customBricks).slice();
      var at = -1;
      list.forEach(function (b, i) { if (obj(b) && b.id === saved.id) at = i; });
      if (at < 0) list.push(saved); else list[at] = saved;
      s.customBricks = list;
    });
  }

  function brickEditor(known) {
    var card = el('section', 'card renfo');
    card.id = 'bk-card';
    card.appendChild(el('h2', 'card-title', 'Personnaliser un bout'));

    if (!brick) {
      if (!find(known, source)) source = known.length ? known[0].id : '';
      var row = el('div', 'tr-form');
      if (known.length) {
        row.appendChild(select('bk-source', 'Partir d\'un bout existant', known.map(function (b) {
          return [b.id, b.name + (isCustom(b.id) ? ' · perso' : '')];
        }), source, function (v) { source = v; }));
        row.appendChild(button('bk-open', 'Personnaliser', 'btn', function () {
          openBrick(find(bricks(), source));
          App.refresh();
        }));
      }
      row.appendChild(button('bk-new', 'Créer un bout vide', 'btn', function () { openBrick(null); App.refresh(); }));
      card.appendChild(row);
      return card;
    }

    var d = brick;
    card.appendChild(el('p', 'meta', d.id ? 'Modification d\'un bout perso.' :
      d.from ? 'Copie de « ' + d.from + ' » : l\'original reste intact.' : 'Nouveau bout.'));
    card.appendChild(input('bk-name', 'Nom', d.name, function (v) { d.name = v; }, 'text', 'tr-wide'));
    var form = el('div', 'tr-form');
    var dur = input('bk-duration', 'Durée (minutes)', d.duration, function (v) { d.duration = v; }, 'number', 'tr-num');
    var durInput = dur.children[1];
    durInput.min = 1;
    durInput.max = 240;
    form.appendChild(dur);
    form.appendChild(select('bk-lieu', 'Lieu', Object.keys(Workouts.LIEUX).map(function (k) {
      return [k, Workouts.LIEUX[k]];
    }), d.lieu, function (v) { d.lieu = v; }));
    form.appendChild(select('bk-load', 'Charge sur les jambes', [['faible', 'Faible'], ['fort', 'Forte']], d.legLoad,
      function (v) { d.legLoad = v; }));
    form.appendChild(select('bk-knee', 'Charge des genoux', [['', 'Non renseigné'], ['faible', 'Faible'], ['modere', 'Modérée'], ['fort', 'Forte']],
      d.knee, function (v) { d.knee = v; }));
    card.appendChild(form);
    card.appendChild(input('bk-material', 'Matériel', d.material, function (v) { d.material = v; }, 'text', 'tr-wide'));
    card.appendChild(input('bk-goal', 'Objectif', d.goal, function (v) { d.goal = v; }, 'textarea', 'tr-wide'));

    var set = el('fieldset', 'tr-block');
    set.appendChild(el('legend', '', 'Zones travaillées'));
    var checks = el('div', 'row');
    Object.keys(Workouts.AREAS).forEach(function (a) {
      var label = el('label', 'tr-check');
      var box = el('input');
      box.type = 'checkbox';
      box.id = 'bk-area-' + a;
      box.checked = d.areas.indexOf(a) >= 0;
      box.addEventListener('change', function () {
        d.areas = d.areas.filter(function (x) { return x !== a; });
        if (box.checked) d.areas.push(a);
      });
      label.htmlFor = box.id;
      label.appendChild(box);
      label.appendChild(el('span', '', Workouts.AREAS[a]));
      checks.appendChild(label);
    });
    set.appendChild(checks);
    card.appendChild(set);

    card.appendChild(el('h3', '', 'Exercices'));
    d.exercises.forEach(function (e, i) {
      var block = el('div', 'tr-block');
      var line = el('div', 'tr-form');
      line.appendChild(input('bk-exname-' + e.key, 'Exercice ' + (i + 1), e.name, function (v) { e.name = v; }));
      line.appendChild(input('bk-exdose-' + e.key, 'Dosage', e.dose, function (v) { e.dose = v; }));
      block.appendChild(line);
      block.appendChild(rowActions('bk', e.key, d.exercises, i, 'exercice ' + (i + 1)));
      card.appendChild(block);
    });
    card.appendChild(button('bk-addex', 'Ajouter un exercice', 'btn', function () {
      d.exercises.push(exercise());
      App.refresh();
    }));

    errorList(card, brickErrors);
    var actions = el('div', 'tr-actions');
    actions.appendChild(button('bk-save', 'Enregistrer le bout', 'btn primary', saveBrick));
    actions.appendChild(button('bk-cancel', 'Annuler', 'btn', function () {
      brick = null;
      brickErrors = [];
      App.refresh();
    }));
    card.appendChild(actions);
    return card;
  }

  App.registerView({
    id: 'mon-renfo', title: 'Créer un renfo', parent: 'renfo', order: 5,
    render: function (container) {
      var known = bricks();
      if (message) {
        var p = el('p', 'card', message);
        p.setAttribute('role', 'status');
        container.appendChild(p);
      }
      var cards = [composer(known), brickEditor(known)];
      // L'éditeur ouvert passe en premier : il est visible tout de suite sur téléphone.
      if (brick) cards.reverse();
      cards.forEach(function (c) { container.appendChild(c); });
    }
  });

  window.RenfoBuilder = {
    editTemplate: function (id) {
      if (!brickDirty()) brick = null;
      loadTemplate(id);
      App.show('mon-renfo');
    },
    customizeBrick: function (id) {
      openBrick(find(bricks(), id));
      App.show('mon-renfo');
    }
  };
})();
