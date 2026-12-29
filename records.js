/* Records (puissances et allures) et bilan hebdomadaire. Module pur (ni DOM ni horloge).
   Script classique (global Records) et module Node. Dates 'AAAA-MM-JJ'. */
(function (root) {
  'use strict';

  // Puissance vélo : durées en secondes. Course : distances en mètres.
  var POWER_KEYS = [[5, '5 s'], [30, '30 s'], [60, '1 min'], [300, '5 min'], [1200, '20 min'], [3600, '1 h']];
  var PACE_KEYS = [[400, '400 m'], [1000, '1 km'], [5000, '5 km'], [10000, '10 km'], [21097, 'Semi']];
  var KINDS = { power: POWER_KEYS, pace: PACE_KEYS };
  var SPORTS = ['velo', 'trail', 'renfo'];
  var HIGH = 1.3, LOW = 0.6; // repères du bilan, par rapport à la moyenne des 4 semaines précédentes

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  function isDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var t = Date.parse(v + 'T00:00:00Z');
    return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
  }

  function addDays(day, n) {
    return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  }

  function label(kind, key) {
    var found = list(KINDS[kind]).filter(function (k) { return k[0] === key; })[0];
    return found ? found[1] : '';
  }

  /* ---------- Courbes intervals.icu ---------- */

  // Puissance à une durée : premier point au moins aussi long, à 10 % près.
  function powerAt(points, secs) {
    var best = null;
    list(points).forEach(function (p) {
      if (isObject(p) && num(p.watts) && p.secs >= secs && (!best || p.secs < best.secs)) best = p;
    });
    return best && best.secs <= secs * 1.1 ? Math.round(best.watts) : null;
  }

  // Temps sur une distance : point exact, sinon interpolation entre deux points à 5 % près.
  function timeAt(points, meters) {
    var before = null, after = null;
    list(points).forEach(function (p) {
      if (!isObject(p) || !num(p.secs) || !num(p.distance)) return;
      if (p.distance <= meters && (!before || p.distance > before.distance)) before = p;
      if (p.distance >= meters && (!after || p.distance < after.distance)) after = p;
    });
    if (before && before.distance === meters) return Math.round(before.secs);
    if (!before || !after || meters - before.distance > meters * 0.05 || after.distance - meters > meters * 0.05) return null;
    var part = (meters - before.distance) / (after.distance - before.distance);
    return Math.round(before.secs + part * (after.secs - before.secs));
  }

  /* ---------- Saisie manuelle ---------- */

  // « 45 », « 4:05 » ou « 1:32:10 » -> secondes ; NaN si illisible.
  function parseTime(text) {
    var m = /^(?:(?:(\d{1,2}):)?([0-5]?\d):)?([0-5]?\d)$/.exec(String(text || '').trim());
    if (!m) return NaN;
    return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + Number(m[3]);
  }

  function formatTime(secs) {
    var t = Math.round(secs);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(s);
  }

  // Liste d'erreurs en français. `today` interdit les dates futures.
  function validate(entry, today) {
    if (!isObject(entry) || !KINDS[entry.kind] || !label(entry.kind, entry.key)) return ['Choisis une épreuve.'];
    var errors = [];
    var v = entry.value;
    if (entry.kind === 'power') {
      if (!(v >= 30 && v <= 2500)) errors.push('Puissance entre 30 et 2500 W.');
    } else {
      var pace = v / entry.key * 1000;
      if (!(pace >= 110 && pace <= 900)) errors.push('Temps invraisemblable pour cette distance (format 4:05 ou 1:32:10).');
    }
    if (!isDate(entry.date) || (today && entry.date > today)) errors.push('Indique une date passée ou du jour.');
    return errors;
  }

  function entries(stored) {
    return list(stored).filter(function (e) {
      return isObject(e) && typeof e.id === 'string' && !validate(e).length;
    });
  }

  // Pour une épreuve : saisies par date, chacune marquée si elle battait le record à sa date.
  function progress(stored, kind, key) {
    var best = null;
    return entries(stored).filter(function (e) { return e.kind === kind && e.key === key; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
      .map(function (e) {
        var record = best === null || (kind === 'power' ? e.value > best : e.value < best);
        if (record) best = e.value;
        return { id: e.id, date: e.date, value: e.value, record: record };
      });
  }

  function bestOf(stored, kind, key) {
    var records = progress(stored, kind, key).filter(function (p) { return p.record; });
    return records.length ? records[records.length - 1] : null;
  }

  /* ---------- Bilan de semaine ---------- */

  function matchWeek(input, monday) {
    var match = input.match || root.TrainingLog.match;
    var entry = isObject(input.history) && isObject(input.history[monday]) ? input.history[monday] : {};
    var sessions = list(entry.sessions).filter(function (s) {
      return isObject(s) && SPORTS.indexOf(s.sport) !== -1 && s.day >= 0 && s.day <= 6;
    });
    return { sessions: sessions, result: match(sessions, list(input.activities), monday) };
  }

  function total(t) { return t.velo + t.trail + t.renfo; }

  // Charge (intervals.icu) si le compte est relié, sinon durée réalisée en minutes.
  function volume(input, monday) {
    if (input.connected) {
      var end = addDays(monday, 6);
      return list(input.activities).reduce(function (sum, a) {
        return isObject(a) && a.date >= monday && a.date <= end ? sum + num(a.load) : sum;
      }, 0);
    }
    return total(matchWeek(input, monday).result.done);
  }

  // input : {monday, today, history, activities, connected, match?}
  function review(input) {
    var monday = input.monday, today = input.today;
    var week = matchWeek(input, monday);
    var state = addDays(monday, 6) < today ? 'finie' : monday > today ? 'à venir' : 'en cours';
    var counts = { fait: 0, partiel: 0, manque: 0, avenir: 0 };
    var sessions = week.sessions.slice().sort(function (a, b) { return a.day - b.day; }).map(function (s) {
      var found = week.result.bySession[s.id];
      var status = found ? found.status : s.manual ? 'fait' : addDays(monday, s.day) < today ? 'manque' : 'avenir';
      counts[status]++;
      return { day: s.day, sport: s.sport, minutes: num(s.minutes), status: status, done: found ? found.minutes : null };
    });

    var past = [];
    for (var i = 1; i <= 4; i++) {
      var v = volume(input, addDays(monday, -7 * i));
      if (v > 0) past.push(v);
    }
    var now = volume(input, monday);
    // Il faut au moins 3 semaines renseignées pour parler d'habitude.
    var usual = past.length >= 3 ? past.reduce(function (s, x) { return s + x; }, 0) / past.length : null;

    var out = {
      state: state,
      sessions: sessions,
      counts: counts,
      planned: total(week.result.planned),
      done: total(week.result.done),
      extras: week.result.extras.length,
      volume: now,
      unit: input.connected ? 'charge' : 'minutes',
      usual: usual,
      weeks: past.length,
      ratio: usual ? now / usual : null
    };
    out.advice = advice(out);
    return out;
  }

  // Un seul conseil, le plus prudent d'abord ; aucun si la semaine ne contient rien.
  function advice(r) {
    if (r.state === 'à venir') return '';
    if (!r.sessions.length && !r.volume) return '';
    if (r.ratio !== null && r.ratio > HIGH) {
      return 'Ta semaine dépasse nettement ton habitude. Garde des jours faciles ensuite, surtout si tu te sens fatigué.';
    }
    if (r.counts.manque >= 2) {
      return 'Plusieurs séances ne sont pas faites. Évite de les rattraper en les entassant : reprends le programme là où tu en es.';
    }
    if (r.state === 'en cours') return 'Semaine en cours : ajuste les séances restantes à ta forme du jour.';
    if (r.ratio !== null && r.ratio < LOW) {
      return 'Semaine bien plus légère que d’habitude. Si ce n’était pas voulu, reprends progressivement, sans compenser d’un coup.';
    }
    if (r.sessions.length && r.counts.fait >= 0.8 * r.sessions.length) {
      return 'Tu as fait l’essentiel du prévu. La régularité compte plus qu’une grosse semaine isolée.';
    }
    return 'Fais le point sur ton sommeil et tes sensations avant d’ajouter du volume.';
  }

  var api = {
    POWER_KEYS: POWER_KEYS, PACE_KEYS: PACE_KEYS, label: label, powerAt: powerAt, timeAt: timeAt,
    parseTime: parseTime, formatTime: formatTime, validate: validate, entries: entries, progress: progress,
    bestOf: bestOf, review: review, addDays: addDays
  };
  root.Records = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
