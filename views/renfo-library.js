/* Onglet « Renfo » : bibliothèque des quotidiennes, des bouts et des séances enregistrées. */
(function () {
  'use strict';

  var lieuFilter = '';
  var areaFilter = '';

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

  function matches(lieu, areas) {
    return (!lieuFilter || lieu === lieuFilter) && (!areaFilter || areas.indexOf(areaFilter) >= 0);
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
    return list.filter(function (r) { return matches('partout', areasOf(r)); }).map(function (r) {
      var c = card(r.name, App.formatMinutes(r.duration) + ' · ' + Workouts.LIEUX.partout, areasOf(r));
      if (r.goal) c.appendChild(el('p', '', r.goal));
      c.appendChild(details('Exercices', exerciseList(r.exercises)));
      return c;
    });
  }

  function brickCards(bricks, customIds) {
    return bricks.filter(function (b) { return matches(b.lieu, areasOf(b)); }).map(function (b) {
      var custom = customIds.indexOf(b.id) >= 0;
      var c = card(b.name, App.formatMinutes(b.duration) + ' · ' + Workouts.LIEUX[b.lieu] +
        ' · charge jambes ' + (b.legLoad === 'fort' ? 'forte' : 'faible'), areasOf(b));
      if (custom) c.appendChild(el('span', 'badge', 'perso'));
      if (b.goal) c.appendChild(el('p', '', b.goal));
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
      if (!matches(lieu, areas)) return;
      var total = found.reduce(function (n, b) { return n + minutes(b.duration); }, 0);
      var c = card(t.name, App.formatMinutes(total) + (lieu ? ' · ' + Workouts.LIEUX[lieu] : ''), areas);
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
      container.appendChild(filters);

      section(container, 'Séances enregistrées', templateCards(templates, byId),
        templates.length ? 'Aucune séance ne correspond aux filtres.' : 'Aucune séance enregistrée : compose-en une dans « Créer un renfo ».');
      section(container, 'Renfo quotidien', dailyCards(), 'Aucune séance quotidienne ne correspond aux filtres.');
      section(container, 'Bouts', brickCards(bricks, customIds), 'Aucun bout ne correspond aux filtres.');
    }
  });
})();
