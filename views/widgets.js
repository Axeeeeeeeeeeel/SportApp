/* Sous-onglet « Suivi personnalisé » : widgets ajoutés, réglés, réordonnés et retirés par l'utilisateur. */
(function (root) {
  'use strict';

  var VIEW = 'suivi-perso';
  var SVG_NS = 'http://www.w3.org/2000/svg';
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

  /* ---------- Graphiques : axes, valeurs, lecture au survol et au toucher ---------- */

  var LEFT = 46, RIGHT = 10, TOP = 8, BOTTOM = 20, GAP = 16;

  function svg(tag, attrs, text) {
    var node = root.document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Pastille colorée, toujours accompagnée de son libellé.
  function chip(rating) {
    return el('span', 'zone z-' + rating.key, rating.label);
  }

  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }

  function isValue(v) { return typeof v === 'number' && isFinite(v); }

  // Bornes et graduations d'un panneau.
  function scale(panel, n) {
    var values = [], i;
    var bars = panel.series.some(function (s) { return s.type === 'bar'; });
    panel.series.forEach(function (s) { s.values.forEach(function (v) { if (isValue(v)) values.push(v); }); });
    if (panel.stacked) {
      for (i = 0; i < n; i++) values.push(panel.series.reduce(function (t, s) { return t + (s.values[i] || 0); }, 0));
    }
    if (!values.length) values = [0];
    var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    if (bars || panel.zero) { min = Math.min(min, 0); max = Math.max(max, 0); }
    // Le bandeau montre toujours un bout de chaque zone voisine.
    if (panel.zones) { min = Math.min(min, -35); max = Math.max(max, 25); }
    if (max <= min) { max += 1; min -= bars ? 0 : 1; }
    var unit = panel.unit || 1;
    var step = niceStep((max - min) / 4 / unit) * unit;
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    var ticks = [];
    for (i = 0; min + i * step <= max + step / 2; i++) ticks.push(min + i * step);
    return { min: min, max: max, ticks: ticks };
  }

  // o : { label, heads: [texte par point], ticks: [[index, texte]], x: [0 à 1] facultatif,
  //       panels: [{ h, fmt, axis, zero, zones, stacked, rate, series: [{ name, cls, type, values }] }] }
  function draw(o) {
    var box = el('div', 'xbox');
    var holder = el('div', 'xholder');
    var readout = el('p', 'xread');
    readout.setAttribute('aria-live', 'polite');
    box.appendChild(holder);
    box.appendChild(readout);

    var n = o.heads.length;
    var hasBars = o.panels.some(function (p) { return p.series.some(function (s) { return s.type === 'bar'; }); });
    var at = o.x || o.heads.map(function (h, i) { return hasBars || n === 1 ? (i + 0.5) / n : i / (n - 1); });
    var width = 0, cursor = null, selected = -1;

    function show(i) {
      selected = i;
      readout.textContent = '';
      readout.appendChild(el('strong', '', o.heads[i]));
      o.panels.forEach(function (panel) {
        panel.series.forEach(function (s) {
          var v = s.values[i];
          if (!isValue(v) || (panel.stacked && !v)) return;
          var item = el('span', 'xitem');
          item.appendChild(el('span', 'wg-key ' + s.cls));
          item.appendChild(el('span', '', s.name + ' ' + panel.fmt(v)));
          var rating = panel.rate && panel.rate(v, i);
          if (rating) item.appendChild(chip(rating));
          readout.appendChild(item);
        });
      });
      if (cursor) {
        var x = LEFT + (width - LEFT - RIGHT) * at[i];
        cursor.setAttribute('x1', x);
        cursor.setAttribute('x2', x);
      }
    }

    function paint(w) {
      width = w;
      var inner = w - LEFT - RIGHT;
      var height = TOP + BOTTOM + o.panels.reduce(function (t, p) { return t + p.h; }, 0) + GAP * (o.panels.length - 1);
      var graph = svg('svg', { viewBox: '0 0 ' + w + ' ' + height, width: w, height: height, 'class': 'chart xchart',
        role: 'img', 'aria-label': o.label, tabindex: '0', id: o.id });
      var px = function (i) { return LEFT + inner * at[i]; };
      var top = TOP;
      o.panels.forEach(function (panel) {
        var sc = scale(panel, n);
        var base = top;
        var y = function (v) { return base + panel.h * (sc.max - v) / (sc.max - sc.min); };
        if (panel.zones) {
          root.Analysis.FORM_ZONES.forEach(function (z) {
            var high = Math.min(z.to, sc.max), low = Math.max(z.from, sc.min);
            if (high <= low) return;
            var band = svg('rect', { x: LEFT, y: y(high), width: inner, height: y(low) - y(high), 'class': 'band z-' + z.key });
            band.appendChild(svg('title', {}, z.label + ' : ' + z.range));
            graph.appendChild(band);
            if (y(low) - y(high) >= 12) {
              // La zone grise contient la ligne zéro : son libellé se place en bas.
              graph.appendChild(svg('text', { x: LEFT + 4, y: z.key === 'gris' ? y(low) - 3 : y(high) + 11, 'class': 'band-label' }, z.label));
            }
          });
        }
        sc.ticks.forEach(function (v) {
          graph.appendChild(svg('line', { x1: LEFT, x2: w - RIGHT, y1: y(v), y2: y(v), 'class': v === 0 ? 'axis-zero' : 'gridline' }));
          graph.appendChild(svg('text', { x: LEFT - 4, y: y(v) + 3, 'text-anchor': 'end' }, (panel.axis || panel.fmt)(v)));
        });
        var step = inner / n;
        var barWidth = Math.max(step - (step > 8 ? 3 : 0.5), 1);
        var stack = [];
        panel.series.forEach(function (s) {
          var coords = [];
          function flush() {
            if (coords.length > 1) graph.appendChild(svg('polyline', { points: coords.join(' '), 'class': 'line ' + s.cls }));
            coords = [];
          }
          s.values.forEach(function (v, i) {
            if (!isValue(v)) return;
            if (s.type === 'bar') {
              var from = panel.stacked ? stack[i] || 0 : 0;
              stack[i] = from + v;
              if (!v) return;
              graph.appendChild(svg('rect', { x: px(i) - barWidth / 2, y: y(from + v), width: barWidth,
                height: Math.max(y(from) - y(from + v), 0), 'class': 'bar ' + s.cls }));
            } else {
              coords.push(px(i).toFixed(1) + ',' + y(v).toFixed(1));
              if (n <= 31) graph.appendChild(svg('circle', { cx: px(i), cy: y(v), r: 2.5, 'class': 'dot ' + s.cls }));
            }
          });
          flush();
        });
        top += panel.h + GAP;
      });
      // Une étiquette tous les 60 px au plus.
      var last = -Infinity;
      (o.ticks || o.heads.map(function (h, i) { return [i, h]; })).forEach(function (t) {
        var x = px(t[0]);
        if (x - last < 60) return;
        last = x;
        var anchor = x < LEFT + 20 ? 'start' : x > w - RIGHT - 20 ? 'end' : 'middle';
        graph.appendChild(svg('text', { x: x, y: height - 5, 'text-anchor': anchor }, t[1]));
      });
      cursor = svg('line', { y1: TOP, y2: height - BOTTOM, 'class': 'xcursor' });
      graph.appendChild(cursor);

      function point(event) {
        var rect = graph.getBoundingClientRect();
        if (!rect.width) return;
        var ratio = ((event.clientX - rect.left) * w / rect.width - LEFT) / inner;
        var best = 0;
        at.forEach(function (a, i) { if (Math.abs(a - ratio) < Math.abs(at[best] - ratio)) best = i; });
        show(best);
      }
      graph.addEventListener('pointermove', point);
      graph.addEventListener('pointerdown', point);
      graph.addEventListener('keydown', function (e) {
        var step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        show(Math.min(Math.max(selected + step, 0), n - 1));
      });
      holder.textContent = '';
      holder.appendChild(graph);
      if (selected >= 0) show(selected);
    }

    // Dernier point qui porte une valeur.
    var start = n - 1;
    while (start > 0 && !o.panels.some(function (p) { return p.series.some(function (s) { return isValue(s.values[start]); }); })) start--;
    selected = start;
    paint(340);
    // Redessine à la largeur réelle : le texte des axes garde la même taille sur tous les écrans.
    if (root.ResizeObserver) {
      new root.ResizeObserver(function () {
        var w = Math.round(holder.clientWidth);
        if (w > 100 && w !== width) paint(w);
      }).observe(holder);
    }
    return box;
  }

  /* ---------- Contenu d'un widget ---------- */

  var LINE_NAMES = { ctl: 'Forme (CTL)', atl: 'Fatigue (ATL)' };
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  function monthText(iso) { return MONTHS[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(2, 4); }

  function headOf(date, group) {
    if (group === 'mois') return monthText(date);
    return (group === 'semaine' ? 'Semaine du ' : '') + shortDate(date);
  }

  function axisText(metric) {
    return function (v) {
      if (metric === 'temps' || metric === 'prevu') return String(Math.round(v / 6) / 10).replace('.', ',') + ' h';
      if (metric === 'sommeil') return String(Math.round(v * 10) / 10).replace('.', ',') + ' h';
      if (metric === 'allure') return lib().format(metric, v).replace(' /km', '');
      return String(Math.round(v * 10) / 10).replace('.', ',');
    };
  }

  // Couleur d'une valeur de la mesure, quand elle a des plages : par point et par jour seulement.
  function rater(metric, group) {
    var A = root.Analysis;
    if (metric === 'tsb') return function (v) { return A.rate('tsb', v); };
    if ((metric === 'charge' || metric === 'effort') && group === 'jour') return function (v) { return A.rate(metric, v); };
    return null;
  }

  function fmtOf(metric) { return function (v) { return lib().format(metric, v); }; }

  function datesOf(series) {
    var seen = {};
    series.forEach(function (s) { s.points.forEach(function (p) { seen[p.date] = true; }); });
    return Object.keys(seen).sort();
  }

  function valuesOn(points, dates, key) {
    var by = {};
    points.forEach(function (p) { by[p.date] = p[key || 'value']; });
    return dates.map(function (d) { return by[d] === undefined ? null : by[d]; });
  }

  function chartSpec(w, result) {
    var metric = lib().metric(w.metric);
    var id = 'wg-graph-' + w.id;
    if (metric.source === 'curve') {
      var pts = result.series[0].points;
      var first = pts[0].secs, span = Math.log(pts[pts.length - 1].secs / first) || 1;
      var ticks = [];
      [5, 60, 300, 1200, 3600].forEach(function (s) {
        pts.some(function (p, i) { if (p.secs >= s && p.secs <= s * 1.1) { ticks.push([i, seconds(s)]); return true; } return false; });
      });
      return { id: id, label: lib().title(w), heads: pts.map(function (p) { return seconds(p.secs); }), ticks: ticks,
        x: pts.map(function (p) { return Math.log(p.secs / first) / span; }),
        panels: [{ h: 160, zero: true, fmt: fmtOf(w.metric), axis: axisText(w.metric),
          series: [{ name: 'Puissance', cls: 'power', type: 'line', values: pts.map(function (p) { return p.watts; }) }] }] };
    }
    var dates = datesOf(result.series);
    var heads = dates.map(function (d) { return headOf(d, result.group); });
    var short = dates.map(function (d, i) { return [i, result.group === 'mois' ? monthText(d) : shortDate(d)]; });
    var type = w.kind === 'barres' ? 'bar' : 'line';
    var spec = { id: id, label: lib().title(w), heads: heads, ticks: short, panels: [] };
    var panel = { h: 150, unit: w.metric === 'temps' || metric.source === 'plan' ? 60 : 1, fmt: fmtOf(w.metric), axis: axisText(w.metric), rate: rater(w.metric, result.group), series: [] };

    if (metric.lines) {
      panel.fmt = fmtOf('ctl');
      panel.zero = false;
      panel.series = result.series.map(function (s) {
        return { name: LINE_NAMES[s.id], cls: s.id, type: 'line', values: valuesOn(s.points, dates) };
      });
      var tsb = dates.map(function (d, i) {
        var c = panel.series[0].values[i], a = panel.series[1].values[i];
        return c === null || a === null ? null : c - a;
      });
      spec.panels = [panel, formPanel(tsb)];
      return spec;
    }
    if (w.metric === 'tsb') {
      spec.panels = [formPanel(valuesOn(result.series[0].points, dates), type)];
      return spec;
    }
    if (metric.source === 'plan') {
      panel.series = [
        { name: 'Prévu', cls: 'planned', type: type, values: valuesOn(result.series[0].points, dates, 'planned') },
        { name: 'Réalisé', cls: 'done', type: type, values: valuesOn(result.series[0].points, dates) }
      ];
    } else if (result.stacked && type === 'bar') {
      panel.stacked = true;
      panel.rate = null;
      panel.series = SPORTS.map(function (s) {
        return { name: s[1], cls: 'seg-' + s[0], type: 'bar',
          values: result.series[0].points.map(function (p) { return p.split[s[0]]; }) };
      });
    } else {
      var cls = w.metric === 'ctl' || w.metric === 'atl' ? w.metric : type === 'bar' ? 'done' : 'power';
      panel.zero = metric.agg === 'sum';
      panel.series = [{ name: metric.label, cls: cls, type: type, values: valuesOn(result.series[0].points, dates) }];
    }
    spec.panels = [panel];
    return spec;
  }

  // Bandeau de fraîcheur, avec ses zones colorées.
  function formPanel(values, type) {
    return { h: 130, zones: true, zero: true, fmt: fmtOf('tsb'), axis: axisText('tsb'), rate: rater('tsb'),
      series: [{ name: 'Fraîcheur (TSB)', cls: 'tsb', type: type || 'line', values: values }] };
  }

  function seconds(s) {
    if (s < 60) return s + ' s';
    if (s < 3600) return Math.round(s / 60) + ' min';
    return root.App.formatMinutes(s / 60);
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

  function note(card, text) { card.appendChild(el('p', 'meta', text)); }

  // « 7 derniers jours : 240 [Dans ton habitude] (habitude 220) ».
  function habitLine(card, w, habit) {
    var p = el('p', 'meta', '7 derniers jours : ' + lib().format(w.metric, habit.value) + ' ');
    if (habit.rating) {
      p.appendChild(chip(habit.rating));
      p.appendChild(el('span', '', ' habitude : ' + lib().format(w.metric, habit.usual) + ' (moyenne des 3 semaines d’avant)'));
    }
    card.appendChild(p);
  }

  function bigValue(card, w, value, rating) {
    var p = el('p', 'stat-value wg-value');
    p.appendChild(el('span', rating ? 'zone-text z-' + rating.key : '', lib().format(w.metric, value)));
    if (rating) p.appendChild(chip(rating));
    card.appendChild(p);
  }

  function about(w, result) {
    var metric = lib().metric(w.metric);
    return metric.agg === 'sum' ? 'Total sur ' + lib().periodLabel(w.days)
      : metric.agg === 'avg' ? 'Moyenne sur ' + lib().periodLabel(w.days)
        : 'Dernière valeur' + (result.date ? ' (' + shortDate(result.date) + ')' : '');
  }

  function deltaLine(card, w, result) {
    var delta = lib().formatDelta(w.metric, result.delta);
    if (delta) note(card, 'Par rapport à la période précédente : ' + delta + '.');
  }

  function figure(card, w, result) {
    var metric = lib().metric(w.metric);
    bigValue(card, w, result.value, result.rating);
    if (metric.source === 'plan') {
      var fmt = root.App.formatMinutes;
      note(card, result.weeks
        ? fmt(result.done) + ' réalisé pour ' + fmt(result.planned) + ' prévu, sur ' + result.weeks + ' semaine(s) finie(s).'
        : 'Aucune semaine finie avec un prévu sur cette période.');
      note(card, 'Cette semaine : ' + fmt(result.current.value) + ' sur ' + fmt(result.current.planned) + '.');
      return;
    }
    note(card, about(w, result) + '.');
    if (result.habit && (w.metric === 'charge' || w.metric === 'effort')) habitLine(card, w, result.habit);
    deltaLine(card, w, result);
  }

  // Barre à zones colorées avec un repère sur la valeur.
  function meter(card, segments, min, max, value) {
    var bar = el('div', 'gauge');
    bar.setAttribute('aria-hidden', 'true');
    segments.forEach(function (s) {
      var part = el('span', 'gauge-part z-' + s[1]);
      part.style.flexGrow = String(s[0]);
      bar.appendChild(part);
    });
    var mark = el('span', 'gauge-mark');
    mark.style.left = Math.min(Math.max((value - min) / (max - min), 0), 1) * 100 + '%';
    bar.appendChild(mark);
    card.appendChild(bar);
  }

  var RATIO = [[0.8, 'bas'], [0.5, 'ok'], [0.2, 'haut'], [0.5, 'tres']];

  function gauge(card, w, result) {
    var metric = lib().metric(w.metric);
    if (w.metric === 'tsb') {
      bigValue(card, w, result.value, result.rating);
      meter(card, [[15, 'risque'], [20, 'optimal'], [15, 'gris'], [15, 'frais'], [15, 'transition']], -45, 35, result.value);
      note(card, about(w, result) + '. Zones : risque sous −30, optimal jusqu’à −11, gris de −10 à 5, frais de 6 à 20, transition au-delà.');
    } else if (w.metric === 'atl') {
      bigValue(card, w, result.value, result.rating);
      if (!result.rating) return note(card, 'Forme (CTL) trop faible ou absente : pas de repère de fatigue.');
      meter(card, RATIO, 0, 2, result.value / result.ref);
      note(card, 'Fatigue / forme : ' + String(Math.round(result.value / result.ref * 100) / 100).replace('.', ',') +
        '. Habituel entre 0,8 et 1,3.');
    } else if (metric.source === 'plan') {
      bigValue(card, w, result.value);
      if (result.value !== null) meter(card, [[1, 'ok']], 0, 150, result.value);
      note(card, result.weeks ? 'Part du prévu réalisée (échelle de 0 à 150 %).' : 'Aucune semaine finie avec un prévu sur cette période.');
    } else {
      var h = result.habit;
      bigValue(card, w, h.value, h.rating);
      note(card, 'Total des 7 derniers jours.');
      if (!h.rating) return note(card, 'Pas encore assez de semaines pour comparer à ton habitude.');
      meter(card, RATIO, 0, 2, h.value / h.usual);
      note(card, 'Habitude : ' + lib().format(w.metric, h.usual) + ' par semaine (moyenne des 3 semaines d’avant).');
    }
  }

  function compare(card, w, result) {
    var rows = [['Ces ' + lib().periodLabel(w.days), result.value, 'now'], ['La période d’avant', result.previous, 'before']];
    var top = Math.max(Math.abs(rows[0][1] || 0), Math.abs(rows[1][1] || 0)) || 1;
    rows.forEach(function (r) {
      var box = el('div', 'cmp');
      box.appendChild(el('span', 'meta', r[0]));
      box.appendChild(el('strong', '', lib().format(w.metric, r[1])));
      var track = el('div', 'cmp-track');
      var bar = el('span', 'cmp-bar ' + r[2]);
      bar.style.width = Math.abs(r[1] || 0) / top * 100 + '%';
      track.appendChild(bar);
      box.appendChild(track);
      card.appendChild(box);
    });
    var delta = lib().formatDelta(w.metric, result.delta);
    var pct = result.delta !== null && result.previous > 0 && w.metric !== 'tsb'
      ? Math.round(result.delta / result.previous * 100) : null;
    note(card, delta ? 'Écart : ' + delta + (pct ? ' (' + (pct > 0 ? '+' : '−') + Math.abs(pct) + ' %)' : '') + '.'
      : 'Pas de période précédente à comparer.');
    if (result.rating) card.appendChild(chip(result.rating));
  }

  function table(card, w, result) {
    var metric = lib().metric(w.metric);
    var heads, rows = [];
    if (metric.source === 'curve') {
      heads = ['Durée', 'Puissance'];
      var pts = result.series[0].points;
      [1, 5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200].forEach(function (s) {
        var p = pts.filter(function (x) { return x.secs >= s; })[0];
        if (p && p.secs <= s * 1.1) rows.push([seconds(s), [lib().format(w.metric, p.watts)]]);
      });
    } else {
      var dates = datesOf(result.series);
      var columns;
      if (metric.lines) {
        var ctl = valuesOn(result.series[0].points, dates), atl = valuesOn(result.series[1].points, dates);
        heads = ['Date', 'Forme', 'Fatigue', 'Fraîcheur'];
        columns = [[ctl, 'ctl'], [atl, 'atl'], [ctl.map(function (c, i) { return c === null || atl[i] === null ? null : c - atl[i]; }), 'tsb']];
      } else if (metric.source === 'plan') {
        heads = ['Semaine', 'Prévu', 'Réalisé'];
        columns = [[valuesOn(result.series[0].points, dates, 'planned'), 'temps'], [valuesOn(result.series[0].points, dates), 'temps']];
      } else if (result.stacked) {
        heads = ['Date'].concat(SPORTS.map(function (s) { return s[1]; }));
        columns = SPORTS.map(function (s) {
          return [result.series[0].points.map(function (p) { return p.split[s[0]]; }), w.metric];
        });
      } else {
        heads = ['Date', metric.label];
        columns = [[valuesOn(result.series[0].points, dates), w.metric]];
      }
      for (var i = dates.length - 1; i >= 0; i--) {
        rows.push([headOf(dates[i], result.group).replace('Semaine du ', 'Sem. '), columns.map(function (c) {
          var rate = !result.stacked && rater(c[1], result.group);
          var v = c[0][i];
          return [lib().format(c[1], v), rate && v !== null ? rate(v) : null];
        })]);
      }
    }
    var scroll = el('div', 'wg-scroll');
    var t = el('table', 'wg-table');
    var head = el('tr');
    heads.forEach(function (h) {
      var th = el('th', '', h);
      th.setAttribute('scope', 'col');
      head.appendChild(th);
    });
    t.appendChild(head);
    rows.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', '', r[0]));
      r[1].forEach(function (cell) {
        var td = el('td');
        var text = Array.isArray(cell) ? cell[0] : cell;
        var rating = Array.isArray(cell) ? cell[1] : null;
        td.appendChild(el('span', rating ? 'zone-text z-' + rating.key : '', text));
        if (rating) td.appendChild(chip(rating));
        tr.appendChild(td);
      });
      t.appendChild(tr);
    });
    scroll.appendChild(t);
    card.appendChild(scroll);
  }

  function split(card, w, result) {
    var parts = result.parts.filter(function (p) { return p.value > 0; });
    var total = parts.reduce(function (t, p) { return t + p.value; }, 0);
    var bar = el('div', 'gauge');
    bar.setAttribute('aria-hidden', 'true');
    parts.forEach(function (p) {
      var part = el('span', 'gauge-part ' + (p.key.indexOf('seg-') === 0 ? 'wg-key ' + p.key : 'z-' + p.key));
      part.style.flexGrow = String(p.value);
      bar.appendChild(part);
    });
    card.appendChild(bar);
    var days = w.metric === 'tsb';
    var list = el('ul', 'wg-parts');
    (days ? result.parts : parts).forEach(function (p) {
      var li = el('li');
      li.appendChild(el('span', 'wg-key ' + (days ? 'z-' + p.key : p.key)));
      li.appendChild(el('span', '', p.label + ' : ' + Math.round(p.value / total * 100) + ' % (' +
        (days ? p.value + ' j' : lib().format(w.metric, p.value)) + ')'));
      list.appendChild(li);
    });
    card.appendChild(list);
    note(card, (days ? 'Jours passés dans chaque zone sur ' : 'Part de chaque sport sur ') + lib().periodLabel(w.days) + '.');
  }

  function content(card, w, result) {
    var metric = lib().metric(w.metric);
    if (w.kind === 'chiffre') figure(card, w, result);
    else if (w.kind === 'jauge') gauge(card, w, result);
    else if (w.kind === 'comparaison') compare(card, w, result);
    else if (w.kind === 'tableau') table(card, w, result);
    else if (w.kind === 'repartition') split(card, w, result);
    else {
      var spec = chartSpec(w, result);
      card.appendChild(draw(spec));
      if (metric.source === 'plan') card.appendChild(legend([['planned', 'Prévu'], ['done', 'Réalisé']]));
      else if (result.stacked) card.appendChild(legend(SPORTS.map(function (s) { return ['seg-' + s[0], s[1]]; })));
      else if (metric.lines) card.appendChild(legend([['ctl', 'Forme (CTL)'], ['atl', 'Fatigue (ATL)'], ['tsb', 'Fraîcheur (TSB)']]));
      if (metric.source !== 'curve' && result.group !== 'jour') {
        var per = result.group === 'mois' ? 'mois' : 'semaine';
        note(card, (metric.source === 'wellness' ? 'Moyenne par ' : 'Un point par ') + per + ' ; ' +
          (per === 'mois' ? 'le mois en cours est incomplet.' : 'la semaine en cours est incomplète.'));
      }
    }
    if (w.metric === 'effort') note(card, 'Estimation à partir de ta fréquence cardiaque (charge cardiaque intervals.icu) : ce n’est pas la formule de Strava.');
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

  // Les champs d'un widget ; `change` reçoit { champ: valeur }.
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
    var groups = L.groupsFor(spec.metric, spec.kind, spec.days);
    if (groups.length > 1) {
      row.appendChild(select(prefix + '-group', 'Regroupement',
        [['', 'Automatique']].concat(groups.map(function (g) { return [g, L.GROUPS[g]]; })),
        spec.group || '', function (v) { change({ group: v }); }));
    }
    row.appendChild(select(prefix + '-size', 'Largeur', [1, 2, 3].map(function (n) { return [n, L.SIZES[n]]; }),
      L.sizeOf(spec), function (v) { change({ size: Number(v) }); }));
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
    var card = el('section', 'card wg-card wg-s' + lib().sizeOf(w));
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
    } else if (result.unavailable) {
      card.appendChild(el('p', 'meta', 'Effort relatif indisponible : aucune activité de la période n’a de mesure cardiaque.'));
    } else if (result.empty) {
      card.appendChild(el('p', 'meta', isPlan
        ? 'Aucune séance prévue ou faite sur cette période. Elles s’enregistrent depuis l’onglet Semaine.'
        : w.metric === 'effort' ? 'Effort relatif indisponible : pas de mesure cardiaque sur cette période.'
          : 'Pas de données sur cette période.'));
    } else {
      content(card, w, result);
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
      box.appendChild(el('p', 'warn', root.TrainingLog.hiddenText(info.hidden)));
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

  // Graphiques et pastilles réutilisés par les autres onglets.
  function mark(node, kind, value) {
    var rating = root.Analysis.rate(kind, value);
    if (rating) node.appendChild(chip(rating));
    return node;
  }

  root.Charts = { draw: draw, chip: chip, mark: mark, formPanel: formPanel };

  root.App.registerView({ id: VIEW, title: 'Suivi personnalisé', parent: 'suivi', order: 2.1, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
