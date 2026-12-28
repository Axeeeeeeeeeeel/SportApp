// Client intervals.icu en lecture seule. Script classique (global Intervals) et module Node.
// La clé API ne sort d'ici que dans l'en-tête Authorization : jamais d'URL, de message ou de journal.
(function (root) {
  'use strict';

  var BASE = 'https://intervals.icu/api/v1';
  var DELAI_MS = 20000;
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
    // Stub Strava : intervals.icu n'a pas le droit d'en transmettre les données.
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
    if (typeof a.name === 'string' && a.name.trim()) out.name = a.name.trim().slice(0, 120);
    return out;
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

    // Les erreurs d'origine ne sont jamais recopiées : elles pourraient contenir l'en-tête.
    async function get(chemin) {
      if (typeof fetchFn !== 'function') throw erreur('network');
      var controleur = typeof root.AbortController === 'function' ? new root.AbortController() : null;
      var minuteur = controleur ? setTimeout(function () { controleur.abort(); }, DELAI_MS) : null;
      var init = { method: 'GET', headers: { Authorization: entete, Accept: 'application/json' }, credentials: 'omit' };
      if (controleur) init.signal = controleur.signal;
      try {
        var reponse;
        try {
          reponse = await fetchFn.call(root, BASE + '/athlete/' + id + chemin, init);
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
      var list = [], hidden = 0;
      liste.forEach(function (brute) {
        var a = activite(brute);
        if (!a) hidden++;
        else if (a.date) list.push(a);
      });
      return { list: list, hidden: hidden };
    }

    return {
      athlete: athlete,
      identity: identity,
      profile: profile,
      wellness: wellness,
      activities: activities,
      powerCurve: powerCurve,
      paceCurve: paceCurve
    };
  }

  var api = { create: create };
  root.Intervals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
