/* Onglet « Renfo » : bibliothèque des quotidiennes, des bouts et des séances enregistrées. */
(function () {
  'use strict';

  var lieuFilter = '';
  var areaFilter = '';
  var kneeFilter = '';
  var sportFilter = '';

  // Contrainte sur les genoux : estimation de l'application, pas un avis médical.
  var KNEE = { faible: 'faible', modere: 'modérée', fort: 'forte' };
  var RANK = { faible: 1, modere: 2, fort: 3 };
  var KNEE_FILTER = { faible: 'Genoux ménagés seulement', modere: 'Faible ou modérée' };
  var SPORTS = { 'Trail': 'Trail', 'Vélo': 'Vélo' };

  // La plus forte contrainte des blocs ; inconnue ('') si un bloc perso ne la précise pas et qu'aucun n'est fort.
  function kneeOf(list) {
    var worst = '', unknown = false;
    list.forEach(function (b) {
      if (!b || !RANK.hasOwnProperty(b.knee)) unknown = true;
      else if (!worst || RANK[b.knee] > RANK[worst]) worst = b.knee;
    });
    return unknown && worst !== 'fort' ? '' : worst;
  }

  function kneeBadge(knee) {
    return el('span', 'badge knee-' + (knee || 'inconnu'), 'Genoux : ' + (KNEE[knee] || 'non renseigné'));
  }

  function obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function el(tag, cls, text) { return App.el(tag, cls, text); }

  function button(id, label, cls, onClick) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function areasOf(brick) {
    return arr(brick.areas).filter(function (a) { return Object.prototype.hasOwnProperty.call(Workouts.AREAS, a); });
  }

  function matches(lieu, areas, knee) {
    return (!lieuFilter || lieu === lieuFilter) && (!areaFilter || areas.indexOf(areaFilter) >= 0) &&
      (!kneeFilter || (!!RANK[knee] && RANK[knee] <= RANK[kneeFilter]));
  }

  function minutes(v) { return typeof v === 'number' && v > 0 ? v : 0; }

  function exerciseList(exercises) {
    var ul = el('ul', 'tr-list');
    arr(exercises).filter(obj).forEach(function (e) {
      ul.appendChild(el('li', '', String(e.name || '') + (e.dose ? ' : ' + e.dose : '')));
    });
    return ul;
  }

  function details(title, content) {
    var d = el('details');
    d.appendChild(el('summary', '', title));
    d.appendChild(content);
    return d;
  }

  function card(title, meta, areas) {
    var c = el('article', 'card renfo');
    c.appendChild(el('h3', 'card-title', title));
    c.appendChild(el('p', 'meta', meta));
    if (areas.length) {
      var row = el('div', 'row');
      areas.forEach(function (a) { row.appendChild(el('span', 'badge', Workouts.AREAS[a])); });
      c.appendChild(row);
    }
    return c;
  }

  // Retire un bout perso partout ; les séances devenues vides sont supprimées.
  function removeBrick(s, id) {
    var keep = function (x) { return x !== id; };
    s.customBricks = arr(s.customBricks).filter(function (b) { return !obj(b) || b.id !== id; });
    s.renfoTemplates = arr(s.renfoTemplates).filter(function (t) {
      if (!obj(t) || arr(t.brickIds).indexOf(id) < 0) return true;
      t.brickIds = t.brickIds.filter(keep);
      return t.brickIds.length > 0;
    });
    var days = obj(s.week) && obj(s.week.bricks) ? s.week.bricks : {};
    Object.keys(days).forEach(function (d) {
      if (Array.isArray(days[d])) days[d] = days[d].filter(keep);
    });
  }

  function section(container, title, cards, empty) {
    container.appendChild(el('h2', '', title));
    if (!cards.length) { container.appendChild(el('p', 'meta', empty)); return; }
    var grid = el('div', 'grid');
    cards.forEach(function (c) { grid.appendChild(c); });
    container.appendChild(grid);
  }

  function select(id, label, map, value, onChange) {
    var wrap = el('div', 'field');
    var l = el('label', '', label);
    l.htmlFor = id;
    var s = el('select');
    s.id = id;
    [['', 'Tout']].concat(Object.keys(map).map(function (k) { return [k, map[k]]; })).forEach(function (p) {
      var o = el('option', '', p[1]);
      o.value = p[0];
      s.appendChild(o);
    });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); App.refresh(); });
    wrap.appendChild(l);
    wrap.appendChild(s);
    return wrap;
  }

  function dailyCards() {
    var list = typeof SPORT_DATA !== 'undefined' ? arr(SPORT_DATA.dailyRenfo) : [];
    return list.filter(function (r) { return matches('partout', areasOf(r), r.knee); }).map(function (r) {
      var c = card(r.name, App.formatMinutes(r.duration) + ' · ' + Workouts.LIEUX.partout, areasOf(r));
      c.appendChild(kneeBadge(r.knee));
      if (r.goal) c.appendChild(el('p', '', r.goal));
      c.appendChild(details('Exercices', exerciseList(r.exercises)));
      return c;
    });
  }

  function brickCards(bricks, customIds) {
    return bricks.filter(function (b) { return matches(b.lieu, areasOf(b), b.knee); }).map(function (b) {
      var custom = customIds.indexOf(b.id) >= 0;
      var c = card(b.name, App.formatMinutes(b.duration) + ' · ' + Workouts.LIEUX[b.lieu] +
        ' · charge jambes ' + (b.legLoad === 'fort' ? 'forte' : 'faible'), areasOf(b));
      if (custom) c.appendChild(el('span', 'badge', 'perso'));
      c.appendChild(kneeBadge(b.knee));
      if (b.goal) c.appendChild(el('p', '', b.goal));
      if (b.material) c.appendChild(el('p', 'meta', 'Matériel : ' + b.material));
      c.appendChild(details('Exercices', exerciseList(b.exercises)));
      var actions = el('div', 'tr-actions');
      actions.appendChild(button('lib-custom-' + b.id, 'Personnaliser', 'btn', function () {
        window.RenfoBuilder.customizeBrick(b.id);
      }));
      if (custom) {
        actions.appendChild(button('lib-delb-' + b.id, 'Supprimer', 'btn danger', function () {
          if (!window.confirm('Supprimer le bout « ' + b.name + ' » ? Il sera aussi retiré de tes séances enregistrées ' +
            'et de ta semaine ; les séances devenues vides seront supprimées.')) return;
          Store.update(function (s) { removeBrick(s, b.id); });
        }));
      }
      c.appendChild(actions);
      return c;
    });
  }

  function templateCards(templates, byId) {
    var out = [];
    templates.forEach(function (t) {
      var ids = arr(t.brickIds);
      var found = ids.map(function (id) { return byId['$' + id]; }).filter(Boolean);
      var areas = [];
      found.forEach(function (b) {
        areasOf(b).forEach(function (a) { if (areas.indexOf(a) < 0) areas.push(a); });
      });
      var lieu = !found.length ? '' :
        found.every(function (b) { return b.lieu === 'partout'; }) ? 'partout' : 'salle';
      var knee = found.length ? kneeOf(found) : '';
      if (!matches(lieu, areas, knee)) return;
      var total = found.reduce(function (n, b) { return n + minutes(b.duration); }, 0);
      var c = card(t.name, App.formatMinutes(total) + (lieu ? ' · ' + Workouts.LIEUX[lieu] : ''), areas);
      c.appendChild(kneeBadge(knee));
      if (found.length < ids.length) {
        c.appendChild(el('p', 'warn', 'Un ou plusieurs bouts de cette séance n\'existent plus.'));
      }
      var body = el('div');
      found.forEach(function (b) {
        body.appendChild(el('h4', '', b.name + ' (' + App.formatMinutes(b.duration) + ')'));
        body.appendChild(exerciseList(b.exercises));
      });
      c.appendChild(details('Bouts et exercices', body));
      var actions = el('div', 'tr-actions');
      actions.appendChild(button('lib-edit-' + t.id, 'Modifier', 'btn', function () {
        window.RenfoBuilder.editTemplate(t.id);
      }));
      actions.appendChild(button('lib-delt-' + t.id, 'Supprimer', 'btn danger', function () {
        if (!window.confirm('Supprimer la séance « ' + t.name + ' » ?')) return;
        Store.update(function (s) {
          s.renfoTemplates = arr(s.renfoTemplates).filter(function (x) { return !obj(x) || x.id !== t.id; });
        });
      }));
      c.appendChild(actions);
      out.push(c);
    });
    return out;
  }

  function sessionCards(byId) {
    var list = typeof SPORT_DATA !== 'undefined' ? arr(SPORT_DATA.sessions) : [];
    var saved = arr(Store.get().renfoTemplates).filter(obj);
    var out = [];
    list.forEach(function (s) {
      var found = arr(s.brickIds).map(function (id) { return byId['$' + id]; }).filter(Boolean);
      var areas = [];
      found.forEach(function (b) {
        areasOf(b).forEach(function (a) { if (areas.indexOf(a) < 0) areas.push(a); });
      });
      var lieu = found.every(function (b) { return b.lieu === 'partout'; }) ? 'partout' : 'salle';
      var knee = kneeOf(found);
      if (sportFilter && s.sport.indexOf(sportFilter) < 0 && s.sport.indexOf(sportFilter.toLowerCase()) < 0) return;
      if (!matches(lieu, areas, knee)) return;
      var total = found.reduce(function (n, b) { return n + minutes(b.duration); }, 0);
      var c = card(s.name, s.sport + ' · ' + App.formatMinutes(total) + ' · ' + Workouts.LIEUX[lieu], areas);
      c.appendChild(kneeBadge(knee));
      c.appendChild(el('p', '', s.goal));
      var body = el('div');
      found.forEach(function (b) {
        body.appendChild(el('h4', '', b.name + ' (' + App.formatMinutes(b.duration) + ', genoux : ' + (KNEE[b.knee] || '?') + ')'));
        body.appendChild(exerciseList(b.exercises));
      });
      c.appendChild(details('Blocs et exercices', body));
      var added = saved.some(function (t) { return t.name === s.name; });
      var actions = el('div', 'tr-actions');
      actions.appendChild(button('lib-run-' + s.id, 'Lancer en mode guidé', 'btn primary', function () {
        window.RenfoGuide.launch('s:' + s.id);
      }));
      var add = button('lib-add-' + s.id, added ? 'Dans mes séances' : 'Ajouter à mes séances', 'btn', function () {
        var copy = { id: Store.newId('r'), name: s.name, brickIds: s.brickIds.slice() };
        Store.update(function (st) { st.renfoTemplates = arr(st.renfoTemplates).concat([copy]); });
      });
      add.disabled = added;
      actions.appendChild(add);
      c.appendChild(actions);
      out.push(c);
    });
    return out;
  }

  // Rappel affiché tant qu'une blessure est signalée ou que le genou est coché dans les préférences.
  function kneeNotice() {
    var st = Store.get();
    var prefs = obj(st.preferences) ? arr(st.preferences.injuries) : [];
    if (!obj(st.injury) && prefs.indexOf('genou') < 0) return null;
    var box = el('div', 'card alerts');
    box.appendChild(el('p', 'warn', 'Si tes genoux sont touchés : repère les badges « Genoux ». Le filtre « Genoux ménagés seulement » pour ' +
      'écarter le reste. Estimation de l\'application, pas un avis médical : arrête si ça fait mal et fais-toi conseiller.'));
    return box;
  }

  window.RenfoInfo = { kneeOf: kneeOf, kneeBadge: kneeBadge, KNEE: KNEE };

  App.registerView({
    id: 'renfo', title: 'Renfo', sub: 'Bibliothèque', order: 4,
    render: function (container) {
      var bricks = Workouts.valid(Store.allBricks(), Workouts.validateBrick);
      var customIds = arr(Store.get().customBricks).filter(obj).map(function (b) { return b.id; });
      var byId = {};
      bricks.forEach(function (b) { byId['$' + b.id] = b; });
      var templates = Workouts.valid(Store.get().renfoTemplates, Workouts.validateTemplate);

      var filters = el('div', 'card tr-form');
      filters.appendChild(select('lib-lieu', 'Lieu', Workouts.LIEUX, lieuFilter, function (v) { lieuFilter = v; }));
      filters.appendChild(select('lib-area', 'Zone travaillée', Workouts.AREAS, areaFilter, function (v) { areaFilter = v; }));
      filters.appendChild(select('lib-knee', 'Charge des genoux', KNEE_FILTER, kneeFilter, function (v) { kneeFilter = v; }));
      filters.appendChild(select('lib-sport', 'Sport (séances toutes faites)', SPORTS, sportFilter, function (v) { sportFilter = v; }));
      var notice = kneeNotice();
      if (notice) container.appendChild(notice);
      container.appendChild(filters);
      section(container, 'Séances toutes faites', sessionCards(byId), 'Aucune séance toute faite ne correspond aux filtres.');

      section(container, 'Séances enregistrées', templateCards(templates, byId),
        templates.length ? 'Aucune séance ne correspond aux filtres.' : 'Aucune séance enregistrée : compose-en une dans « Créer un renfo ».');
      section(container, 'Renfo quotidien', dailyCards(), 'Aucune séance quotidienne ne correspond aux filtres.');
      var ordered = bricks.filter(function (b) { return b.id.indexOf('bloc-') === 0; })
        .concat(bricks.filter(function (b) { return b.id.indexOf('bloc-') !== 0; }));
      section(container, 'Blocs à assembler', brickCards(ordered, customIds), 'Aucun bloc ne correspond aux filtres.');
    }
  });
})();
