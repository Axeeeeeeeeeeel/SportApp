/* Onglet Profil : saisie des repères et tableau des zones. */
(function (root) {
  'use strict';

  var App = root.App, Store = root.Store, Zones = root.SportZones;

  var FIELDS = [
    { id: 'fcSeuil', label: 'FC seuil (bpm)', inputmode: 'numeric', placeholder: '' },
    { id: 'ftp', label: 'FTP (W)', inputmode: 'numeric', placeholder: '' },
    { id: 'allure10k', label: 'Allure 10 km (m:ss /km)', inputmode: 'text', placeholder: 'm:ss' }
  ];

  var COLUMNS = [
    { key: 'fc', title: 'FC', format: function (r) { return Zones.formatRange(r, 'bpm'); } },
    { key: 'power', title: 'Puissance vélo', format: function (r) { return Zones.formatRange(r, 'W'); } },
    { key: 'pace', title: 'Allure course', format: function (r) { return Zones.formatPaceRange(r); } }
  ];

  // Sépare les valeurs exploitables des erreurs, champ par champ.
  function analyse(profile) {
    var valid = {}, errors = {};
    FIELDS.forEach(function (field) {
      var raw = profile[field.id];
      var value = field.id === 'allure10k' ? Zones.parsePace(raw) : raw;
      var one = {};
      one[field.id] = value;
      try {
        Zones.compute(one);
        valid[field.id] = value;
      } catch (e) {
        errors[field.id] = field.id === 'allure10k' && value !== value
          ? 'Allure 10 km : format illisible, écris par exemple 4:30.'
          : e.message;
      }
    });
    return { zones: Zones.compute(valid), errors: errors };
  }

  function renderField(field, value, error) {
    var box = App.el('div', 'field');
    var label = App.el('label', '', field.label);
    label.htmlFor = field.id;
    var input = App.el('input');
    input.id = field.id;
    input.type = 'text';
    input.setAttribute('inputmode', field.inputmode);
    input.setAttribute('autocomplete', 'off');
    if (field.placeholder) input.placeholder = field.placeholder;
    input.value = typeof value === 'string' ? value : '';
    input.addEventListener('change', function () {
      var text = input.value.trim();
      // Différé : le focus a le temps de passer au champ suivant avant le réaffichage.
      root.setTimeout(function () {
        Store.update(function (state) { state.profile[field.id] = text; });
      }, 0);
    });
    box.appendChild(label);
    box.appendChild(input);
    if (error) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', field.id + '-erreur');
      var message = App.el('div', 'warn', error);
      message.id = field.id + '-erreur';
      box.appendChild(message);
    }
    return box;
  }

  function renderTable(zones) {
    var card = App.el('section', 'card');
    card.appendChild(App.el('h2', 'card-title', 'Mes zones'));
    var columns = COLUMNS.filter(function (c) { return zones[0][c.key]; });
    if (!columns.length) {
      card.appendChild(App.el('p', 'meta',
        'Renseigne au moins une valeur (FC seuil, FTP ou allure 10 km) pour voir tes zones.'));
      return card;
    }
    var table = App.el('table');
    var head = App.el('tr');
    head.appendChild(App.el('th', '', 'Zone'));
    columns.forEach(function (c) { head.appendChild(App.el('th', '', c.title)); });
    table.appendChild(head);
    zones.forEach(function (zone) {
      var row = App.el('tr');
      row.appendChild(App.el('th', '', zone.id + ' ' + zone.name));
      columns.forEach(function (c) { row.appendChild(App.el('td', '', c.format(zone[c.key]))); });
      table.appendChild(row);
    });
    var wrap = App.el('div', 'table-wrap');
    wrap.appendChild(table);
    card.appendChild(wrap);
    if (zones[0].pace) {
      card.appendChild(App.el('p', 'meta',
        'Attention : en trail l\'allure ne vaut que sur le plat. En côte et en descente, fie-toi à la FC.'));
    }
    return card;
  }

  function render(container) {
    var profile = Store.get().profile;
    var result = analyse(profile);

    var card = App.el('section', 'card');
    card.appendChild(App.el('h2', 'card-title', 'Mon profil'));
    card.appendChild(App.el('p', 'meta', 'Tous les champs sont facultatifs.'));
    var row = App.el('div', 'row');
    FIELDS.forEach(function (field) {
      row.appendChild(renderField(field, profile[field.id], result.errors[field.id]));
    });
    card.appendChild(row);
    if (root.Identity) container.appendChild(root.Identity.card());
    container.appendChild(card);
    container.appendChild(renderTable(result.zones));
    if (root.StravaUI) root.StravaUI.profileCard(container); // affichage seul, views/activities.js
  }

  App.registerView({ id: 'profil', title: 'Paramètres', sub: 'Profil', order: 6, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
