// Client intervals.icu en lecture seule. Script classique (global Intervals) et module Node.
// La clé API ne sort d'ici que dans l'en-tête Authorization : jamais d'URL, de message ou de journal.
(function (root) {
  'use strict';

  var BASE = 'https://intervals.icu/api/v1';
  var DELAI_MS = 20000;
  var CACHE_MS = 600000;   // une même lecture n'est pas redemandée avant 10 minutes
  var MAX_POINTS = 800;
  var SERIES = ['time', 'heartrate', 'watts', 'cadence', 'altitude', 'velocity_smooth'];
  var memo = {};

  function clear() { memo = {}; }
  var TYPES_VELO = ['Ride', 'VirtualRide', 'GravelRide', 'MountainBikeRide', 'EBikeRide',
    'EMountainBikeRide', 'TrackRide', 'Velomobile'];
  var TYPES_TRAIL = ['Run', 'TrailRun', 'VirtualRun'];
  var TYPES_RENFO = ['WeightTraining', 'Crossfit', 'Workout', 'Pilates'];

  var MESSAGES = {
    auth: 'intervals.icu refuse la connexion : vérifie ta clé API.',
    forbidden: 'Accès refusé : ta clé ne donne pas accès à cet athlète. Vérifie ton identifiant.',
    notfound: 'Introuvable sur intervals.icu : vérifie ton identifiant d’athlète.',
    rate: 'Trop de requêtes vers intervals.icu : patiente une minute puis réessaie.',
    offline: 'Tu es hors ligne : reconnecte-toi à internet puis réessaie.',
    network: 'Impossible de joindre intervals.icu : problème de réseau, ou requête bloquée par le navigateur (CORS).',
    invalid: 'Réponse inattendue d’intervals.icu.'
  };

  function erreur(code, message) {
    var e = new Error(message || MESSAGES[code]);
    e.code = code;
    return e;
  }

  function erreurHttp(status) {
    var codes = { 401: 'auth', 403: 'forbidden', 404: 'notfound', 429: 'rate' };
    if (codes[status]) return erreur(codes[status]);
    var n = typeof status === 'number' ? ' (code ' + status + ')' : '';
    return erreur('http', 'intervals.icu a répondu par une erreur' + n + '. Réessaie plus tard.');
  }

  function base64(texte) {
    if (typeof root.btoa === 'function') return root.btoa(texte);
    return Buffer.from(texte, 'utf8').toString('base64');
  }

  function estObjet(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function nombre(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function positif(v) { return nombre(v) !== null && v > 0 ? v : null; }

  function jour(v) {
    var m = typeof v === 'string' && /^(\d{4}-\d{2}-\d{2})($|T)/.exec(v);
    return m ? m[1] : null;
  }

  function exigerDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      throw erreur('invalid', 'Date invalide : le format attendu est AAAA-MM-JJ.');
    }
    return v;
  }

  function exigerCourbes(v) {
    if (typeof v !== 'string' || !/^[A-Za-z0-9.,-]+$/.test(v)) {
      throw erreur('invalid', 'Période de courbe invalide.');
    }
    return encodeURIComponent(v);
  }

  function premiereCourbe(corps) {
    if (!estObjet(corps) || !Array.isArray(corps.list)) throw erreur('invalid');
    if (corps.list.length === 0) return null;
    if (!estObjet(corps.list[0])) throw erreur('invalid');
    return corps.list[0];
  }

  // Associe deux tableaux parallèles, en ignorant les paires non numériques ou nulles.
  function paires(courbe, cleX, cleY) {
    if (!courbe) return [];
    var xs = courbe[cleX], ys = courbe[cleY];
    if (!Array.isArray(xs) || !Array.isArray(ys)) throw erreur('invalid');
    var out = [];
    for (var i = 0; i < Math.min(xs.length, ys.length); i++) {
      if (positif(xs[i]) !== null && positif(ys[i]) !== null) out.push([xs[i], ys[i]]);
    }
    return out;
  }

  // Secondes par km sur 10 km : point à 10000 m, sinon interpolation entre deux points à 500 m au plus.
  function allureDix(points) {
    var avant = null, apres = null;
    points.forEach(function (p) {
      if (p.distance <= 10000 && (!avant || p.distance > avant.distance)) avant = p;
      if (p.distance >= 10000 && (!apres || p.distance < apres.distance)) apres = p;
    });
    if (avant && avant.distance === 10000) return Math.round(avant.secs / 10);
    if (!avant || !apres || 10000 - avant.distance > 500 || apres.distance - 10000 > 500) return null;
    var part = (10000 - avant.distance) / (apres.distance - avant.distance);
    return Math.round((avant.secs + part * (apres.secs - avant.secs)) / 10);
  }

  function reglage(athlete, type) {
    var liste = Array.isArray(athlete.sportSettings) ? athlete.sportSettings : [];
    return liste.filter(function (s) {
      return estObjet(s) && Array.isArray(s.types) && s.types.indexOf(type) !== -1;
    })[0] || {};
  }

  function activite(a) {
    var secondes = positif(a.moving_time) || positif(a.elapsed_time) || 0;
    var distance = positif(a.icu_distance) || positif(a.distance) || 0;
    var charge = positif(a.icu_training_load) || 0;
    // Activité masquée : intervals.icu n'a pas le droit d'en transmettre les données.
    if (typeof a.type !== 'string' || !a.type ||
        (a.source === 'STRAVA' && !secondes && !distance && !charge)) return null;
    var out = {
      date: jour(a.start_date_local),
      sport: TYPES_VELO.indexOf(a.type) !== -1 ? 'velo' : TYPES_TRAIL.indexOf(a.type) !== -1 ? 'trail' : 'autre',
      minutes: Math.round(secondes / 60),
      distance: distance,
      load: charge,
      elevation: positif(a.total_elevation_gain) || 0
    };
    if (TYPES_RENFO.indexOf(a.type) !== -1) out.renfo = true;
    // Champs ajoutés seulement quand l'API les donne (puissance en W, temps en mouvement en s).
    if (positif(a.moving_time)) out.movingSecs = a.moving_time;
    if (positif(a.icu_average_watts)) out.watts = a.icu_average_watts;
    if (positif(a.icu_weighted_avg_watts)) out.npWatts = a.icu_weighted_avg_watts;
    // Charge cardiaque (HRSS ou zones) : base de l'effort relatif estimé. Absente sans capteur cardio.
    if (positif(a.hr_load)) out.effort = a.hr_load;
    if (typeof a.name === 'string' && a.name.trim()) out.name = a.name.trim().slice(0, 120);
    // Pour le détail : déjà dans la liste, aucune requête de plus.
    if (typeof a.id === 'string' && /^\w+$/.test(a.id)) {
      out.id = a.id;
      var facts = {};
      [['moving_time', a.moving_time], ['elapsed_time', a.elapsed_time], ['distance', distance],
        ['total_elevation_gain', a.total_elevation_gain], ['average_speed', a.average_speed],
        ['average_heartrate', a.average_heartrate], ['max_heartrate', a.max_heartrate],
        ['average_watts', a.icu_average_watts], ['weighted_average_watts', a.icu_weighted_avg_watts],
        ['average_cadence', a.average_cadence], ['calories', a.calories]].forEach(function (f) {
        if (positif(f[1])) facts[f[0]] = f[1];
      });
      out.details = facts;
    }
    return out;
  }

  // Début et fin d'un enregistrement, en secondes ; null sans heure de départ.
  function creneau(a) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(a.start_date_local)) return null;
    var debut = Date.parse(a.start_date_local.slice(0, 19) + 'Z') / 1000;
    var duree = positif(a.elapsed_time) || positif(a.moving_time);
    return isNaN(debut) ? null : { debut: debut, fin: debut + (duree || 0) };
  }

  // Une même sortie envoyée deux fois (montre et compteur) : les enregistrements se chevauchent
  // de plus de la moitié. On garde le plus complet (puissance, charge, FC, puis durée).
  function sansDoublons(entrees) {
    function richesse(e) {
      return (e.a.watts ? 4 : 0) + (e.a.load ? 2 : 0) + (e.a.details && e.a.details.average_heartrate ? 1 : 0);
    }
    var gardes = [];
    entrees.slice().sort(function (x, y) { return richesse(y) - richesse(x) || y.a.minutes - x.a.minutes; })
      .forEach(function (e) {
        var double = e.t && gardes.some(function (g) {
          if (!g.t || g.a.sport !== e.a.sport || g.a.renfo !== e.a.renfo) return false;
          var commun = Math.min(e.t.fin, g.t.fin) - Math.max(e.t.debut, g.t.debut);
          // Durées comparables exigées : un compteur resté en pause des heures n'absorbe pas la sortie suivante.
          var court = Math.min(e.t.fin - e.t.debut, g.t.fin - g.t.debut);
          var long = Math.max(e.t.fin - e.t.debut, g.t.fin - g.t.debut);
          return commun > 0.5 * court && court >= 0.5 * long;
        });
        if (!double) gardes.push(e);
      });
    return entrees.filter(function (e) { return gardes.indexOf(e) !== -1; });
  }

  function create(options) {
    var o = options || {};
    var id = String(o.athleteId === undefined || o.athleteId === null ? '' : o.athleteId).trim() || '0';
    var cle = typeof o.apiKey === 'string' ? o.apiKey.trim() : '';
    if (!/^i?\d+$/.test(id)) {
      throw erreur('invalid', 'Identifiant d’athlète invalide : des chiffres, éventuellement précédés de « i ».');
    }
    if (!/^[\x21-\x7e]+$/.test(cle)) {
      throw erreur('invalid', 'Clé API manquante ou invalide.');
    }
    var fetchFn = o.fetch || root.fetch;
    var entete = 'Basic ' + base64('API_KEY:' + cle);

    // Lectures mises en commun entre les onglets (pas avec un fetch injecté, pour les tests).
    function get(chemin, racine) {
      var url = BASE + (racine === undefined ? '/athlete/' + id : racine) + chemin;
      if (o.fetch) return lire(url);
      var cleMemo = entete + ' ' + url, connu = memo[cleMemo];
      if (connu && Date.now() - connu.at < CACHE_MS) return connu.promesse;
      var promesse = lire(url);
      memo[cleMemo] = { at: Date.now(), promesse: promesse };
      promesse.catch(function () { delete memo[cleMemo]; });
      return promesse;
    }

    // Les erreurs d'origine ne sont jamais recopiées : elles pourraient contenir l'en-tête.
    async function lire(url) {
      if (typeof fetchFn !== 'function') throw erreur('network');
      var controleur = typeof root.AbortController === 'function' ? new root.AbortController() : null;
      var minuteur = controleur ? setTimeout(function () { controleur.abort(); }, DELAI_MS) : null;
      var init = { method: 'GET', headers: { Authorization: entete, Accept: 'application/json' }, credentials: 'omit' };
      if (controleur) init.signal = controleur.signal;
      try {
        var reponse;
        try {
          reponse = await fetchFn.call(root, url, init);
        } catch (e) {
          throw erreur(root.navigator && root.navigator.onLine === false ? 'offline' : 'network');
        }
        if (!reponse) throw erreur('invalid');
        if (!reponse.ok) throw erreurHttp(reponse.status);
        try {
          return await reponse.json();
        } catch (e) {
          throw erreur(controleur && controleur.signal.aborted ? 'network' : 'invalid');
        }
      } finally {
        if (minuteur !== null) clearTimeout(minuteur);
      }
    }

    async function getListe(chemin) {
      var corps = await get(chemin);
      if (!Array.isArray(corps)) throw erreur('invalid');
      return corps.filter(estObjet);
    }

    async function athlete() {
      var corps = await get('');
      if (!estObjet(corps)) throw erreur('invalid');
      return corps;
    }

    // Prénom, nom et photo du compte ; '' quand l'information manque. La photo doit être en https.
    async function identity() {
      var a = await athlete();
      function texte(v) { return typeof v === 'string' ? v.trim() : ''; }
      var photo = texte(a.profile_medium);
      return {
        firstName: texte(a.firstname),
        lastName: texte(a.lastname),
        photoUrl: /^https:\/\/[^\s"'<>\\]+$/i.test(photo) ? photo : ''
      };
    }

    async function powerCurve(curves) {
      var periode = exigerCourbes(curves === undefined ? '90d' : curves);
      var courbe = premiereCourbe(await get('/power-curves?type=Ride&curves=' + periode));
      return paires(courbe, 'secs', 'values').map(function (p) { return { secs: p[0], watts: p[1] }; });
    }

    // Interprétation supposée, non précisée par le schéma : distance[i] en mètres,
    // values[i] = meilleur temps en secondes sur cette distance.
    async function paceCurve(curves) {
      var periode = exigerCourbes(curves === undefined ? '90d' : curves);
      var courbe = premiereCourbe(await get('/pace-curves?type=Run&curves=' + periode));
      return paires(courbe, 'distance', 'values').map(function (p) { return { distance: p[0], secs: p[1] }; });
    }

    // Plusieurs périodes en une requête : { '42d': [points], … }. Les courbes sont reconnues par leur
    // identifiant, sinon par leur ordre (format non précisé par le schéma).
    async function courbes(genre, periodes, cleX, forme) {
      var corps = await get('/' + genre + '&curves=' + periodes.map(exigerCourbes).join(','));
      if (!estObjet(corps) || !Array.isArray(corps.list)) throw erreur('invalid');
      var out = {};
      periodes.forEach(function (p, i) {
        var c = corps.list.filter(function (x) { return estObjet(x) && x.id === p; })[0] || corps.list[i];
        out[p] = paires(estObjet(c) ? c : null, cleX, 'values').map(forme);
      });
      return out;
    }

    function powerCurves(periodes) {
      return courbes('power-curves?type=Ride', periodes, 'secs', function (p) { return { secs: p[0], watts: p[1] }; });
    }

    function paceCurves(periodes) {
      return courbes('pace-curves?type=Run', periodes, 'distance', function (p) { return { distance: p[0], secs: p[1] }; });
    }

    // Séries d'une activité, demandées seulement à l'ouverture de son détail.
    async function streams(activite) {
      if (!/^\w+$/.test(activite)) throw erreur('invalid');
      var corps = await get('/streams.json?types=' + SERIES.join(','), '/activity/' + activite);
      if (!Array.isArray(corps)) throw erreur('invalid');
      var out = {};
      corps.forEach(function (s) {
        if (!estObjet(s) || SERIES.indexOf(s.type) === -1 || !Array.isArray(s.data)) return;
        var pas = Math.max(1, Math.ceil(s.data.length / MAX_POINTS));
        out[s.type] = s.data.filter(function (v, i) { return i % pas === 0; }).map(nombre);
      });
      return out;
    }

    async function profile() {
      var a = await athlete();
      var velo = reglage(a, 'Ride'), course = reglage(a, 'Run');
      var seuil = positif(course.threshold_pace); // toujours en m/s
      var dix = null;
      try {
        dix = allureDix(await paceCurve('90d'));
      } catch (e) {
        // La courbe est un complément : le reste du profil reste utilisable sans elle.
      }
      return {
        ftp: positif(velo.ftp),
        fcVelo: positif(velo.lthr),
        fcCourse: positif(course.lthr),
        allureSeuil: seuil ? Math.round(1000 / seuil) : null,
        allure10k: dix
      };
    }

    async function wellness(oldest, newest) {
      var liste = await getListe('/wellness?oldest=' + exigerDate(oldest) + '&newest=' + exigerDate(newest));
      return liste.map(function (w) {
        var out = { date: jour(w.id), ctl: nombre(w.ctl), atl: nombre(w.atl) };
        // Santé : poids (kg), FC de repos (bpm), sommeil (s), VFC (ms), seulement si renseignés.
        ['weight', 'restingHR', 'sleepSecs', 'hrv'].forEach(function (k) {
          if (positif(w[k])) out[k] = w[k];
        });
        return out;
      }).filter(function (w) { return w.date; })
        .sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    }

    async function activities(oldest, newest) {
      var liste = await getListe('/activities?oldest=' + exigerDate(oldest) + '&newest=' + exigerDate(newest));
      var entrees = [], masquees = [];
      liste.forEach(function (brute) {
        var a = activite(brute);
        if (!a) masquees.push(creneau(brute));
        else if (a.date) entrees.push({ a: a, t: creneau(brute) });
      });
      var gardees = sansDoublons(entrees);
      // Une activité masquée déjà reçue par un autre appareil ne manque pas.
      var manquantes = masquees.filter(function (m) {
        return !m || !gardees.some(function (g) { return g.t && Math.abs(g.t.debut - m.debut) <= 300; });
      });
      var out = { list: gardees.map(function (g) { return g.a; }), hidden: manquantes.length };
      // Leurs jours, quand ils sont tous connus : une lecture peut alors servir une période plus courte.
      if (manquantes.length && manquantes.every(Boolean)) {
        out.hiddenDays = manquantes.map(function (m) { return new Date(m.debut * 1000).toISOString().slice(0, 10); });
      }
      if (entrees.length > gardees.length) out.duplicates = entrees.length - gardees.length;
      return out;
    }

    return {
      athlete: athlete,
      identity: identity,
      profile: profile,
      wellness: wellness,
      activities: activities,
      powerCurve: powerCurve,
      paceCurve: paceCurve,
      powerCurves: powerCurves,
      paceCurves: paceCurves,
      streams: streams
    };
  }

  var api = { create: create, clear: clear };
  root.Intervals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
