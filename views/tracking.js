/* Onglet Suivi : forme, charge, répartition et courbe de puissance, calculées à partir des activités Strava. */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SPORTS = [['velo', 'Vélo'], ['trail', 'Trail'], ['autre', 'Autre']];

  var showSample = false;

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

  function stat(label, value) {
    var box = el('div', 'stat');
    box.appendChild(el('span', 'stat-label', label));
    box.appendChild(el('span', 'stat-value', value));
    return box;
  }

  // ---------- Connexion ----------

  function loginCard() {
    var section = card('Connecter Strava');
    section.appendChild(el('p', '',
      'Une fois Strava connecté, tu retrouves ici ta forme, ta fatigue, ta charge et ta courbe de puissance. L\'application ne fait que lire.'));
    var link = el('a', 'btn primary', 'Onglet Activités');
    link.href = '#activites';
    section.appendChild(link);
    section.appendChild(button('suivi-exemple', showSample ? 'Masquer l\'exemple' : 'Voir un exemple', 'btn', function () {
      showSample = !showSample;
      root.App.refresh();
    }));
    return section;
  }

  function statusCard(log) {
    var section = card('Strava');
    var status = el('p', log.status === 'error' ? 'warn' : 'meta', log.status === 'loading' ? 'Lecture des activités Strava…'
      : log.status === 'error' ? log.error : log.list.length + ' activités lues sur 6 mois. Powered by Strava');
    status.setAttribute('role', 'status');
    section.appendChild(status);
    section.appendChild(el('p', 'meta',
      'Forme, fatigue, fraîcheur et charge sont des estimations de l\'application, pas des valeurs de Strava.'));
    var refresh = button('suivi-actualiser', 'Actualiser', 'btn', function () { root.StravaData.reload(); root.App.refresh(); });
    refresh.disabled = log.status === 'loading';
    section.appendChild(refresh);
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

  function lineChart(series, keys, description) {
    var values = [0];
    series.forEach(function (p) { keys.forEach(function (k) { values.push(p[k[0]]); }); });
    var f = frame(description, Math.floor(Math.min.apply(null, values) / 10) * 10,
      Math.ceil(Math.max.apply(null, values) / 10) * 10 || 10);
    var x = function (i) { return LEFT + (W - LEFT - RIGHT) * i / Math.max(series.length - 1, 1); };
    keys.forEach(function (k) {
      polyline(f.node, series.map(function (p, i) { return x(i).toFixed(1) + ',' + f.y(p[k[0]]).toFixed(1); }), k[1]);
    });
    xLabel(f.node, LEFT, shortDate(series[0].date), 'start');
    xLabel(f.node, W - RIGHT, shortDate(series[series.length - 1].date), 'end');
    return f.node;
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
    stats.appendChild(stat('Fatigue (ATL)', round(last.atl)));
    stats.appendChild(stat('Fraîcheur (TSB)', signed(last.tsb)));
    now.appendChild(stats);
    now.appendChild(el('h3', '', reading.title));
    now.appendChild(el('p', '', reading.text));

    var load = card('Forme et fatigue', sample);
    load.appendChild(lineChart(shown, [['ctl', 'ctl'], ['atl', 'atl']],
      'Forme et fatigue sur ' + shown.length + ' jours. Dernière forme ' + round(last.ctl) + ', dernière fatigue ' + round(last.atl) + '.'));
    load.appendChild(legend([['ctl', 'Forme (CTL, moyenne longue)'], ['atl', 'Fatigue (ATL, moyenne courte)']]));

    var fresh = card('Fraîcheur', sample);
    fresh.appendChild(lineChart(shown, [['tsb', 'tsb']],
      'Fraîcheur sur ' + shown.length + ' jours. Dernière valeur ' + signed(last.tsb) + '.'));
    fresh.appendChild(el('p', 'meta', 'Forme moins fatigue : négatif quand tu charges, positif quand tu récupères.'));
    return [now, load, fresh];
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

  function powerCard(power, sample, progress) {
    var points = (power || []).filter(function (p) { return p.secs > 0 && p.watts > 0; });
    if (points.length < 2) {
      var none = emptyCard('Courbe de puissance vélo', sample);
      if (progress) none.appendChild(el('p', 'meta', progress));
      return none;
    }
    var section = card('Courbe de puissance vélo', sample);
    if (progress) section.appendChild(el('p', 'meta', progress));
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
    section.appendChild(el('p', 'meta', sample ? 'Valeurs inventées pour l\'exemple.' : 'Tes meilleurs efforts des 90 derniers jours.'));
    return section;
  }

  function dashboard(data, sample) {
    var grid = el('div', 'grid');
    if (data.wellness) formCards(data.wellness, sample).forEach(function (c) { grid.appendChild(c); });
    if (data.activities) {
      grid.appendChild(weeklyCard(data.activities.list, sample));
      grid.appendChild(splitCard(data.activities.list, sample));
    }
    if (data.power) grid.appendChild(powerCard(data.power, sample, data.progress));
    return grid;
  }

  function render(container) {
    var now = today();
    // 90 jours affichés et 90 jours de mise en route pour les moyennes.
    var from = root.Analysis.addDays(now, -180);
    var log = root.TrainingLog.activities(from, now);
    if (log.status === 'off') {
      container.appendChild(loginCard());
      if (showSample) {
        container.appendChild(el('p', 'warn', 'Données d\'exemple : ce ne sont pas les tiennes.'));
        container.appendChild(dashboard(root.Analysis.sample(now), true));
      }
      return;
    }
    container.appendChild(statusCard(log));
    if (log.status === 'loading') return;
    var efforts = root.StravaData.efforts(90);
    container.appendChild(dashboard({
      wellness: root.Analysis.formFromActivities(log.list, from, now), activities: log,
      power: efforts.power, progress: root.StravaData.progressText(efforts)
    }, false));
  }

  root.App.registerView({ id: 'suivi', title: 'Suivi', sub: 'Courbes', order: 2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
