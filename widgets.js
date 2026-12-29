/* Suivi personnalisé : catalogue des widgets et calculs. Module pur (ni DOM ni horloge).
   Script classique (global Widgets) et module Node. Dates 'AAAA-MM-JJ', distances en mètres. */
(function (root) {
  'use strict';

  var PERIODS = [7, 28, 42, 90, 182, 365];
  var TYPES = { chiffre: 'Chiffre clé', courbe: 'Courbe', barres: 'Barres', jauge: 'Jauge',
    comparaison: 'Comparaison avec la période précédente', tableau: 'Tableau', repartition: 'Répartition' };
  var GROUPS = { jour: 'Par jour', semaine: 'Par semaine', mois: 'Par mois' };
  var SIZES = { 1: 'Petit', 2: 'Moyen', 3: 'Pleine largeur' };
  var SPORT_LABELS = { tous: 'Tous les sports', velo: 'Vélo', trail: 'Trail', autre: 'Autres', renfo: 'Renfo', parSport: 'Détail par sport' };
  var ACT_SPORTS = ['tous', 'velo', 'trail', 'autre', 'parSport'];
  // L'ordre compte : le premier affichage est celui d'un widget sans choix.
  var SUM = ['chiffre', 'courbe', 'barres', 'jauge', 'comparaison', 'tableau', 'repartition'];
  var MEAN = ['chiffre', 'courbe', 'barres', 'comparaison', 'tableau'];
  var LOAD = ['chiffre', 'courbe', 'jauge', 'comparaison', 'tableau'];

  // source : wellness (un point par jour), activities (une ligne par activité), plan (semaines), curve (records).
  // agg : sum (cumul), avg (moyenne), last (dernière valeur connue).
  var METRICS = [
    { id: 'forme', label: 'Forme et fatigue (CTL, ATL)', source: 'wellness', agg: 'last', types: ['courbe', 'tableau'], lines: ['ctl', 'atl'] },
    { id: 'ctl', label: 'Forme (CTL)', source: 'wellness', agg: 'last', types: ['chiffre', 'courbe', 'barres', 'comparaison', 'tableau'] },
    { id: 'atl', label: 'Fatigue (ATL)', source: 'wellness', agg: 'last', types: LOAD.concat('barres') },
    { id: 'tsb', label: 'Fraîcheur (TSB)', source: 'wellness', agg: 'last', types: LOAD.concat('barres', 'repartition') },
    { id: 'charge', label: 'Charge', source: 'activities', agg: 'sum', field: 'load', types: SUM, sports: ACT_SPORTS },
    { id: 'effort', label: 'Effort relatif (estimation)', source: 'activities', agg: 'sum', field: 'effort', types: SUM, sports: ACT_SPORTS },
    { id: 'temps', label: 'Temps d’entraînement', source: 'activities', agg: 'sum', field: 'minutes', types: SUM, sports: ACT_SPORTS },
    { id: 'distance', label: 'Distance', source: 'activities', agg: 'sum', field: 'distance', unit: 'km', types: SUM, sports: ACT_SPORTS },
    { id: 'denivele', label: 'Dénivelé positif', source: 'activities', agg: 'sum', field: 'elevation', unit: 'm', types: SUM, sports: ACT_SPORTS },
    { id: 'puissance', label: 'Puissance moyenne (vélo)', source: 'activities', agg: 'avg', field: 'watts', unit: 'W', types: MEAN, sports: ['velo'] },
    { id: 'puissanceNP', label: 'Puissance pondérée (vélo)', source: 'activities', agg: 'avg', field: 'npWatts', unit: 'W', types: MEAN, sports: ['velo'] },
    { id: 'allure', label: 'Allure moyenne (course et trail)', source: 'activities', agg: 'avg', field: 'pace', unit: '/km', types: MEAN, sports: ['trail'] },
    { id: 'records', label: 'Courbe de puissance (records)', source: 'curve', unit: 'W', types: ['courbe', 'tableau'] },
    { id: 'sommeil', label: 'Sommeil', source: 'wellness', agg: 'avg', field: 'sleepSecs', types: MEAN },
    { id: 'poids', label: 'Poids', source: 'wellness', agg: 'last', field: 'weight', unit: 'kg', types: MEAN },
    { id: 'fcRepos', label: 'FC de repos', source: 'wellness', agg: 'avg', field: 'restingHR', unit: 'bpm', types: MEAN },
    { id: 'vfc', label: 'Variabilité cardiaque (VFC)', source: 'wellness', agg: 'avg', field: 'hrv', unit: 'ms', types: MEAN },
    { id: 'prevu', label: 'Prévu contre réalisé', source: 'plan', agg: 'sum', types: ['barres', 'chiffre', 'courbe', 'jauge', 'tableau'], sports: ['tous', 'velo', 'trail', 'renfo'] }
  ];

  var STARTER = [
    { kind: 'chiffre', metric: 'tsb', days: 28 },
    { kind: 'courbe', metric: 'forme', days: 90 },
    { kind: 'barres', metric: 'temps', sport: 'parSport', days: 90 },
    { kind: 'barres', metric: 'prevu', sport: 'tous', days: 90 },
    { kind: 'chiffre', metric: 'denivele', sport: 'trail', days: 28 }
  ];

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isNumber(v) { return typeof v === 'number' && Math.abs(v) <= 1e7; }
  function list(v) { return Array.isArray(v) ? v : []; }

  function metric(id) {
    return METRICS.filter(function (m) { return m.id === id; })[0] || null;
  }

  /* ---------- Liste de widgets ---------- */

  // Complète ou corrige une configuration ; null si la mesure est inconnue.
  function check(spec) {
    if (!isObject(spec)) return null;
    var m = metric(spec.metric);
    if (!m) return null;
    var kind = m.types.indexOf(spec.kind) !== -1 ? spec.kind : m.types[0];
    var out = {
      id: typeof spec.id === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(spec.id) ? spec.id : '',
      metric: m.id,
      kind: kind,
      days: PERIODS.indexOf(spec.days) !== -1 ? spec.days : 90
    };
    if (m.sports) {
      var sports = sportsFor(m.id, kind);
      out.sport = sports.indexOf(spec.sport) !== -1 ? spec.sport : sports[0];
    }
    // Réglages facultatifs : absents, le widget garde son affichage d'origine.
    if (groupsFor(m.id, kind, out.days).indexOf(spec.group) !== -1) out.group = spec.group;
    if (SIZES[spec.size] && typeof spec.size === 'number') out.size = spec.size;
    return out;
  }

  // La répartition par sport n'a de sens qu'en barres empilées.
  function sportsFor(id, kind) {
    var m = metric(id);
    if (!m || !m.sports) return [];
    if (kind === 'repartition') return ['tous'];
    return m.sports.filter(function (s) { return s !== 'parSport' || kind === 'barres' || kind === 'tableau'; });
  }

  // Regroupements possibles : par jour jusqu'à 90 jours, par mois à partir de 90.
  function groupsFor(id, kind, days) {
    var m = metric(id);
    if (!m || (m.source !== 'activities' && m.source !== 'wellness')) return [];
    if (kind !== 'courbe' && kind !== 'barres' && kind !== 'tableau') return [];
    return ['jour', 'semaine', 'mois'].filter(function (g) {
      return g === 'jour' ? days <= 90 : g === 'mois' ? days >= 90 : days > 7;
    });
  }

  // Regroupement appliqué ; 'jour' pour le wellness en courbe et en tableau court.
  function groupOf(w) {
    if (w.group) return w.group;
    var m = metric(w.metric);
    if (m.source === 'wellness' && (w.kind === 'courbe' || (w.kind === 'tableau' && w.days <= 28))) return 'jour';
    return w.days > 14 ? 'semaine' : 'jour';
  }

  function sizeOf(w) {
    return w.size || (w.kind === 'courbe' || w.kind === 'barres' ? 2 : 1);
  }

  function normalize(widgets) {
    var seen = {};
    return list(widgets).map(check).filter(function (w) {
      if (!w || !w.id || seen[w.id]) return false;
      seen[w.id] = true;
      return true;
    });
  }

  function add(widgets, spec, id) {
    var w = check(spec);
    var out = normalize(widgets);
    if (!w) return out;
    w.id = id;
    out.push(w);
    return out;
  }

  function remove(widgets, id) {
    return normalize(widgets).filter(function (w) { return w.id !== id; });
  }

  function move(widgets, id, step) {
    var out = normalize(widgets);
    for (var i = 0; i < out.length; i++) {
      if (out[i].id !== id) continue;
      var j = i + (step < 0 ? -1 : 1);
      if (j >= 0 && j < out.length) {
        var other = out[j];
        out[j] = out[i];
        out[i] = other;
      }
      break;
    }
    return out;
  }

  function update(widgets, id, patch) {
    return normalize(widgets).map(function (w) {
      if (w.id !== id) return w;
      var next = {};
      Object.keys(w).forEach(function (k) { next[k] = w[k]; });
      Object.keys(patch || {}).forEach(function (k) { next[k] = patch[k]; });
      next.id = id;
      return check(next) || w;
    });
  }

  function periodLabel(days) {
    return days === 182 ? '6 mois' : days === 365 ? '1 an' : days + ' jours';
  }

  function title(w) {
    var m = metric(w.metric);
    var parts = [m.label];
    if (w.sport && sportsFor(w.metric, w.kind).length > 1) parts.push(SPORT_LABELS[w.sport].toLowerCase());
    return parts.join(', ') + ' · ' + periodLabel(w.days);
  }

  /* ---------- Dates ---------- */

  function addDays(iso, n) { return root.Analysis.addDays(iso, n); }
  function weekday(iso) { return ((Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000) + 3) % 7 + 7) % 7; }
  function monday(iso) { return addDays(iso, -weekday(iso)); }
  function weeksIn(days) { return Math.max(1, Math.round(days / 7)); }

  // Jusqu'à 14 jours : un point par jour. Au-delà : par semaine (lundi), la dernière en cours.
  function buckets(days, today, group) {
    var out = [], i;
    if (group === 'mois') {
      // Du premier mois touché par la période au mois en cours.
      var month = addDays(today, -(days - 1)).slice(0, 8) + '01';
      while (month <= today) {
        var next = addDays(month, 32).slice(0, 8) + '01';
        var last = addDays(next, -1);
        out.push({ start: month, end: last > today ? today : last });
        month = next;
      }
      return out;
    }
    if (group === 'jour' || (!group && days <= 14)) {
      for (i = days - 1; i >= 0; i--) {
        var d = addDays(today, -i);
        out.push({ start: d, end: d });
      }
      return out;
    }
    var first = addDays(monday(today), -7 * (weeksIn(days) - 1));
    for (i = 0; i < weeksIn(days); i++) {
      var start = addDays(first, 7 * i);
      var end = addDays(start, 6);
      out.push({ start: start, end: end > today ? today : end });
    }
    return out;
  }

  // Ce qu'il faut lire pour afficher la liste : la période de chaque widget et la précédente (comparaison).
  function needs(widgets, today) {
    var out = { from: today, wellness: false, activities: false, curves: [] };
    normalize(widgets).forEach(function (w) {
      var m = metric(w.metric);
      if (m.source === 'curve') {
        if (out.curves.indexOf(w.days) === -1) out.curves.push(w.days);
        return;
      }
      var from = addDays(today, -(2 * w.days - 1));
      // Les barres remontent au début de la première semaine ou du premier mois.
      var b = buckets(w.days, today, w.group)[0].start;
      if (m.source === 'plan') from = b;
      if (b < from) from = b;
      // La jauge d'un cumul compare 7 jours aux 3 semaines précédentes.
      var habit = addDays(today, -27);
      if (m.source === 'activities' && habit < from) from = habit;
      if (from < out.from) out.from = from;
      if (m.source === 'wellness') out.wellness = true;
      else out.activities = true;
    });
    return out;
  }

  /* ---------- Valeurs ---------- */

  // Valeur d'un jour de wellness pour une mesure, ou null.
  function wellnessValue(w, id) {
    var m = metric(id);
    if (id === 'ctl' || id === 'atl') return isNumber(w[id]) ? w[id] : null;
    if (id === 'tsb') return isNumber(w.ctl) && isNumber(w.atl) ? w.ctl - w.atl : null;
    var v = w[m.field];
    if (!isNumber(v) || v <= 0) return null;
    return m.id === 'sommeil' ? v / 3600 : v;
  }

  // Numérateur et poids d'une activité : un cumul a un poids 1, une moyenne est pondérée.
  function part(a, m) {
    if (m.id === 'allure') {
      // Temps en mouvement sur distance : une activité sans l'un des deux est écartée.
      if (!(a.movingSecs > 0) || !(a.distance > 0)) return null;
      return [a.movingSecs, a.distance / 1000];
    }
    var v = a[m.field];
    if (!isNumber(v) || v <= 0) return null;
    if (m.agg === 'avg') {
      var secs = a.movingSecs > 0 ? a.movingSecs : a.minutes * 60;
      return secs > 0 ? [v * secs, secs] : null;
    }
    return [m.id === 'distance' ? v / 1000 : v, 1];
  }

  function sportOk(a, sport) {
    if (sport === 'tous' || sport === 'parSport') return true;
    if (sport === 'autre') return a.sport !== 'velo' && a.sport !== 'trail';
    return a.sport === sport;
  }

  function between(items, from, to) {
    return list(items).filter(function (x) { return isObject(x) && x.date >= from && x.date <= to; });
  }

  // Agrégat d'activités sur [from, to] ; null pour une moyenne sans donnée.
  function aggregate(activities, m, sport, from, to) {
    var sum = 0, weight = 0, count = 0;
    var split = { velo: 0, trail: 0, autre: 0 };
    between(activities, from, to).forEach(function (a) {
      if (!sportOk(a, sport)) return;
      var p = part(a, m);
      if (!p) return;
      sum += p[0];
      weight += p[1];
      count++;
      split[a.sport === 'velo' || a.sport === 'trail' ? a.sport : 'autre'] += p[0];
    });
    var value = m.agg === 'avg' ? (weight ? sum / weight : null) : sum;
    return { value: value, count: count, split: split };
  }

  function wellnessPoints(wellness, id, from, to) {
    var out = [];
    between(wellness, from, to).forEach(function (w) {
      var v = wellnessValue(w, id);
      if (v !== null) out.push({ date: w.date, value: v });
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }

  function average(points) {
    if (!points.length) return null;
    return points.reduce(function (s, p) { return s + p.value; }, 0) / points.length;
  }

  function lastValue(points) { return points.length ? points[points.length - 1].value : null; }

  // Regroupe des points quotidiens : moyenne par jour, semaine ou mois.
  function grouped(data, id, groups) {
    return groups.map(function (b) {
      return { date: b.start, value: average(wellnessPoints(data.wellness, id, b.start, b.end)) };
    });
  }

  function rateOf(kind, value, ref) {
    return root.Analysis.rate(kind, value, ref);
  }

  function computeWellness(w, m, data, today) {
    var from = addDays(today, -(w.days - 1));
    var before = addDays(today, -(2 * w.days - 1));
    var ids = m.lines || [m.id];
    var series = ids.map(function (id) { return { id: id, points: wellnessPoints(data.wellness, id, from, today) }; });
    var points = series[0].points;
    var previous = wellnessPoints(data.wellness, ids[0], before, addDays(from, -1));
    var value = m.agg === 'avg' ? average(points) : lastValue(points);
    var past = m.agg === 'avg' ? average(previous) : lastValue(previous);
    var date = points.length ? points[points.length - 1].date : '';
    var group = groupOf(w);
    var daily = series;
    if (group !== 'jour' || w.kind === 'barres') {
      var groups = buckets(w.days, today, group);
      series = ids.map(function (id) { return { id: id, points: grouped(data, id, groups) }; });
    }
    // La fatigue se juge par rapport à la forme du même jour.
    var day = between(data.wellness, date, date)[0];
    var ref = day && isNumber(day.ctl) ? day.ctl : null;
    var out = {
      value: value,
      previous: past,
      delta: value !== null && past !== null ? value - past : null,
      date: date,
      rating: m.id === 'tsb' ? rateOf('tsb', value) : m.id === 'atl' && value !== null ? rateOf('fatigue', value, ref) : null,
      ref: ref,
      series: series,
      from: from,
      group: group,
      empty: !points.length
    };
    if (w.kind === 'repartition') {
      // Fraîcheur : nombre de jours passés dans chaque zone.
      var counts = {};
      daily[0].points.forEach(function (p) {
        var k = rateOf('tsb', p.value).key;
        counts[k] = (counts[k] || 0) + 1;
      });
      out.parts = root.Analysis.FORM_ZONES.map(function (z) {
        return { key: z.key, label: z.label + ' (' + z.range + ')', value: counts[z.key] || 0 };
      });
    }
    return out;
  }

  function computeActivities(w, m, data, today) {
    var from = addDays(today, -(w.days - 1));
    var before = addDays(today, -(2 * w.days - 1));
    var now = aggregate(data.activities, m, w.sport, from, today);
    var past = aggregate(data.activities, m, w.sport, before, addDays(from, -1));
    var group = groupOf(w);
    var points = buckets(w.days, today, group).map(function (b) {
      var r = aggregate(data.activities, m, w.sport, b.start, b.end);
      return { date: b.start, value: r.value, split: r.split };
    });
    // Effort relatif sans aucune mesure cardiaque : indisponible, et non zéro.
    var unavailable = m.id === 'effort' && !now.count &&
      between(data.activities, from, today).some(function (a) { return sportOk(a, w.sport); });
    var out = {
      value: unavailable ? null : now.count || m.agg === 'sum' ? now.value : null,
      previous: past.count ? past.value : null,
      // Pas de comparaison sans activité sur la période précédente.
      delta: past.count && now.count ? now.value - past.value : null,
      count: now.count,
      series: [{ id: m.id, points: points }],
      from: from,
      group: group,
      weekly: group === 'semaine',
      stacked: w.sport === 'parSport',
      unavailable: unavailable,
      empty: !points.some(function (p) { return p.value !== null && p.value > 0; })
    };
    if (m.agg === 'sum') {
      var mine = list(data.activities).filter(function (a) { return isObject(a) && sportOk(a, w.sport); })
        .map(function (a) { return { date: a.date, v: m.id === 'distance' ? a.distance / 1000 : a[m.field] }; });
      out.habit = root.Analysis.habit(mine, 'v', today);
      if (w.kind === 'jauge') out.empty = !out.habit;
    }
    if (w.kind === 'repartition') {
      out.parts = [['velo', 'Vélo'], ['trail', 'Trail'], ['autre', 'Autres']].map(function (s) {
        return { key: 'seg-' + s[0], label: s[1], value: now.split[s[0]] };
      });
      out.empty = !out.parts.some(function (p) { return p.value > 0; });
    }
    return out;
  }

  // Prévu et réalisé par semaine, avec le rapprochement de l'application (TrainingLog.match).
  function computePlan(w, data, today) {
    var match = data.match || (root.TrainingLog && root.TrainingLog.match);
    var history = isObject(data.history) ? data.history : {};
    var current = monday(today);
    var n = weeksIn(w.days);
    var planned = 0, done = 0, counted = 0;
    var points = [];
    for (var i = n - 1; i >= 0; i--) {
      var start = addDays(current, -7 * i);
      var entry = isObject(history[start]) ? history[start] : {};
      var r = match(list(entry.sessions), list(data.activities), start);
      var p = 0, d = 0;
      (w.sport === 'tous' ? ['velo', 'trail', 'renfo'] : [w.sport]).forEach(function (s) {
        p += r.planned[s];
        d += r.done[s];
      });
      points.push({ date: start, planned: p, value: d });
      // Le pourcentage ne porte que sur les semaines finies qui avaient un prévu.
      if (start < current && p > 0) {
        planned += p;
        done += d;
        counted++;
      }
    }
    return {
      value: planned ? done / planned * 100 : null,
      planned: planned,
      done: done,
      weeks: counted,
      current: points[points.length - 1],
      series: [{ id: 'prevu', points: points }],
      group: 'semaine',
      weekly: true,
      empty: !points.some(function (x) { return x.planned > 0 || x.value > 0; })
    };
  }

  function computeCurve(w, data) {
    var points = list(data.curves && data.curves[w.days]).filter(function (p) {
      return isObject(p) && p.secs > 0 && p.watts > 0;
    });
    return { value: null, series: [{ id: 'records', points: points }], empty: points.length < 2 };
  }

  function compute(spec, data, today) {
    var w = check(spec);
    if (!w) return null;
    var m = metric(w.metric);
    var d = data || {};
    if (m.source === 'wellness') return computeWellness(w, m, d, today);
    if (m.source === 'activities') return computeActivities(w, m, d, today);
    if (m.source === 'plan') return computePlan(w, d, today);
    return computeCurve(w, d);
  }

  /* ---------- Mise en forme ---------- */

  function clock(total, separator) {
    var t = Math.round(total);
    var a = Math.floor(t / 60), b = t % 60;
    return a + separator + (b < 10 ? '0' : '') + b;
  }

  function minutesText(min) {
    var t = Math.round(min);
    if (t < 60) return t + ' min';
    return Math.floor(t / 60) + ' h' + (t % 60 ? ' ' + (t % 60 < 10 ? '0' : '') + t % 60 : '');
  }

  function format(id, value) {
    if (value === null || value === undefined || !isFinite(value)) return '—';
    if (id === 'ctl' || id === 'atl' || id === 'forme' || id === 'tsb') value = Math.round(value);
    if (id === 'temps') return minutesText(value);
    if (id === 'sommeil') return minutesText(value * 60);
    if (id === 'allure') return clock(value, ':') + ' /km';
    var decimals = id === 'poids' || (id === 'distance' && value < 100) ? 1 : 0;
    var p = Math.pow(10, decimals);
    var n = Math.round(value * p) / p || 0;
    var text = String(n).replace('.', ',');
    var m = metric(id);
    var unit = id === 'prevu' ? '%' : m && m.unit;
    return unit ? text + ' ' + unit : text;
  }

  // Écart signé avec la période précédente.
  function formatDelta(id, delta) {
    if (delta === null || delta === undefined || !isFinite(delta)) return '';
    var text = format(id, Math.abs(delta));
    if (/^0( |$)|^0:00|^0 min/.test(text)) return 'stable';
    return (delta > 0 ? '+' : '−') + text;
  }

  // Semaines prévues inventées, pour montrer le widget sans aucune semaine enregistrée.
  function sampleHistory(today, weeks) {
    var out = {};
    for (var i = 0; i < weeks; i++) {
      var start = addDays(monday(today), -7 * i);
      var k = i % 4 === 0 ? 0.85 : 1;
      out[start] = {
        sessions: [[1, 'velo', 90], [2, 'trail', 75], [2, 'renfo', 45], [3, 'velo', 90], [4, 'trail', 60], [5, 'velo', 180], [6, 'trail', 130]]
          .map(function (s, j) { return { id: 'ex' + j, day: s[0], sport: s[1], minutes: Math.round(s[2] * k) }; })
      };
    }
    return out;
  }

  var api = {
    METRICS: METRICS, GROUPS: GROUPS, SIZES: SIZES, groupsFor: groupsFor, groupOf: groupOf, sizeOf: sizeOf, PERIODS: PERIODS, TYPES: TYPES, SPORT_LABELS: SPORT_LABELS, STARTER: STARTER,
    metric: metric, check: check, sportsFor: sportsFor, normalize: normalize, add: add, remove: remove,
    move: move, update: update, title: title, periodLabel: periodLabel, buckets: buckets, needs: needs,
    compute: compute, format: format, formatDelta: formatDelta, sampleHistory: sampleHistory
  };
  root.Widgets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
