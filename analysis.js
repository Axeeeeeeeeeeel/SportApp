/* Analyse de l'entraînement : forme, charge, répartition et données d'exemple.
   Module pur (ni DOM ni horloge). Dates 'YYYY-MM-DD' calculées en UTC ; distances et dénivelé en mètres. */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var MAX_VALUE = 1e7; // au-delà, la valeur est aberrante (et les sommes resteraient finies)
  var SPORTS = ['velo', 'trail', 'autre'];

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isNumber(v) { return typeof v === 'number' && Math.abs(v) <= MAX_VALUE; }
  function positive(v) { return isNumber(v) && v > 0 ? v : 0; }
  function round1(x) { return Math.round(x * 10) / 10 || 0; }
  function list(v) { return Array.isArray(v) ? v : []; }
  function count(v, fallback) { return isNumber(v) && v >= 1 ? Math.min(Math.floor(v), 5000) : fallback; }

  // Numéro de jour depuis 1970, ou null si la date n'existe pas.
  function toDay(iso) {
    var m = typeof iso === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    var date = new Date(0);
    date.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
    return date.toISOString().slice(0, 10) === iso ? date.getTime() / DAY : null;
  }

  function toIso(day) {
    var date = new Date(day * DAY);
    var year = date.getUTCFullYear();
    return year >= 0 && year <= 9999 ? date.toISOString().slice(0, 10) : '';
  }

  // Lundi = 0 (le 1er janvier 1970 était un jeudi).
  function weekday(day) { return ((day + 3) % 7 + 7) % 7; }

  function addDays(iso, n) {
    var day = toDay(iso);
    return day === null || !isNumber(n) ? '' : toIso(day + Math.trunc(n));
  }

  function formSeries(wellness) {
    return list(wellness).filter(function (w) {
      return isObject(w) && toDay(w.date) !== null && isNumber(w.ctl) && isNumber(w.atl);
    }).map(function (w) {
      return { date: w.date, ctl: w.ctl, atl: w.atl, tsb: w.ctl - w.atl };
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  // Forme (moyenne sur 42 jours) et fatigue (7 jours) estimées à partir de la charge des activités.
  // Une ligne par jour de `from` à `to` ; départ à la moyenne des 6 premières semaines.
  function formFromActivities(activities, from, to) {
    var first = toDay(from), last = toDay(to);
    if (first === null || last === null || last < first) return [];
    var loads = [];
    for (var i = 0; i <= last - first; i++) loads.push(0);
    eachActivity(activities, first, last, function (a, day) { loads[day - first] += positive(a.load); });
    var seed = loads.slice(0, 42);
    var ctl = seed.reduce(function (t, v) { return t + v; }, 0) / seed.length, atl = ctl;
    var ctlGain = 1 - Math.exp(-1 / 42), atlGain = 1 - Math.exp(-1 / 7);
    return loads.map(function (load, n) {
      ctl += (load - ctl) * ctlGain;
      atl += (load - atl) * atlGain;
      return { date: toIso(first + n), ctl: round1(ctl), atl: round1(atl) };
    });
  }

  // Appelle fn(activité, jour, sport) pour chaque activité datée entre `from` et `to` compris.
  function eachActivity(activities, from, to, fn) {
    list(activities).forEach(function (a) {
      if (!isObject(a)) return;
      var day = toDay(a.date);
      if (day === null || day < from || day > to) return;
      fn(a, day, SPORTS.indexOf(a.sport) < 0 ? 'autre' : a.sport);
    });
  }

  function weeklyLoad(activities, options) {
    var opts = options || {};
    var today = toDay(opts.today);
    if (today === null) return [];
    var weeks = count(opts.weeks, 12);
    var first = today - weekday(today) - 7 * (weeks - 1);
    var result = [];
    for (var i = 0; i < weeks; i++) {
      result.push({ start: toIso(first + 7 * i), load: 0, minutes: 0, velo: 0, trail: 0, autre: 0 });
    }
    eachActivity(activities, first, today, function (a, day, sport) {
      var week = result[Math.floor((day - first) / 7)];
      var minutes = positive(a.minutes);
      week.load += positive(a.load);
      week.minutes += minutes;
      week[sport] += minutes;
    });
    result.forEach(function (w) {
      ['load', 'minutes', 'velo', 'trail', 'autre'].forEach(function (k) { w[k] = round1(w[k]); });
    });
    return result;
  }

  function sportSplit(activities, options) {
    var opts = options || {};
    var today = toDay(opts.today);
    var split = { velo: { minutes: 0, load: 0 }, trail: { minutes: 0, load: 0 }, autre: { minutes: 0, load: 0 }, totalMinutes: 0 };
    if (today === null) return split;
    eachActivity(activities, today - count(opts.days, 42) + 1, today, function (a, day, sport) {
      split[sport].minutes += positive(a.minutes);
      split[sport].load += positive(a.load);
    });
    SPORTS.forEach(function (sport) {
      split.totalMinutes += split[sport].minutes;
      split[sport].minutes = round1(split[sport].minutes);
      split[sport].load = round1(split[sport].load);
    });
    split.totalMinutes = round1(split.totalMinutes);
    return split;
  }

  var LEVELS = {
    'tres-fatigue': ['Grosse fatigue', 'Ta charge récente est bien au-dessus de ton habitude. Prévois des jours faciles ou du repos.'],
    productif: ['Charge productive', 'Tu t\'entraînes plus que ton habitude : c\'est le terrain pour progresser, si les sensations suivent.'],
    neutre: ['Équilibre', 'Ta charge récente est proche de ton habitude.'],
    frais: ['Frais', 'Tu as allégé récemment : un bon moment pour une séance clé ou une course.'],
    'tres-frais': ['Très frais', 'Tu as nettement allégé. Si ce n\'est pas voulu, tu peux remettre un peu de volume.'],
    inconnu: ['Forme inconnue', 'Pas assez de données pour estimer ta forme.']
  };
  var NOTICE = ' C\'est un repère d\'entraînement, pas un avis médical : écoute tes sensations.';

  function levelOf(tsb) {
    if (tsb < -30) return 'tres-fatigue';
    if (tsb < -10) return 'productif';
    if (tsb <= 5) return 'neutre';
    if (tsb <= 25) return 'frais';
    return 'tres-frais';
  }

  function freshness(series) {
    var byDay = new Map();
    var last = null;
    list(series).forEach(function (p) {
      var day = isObject(p) ? toDay(p.date) : null;
      if (day === null || !isNumber(p.ctl) || !isNumber(p.tsb)) return;
      byDay.set(day, p);
      if (last === null || day > last) last = day;
    });
    if (last === null) {
      return { level: 'inconnu', title: LEVELS.inconnu[0], text: LEVELS.inconnu[1] + NOTICE, tsb: null, rampe: null };
    }
    var now = byDay.get(last);
    var before = byDay.get(last - 7);
    var rampe = before ? round1(now.ctl - before.ctl) : null;
    var level = levelOf(now.tsb);
    var text = LEVELS[level][1];
    if (rampe > 8) {
      text += ' Ta condition (CTL) a gagné ' + String(rampe).replace('.', ',') +
        ' points en 7 jours : c\'est une montée rapide, pense à garder des jours faciles.';
    }
    return { level: level, title: LEVELS[level][0], text: text + NOTICE, tsb: round1(now.tsb), rampe: rampe };
  }

  // Semaine type d'exemple, du lundi au dimanche : [sport, minutes]. Lundi = repos.
  var PLAN = [
    [],
    [['velo', 90]],
    [['trail', 70], ['autre', 45]],
    [['velo', 90]],
    [['trail', 60]],
    [['velo', 180]],
    [['trail', 120]]
  ];
  var CYCLE = [1.02, 1.08, 1.15, 0.85]; // trois semaines de charge puis une plus légère
  var PER_MINUTE = { // charge, mètres parcourus et mètres de dénivelé par minute
    velo: { load: 0.75, distance: 450, elevation: 7 },
    trail: { load: 0.9, distance: 150, elevation: 9 },
    autre: { load: 0.4, distance: 0, elevation: 0 }
  };
  var POWER = [[1, 920], [5, 860], [10, 780], [15, 700], [30, 540], [60, 420], [120, 355], [300, 305],
    [600, 278], [1200, 262], [1800, 252], [3600, 236], [7200, 208]];
  var PACE = [[400, 70], [800, 152], [1000, 196], [1500, 305], [1609, 330], [3000, 650], [5000, 1130],
    [10000, 2370], [15000, 3660], [21097, 5250]];

  // `days` : profondeur de l'exemple (90 par défaut).
  function sample(today, days) {
    var span = isNumber(days) && days > 90 ? Math.min(Math.floor(days), 800) : 90;
    var end = toDay(today);
    var result = { wellness: [], activities: { list: [], hidden: 0 }, power: [], pace: [] };
    if (end === null || !toIso(end - span + 1)) return result;

    var loads = [];
    for (var day = end - span + 1; day <= end; day++) {
      var week = Math.floor((day + 3) / 7);
      var factor = CYCLE[((week % 4) + 4) % 4];
      var total = 0;
      PLAN[weekday(day)].forEach(function (session) {
        var sport = session[0], rate = PER_MINUTE[sport];
        var minutes = Math.round(session[1] * factor / 5) * 5;
        var load = Math.round(minutes * rate.load);
        total += load;
        var activity = {
          date: toIso(day), sport: sport, minutes: minutes, distance: minutes * rate.distance,
          load: load, elevation: minutes * rate.elevation
        };
        if (sport === 'velo') {
          activity.watts = 190 + Math.abs(day % 5) * 6;
          activity.npWatts = activity.watts + 15;
        }
        if (sport === 'trail') activity.movingSecs = minutes * 60;
        result.activities.list.push(activity);
      });
      loads.push({ date: toIso(day), load: total });
    }

    // Départ : moyenne des 6 premières semaines, puis moyennes exponentielles sur 42 et 7 jours.
    var start = loads.slice(0, 42).reduce(function (sum, d) { return sum + d.load; }, 0) / 42;
    var ctl = start, atl = start;
    var ctlGain = 1 - Math.exp(-1 / 42), atlGain = 1 - Math.exp(-1 / 7);
    result.wellness = loads.map(function (d) {
      ctl += (d.load - ctl) * ctlGain;
      atl += (d.load - atl) * atlGain;
      var n = Math.abs(toDay(d.date) % 9);
      return { date: d.date, ctl: round1(ctl), atl: round1(atl), };
    });

    result.power = POWER.map(function (p) { return { secs: p[0], watts: p[1] }; });
    result.pace = PACE.map(function (p) { return { distance: p[0], secs: p[1] }; });
    return result;
  }

  var Analysis = {
    addDays: addDays,
    formSeries: formSeries, formFromActivities: formFromActivities,
    weeklyLoad: weeklyLoad,
    sportSplit: sportSplit,
    freshness: freshness,
    sample: sample
  };
  root.Analysis = Analysis;
  if (typeof module !== 'undefined' && module.exports) module.exports = Analysis;
})(typeof window !== 'undefined' ? window : globalThis);
