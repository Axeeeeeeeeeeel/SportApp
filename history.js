// Séances prévues contre réalisé : rapprochement pur et lecture du réalisé.
// Script classique (global TrainingLog) et module Node.
(function (root) {
  'use strict';

  var SPORTS = ['velo', 'trail', 'renfo'];
  var SEUIL_FAIT = 0.6;
  // Le renfo quotidien (15 à 20 min) ne compte pas dans les heures ni ne valide un renfo long.
  var QUOTIDIEN_MAX = 20;
  var COURTE_MAX = 25;

  function estObjet(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function duree(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  // Jour UTC, pour compter des écarts entiers sans effet des changements d'heure.
  function numeroJour(texte) {
    var m = typeof texte === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null;
  }

  function sportDe(a) {
    if (a.renfo === true) return 'renfo';
    return a.sport === 'velo' || a.sport === 'trail' ? a.sport : null;
  }

  function zero() { return { velo: 0, trail: 0, renfo: 0 }; }

  function compatible(seance, activite) {
    if (activite.sport !== 'renfo') return true;
    return activite.a.minutes > QUOTIDIEN_MAX || seance.minutes <= COURTE_MAX;
  }

  function match(sessions, activities, monday) {
    var debut = numeroJour(monday);
    var planned = zero(), done = zero(), bySession = {}, extras = [];

    var seances = (Array.isArray(sessions) ? sessions : []).filter(function (s) {
      return estObjet(s) && typeof s.id === 'string' && SPORTS.indexOf(s.sport) !== -1 &&
        s.day >= 0 && s.day <= 6 && Math.floor(s.day) === s.day;
    }).map(function (s) {
      return { id: s.id, day: s.day, sport: s.sport, minutes: duree(s.minutes),
        flexible: s.flexible === true, manual: s.manual === true, fait: 0, trouve: false };
    }).sort(function (x, y) { return y.minutes - x.minutes; });

    var faites = [];
    (Array.isArray(activities) ? activities : []).forEach(function (a) {
      if (!estObjet(a) || debut === null || !duree(a.minutes)) return;
      var n = numeroJour(a.date);
      if (n === null || n < debut || n > debut + 6) return;
      faites.push({ a: a, day: n - debut, sport: sportDe(a), prise: false });
    });
    faites.sort(function (x, y) { return duree(y.a.minutes) - duree(x.a.minutes); });

    function prendre(seance, f) {
      f.prise = true;
      seance.trouve = true;
      seance.fait += duree(f.a.minutes);
    }

    function chercher(seance, accepte) {
      return faites.filter(function (f) {
        return !f.prise && f.day === seance.day && f.sport !== null && accepte(f.sport) && compatible(seance, f);
      })[0];
    }

    // Une activité par séance, même sport d'abord...
    seances.forEach(function (s) {
      var f = chercher(s, function (sport) { return sport === s.sport; });
      if (f) prendre(s, f);
    });
    // ... puis, en semaine de maintien, vélo et trail sont interchangeables.
    seances.forEach(function (s) {
      if (s.trouve || !s.flexible || s.sport === 'renfo') return;
      var f = chercher(s, function (sport) { return sport === 'velo' || sport === 'trail'; });
      if (f) prendre(s, f);
    });
    // Sortie coupée en plusieurs enregistrements : le reste complète une séance encore partielle.
    seances.forEach(function (s) {
      while (s.trouve && s.fait < SEUIL_FAIT * s.minutes) {
        var f = chercher(s, function (sport) {
          return sport === s.sport || (s.flexible && s.sport !== 'renfo' && (sport === 'velo' || sport === 'trail'));
        });
        if (!f) break;
        prendre(s, f);
      }
    });

    seances.forEach(function (s) {
      planned[s.sport] += s.minutes;
      if (s.trouve) {
        bySession[s.id] = { status: s.fait >= SEUIL_FAIT * s.minutes ? 'fait' : 'partiel', minutes: s.fait };
      } else if (s.manual) {
        done[s.sport] += s.minutes;
      }
    });

    faites.forEach(function (f) {
      var quotidien = f.sport === 'renfo' && !f.prise && duree(f.a.minutes) <= QUOTIDIEN_MAX;
      if (f.sport !== null && !quotidien) done[f.sport] += duree(f.a.minutes);
      if (f.prise) return;
      var extra = {};
      Object.keys(f.a).forEach(function (k) { extra[k] = f.a[k]; });
      extra.day = f.day;
      extras.push(extra);
    });
    extras.sort(function (x, y) { return x.day - y.day; });

    return { bySession: bySession, extras: extras, done: done, planned: planned };
  }

  /* ---------- Réalisé : Strava (strava-data.js) ---------- */

  // {status:'off'|'loading'|'ready'|'error', list, hidden, error}
  function activities(oldest, newest) {
    if (!root.StravaData) return { status: 'off', list: [], hidden: 0, error: '' };
    return root.StravaData.activities(oldest, newest);
  }

  function reload() {
    if (root.StravaData) root.StravaData.reload();
  }

  var api = { match: match, activities: activities, reload: reload };
  root.TrainingLog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
