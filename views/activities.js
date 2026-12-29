/* Sous-onglet « Activités » de Semaine : le réalisé, du plus récent au plus ancien, 10 par page.
   Sources : activités intervals.icu et séances cochées à la main (sans doublon).
   Les fonctions pures sont testées (module.exports). */
(function (root) {
  'use strict';

  var VIEW = 'activites';
  var PAGE = 10;
  var SPORTS = { velo: 'Vélo', trail: 'Trail', renfo: 'Renfo', autre: 'Autre' };

  var page = 1;
  var months = 3;     // profondeur lue : seulement ce qui est affiché, puis par tranches de 3 mois
  var open = '';      // activité dont le détail est ouvert
  var details = {};   // séries lues à l'ouverture, en mémoire seulement
  var identity = '';

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  function addDays(day, n) {
    return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  }

  // input : {history, activities, today, match?}. Une séance cochée qui correspond à une activité
  // (rapprochement de l'application) n'apparaît qu'une fois, sous la forme de l'activité.
  function timeline(input) {
    var match = input.match || root.TrainingLog.match;
    var history = isObject(input.history) ? input.history : {};
    var out = list(input.activities).filter(function (a) {
      return isObject(a) && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && a.date <= input.today;
    }).map(function (a) {
      var item = {
        date: a.date,
        sport: a.renfo ? 'renfo' : SPORTS[a.sport] ? a.sport : 'autre',
        name: typeof a.name === 'string' ? a.name : '',
        minutes: num(a.minutes), distance: num(a.distance), elevation: num(a.elevation), load: num(a.load), effort: num(a.effort),
        manual: false
      };
      if (a.id) { item.id = a.id; item.details = a.details || {}; }
      return item;
    });
    Object.keys(history).forEach(function (monday) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(monday) || isNaN(Date.parse(monday)) || !isObject(history[monday])) return;
      var sessions = list(history[monday].sessions).filter(function (s) {
        return isObject(s) && SPORTS[s.sport] && s.day >= 0 && s.day <= 6 && Math.floor(s.day) === s.day;
      });
      var found = match(sessions, list(input.activities), monday).bySession;
      sessions.forEach(function (s) {
        var date = addDays(monday, s.day);
        if (!s.manual || found[s.id] || date > input.today) return;
        out.push({ date: date, sport: s.sport, name: '', minutes: num(s.minutes),
          distance: 0, elevation: 0, load: 0, manual: true });
      });
    });
    // Tri stable : à date égale, l'ordre reçu est gardé.
    return out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  // Points d'une courbe dans un cadre width × height ; les trous coupent le tracé.
  function curve(values, width, height) {
    var good = list(values).filter(function (v) { return typeof v === 'number' && isFinite(v); });
    if (good.length < 2) return null;
    var min = Math.min.apply(null, good), max = Math.max.apply(null, good);
    var span = max - min || 1, path = '', pen = false;
    values.forEach(function (v, i) {
      if (typeof v !== 'number' || !isFinite(v)) { pen = false; return; }
      var x = i * width / (values.length - 1), y = height - (v - min) / span * height;
      path += (pen ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      pen = true;
    });
    var mean = good.reduce(function (t, v) { return t + v; }, 0) / good.length;
    return { path: path, min: min, max: max, mean: mean };
  }

  function pace(speed) { // m/s -> "m:ss /km"
    var secs = Math.round(1000 / speed), s = secs % 60;
    return Math.floor(secs / 60) + ':' + (s < 10 ? '0' : '') + s + ' /km';
  }

  function fr(v, digits) { return v.toFixed(digits).replace('.', ','); }

  // [libellé, valeur] pour le détail ; rien n'est affiché sans donnée.
  function stats(a, sport) {
    var out = [];
    function add(label, value, text) { if (num(value)) out.push([label, text(value)]); }
    function time(secs) {
      var m = Math.round(secs / 60);
      return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 < 10 ? '0' : '') + m % 60;
    }
    function round(unit) { return function (v) { return Math.round(v) + ' ' + unit; }; }
    // Cadence à pied supposée comptée par jambe.
    var cadence = sport === 'trail' ? function (v) { return Math.round(v * 2) + ' pas/min'; } : round('tr/min');
    add('Temps en mouvement', a.moving_time, time);
    add('Temps total', a.elapsed_time, time);
    add('Distance', a.distance, function (v) { return fr(v / 1000, 2) + ' km'; });
    add('Dénivelé positif', a.total_elevation_gain, round('m'));
    add(sport === 'trail' ? 'Allure moyenne' : 'Vitesse moyenne', a.average_speed,
      sport === 'trail' ? pace : function (v) { return fr(v * 3.6, 1) + ' km/h'; });
    add('FC moyenne', a.average_heartrate, round('bpm'));
    add('FC max', a.max_heartrate, round('bpm'));
    add('Puissance moyenne', a.average_watts, round('W'));
    add('Puissance pondérée', a.weighted_average_watts, round('W'));
    add('Puissance max', a.max_watts, round('W'));
    add('Cadence moyenne', a.average_cadence, cadence);
    add('Travail', a.kilojoules, round('kJ'));
    add('Calories', a.calories, round('kcal'));
    return out;
  }

  // Numéros affichés : première, dernière, voisines de la page courante ; 0 = points de suspension.
  function pageNumbers(current, count) {
    var out = [];
    for (var i = 1; i <= count; i++) {
      if (i === 1 || i === count || Math.abs(i - current) <= 1) out.push(i);
      else if (i === 2 && current === 4) out.push(i);
      else if (i === count - 1 && current === count - 3) out.push(i);
      else if (out[out.length - 1] !== 0) out.push(0);
    }
    return out;
  }

  var api = { timeline: timeline, pageNumbers: pageNumbers, PAGE: PAGE, curve: curve, stats: stats };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.App) return;

  /* ---------- Affichage ---------- */

  function el(tag, cls, text) { return root.App.el(tag, cls, text); }

  function today() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function button(id, label, cls, onClick) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function longDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR',
      { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  var CHARTS = [
    ['heartrate', 'Fréquence cardiaque', 'bpm', 1], ['watts', 'Puissance', 'W', 1], ['cadence', 'Cadence', 'tr/min', 1],
    ['altitude', 'Altitude', 'm', 1], ['velocity_smooth', 'Vitesse', 'km/h', 3.6]
  ];

  function chart(title, unit, values) {
    var c = curve(values, 300, 80);
    if (!c) return null;
    var figure = el('figure', 'act-chart');
    var caption = title + ' : moyenne ' + Math.round(c.mean) + ' ' + unit + ', de ' + Math.round(c.min) + ' à ' + Math.round(c.max);
    figure.appendChild(el('figcaption', '', caption));
    var ns = 'http://www.w3.org/2000/svg', doc = root.document;
    var svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 -2 300 84');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', caption);
    var path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', c.path);
    svg.appendChild(path);
    figure.appendChild(svg);
    return figure;
  }

  function openDetail(id) {
    open = open === id ? '' : id;
    var known = details[id];
    if (!open || (known && !known.error)) return root.App.refresh();
    var entry = details[id] = { loading: true, streams: {}, error: '' };
    function fail(e) { entry.error = e && e.message || 'Lecture d’intervals.icu impossible.'; }
    function done() { entry.loading = false; if (root.location.hash === '#' + VIEW) root.App.refresh(); }
    try {
      root.Intervals.create(root.Store.get().intervals).streams(id).then(function (s) { entry.streams = s; }, fail).then(done);
    } catch (e) {
      fail(e);
      entry.loading = false;
    }
    root.App.refresh();
  }

  function detail(item) {
    var box = el('div', 'act-detail');
    var grid = el('dl', 'act-stats');
    stats(item.details, item.sport).forEach(function (row) {
      var cell = el('div');
      cell.appendChild(el('dt', 'stat-label', row[0]));
      cell.appendChild(el('dd', '', row[1]));
      grid.appendChild(cell);
    });
    box.appendChild(grid);
    var d = details[item.id];
    if (!d || d.loading) { box.appendChild(el('p', 'meta', 'Lecture des courbes…')); return box; }
    if (d.error) { box.appendChild(el('p', 'warn', d.error)); return box; }
    var drawn = 0;
    CHARTS.forEach(function (c) {
      var values = list(d.streams[c[0]]).map(function (v) { return typeof v === 'number' ? v * c[3] : null; });
      var unit = c[2];
      if (c[0] === 'cadence' && item.sport === 'trail') {
        values = values.map(function (v) { return v === null ? null : v * 2; });
        unit = 'pas/min';
      }
      var figure = chart(c[1], unit, values);
      if (figure) { box.appendChild(figure); drawn++; }
    });
    var time = list(d.streams.time);
    if (!drawn) box.appendChild(el('p', 'meta', 'Pas de courbe pour cette activité.'));
    else if (time.length > 1) box.appendChild(el('p', 'meta', 'Axe horizontal : le temps, de 0 à ' + Math.round(time[time.length - 1] / 60) + ' min.'));
    return box;
  }

  // Charge et effort relatif, colorés et nommés.
  function scores(item) {
    var row = el('p', 'act-facts act-scores');
    [['Charge', 'charge', item.load], ['Effort relatif (estimation)', 'effort', item.effort]].forEach(function (s) {
      if (!s[2] && s[1] === 'charge') return;
      var part = el('span', 'act-score', s[0] + ' ');
      var rating = root.Analysis.rate(s[1], s[2]);
      part.appendChild(el('strong', rating ? 'zone-text z-' + rating.key : '', s[2] ? Math.round(s[2]) : 'indisponible (pas de cardio)'));
      if (rating) part.appendChild(root.Charts.chip(rating));
      row.appendChild(part);
    });
    return row;
  }

  function card(item) {
    var box = el('article', 'card act-card ' + (item.sport === 'autre' ? '' : item.sport));
    var head = el('div', 'act-head');
    head.appendChild(el('span', 'meta', longDate(item.date)));
    head.appendChild(el('span', 'badge', SPORTS[item.sport]));
    if (item.manual) head.appendChild(el('span', 'badge', 'cochée à la main'));
    box.appendChild(head);
    box.appendChild(el('h3', '', item.name || (item.manual ? 'Séance ' + SPORTS[item.sport].toLowerCase() + ' prévue' : 'Activité sans nom')));
    var facts = [];
    if (item.minutes) facts.push((item.manual ? 'Durée prévue ' : 'Durée ') + root.App.formatMinutes(item.minutes));
    if (item.distance) facts.push((Math.round(item.distance / 100) / 10).toString().replace('.', ',') + ' km');
    if (item.elevation) facts.push('D+ ' + Math.round(item.elevation) + ' m');
    if (facts.length) box.appendChild(el('p', 'act-facts', facts.join(' · ')));
    if (!item.manual) box.appendChild(scores(item));
    if (item.id) {
      var shownOpen = open === item.id;
      var more = button('act-open-' + item.id, shownOpen ? 'Fermer le détail' : 'Voir le détail', 'btn', function () { openDetail(item.id); });
      more.setAttribute('aria-expanded', String(shownOpen));
      box.appendChild(more);
      if (shownOpen) box.appendChild(detail(item));
    }
    return box;
  }

  function go(n) {
    page = n;
    root.App.refresh();
    root.scrollTo(0, 0);
  }

  function pager(count) {
    var nav = el('nav', 'act-pager');
    nav.setAttribute('aria-label', 'Pages des activités');
    var prev = button('act-prev', 'Précédent', 'btn', function () { go(page - 1); });
    prev.disabled = page <= 1;
    nav.appendChild(prev);
    pageNumbers(page, count).forEach(function (n) {
      if (!n) { nav.appendChild(el('span', 'meta', '…')); return; }
      var b = button('act-page-' + n, String(n), n === page ? 'btn primary' : 'btn', function () { go(n); });
      if (n === page) b.setAttribute('aria-current', 'page');
      nav.appendChild(b);
    });
    var next = button('act-next', 'Suivant', 'btn', function () { go(page + 1); });
    next.disabled = page >= count;
    nav.appendChild(next);
    return nav;
  }

  function render(container) {
    if (root.WeekPlan) root.WeekPlan.record();
    var now = today();
    var creds = root.Store.get().intervals || {};
    var signature = String(creds.athleteId || '') + '|' + String(creds.apiKey || '');
    if (signature !== identity) { identity = signature; page = 1; months = 3; open = ''; details = {}; }
    var data = root.TrainingLog.activities(addDays(now, -30 * months), now);

    if (data.status === 'off') {
      var intro = el('p', 'meta', 'Seules tes séances cochées à la main apparaissent. ');
      var link = el('a', '', 'Connecter intervals.icu');
      link.href = '#suivi';
      intro.appendChild(link);
      container.appendChild(intro);
    } else if (data.status === 'loading') {
      var wait = el('p', 'meta', 'Lecture des activités intervals.icu…');
      wait.setAttribute('role', 'status');
      container.appendChild(wait);
    } else {
      if (data.status === 'error') {
        var warn = el('p', 'warn', data.error);
        warn.setAttribute('role', 'alert');
        container.appendChild(warn);
      }
      if (data.hidden) container.appendChild(el('p', 'warn', root.TrainingLog.hiddenText(data.hidden)));
      if (data.duplicates) {
        container.appendChild(el('p', 'meta', data.duplicates + ' doublon(s) compté(s) une seule fois ici. Supprime-les dans intervals.icu : sa forme et sa fatigue peuvent les compter deux fois.'));
      }
      container.appendChild(button('act-reload', 'Actualiser', 'btn', function () {
        root.TrainingLog.reload();
        details = {};
        open = '';
        root.App.refresh();
      }));
    }

    var items = timeline({ history: root.Store.get().history, activities: data.list, today: now });
    var count = Math.max(Math.ceil(items.length / PAGE), 1);
    // Pendant une lecture la liste est partielle : la page demandée est gardée pour l'arrivée.
    var shown = Math.min(page, count);
    if (data.status !== 'loading') page = shown;

    if (!items.length && data.status !== 'loading') {
      var empty = el('section', 'card');
      empty.appendChild(el('h2', 'card-title', 'Aucune activité pour l’instant'));
      empty.appendChild(el('p', '', data.status === 'off'
        ? 'Coche tes séances faites dans l’onglet Semaine, ou connecte intervals.icu pour retrouver tes activités.'
        : 'Rien sur la période lue.'));
      if (data.status === 'off') {
        var connect = el('a', 'btn primary', 'Connecter intervals.icu');
        connect.href = '#suivi';
        empty.appendChild(connect);
      }
      container.appendChild(empty);
    } else {
      var grid = el('div', 'act-list');
      items.slice((shown - 1) * PAGE, shown * PAGE).forEach(function (item) { grid.appendChild(card(item)); });
      container.appendChild(grid);
      if (count > 1) container.appendChild(pager(count));
    }

    if (data.status === 'ready') {
      var older = el('p', 'meta', 'Activités lues sur ' + (months >= 12 ? Math.floor(months / 12) + ' an(s) ' + (months % 12 ? 'et ' + months % 12 + ' mois' : '') : months + ' mois') + '. ');
      older.appendChild(button('act-older', 'Charger 3 mois de plus', 'btn', function () {
        months += 3;
        root.App.refresh();
      }));
      container.appendChild(older);
    }
  }

  root.App.registerView({ id: VIEW, title: 'Activités', parent: 'semaine', order: 1.2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
