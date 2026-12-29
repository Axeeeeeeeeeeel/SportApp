// Séances prévues contre réalisé : rapprochement pur et lecture des activités intervals.icu.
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

  /* ---------- Lecture d'intervals.icu : cache en mémoire seulement ---------- */

  var cache = {};     // 'oldest|newest' -> entrée
  var identite = '';  // identifiants auxquels le cache appartient
  var generation = 0; // écarte les réponses arrivées après un vidage

  function reload() {
    cache = {};
    generation++;
    if (root.Intervals && root.Intervals.clear) root.Intervals.clear();
  }

  // Activités qu'intervals.icu ne transmet pas.
  function hiddenText(n) {
    return n + ' activité(s) indisponible(s) dans intervals.icu : synchronise ta montre ou ton compteur ' +
      '(Coros, iGPSPORT) directement avec intervals.icu.';
  }

  function aujourdHui() {
    var d = new Date();
    function deux(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  }

  function identifiants() {
    var etat = root.Store ? root.Store.get() : null;
    var i = etat && estObjet(etat.intervals) ? etat.intervals : {};
    return {
      athleteId: typeof i.athleteId === 'string' ? i.athleteId.trim() : '',
      apiKey: typeof i.apiKey === 'string' ? i.apiKey.trim() : ''
    };
  }

  function reponse(status, list, hidden, error) {
    return { status: status, list: list || [], hidden: hidden || 0, error: error || '' };
  }

  function entre(list, oldest, newest) {
    return list.filter(function (a) { return a.date >= oldest && a.date <= newest; });
  }

  // Une plage déjà lue couvre la demande. Avec des activités masquées, on ne sait pas
  // à quelles dates elles tombent : la plage exacte est alors relue.
  function couvrante(oldest, newest) {
    var cles = Object.keys(cache);
    for (var i = 0; i < cles.length; i++) {
      var e = cache[cles[i]];
      if (e.oldest <= oldest && e.newest >= newest && e.status !== 'error' && (!e.hidden || e.hiddenDays)) return e;
    }
    return null;
  }

  function activities(oldest, newest) {
    var c = identifiants();
    if (!c.apiKey) {
      if (identite) { identite = ''; reload(); }
      return reponse('off');
    }
    var signature = c.athleteId + '|' + c.apiKey;
    if (signature !== identite) {
      reload();
      identite = signature;
    }
    var jour = aujourdHui();
    if (numeroJour(oldest) === null || numeroJour(newest) === null || oldest > newest || oldest > jour) {
      return reponse('ready');
    }
    var fin = newest > jour ? jour : newest;
    var entree = cache[oldest + '|' + fin] || couvrante(oldest, fin);
    if (!entree) entree = lire(c, oldest, fin);
    var masquees = entree.hiddenDays
      ? entree.hiddenDays.filter(function (d) { return d >= oldest && d <= fin; }).length : entree.hidden;
    var out = reponse(entree.status, entre(entree.list, oldest, fin), masquees, entree.error);
    // Le compte de doublons ne vaut que pour la période réellement lue.
    if (entree.duplicates && entree.oldest === oldest && entree.newest === fin) out.duplicates = entree.duplicates;
    return out;
  }

  function lire(c, oldest, newest) {
    var entree = { oldest: oldest, newest: newest, status: 'loading', list: [], hidden: 0, error: '' };
    cache[oldest + '|' + newest] = entree;
    var mienne = generation;

    function echec(e) {
      entree.status = 'error';
      entree.error = e && e.message || 'Lecture d’intervals.icu impossible.';
    }
    function arrivee() {
      if (mienne === generation && root.App) root.App.refresh();
    }

    try {
      root.Intervals.create(c).activities(oldest, newest).then(function (r) {
        entree.status = 'ready';
        entree.list = r.list;
        entree.hidden = r.hidden;
        entree.duplicates = r.duplicates;
        entree.hiddenDays = r.hiddenDays;
      }, echec).then(arrivee);
    } catch (e) {
      echec(e); // identifiants refusés avant toute requête : visible dès ce retour
    }
    return entree;
  }

  var api = { match: match, activities: activities, reload: reload, hiddenText: hiddenText };
  root.TrainingLog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
