/* Sous-onglet « Activités » de Semaine : le réalisé, du plus récent au plus ancien, 10 par page.
   Activités Strava (strava-data.js) et séances cochées à la main, sans doublon. Aussi : la carte « Profil Strava ».
   Les fonctions pures sont testées (module.exports). */
(function (root) {
  'use strict';

  var VIEW = 'activites';
  var PAGE = 10;
  var SPORTS = { velo: 'Vélo', trail: 'Trail', renfo: 'Renfo', autre: 'Autre' };

  var page = 1;
  var years = 1;       // profondeur lue
  var open = '';       // activité dont le détail est ouvert
  var details = {};    // détail et séries : en mémoire seulement
  var confirmOff = false;
  var KEEP = 3600000;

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
        minutes: num(a.minutes), distance: num(a.distance), elevation: num(a.elevation), load: num(a.load),
        manual: false
      };
      if (a.stravaId) { item.stravaId = a.stravaId; item.device = a.device || ''; }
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
    // Strava compte la cadence à pied par jambe.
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
    add('Puissance normalisée (Strava)', a.weighted_average_watts, round('W'));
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

  var api = { timeline: timeline, pageNumbers: pageNumbers, PAGE: PAGE,
    curve: curve, stats: stats };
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

  /* ---------- Strava ---------- */

  function data() { return root.StravaData; }

  function redraw() { if (root.location.hash === '#' + VIEW) root.App.refresh(); }

  function openDetail(id) {
    open = open === id ? '' : id;
    var known = details[id];
    if (!open || (known && Date.now() - known.at < KEEP)) return root.App.refresh();
    details[id] = { loading: true, at: Date.now() };
    root.App.refresh();
    data().ask({ action: 'detail', id: id }, 2).then(function (r) {
      details[id] = { at: Date.now(), activity: isObject(r.activity) ? r.activity : {}, streams: isObject(r.streams) ? r.streams : {} };
    }, function (e) {
      details[id] = { at: 0, error: e.message || 'Strava n’est plus connecté.' };
    }).then(redraw);
  }

  // Bornes d'une zone ; Strava note -1 « et au-delà ».
  function zoneText(z, i, unit) {
    return 'Z' + (i + 1) + ' : ' + (z.max < 0 ? z.min + ' ' + unit + ' et plus' : z.min + ' à ' + z.max + ' ' + unit);
  }

  // Carte ajoutée par views/profile.js.
  function profileCard(container) {
    if (!data() || data().connection().state !== 'on') return;
    var box = el('section', 'card act-profile');
    box.appendChild(el('h2', 'card-title', 'Profil Strava'));
    container.appendChild(box);
    var answer = data().profile(), p = answer.data;
    if (answer.error) {
      box.appendChild(el('p', 'warn', answer.error));
      box.appendChild(button('act-profile-retry', 'Réessayer', 'btn', function () { data().reload(); root.App.refresh(); }));
    }
    if (!p) {
      if (!answer.error) box.appendChild(el('p', 'meta', 'Lecture du profil…'));
      return;
    }
    var head = el('div', 'act-who');
    if (typeof p.photo === 'string' && p.photo.indexOf('https://') === 0) {
      var img = el('img');
      img.referrerPolicy = 'no-referrer';
      img.src = p.photo;
      img.alt = '';
      head.appendChild(img);
    }
    head.appendChild(el('strong', '', p.name || 'Athlète Strava'));
    box.appendChild(head);
    box.appendChild(el('p', '', num(p.ftp) ? 'FTP indiquée par Strava : ' + Math.round(p.ftp) + ' W' : 'Strava n’indique pas de FTP.'));
    [['Zones de fréquence cardiaque', p.heartRate, 'bpm'], ['Zones de puissance', p.power, 'W']].forEach(function (z) {
      if (!list(z[1]).length) return;
      box.appendChild(el('h3', '', z[0]));
      var ul = el('ul');
      list(z[1]).forEach(function (bounds, i) { ul.appendChild(el('li', '', zoneText(bounds, i, z[2]))); });
      box.appendChild(ul);
    });
    if (!p.full) box.appendChild(el('p', 'meta', 'Zones non autorisées : déconnecte puis reconnecte Strava en laissant la case du profil cochée.'));
    box.appendChild(el('p', 'meta', 'La FTP saisie dans « Mon profil » passe avant celle de Strava.'));
    box.appendChild(el('p', 'act-powered', 'Powered by Strava'));
  }

  function stravaBar(container, link) {
    var box = el('section', 'card act-strava');
    function add(node) { box.appendChild(node); return node; }
    if (link.note) add(el('p', 'warn', link.note));
    if (link.error) add(el('p', 'warn', link.error)).setAttribute('role', 'alert');
    if (link.state === 'account') {
      add(el('p', 'meta', 'Strava : connecte d’abord ton compte dans Paramètres → Compte.'));
    } else if (link.state === 'site') {
      add(el('p', 'meta', 'Strava fonctionne depuis ' + data().SITE + '/SportApp/ seulement.'));
    } else if (link.state === 'loading' || link.busy) {
      add(el('p', 'meta', 'Lecture de Strava…')).setAttribute('role', 'status');
    } else if (link.state === 'off') {
      add(button('act-strava-connect', 'Connecter Strava', 'btn primary act-connect', function () { data().connect(); }));
    } else {
      if (link.state === 'on') add(el('p', '', 'Strava connecté' + (link.name ? ' : ' + link.name : '') + '.'));
      var row = add(el('div', 'row'));
      row.appendChild(button('act-strava-reload', 'Actualiser', 'btn', function () { data().reload(); root.App.refresh(); }));
      row.appendChild(button('act-strava-off', confirmOff ? 'Confirmer la déconnexion' : 'Déconnecter Strava', 'btn danger', function () {
        if (!confirmOff) { confirmOff = true; return root.App.refresh(); }
        confirmOff = false;
        details = {};
        data().disconnect();
      }));
    }
    container.appendChild(box);
  }

  function stravaLink(id) {
    var a = el('a', 'act-view-strava', 'View on Strava');
    a.href = 'https://www.strava.com/activities/' + id;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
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

  function detail(item) {
    var box = el('div', 'act-detail');
    var d = details[item.stravaId];
    if (!d || d.loading) { box.appendChild(el('p', 'meta', 'Lecture du détail…')); return box; }
    if (d.error) { box.appendChild(el('p', 'warn', d.error)); return box; }
    var grid = el('dl', 'act-stats');
    stats(d.activity, item.sport).forEach(function (row) {
      var cell = el('div');
      cell.appendChild(el('dt', 'stat-label', row[0]));
      cell.appendChild(el('dd', '', row[1]));
      grid.appendChild(cell);
    });
    box.appendChild(grid);
    CHARTS.forEach(function (c) {
      var values = list(d.streams[c[0]]).map(function (v) { return typeof v === 'number' ? v * c[3] : null; });
      var unit = c[2];
      if (c[0] === 'cadence' && item.sport === 'trail') {
        values = values.map(function (v) { return v === null ? null : v * 2; });
        unit = 'pas/min';
      }
      var figure = chart(c[1], unit, values);
      if (figure) box.appendChild(figure);
    });
    var time = list(d.streams.time);
    if (time.length > 1) box.appendChild(el('p', 'meta', 'Axe horizontal : le temps, de 0 à ' + Math.round(time[time.length - 1] / 60) + ' min.'));
    var device = typeof d.activity.device_name === 'string' ? d.activity.device_name : '';
    if (/garmin/i.test(device)) box.appendChild(el('p', 'meta', 'Données enregistrées par ' + device + '.'));
    return box;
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
    if (item.load) facts.push('Charge estimée ' + Math.round(item.load));
    if (facts.length) box.appendChild(el('p', 'act-facts', facts.join(' · ')));
    if (item.stravaId) {
      var shownOpen = open === item.stravaId;
      var row = el('div', 'row act-strava-row');
      var more = button('act-open-' + item.stravaId, shownOpen ? 'Fermer le détail' : 'Voir le détail', 'btn', function () { openDetail(item.stravaId); });
      more.setAttribute('aria-expanded', String(shownOpen));
      row.appendChild(more);
      row.appendChild(stravaLink(item.stravaId));
      box.appendChild(row);
      if (/garmin/i.test(item.device)) box.appendChild(el('p', 'meta', item.device));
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
    var log = root.TrainingLog.activities(addDays(now, -365 * years), now);
    var link = data().connection();
    stravaBar(container, link);
    if (log.status === 'error' && log.error !== link.error) container.appendChild(el('p', 'warn', log.error));

    var items = timeline({ history: root.Store.get().history, activities: log.list, today: now });
    var count = Math.max(Math.ceil(items.length / PAGE), 1);
    // Pendant une lecture la liste est partielle : la page demandée est gardée pour l'arrivée.
    var shown = Math.min(page, count);
    if (log.status !== 'loading') page = shown;

    if (!items.length && log.status !== 'loading') {
      var empty = el('section', 'card');
      empty.appendChild(el('h2', 'card-title', 'Aucune activité pour l’instant'));
      empty.appendChild(el('p', '', log.status === 'off'
        ? 'Coche tes séances faites dans l’onglet Semaine, ou connecte Strava pour retrouver tes activités.'
        : 'Rien sur la période lue.'));
      container.appendChild(empty);
    } else {
      items.slice((shown - 1) * PAGE, shown * PAGE).forEach(function (item) { container.appendChild(card(item)); });
      if (count > 1) container.appendChild(pager(count));
    }

    if (log.list.length) container.appendChild(el('p', 'act-powered', 'Powered by Strava'));

    if (log.status === 'ready') {
      var older = el('p', 'meta', 'Activités lues sur ' + (years > 1 ? years + ' ans. ' : '1 an. '));
      older.appendChild(button('act-older', 'Charger une année de plus', 'btn', function () {
        years++;
        root.App.refresh();
      }));
      container.appendChild(older);
    }
  }

  root.StravaUI = { profileCard: profileCard };
  root.StravaData.returnFromStrava();

  root.App.registerView({ id: VIEW, title: 'Activités', parent: 'semaine', order: 1.2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
