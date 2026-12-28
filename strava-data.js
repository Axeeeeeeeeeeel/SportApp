/* Source unique des données réalisées : Strava, via la fonction Supabase « strava ».
   Cache local daté (clé sportapp.strava), effacé au bout de 7 jours, à la déconnexion et au changement de compte.
   Il n'entre ni dans la sauvegarde ni dans la synchronisation. Script classique (global StravaData) et module Node. */
(function (root) {
  'use strict';

  var SITE = 'https://axeeeeeeeeeeel.github.io';
  var KEY = 'sportapp.strava';
  var WEEK = 7 * 86400000;     // conservation maximale autorisée par Strava
  var FRESH = 3600000;         // au-delà, la liste est relue (suppressions et corrections)
  var QUARTER = 80, DAY_MAX = 900; // marge sous les quotas Strava (100 par quart d'heure, 1 000 par jour)
  var POWER_SECS = [1, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200];

  var VELO = ['Ride', 'VirtualRide', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide', 'TrackRide', 'Velomobile'];
  var TRAIL = ['Run', 'TrailRun', 'VirtualRun'];
  var RENFO = ['WeightTraining', 'Crossfit', 'Workout', 'Pilates'];
  var FIELDS = ['id', 'name', 'sport_type', 'type', 'start_date_local', 'moving_time', 'elapsed_time', 'distance',
    'total_elevation_gain', 'average_watts', 'weighted_average_watts', 'average_heartrate', 'suffer_score',
    'device_watts', 'device_name'];

  var ERRORS = {
    auth: 'Session du compte expirée : reconnecte-toi dans Paramètres → Compte.',
    state: 'Retour de Strava refusé (demande expirée ou lancée ailleurs) : recommence « Connecter Strava ».',
    code: 'Strava a refusé la connexion : recommence.',
    scope: 'Il faut laisser cochée la lecture des activités sur l’écran de Strava. Recommence.',
    secrets: 'Secrets Strava absents dans Supabase (voir strava.md).',
    database: 'Table des jetons inaccessible : exécute strava.sql.',
    not_found: 'Activité introuvable sur Strava.',
    action: 'La fonction Strava de Supabase est ancienne : redéploie-la (voir strava.md).',
    strava: 'Strava ne répond pas correctement : réessaie plus tard.',
    offline: 'Impossible de joindre la fonction Strava (réseau, ou fonction pas encore déployée).'
  };

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  /* ---------- Calculs purs ---------- */

  // Charge estimée, repère 100 = une heure au seuil. ref : {ftp, fcSeuil}.
  function loadOf(a, ref) {
    var hours = num(a.moving_time || a.elapsed_time) / 3600;
    var r = ref || {};
    if (a.device_watts === true && num(a.weighted_average_watts) && num(Number(r.ftp))) {
      return Math.round(hours * Math.pow(a.weighted_average_watts / Number(r.ftp), 2) * 100);
    }
    if (num(a.average_heartrate) && num(Number(r.fcSeuil))) {
      return Math.round(hours * Math.pow(a.average_heartrate / Number(r.fcSeuil), 2) * 100);
    }
    if (num(a.suffer_score)) return Math.round(a.suffer_score);
    return Math.round(hours * 50);
  }

  // Résumé Strava -> forme commune de l'application (distance et dénivelé en mètres).
  function fromStrava(a, ref) {
    if (!isObject(a) || !/^\d+$/.test(a.id)) return null;
    var date = String(a.start_date_local || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    var type = a.sport_type || a.type;
    var out = {
      date: date, stravaId: String(a.id), device: typeof a.device_name === 'string' ? a.device_name : '',
      sport: VELO.indexOf(type) !== -1 ? 'velo' : TRAIL.indexOf(type) !== -1 ? 'trail' : 'autre',
      name: typeof a.name === 'string' ? a.name : '', minutes: Math.round(num(a.moving_time || a.elapsed_time) / 60),
      movingSecs: num(a.moving_time), distance: num(a.distance), elevation: num(a.total_elevation_gain),
      load: loadOf(a, ref)
    };
    if (out.sport === 'velo' && a.device_watts === true) {
      out.watts = num(a.average_watts);
      out.npWatts = num(a.weighted_average_watts);
    }
    if (RENFO.indexOf(type) !== -1) out.renfo = true;
    return out;
  }

  // Meilleurs efforts de plusieurs activités : puissance par durée, temps par distance.
  function best(efforts) {
    var power = {}, pace = {};
    list(efforts).forEach(function (e) {
      if (!isObject(e)) return;
      Object.keys(e.power || {}).forEach(function (s) {
        if (num(e.power[s]) && !(power[s] >= e.power[s])) power[s] = e.power[s];
      });
      Object.keys(e.pace || {}).forEach(function (d) {
        if (num(e.pace[d]) && !(pace[d] <= e.pace[d])) pace[d] = e.pace[d];
      });
    });
    function ascending(o) { return Object.keys(o).map(Number).sort(function (a, b) { return a - b; }); }
    return {
      power: ascending(power).map(function (s) { return { secs: s, watts: Math.round(power[s]) }; }),
      pace: ascending(pace).map(function (d) { return { distance: d, secs: pace[d] }; })
    };
  }

  // Requêtes Strava qu'une activité coûte pour les records ; 0 = rien à y chercher.
  function cost(a) {
    var type = a.sport_type || a.type;
    if (TRAIL.indexOf(type) !== -1) return 1;
    return VELO.indexOf(type) !== -1 && a.device_watts === true ? 2 : 0;
  }

  var pure = { loadOf: loadOf, fromStrava: fromStrava, best: best, cost: cost, POWER_SECS: POWER_SECS, SITE: SITE, KEY: KEY };

  /* ---------- Cache ---------- */

  function userId() {
    try { return String(JSON.parse(root.localStorage.getItem('sportapp.sync')).userId || ''); } catch (e) { return ''; }
  }

  function signedIn() { return !!(root.Account && root.Account.signedIn()); }
  function onSite() { return !!root.location && root.location.origin === SITE; }
  function usable() { return signedIn() && onSite(); }

  function empty(user) {
    return { user: user, at: 0, connected: null, name: '', since: '', listAt: 0, activities: [], profile: null, efforts: {}, calls: [] };
  }

  var cache = null;
  var session = { busy: false, error: '', blockedUntil: 0, pumping: false, effortsError: '', generation: 0, profileBusy: false, profileError: '' };

  function forget() {
    cache = empty(userId());
    session.generation++;
    session.busy = session.pumping = session.profileBusy = false;
    session.error = session.effortsError = session.profileError = '';
    try { root.localStorage.removeItem(KEY); } catch (e) { /* stockage bloqué */ }
  }

  // Rien n'est gardé plus de 7 jours, ni pour un autre compte.
  function purge(data, user, now) {
    if (!isObject(data) || data.user !== user) return empty(user);
    var out = empty(user);
    out.calls = list(data.calls).filter(function (c) { return isObject(c) && now - c.at < 86400000; });
    if (!(now - data.listAt < WEEK)) return out;
    ['at', 'connected', 'name', 'since', 'listAt', 'activities'].forEach(function (k) { out[k] = data[k]; });
    if (data.profile && now - data.profile.at < WEEK) out.profile = data.profile;
    var ids = {};
    list(out.activities).forEach(function (a) { ids[a.id] = true; });
    Object.keys(data.efforts || {}).forEach(function (id) {
      var e = data.efforts[id];
      if (ids[id] && e && now - e.at < WEEK) out.efforts[id] = e;
    });
    return out;
  }

  function store() {
    var user = userId();
    if (!signedIn()) {
      if (!cache || cache.listAt || cache.connected !== null) forget();
      return cache;
    }
    if (!cache || cache.user !== user) {
      var saved = null;
      try { saved = JSON.parse(root.localStorage.getItem(KEY)); } catch (e) { saved = null; }
      cache = purge(saved, user, Date.now());
      save();
    } else if (cache.listAt && !(Date.now() - cache.listAt < WEEK)) {
      cache = purge(cache, user, Date.now());
      save();
    }
    return cache;
  }

  function save() {
    if (!cache || !cache.user) return;
    try { root.localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* plein : on garde en mémoire */ }
  }

  /* ---------- Appels ---------- */

  function redraw() {
    var focus = root.document && root.document.activeElement;
    if (focus && /^(INPUT|TEXTAREA|SELECT)$/.test(focus.tagName) && focus.type !== 'checkbox') return;
    if (root.App && root.App.refresh) root.App.refresh();
  }

  function used(span, now) {
    var from = now - now % span;
    return list(store().calls).reduce(function (t, c) { return c.at >= from ? t + c.n : t; }, 0);
  }

  // Secondes à attendre avant la prochaine lecture de `n` requêtes ; 0 si le quota le permet.
  function wait(n) {
    var now = Date.now();
    if (session.blockedUntil > now) return Math.ceil((session.blockedUntil - now) / 1000);
    if (used(86400000, now) + n > DAY_MAX) return Math.ceil((86400000 - now % 86400000) / 1000);
    if (used(900000, now) + n > QUARTER) return Math.ceil((900000 - now % 900000) / 1000);
    return 0;
  }

  function fail(code, message, retryAfter) {
    var e = new Error(message);
    e.code = code;
    e.retryAfter = retryAfter || 0;
    return e;
  }

  function rateMessage(secs) { return 'Limite d’appels Strava atteinte : reprise dans ' + Math.ceil(secs / 60) + ' min.'; }

  function ask(payload, requests) {
    if (requests) {
      store().calls.push({ at: Date.now(), n: requests });
      save();
    }
    return root.Account.call('strava', payload).then(function (r) {
      if (r.ok && isObject(r.body)) return r.body;
      var code = r.body && r.body.error;
      if (code === 'rate') {
        var secs = Number(r.body.retryAfter) || 900;
        session.blockedUntil = Date.now() + secs * 1000;
        throw fail('rate', rateMessage(secs), secs);
      }
      if (code === 'not_connected') {
        forget();
        cache.connected = false;
        cache.listAt = Date.now();
        save();
        throw fail(code, '');
      }
      throw fail(code, ERRORS[code] || ERRORS.offline);
    }, function (e) {
      throw fail('offline', e && e.kind === 'signedout' ? ERRORS.auth : ERRORS.offline);
    });
  }

  // Lit l'état de la connexion puis toute la liste depuis `since`.
  function read(since) {
    var mine = session.generation;
    session.busy = true;
    session.error = '';
    var after = Math.floor(Date.parse(since + 'T00:00:00Z') / 1000) - 86400;
    var all = [];
    function alive() { return mine === session.generation; }
    function page(n) {
      return ask({ action: 'list', page: n, after: after }, 1).then(function (r) {
        list(r.activities).forEach(function (a) {
          var kept = {};
          FIELDS.forEach(function (k) { if (a[k] !== undefined) kept[k] = a[k]; });
          all.push(kept);
        });
        if (r.more && n < 50 && alive()) return page(n + 1);
      });
    }
    return ask({ action: 'status' }, 0).then(function (r) {
      if (!alive()) return;
      var c = store();
      c.connected = !!r.connected;
      c.name = typeof r.name === 'string' ? r.name : '';
      if (!c.connected) { c.listAt = Date.now(); c.activities = []; c.efforts = {}; c.profile = null; return; }
      return page(1).then(function () {
        if (!alive()) return;
        var now = store();
        now.activities = all;
        now.since = since;
        now.listAt = Date.now();
        cache = purge(now, now.user, Date.now()); // efforts des activités supprimées
        session.error = '';
      });
    }).then(function () {}, function (e) {
      if (alive()) session.error = e.message;
    }).then(function () {
      if (mine !== session.generation && !(cache && cache.connected === false)) return;
      session.busy = false;
      save();
      redraw();
    });
  }

  // {status:'off'|'loading'|'ready'|'error', list, hidden, error}, comme attendu par les vues.
  function answer(status, items, error) { return { status: status, list: items || [], hidden: 0, error: error || '' }; }

  function reference() {
    var profile = root.Store ? root.Store.get().profile : {};
    var strava = cache && cache.profile ? cache.profile.data : {};
    // La saisie manuelle prime ; la FTP de Strava ne sert que si tu n'en as pas saisi.
    return { ftp: num(Number(profile.ftp)) || num(strava.ftp), fcSeuil: num(Number(profile.fcSeuil)) };
  }

  function between(oldest, newest) {
    var ref = reference();
    return list(store().activities).map(function (a) { return fromStrava(a, ref); }).filter(function (a) {
      return a && a.date >= oldest && a.date <= newest;
    });
  }

  function activities(oldest, newest) {
    if (!usable()) { store(); return answer('off'); }
    var c = store();
    var today = new Date().toISOString().slice(0, 10);
    // Toujours au moins un an : une seule lecture sert alors à toutes les vues.
    var since = [c.since, oldest, yearAgo()].filter(Boolean).sort()[0];
    // Sans connexion, on revérifie vite : elle peut avoir été faite depuis un autre appareil.
    var stale = !(Date.now() - c.listAt < (c.connected === false ? 60000 : FRESH)) || (c.connected && !(c.since && c.since <= oldest));
    var limit = session.blockedUntil > Date.now();
    if (oldest > today && c.connected !== false) return answer('ready'); // période à venir : rien à lire
    if (stale && !session.busy && !session.error && !limit) read(since);
    if (c.connected === false) return answer('off');
    var items = between(oldest, newest);
    if (session.error) return answer('error', items, session.error);
    if (limit && stale) return answer('error', items, rateMessage(wait(1)));
    if (c.connected === null || session.busy && !(c.since && c.since <= oldest)) return answer('loading', items);
    return answer('ready', items);
  }

  // Force une nouvelle lecture à la prochaine demande ; les records déjà calculés restent.
  function reload() {
    if (!cache) return;
    session.error = session.effortsError = session.profileError = '';
    if (cache.listAt) cache.listAt = Math.min(cache.listAt, Date.now() - FRESH - 1); // jamais rajeuni
    if (cache.profile) cache.profile = null;
    save();
  }

  /* ---------- Profil ---------- */

  function profile() {
    var c = store(); // efface le cache dès que le compte est déconnecté (appelé à chaque affichage, par l'en-tête)
    if (!usable() || !c.connected) return { status: 'off', data: null, error: '' };
    if (c.profile && Date.now() - c.profile.at < 86400000) return { status: 'ready', data: c.profile.data, error: '' };
    if (!session.profileBusy && !session.profileError && !wait(2)) {
      var mine = session.generation;
      session.profileBusy = true;
      ask({ action: 'profile' }, 2).then(function (data) {
        if (mine !== session.generation) return;
        store().profile = { at: Date.now(), data: data };
        save();
      }, function (e) {
        if (mine === session.generation) session.profileError = e.message;
      }).then(function () {
        if (mine !== session.generation) return;
        session.profileBusy = false;
        redraw();
      });
    }
    if (session.profileError) return { status: 'error', data: c.profile && c.profile.data, error: session.profileError };
    return { status: c.profile ? 'ready' : 'loading', data: c.profile && c.profile.data, error: '' };
  }

  // Nom et photo Strava pour l'en-tête, ou null.
  function identity() {
    var p = profile().data;
    if (!p) return null;
    var photo = typeof p.photo === 'string' && p.photo.indexOf('https://') === 0 ? p.photo : '';
    return p.name || photo ? { name: String(p.name || ''), photo: photo } : null;
  }

  /* ---------- Records et courbes : lecture progressive ---------- */

  function pending(oldest) {
    var c = store();
    return list(c.activities).filter(function (a) {
      return cost(a) && !c.efforts[a.id] && String(a.start_date_local).slice(0, 10) >= oldest;
    }).sort(function (a, b) { return a.start_date_local < b.start_date_local ? 1 : -1; });
  }

  var wanted = '', timer = null, done = 0;

  function pump() {
    if (session.pumping || session.effortsError || !usable()) return;
    var next = pending(wanted)[0];
    if (!next) return;
    var secs = wait(cost(next));
    if (secs) {
      if (!timer && root.setTimeout) {
        timer = root.setTimeout(function () { timer = null; pump(); redraw(); }, secs * 1000 + 1000);
      }
      return;
    }
    var mine = session.generation;
    session.pumping = true;
    var run = TRAIL.indexOf(next.sport_type || next.type) !== -1;
    ask({ action: 'efforts', id: next.id, run: run }, cost(next)).then(function (r) {
      if (mine !== session.generation) return;
      store().efforts[next.id] = { at: Date.now(), power: r.power || {}, pace: r.pace || {} };
    }, function (e) {
      if (mine !== session.generation) return;
      // Activité disparue : on la marque lue. Quota : la pause reprend seule. Autre erreur : on s'arrête.
      if (e.code === 'not_found') store().efforts[next.id] = { at: Date.now(), power: {}, pace: {} };
      else if (e.code !== 'rate') session.effortsError = e.message;
    }).then(function () {
      if (mine !== session.generation) return;
      session.pumping = false;
      save();
      done++;
      if (done % 10 === 0 || !pending(wanted).length || session.effortsError || session.blockedUntil > Date.now()) redraw();
      pump();
    });
  }

  // Meilleurs efforts des `days` derniers jours, et l'état de leur calcul.
  function efforts(days) {
    var oldest = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    var log = activities(oldest, new Date().toISOString().slice(0, 10));
    var out = { status: log.status, error: log.error, total: 0, done: 0, waiting: 0, power: [], pace: [] };
    if (log.status !== 'ready') return out;
    var c = store();
    var useful = list(c.activities).filter(function (a) {
      return cost(a) && String(a.start_date_local).slice(0, 10) >= oldest;
    });
    var known = useful.map(function (a) { return c.efforts[a.id]; }).filter(Boolean);
    var bests = best(known);
    out.power = bests.power;
    out.pace = bests.pace;
    out.total = useful.length;
    out.done = known.length;
    if (out.done < out.total) {
      if (!wanted || oldest < wanted) wanted = oldest;
      pump();
      out.waiting = session.pumping ? 0 : wait(2);
      out.status = session.effortsError ? 'error' : 'partial';
      out.error = session.effortsError;
    }
    return out;
  }

  // Phrase d'état du calcul progressif, vide quand tout est lu.
  function progressText(e) {
    if (e.status === 'loading') return 'Lecture des activités Strava…';
    if (e.status === 'error') return e.error;
    if (e.status !== 'partial') return '';
    var text = 'Analyse des activités : ' + e.done + ' sur ' + e.total + '. Les valeurs peuvent encore monter.';
    return e.waiting ? text + ' Pause (quota Strava), reprise dans ' + Math.ceil(e.waiting / 60) + ' min, application ouverte.' : text;
  }

  /* ---------- Connexion ---------- */

  var note = '';

  function connection() {
    if (!root.Account) return { state: 'account' };
    if (!signedIn()) { store(); return { state: 'account', note: note }; }
    if (!onSite()) return { state: 'site', note: note };
    var c = store();
    if (c.connected === null && !session.busy && !session.error) activities(yearAgo(), new Date().toISOString().slice(0, 10));
    var state = session.busy && c.connected === null ? 'loading' : c.connected ? 'on' : c.connected === false ? 'off' : 'error';
    return { state: state, name: c.name, busy: session.busy, error: session.error, note: note, readAt: c.listAt };
  }

  function yearAgo() { return new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10); }

  function action(promise) {
    session.busy = true;
    session.error = '';
    redraw();
    return promise.then(function () { session.busy = false; }, function (e) {
      session.busy = false;
      session.error = e.message;
    }).then(redraw);
  }

  function connect() {
    action(ask({ action: 'start' }, 0).then(function (r) {
      if (String(r.url).indexOf('https://www.strava.com/oauth/authorize?') !== 0) throw new Error(ERRORS.strava);
      root.location.assign(r.url);
    }));
  }

  function disconnect() {
    action(ask({ action: 'disconnect' }, 0).then(function (r) {
      forget();
      cache.connected = false;
      cache.listAt = Date.now();
      save();
      note = r.revoked ? '' : 'Jetons supprimés, mais Strava n’a pas confirmé : retire aussi l’accès dans Strava → Réglages → Mes applications.';
    }));
  }

  // Retour de l'écran d'autorisation : ?state=strava-…&code=…
  function returnFromStrava() {
    var params = new root.URLSearchParams(root.location.search || '');
    var state = params.get('state') || '';
    if (state.indexOf('strava-') !== 0) return;
    var code = params.get('code'), scope = params.get('scope') || '';
    // Le code ne doit rester ni dans la barre d'adresse ni dans l'historique.
    root.history.replaceState(null, '', root.location.pathname + '#activites');
    if (!code) { note = 'Connexion à Strava annulée.'; return; }
    if (!signedIn()) { note = 'Connecte d’abord ton compte (Paramètres → Compte) dans ce navigateur, puis recommence.'; return; }
    action(ask({ action: 'exchange', code: code, state: state, scope: scope }, 0).then(function () {
      forget();
      save();
    }));
  }

  // Cache effacé par un autre onglet : ne pas le réécrire depuis la mémoire de celui-ci.
  if (root.addEventListener) {
    root.addEventListener('storage', function (event) {
      if (event.key !== KEY || event.newValue !== null) return;
      cache = null;
      session.generation++;
      session.busy = session.pumping = session.profileBusy = false;
    });
  }

  var api = Object.assign({
    activities: activities, reload: reload, profile: profile, identity: identity, efforts: efforts,
    progressText: progressText, connection: connection, connect: connect, disconnect: disconnect,
    returnFromStrava: returnFromStrava, ask: ask, forget: forget, purge: purge
  }, pure);
  root.StravaData = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
