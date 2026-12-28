/* Sous-onglet « Suivi personnalisé » : widgets ajoutés, réglés, réordonnés et retirés par l'utilisateur. */
(function (root) {
  'use strict';

  var VIEW = 'suivi-perso';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var W = 340, H = 170, LEFT = 40, RIGHT = 8, TOP = 8, BOTTOM = 22;
  var SPORTS = [['velo', 'Vélo'], ['trail', 'Trail'], ['autre', 'Autres']];

  // En mémoire seulement : rien d'intervals.icu n'est écrit dans le stockage.
  var remote = { key: '', wellness: null, curves: {} };
  var draft = { metric: 'ctl', kind: 'chiffre', sport: '', days: 90 };
  var addOpen = null;   // null : ouvert seulement quand il n'y a aucun widget
  var editing = '';     // id du widget dont le réglage est ouvert

  function lib() { return root.Widgets; }
  function el(tag, cls, text) { return root.App.el(tag, cls, text); }
  function shortDate(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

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

  function refreshIfVisible() {
    if (root.location.hash === '#' + VIEW) root.App.refresh();
  }

  /* ---------- Données ---------- */

  function credentials() {
    var i = root.Store.get().intervals || {};
    return {
      athleteId: typeof i.athleteId === 'string' ? i.athleteId.trim() : '',
      apiKey: typeof i.apiKey === 'string' ? i.apiKey.trim() : ''
    };
  }

  function resetRemote(key) { remote = { key: key, wellness: null, curves: {} }; }

  // Lance une lecture et garde son état ; une erreur reste affichée jusqu'à « Actualiser » (pas de boucle).
  function read(entry, call) {
    var mine = remote;
    function fail(e) {
      entry.status = 'error';
      entry.error = e && e.message || 'Lecture d’intervals.icu impossible.';
    }
    try {
      call(root.Intervals.create(credentials())).then(function (data) {
        entry.status = 'ready';
        entry.data = data;
      }, fail).then(function () {
        if (mine === remote) refreshIfVisible();
      });
    } catch (e) {
      fail(e);
    }
    return entry;
  }

  function wellnessFor(from, now) {
    var w = remote.wellness;
    if (!w || w.from > from || w.to !== now) {
      w = remote.wellness = { from: from, to: now, status: 'loading', data: [], error: '' };
      read(w, function (client) { return client.wellness(from, now); });
    }
    return w;
  }

  function curveFor(days) {
    if (!remote.curves[days]) {
      var entry = remote.curves[days] = { status: 'loading', data: [], error: '' };
      read(entry, function (client) { return client.powerCurve(days >= 365 ? '1y' : days + 'd'); });
    }
    return remote.curves[days];
  }

  function hasPlan(history) {
    return Object.keys(history || {}).some(function (k) {
      var h = history[k];
      return h && Array.isArray(h.sessions) && h.sessions.length;
    });
  }

  // Rassemble les données de tous les widgets, réelles si le compte est relié, inventées sinon.
  function collect(widgets) {
    var now = today();
    var needs = lib().needs(widgets, now);
    var c = credentials();
    var history = root.Store.get().history;
    var out = { today: now, connected: !!c.apiKey, errors: [], loading: {}, hidden: 0, data: {}, plan: null };

    if (!out.connected) {
      resetRemote('');
      var span = Math.round((Date.parse(now) - Date.parse(needs.from)) / 86400000) + 1;
      var sample = root.Analysis.sample(now, Math.max(span, 90));
      var curves = {};
      needs.curves.forEach(function (d) { curves[d] = sample.power; });
      out.data = { wellness: sample.wellness, activities: sample.activities.list, curves: curves };
      // Le prévu enregistré est réel : on ne le mélange jamais avec des activités inventées.
      var own = hasPlan(history);
      out.plan = {
        data: { history: own ? history : lib().sampleHistory(now, 53), activities: own ? [] : sample.activities.list },
        sample: !own
      };
      return out;
    }

    var key = c.athleteId + '|' + c.apiKey;
    if (remote.key !== key) resetRemote(key);
    function note(entry, what) {
      if (entry.status === 'loading') out.loading[what] = true;
      if (entry.status === 'error' && out.errors.indexOf(entry.error) === -1) out.errors.push(entry.error);
    }
    var activities = { list: [] };
    if (needs.activities) {
      activities = root.TrainingLog.activities(needs.from, now);
      note(activities, 'activities');
      out.hidden = activities.hidden;
    }
    var wellness = { data: [] };
    if (needs.wellness) {
      wellness = wellnessFor(needs.from, now);
      note(wellness, 'wellness');
    }
    var real = {};
    needs.curves.forEach(function (d) {
      var entry = curveFor(d);
      note(entry, 'curve' + d);
      real[d] = entry.data;
    });
    out.data = { wellness: wellness.data, activities: activities.list, curves: real };
    out.plan = { data: { history: history, activities: activities.list }, sample: false };
    return out;
  }

  /* ---------- Graphiques ---------- */

  function svg(tag, attrs, text) {
    var node = root.document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function axisText(metric, v) {
    if (metric === 'temps') return Math.round(v / 6) / 10 + ' h';
    if (metric === 'prevu') return Math.round(v / 6) / 10 + ' h';
    if (metric === 'sommeil') return Math.round(v * 10) / 10 + ' h';
    if (metric === 'allure') return lib().format(metric, v).replace(' /km', '');
    return String(Math.round(v * 10) / 10);
  }

  function frame(metric, description, min, max) {
    if (max <= min) max = min + 1;
    var graph = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'chart', role: 'img', 'aria-label': description });
    var y = function (v) { return TOP + (H - TOP - BOTTOM) * (max - v) / (max - min); };
    var ticks = min < 0 && max > 0 ? [min, 0, max] : [min, (min + max) / 2, max];
    ticks.forEach(function (v) {
      graph.appendChild(svg('line', { x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v), 'class': v === 0 ? 'axis-zero' : 'gridline' }));
      graph.appendChild(svg('text', { x: LEFT - 4, y: y(v) + 3, 'text-anchor': 'end' }, axisText(metric, v)));
    });
    return { node: graph, y: y };
  }

  function xText(graph, x, text, anchor) {
    graph.appendChild(svg('text', { x: x, y: H - 6, 'text-anchor': anchor || 'middle' }, text));
  }

  function dot(graph, x, y, cls, label) {
    var c = svg('circle', { cx: x, cy: y, r: 2.5, 'class': 'dot ' + cls });
    c.appendChild(svg('title', {}, label));
    graph.appendChild(c);
  }

  var LINE_NAMES = { ctl: 'Forme (CTL)', atl: 'Fatigue (ATL)' };

  function lineChart(w, result) {
    var values = [];
    var series = result.series.map(function (s) {
      var points = s.points.filter(function (p) { return p.value !== null; });
      points.forEach(function (p) { values.push(p.value); });
      return { id: s.id, points: points };
    });
    if (!values.length) return null;
    var low = Math.min.apply(null, values), high = Math.max.apply(null, values);
    // Les cumuls partent de zéro ; les autres mesures zooment sur leur plage.
    var metric = lib().metric(w.metric);
    if (metric.agg === 'sum' || metric.lines || w.metric === 'tsb' || w.metric === 'ctl' || w.metric === 'atl') {
      low = Math.min(low, 0);
      high = Math.max(high, 0);
    } else {
      var pad = (high - low) * 0.1 || 1;
      low -= pad;
      high += pad;
    }
    var f = frame(w.metric, lib().title(w), low, high);
    var first = null, last = null;
    series.forEach(function (s) {
      s.points.forEach(function (p) {
        if (first === null || p.date < first) first = p.date;
        if (last === null || p.date > last) last = p.date;
      });
    });
    var spread = Date.parse(last) - Date.parse(first);
    var x = function (date) {
      return LEFT + (W - LEFT - RIGHT) * (spread ? (Date.parse(date) - Date.parse(first)) / spread : 0.5);
    };
    series.forEach(function (s) {
      var coords = s.points.map(function (p) { return x(p.date).toFixed(1) + ',' + f.y(p.value).toFixed(1); });
      var cls = s.id === 'atl' ? 'atl' : s.id === 'ctl' ? 'ctl' : 'tsb';
      f.node.appendChild(svg('polyline', { points: coords.join(' '), 'class': 'line ' + cls }));
      if (s.points.length <= 31) {
        s.points.forEach(function (p) {
          dot(f.node, x(p.date), f.y(p.value), cls,
            (LINE_NAMES[s.id] ? LINE_NAMES[s.id] + ', ' : '') + shortDate(p.date) + ' : ' + lib().format(s.id, p.value));
        });
      }
    });
    xText(f.node, LEFT, shortDate(first), 'start');
    if (last !== first) xText(f.node, W - RIGHT, shortDate(last), 'end');
    return f.node;
  }

  function barChart(w, result) {
    var points = result.series[0].points;
    var max = points.reduce(function (m, p) { return Math.max(m, p.value || 0, p.planned || 0); }, 0);
    var f = frame(w.metric, lib().title(w), 0, max);
    var step = (W - LEFT - RIGHT) / points.length;
    var width = Math.max(step - (step > 8 ? 3 : 1), 1);
    var every = Math.ceil(points.length / 5);
    points.forEach(function (p, i) {
      var x = LEFT + i * step + (step - width) / 2;
      var label = (result.weekly ? 'Semaine du ' : '') + shortDate(p.date) + ' : ';
      function rect(from, value, cls, text) {
        var y = f.y(from + value);
        var bar = svg('rect', { x: x, y: y, width: width, height: Math.max(f.y(from) - y, 0), 'class': cls });
        bar.appendChild(svg('title', {}, text));
        f.node.appendChild(bar);
      }
      if (p.planned !== undefined) {
        var text = label + 'prévu ' + root.App.formatMinutes(p.planned) + ', réalisé ' + root.App.formatMinutes(p.value);
        rect(0, p.planned, 'bar planned', text);
        rect(0, p.value, 'bar done', text);
      } else if (result.stacked) {
        var base = 0;
        SPORTS.forEach(function (s) {
          var v = p.split[s[0]];
          if (!v) return;
          rect(base, v, 'bar seg-' + s[0], label + s[1] + ' ' + lib().format(w.metric, v));
          base += v;
        });
      } else if (p.value) {
        rect(0, p.value, 'bar done', label + lib().format(w.metric, p.value));
      }
      if ((points.length - 1 - i) % every === 0) xText(f.node, LEFT + i * step + step / 2, shortDate(p.date));
    });
    return f.node;
  }

  function seconds(s) {
    if (s < 60) return s + ' s';
    if (s < 3600) return Math.round(s / 60) + ' min';
    return root.App.formatMinutes(s / 60);
  }

  function curveChart(w, result) {
    var points = result.series[0].points;
    var first = points[0].secs, last = points[points.length - 1].secs;
    var top = Math.max.apply(null, points.map(function (p) { return p.watts; }));
    var f = frame(w.metric, lib().title(w), 0, Math.ceil(top / 100) * 100);
    var x = function (s) { return LEFT + (W - LEFT - RIGHT) * Math.log(s / first) / Math.log(last / first || 2); };
    var coords = points.map(function (p) { return x(p.secs).toFixed(1) + ',' + f.y(p.watts).toFixed(1); });
    f.node.appendChild(svg('polyline', { points: coords.join(' '), 'class': 'line power' }));
    [5, 60, 300, 1200, 3600].forEach(function (s) {
      if (s >= first && s <= last) xText(f.node, x(s), seconds(s));
    });
    return f.node;
  }

  function legend(items) {
    var row = el('div', 'legend');
    items.forEach(function (item) {
      var entry = el('span', 'legend-item');
      entry.appendChild(el('span', 'wg-key ' + item[0]));
      entry.appendChild(el('span', '', item[1]));
      row.appendChild(entry);
    });
    return row;
  }

  /* ---------- Contenu d'un widget ---------- */

  function figure(card, w, result) {
    var metric = lib().metric(w.metric);
    card.appendChild(el('p', 'stat-value wg-value', lib().format(w.metric, result.value)));
    if (metric.source === 'plan') {
      var fmt = root.App.formatMinutes;
      card.appendChild(el('p', 'meta', result.weeks
        ? fmt(result.done) + ' réalisé pour ' + fmt(result.planned) + ' prévu, sur ' + result.weeks + ' semaine(s) finie(s).'
        : 'Aucune semaine finie avec un prévu sur cette période.'));
      card.appendChild(el('p', 'meta', 'Cette semaine : ' + fmt(result.current.value) + ' sur ' + fmt(result.current.planned) + '.'));
      return;
    }
    var about = metric.agg === 'sum' ? 'Total sur ' + lib().periodLabel(w.days)
      : metric.agg === 'avg' ? 'Moyenne sur ' + lib().periodLabel(w.days)
        : 'Dernière valeur' + (result.date ? ' (' + shortDate(result.date) + ')' : '');
    card.appendChild(el('p', 'meta', about + '.'));
    var delta = lib().formatDelta(w.metric, result.delta);
    if (delta) card.appendChild(el('p', 'meta', 'Par rapport à la période précédente : ' + delta + '.'));
  }

  function chart(card, w, result) {
    var metric = lib().metric(w.metric);
    var node = metric.source === 'curve' ? curveChart(w, result)
      : w.kind === 'barres' ? barChart(w, result) : lineChart(w, result);
    if (!node) {
      card.appendChild(el('p', 'meta', 'Pas de données sur cette période.'));
      return;
    }
    card.appendChild(node);
    if (metric.lines) card.appendChild(legend([['ctl', 'Forme (CTL)'], ['atl', 'Fatigue (ATL)']]));
    else if (metric.source === 'plan') card.appendChild(legend([['planned', 'Prévu'], ['done', 'Réalisé']]));
    else if (result.stacked) card.appendChild(legend(SPORTS.map(function (s) { return ['seg-' + s[0], s[1]]; })));

    var notes = [];
    if (metric.source === 'activities' && result.weekly) notes.push('Un point par semaine ; la semaine en cours est incomplète.');
    else if (metric.source === 'plan') notes.push('Par semaine ; la semaine en cours est incomplète.');
    else if (w.kind === 'barres' && result.from) notes.push(w.days > 14 ? 'Moyenne par semaine.' : 'Valeur de chaque jour.');
    if (notes.length) card.appendChild(el('p', 'meta', notes.join(' ')));
  }

  /* ---------- Réglages ---------- */

  function select(id, label, options, value, onChange) {
    var box = el('div', 'field');
    var l = el('label', '', label);
    l.htmlFor = id;
    var s = el('select');
    s.id = id;
    options.forEach(function (o) {
      var option = el('option', '', o[1]);
      option.value = o[0];
      s.appendChild(option);
    });
    s.value = String(value);
    s.addEventListener('change', function () { onChange(s.value); });
    box.appendChild(l);
    box.appendChild(s);
    return box;
  }

  // Les quatre champs d'un widget ; `change` reçoit { champ: valeur }.
  function fields(prefix, spec, change) {
    var L = lib();
    var metric = L.metric(spec.metric);
    var row = el('div', 'row');
    row.appendChild(select(prefix + '-metric', 'Mesure', L.METRICS.map(function (m) { return [m.id, m.label]; }),
      spec.metric, function (v) { change({ metric: v }); }));
    if (metric.types.length > 1) {
      row.appendChild(select(prefix + '-kind', 'Affichage', metric.types.map(function (t) { return [t, L.TYPES[t]]; }),
        spec.kind, function (v) { change({ kind: v }); }));
    }
    var sports = L.sportsFor(spec.metric, spec.kind);
    if (sports.length > 1) {
      row.appendChild(select(prefix + '-sport', 'Sport', sports.map(function (s) { return [s, L.SPORT_LABELS[s]]; }),
        spec.sport, function (v) { change({ sport: v }); }));
    }
    row.appendChild(select(prefix + '-days', 'Période', L.PERIODS.map(function (d) { return [d, L.periodLabel(d)]; }),
      spec.days, function (v) { change({ days: Number(v) }); }));
    return row;
  }

  function save(change) {
    root.Store.update(function (s) { s.widgets = change(s.widgets); });
  }

  function addPanel(count) {
    var panel = el('details', 'card wg-add');
    panel.open = addOpen === null ? !count : addOpen;
    var summary = el('summary', '', 'Ajouter un widget');
    summary.id = 'wg-add-summary';
    summary.addEventListener('click', function () { addOpen = !panel.open; });
    panel.appendChild(summary);
    var spec = lib().check(draft);
    panel.appendChild(fields('wg-new', spec, function (patch) {
      Object.keys(patch).forEach(function (k) { draft[k] = patch[k]; });
      addOpen = true;
      root.App.refresh();
    }));
    panel.appendChild(button('wg-add-button', 'Ajouter', 'btn primary', function () {
      addOpen = true;
      var id = root.Store.newId('wg');
      save(function (list) { return lib().add(list, spec, id); });
    }));
    if (!count) {
      panel.appendChild(button('wg-starter', 'Partir d’un tableau tout prêt', 'btn', function () {
        addOpen = false;
        save(function (list) {
          return lib().STARTER.reduce(function (acc, s) { return lib().add(acc, s, root.Store.newId('wg')); }, list);
        });
      }));
    }
    return panel;
  }

  function widgetCard(w, index, count, info) {
    var metric = lib().metric(w.metric);
    var card = el('section', 'card wg-card' + (w.kind === 'chiffre' ? ' wg-figure' : ''));
    var head = el('h2', 'card-title', lib().title(w));
    var isPlan = metric.source === 'plan';
    var sample = !info.connected && (!isPlan || info.plan.sample);
    if (sample) head.appendChild(el('span', 'badge sample-badge', 'exemple'));
    card.appendChild(head);

    var waiting = info.connected && (
      metric.source === 'wellness' ? info.loading.wellness
        : metric.source === 'curve' ? info.loading['curve' + w.days]
          : info.loading.activities);
    var result = lib().compute(w, isPlan ? info.plan.data : info.data, info.today);
    if (waiting) {
      card.appendChild(el('p', 'meta', 'Chargement…'));
    } else if (result.empty) {
      card.appendChild(el('p', 'meta', isPlan
        ? 'Aucune séance prévue ou faite sur cette période. Elles s’enregistrent depuis l’onglet Semaine.'
        : 'Pas de données sur cette période.'));
    } else if (w.kind === 'chiffre') {
      figure(card, w, result);
    } else {
      chart(card, w, result);
    }
    if (isPlan && !info.connected && !info.plan.sample) {
      card.appendChild(el('p', 'meta', 'Sans intervals.icu, seules tes cases cochées comptent comme réalisé.'));
    }

    var tools = el('div', 'wg-tools');
    var up = button('wg-up-' + w.id, '↑', 'btn', function () {
      save(function (list) { return lib().move(list, w.id, -1); });
    });
    up.setAttribute('aria-label', 'Monter ce widget');
    up.disabled = index === 0;
    var down = button('wg-down-' + w.id, '↓', 'btn', function () {
      save(function (list) { return lib().move(list, w.id, 1); });
    });
    down.setAttribute('aria-label', 'Descendre ce widget');
    down.disabled = index === count - 1;
    var config = button('wg-config-' + w.id, editing === w.id ? 'Fermer' : 'Configurer', 'btn', function () {
      editing = editing === w.id ? '' : w.id;
      root.App.refresh();
    });
    config.setAttribute('aria-expanded', String(editing === w.id));
    var drop = button('wg-remove-' + w.id, 'Retirer', 'btn danger', function () {
      save(function (list) { return lib().remove(list, w.id); });
    });
    [up, down, config, drop].forEach(function (b) { tools.appendChild(b); });
    card.appendChild(tools);

    if (editing === w.id) {
      card.appendChild(fields('wg-edit-' + w.id, w, function (patch) {
        save(function (list) { return lib().update(list, w.id, patch); });
      }));
    }
    return card;
  }

  /* ---------- Page ---------- */

  function statusBox(info) {
    var box = el('div', 'wg-status');
    if (!info.connected) {
      var warn = el('p', 'warn', 'Données d’exemple : les widgets marqués « exemple » ne montrent pas tes chiffres. ');
      var link = el('a', '', 'Relier intervals.icu');
      link.href = '#suivi';
      warn.appendChild(link);
      box.appendChild(warn);
      return box;
    }
    info.errors.forEach(function (message) {
      var p = el('p', 'warn', message);
      p.setAttribute('role', 'alert');
      box.appendChild(p);
    });
    if (info.hidden) {
      box.appendChild(el('p', 'warn', info.hidden + ' activité(s) venant de Strava ne sont pas transmises par intervals.icu : les totaux sont incomplets.'));
    }
    var row = el('div', 'row');
    row.appendChild(el('p', 'meta', 'Lecture seule d’intervals.icu.'));
    row.appendChild(button('wg-reload', 'Actualiser', 'btn', function () {
      resetRemote(remote.key);
      root.TrainingLog.reload();
      root.App.refresh();
    }));
    box.appendChild(row);
    return box;
  }

  function render(container) {
    // Enregistre le prévu de la semaine affichée avant de le comparer au réalisé.
    if (root.WeekPlan) root.WeekPlan.record();
    var widgets = lib().normalize(root.Store.get().widgets);
    if (widgets.length) {
      var info = collect(widgets);
      container.appendChild(statusBox(info));
      var grid = el('div', 'grid');
      widgets.forEach(function (w, i) { grid.appendChild(widgetCard(w, i, widgets.length, info)); });
      container.appendChild(grid);
    } else {
      container.appendChild(el('p', 'meta', 'Compose ton tableau de bord : forme, charge, volume, dénivelé, sommeil, prévu contre réalisé…'));
    }
    container.appendChild(addPanel(widgets.length));
  }

  root.App.registerView({ id: VIEW, title: 'Suivi personnalisé', parent: 'suivi', order: 2.1, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
