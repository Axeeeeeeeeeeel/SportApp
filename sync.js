/* Synchronisation avec Supabase (API Auth et REST, sans bibliothèque). Testé par test-sync.js.
   La session est rangée à part de l'état de l'application : elle n'est ni exportée ni envoyée.
   Règle : rien n'est écrasé sans que l'utilisateur l'ait choisi, sauf la version qu'il n'a pas modifiée. */
(function (root) {
  'use strict';

  var Backup = root.Backup || (typeof require === 'function' ? require('./backup.js') : null);
  var META = 'sportapp.sync';
  var TABLE = '/rest/v1/sportapp_state';
  var TIMEOUT = 15000;

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  // Rôle annoncé par une ancienne clé au format JWT ; '' si la clé n'en est pas un.
  function jwtRole(key) {
    try {
      var part = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return String(JSON.parse(root.atob(part)).role || '');
    } catch (e) { return ''; }
  }

  // '' si la configuration est utilisable, 'absente', ou un message d'erreur.
  function configError(config) {
    var url = config && config.url || '', key = config && config.key || '';
    if (!url && !key) return 'absente';
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(url)) return 'Adresse du projet invalide dans sync-config.js (https://….supabase.co).';
    if (!key) return 'Clé publique manquante dans sync-config.js.';
    if (/^sb_secret_/.test(key) || jwtRole(key) === 'service_role') {
      return 'Clé SECRÈTE dans sync-config.js : retire-la, révoque-la dans Supabase et mets la clé « publishable ».';
    }
    return '';
  }

  function monday(date) {
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  // Texte stable (clés triées, valeurs vides ignorées) : la base ne garde pas l'ordre des clés.
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (!isObject(v)) return JSON.stringify(v === undefined ? null : v);
    return '{' + Object.keys(v).sort().map(function (k) {
      var text = stable(v[k]);
      return text === 'null' || text === '""' || text === '[]' || text === '{}' ? '' : JSON.stringify(k) + ':' + text;
    }).filter(Boolean).join(',') + '}';
  }

  /* Ce qui compte pour dire que deux jeux de données diffèrent. Feuilleter les semaines ne doit rien changer :
     la semaine affichée est rangée avec les autres, et les séances prévues (recalculées) sont ignorées. */
  function canonical(data, thisMonday) {
    var out = {};
    Object.keys(data || {}).forEach(function (k) {
      if (['weekStart', 'settings', 'week', 'history', 'intervals'].indexOf(k) === -1) out[k] = data[k];
    });
    var weeks = {};
    Object.keys(data.history || {}).forEach(function (m) { weeks[m] = data.history[m]; });
    if (data.weekStart) weeks[data.weekStart] = { settings: data.settings, week: data.week };
    var settings = weeks[thisMonday] && weeks[thisMonday].settings || data.settings;
    out.settings = settings;
    out.weeks = {};
    Object.keys(weeks).forEach(function (m) {
      var w = weeks[m] || {};
      var filled = stable(w.week || {}) !== '{}';
      var other = stable(w.settings || settings) !== stable(settings);
      if (filled || other) out.weeks[m] = { week: w.week, settings: w.settings };
    });
    return out;
  }

  // Empreinte courte (deux FNV-1a) du texte stable.
  function fingerprint(data, thisMonday) {
    var text = stable(canonical(data, thisMonday)), a = 2166136261, b = 5381;
    for (var i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 16777619);
      b = Math.imul(b, 33) ^ text.charCodeAt(i);
    }
    return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36) + '-' + text.length;
  }

  /* local : empreinte de cet appareil ; meta : { revision, baseHash } du dernier échange réussi ;
     remote : { revision, hash } ou null. */
  function decide(local, meta, remote) {
    if (!remote) return 'first-empty'; // rien sur le compte : on demande avant le premier envoi
    if (local === remote.hash) return 'same';
    if (!meta.baseHash) return 'first';
    var mine = local !== meta.baseHash;
    // La date en plus du numéro : une ligne supprimée puis recréée repart à 1.
    var theirs = remote.revision !== meta.revision || !!meta.updatedAt && remote.updatedAt !== meta.updatedAt;
    if (mine && theirs) return 'conflict';
    if (mine) return 'push';
    if (theirs) return 'pull';
    return 'conflict';
  }

  function fail(kind, message) {
    var e = new Error(message);
    e.kind = kind;
    return e;
  }

  // env : { config, storage, fetch, now() -> ms, getState() }
  function create(env) {
    var config = env.config || {};
    var base = String(config.url || '').replace(/\/$/, '');
    var info = { state: 'idle', message: '', reason: '', remote: null };
    var queue = Promise.resolve();
    var listeners = [];

    function readMeta() {
      try {
        var m = JSON.parse(env.storage.getItem(META));
        return isObject(m) && m.url === base ? m : { url: base };
      } catch (e) { return { url: base }; }
    }
    function writeMeta(m) {
      try { env.storage.setItem(META, JSON.stringify(m)); } catch (e) { throw fail('error', 'Stockage du navigateur plein ou bloqué.'); }
    }
    function set(state, message, extra) {
      info = { state: state, message: message || '', reason: extra && extra.reason || '', remote: extra && extra.remote || null };
      listeners.forEach(function (f) { f(); });
    }
    function signedIn() { return !!readMeta().refresh; }
    function now() { return env.now ? env.now() : Date.now(); }
    function today() { return monday(new Date(now())); }
    function localHash() { return fingerprint(Backup.create(env.getState()).data, today()); }

    // Une opération à la fois.
    function serial(task) {
      var result = queue.then(task, task);
      queue = result.catch(function () {});
      return result;
    }

    function http(method, path, options) {
      var headers = { apikey: config.key };
      if (options.token) headers.Authorization = 'Bearer ' + options.token;
      if (options.body) headers['Content-Type'] = 'application/json';
      if (options.prefer) headers.Prefer = options.prefer;
      var abort = typeof root.AbortController === 'function' ? new root.AbortController() : null;
      var timer = abort && root.setTimeout(function () { abort.abort(); }, TIMEOUT);
      return env.fetch(base + path, {
        method: method, headers: headers, body: options.body ? JSON.stringify(options.body) : undefined,
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: abort ? abort.signal : undefined
      }).then(function (response) {
        return response.text().then(function (text) {
          var body = null;
          try { body = text ? JSON.parse(text) : null; } catch (e) { /* page d'erreur non JSON */ }
          return { status: response.status, ok: response.ok, body: body };
        });
      }).then(function (r) { if (timer) root.clearTimeout(timer); return r; }, function () {
        if (timer) root.clearTimeout(timer);
        throw fail('offline', 'Pas de réseau : la synchronisation reprendra plus tard.');
      });
    }

    function serverError(r) {
      if (r.status === 429) return fail('offline', 'Trop de demandes : nouvel essai plus tard.');
      if (r.status >= 500 || r.status === 540) return fail('offline', 'Supabase ne répond pas (projet en pause ?).');
      return fail('error', 'Supabase a refusé la demande (' + r.status + '). Vérifie supabase.sql et la configuration.');
    }

    function keepSession(meta, body) {
      if (!body || !body.access_token || !body.refresh_token) throw fail('error', 'Réponse de connexion inattendue.');
      meta.access = body.access_token;
      meta.refresh = body.refresh_token;
      meta.expiresAt = now() + (Number(body.expires_in) || 3600) * 1000;
      return meta;
    }

    function forget(meta) {
      delete meta.access; delete meta.refresh; delete meta.expiresAt;
      writeMeta(meta);
    }

    // Jeton d'accès valide, renouvelé au besoin. Seul un refus net déconnecte.
    function token(force) {
      var meta = readMeta();
      if (!meta.refresh) return Promise.reject(fail('signedout', 'Connecte-toi pour synchroniser.'));
      if (!force && meta.access && meta.expiresAt - now() > 60000) return Promise.resolve(meta.access);
      return http('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: meta.refresh } }).then(function (r) {
        if (!r.ok) {
          if (r.status === 400 || r.status === 401 || r.status === 403) {
            // Un autre onglet a peut-être déjà renouvelé la session.
            var other = readMeta();
            if (other.refresh && other.refresh !== meta.refresh) return other.access;
            forget(meta);
            throw fail('signedout', 'Session expirée : reconnecte-toi.');
          }
          throw serverError(r);
        }
        var latest = readMeta();
        if (!latest.refresh) throw fail('signedout', 'Déconnecté.'); // déconnexion entre-temps
        writeMeta(keepSession(latest, r.body));
        return latest.access;
      });
    }

    function rest(method, query, options) {
      function send(access) {
        return http(method, TABLE + query, { token: access, body: options && options.body, prefer: options && options.prefer });
      }
      return token(false).then(send).then(function (r) {
        return r.status === 401 ? token(true).then(send) : r;
      });
    }

    // La ligne du compte, contrôlée comme un fichier importé ; null si le compte est vide.
    function fetchRemote() {
      var user = encodeURIComponent(readMeta().userId);
      return rest('GET', '?select=data,revision,updated_at&user_id=eq.' + user).then(function (r) {
        if (!r.ok || !Array.isArray(r.body)) throw serverError(r);
        var row = r.body[0];
        if (!row) return null;
        var parsed = Backup.parse(JSON.stringify(row.data));
        if (!parsed.ok) throw fail('error', 'Données du compte refusées : ' + parsed.error);
        return {
          revision: Number(row.revision), updatedAt: row.updated_at || '', data: parsed.data,
          summary: parsed.summary, hash: fingerprint(parsed.data, today())
        };
      });
    }

    function synced(revision, hash, updatedAt) {
      var meta = readMeta();
      meta.revision = revision;
      meta.updatedAt = updatedAt || '';
      meta.baseHash = hash;
      meta.lastSync = now();
      writeMeta(meta);
      set('synced');
    }

    // Écrit sur le compte seulement si sa version est toujours celle qu'on a vue ; false sinon.
    function push(remote) {
      var file = Backup.create(env.getState(), new Date(now()));
      var hash = fingerprint(file.data, today());
      var user = readMeta().userId;
      var request = remote
        ? rest('PATCH', '?user_id=eq.' + encodeURIComponent(user) + '&revision=eq.' + remote.revision,
          { body: { data: file }, prefer: 'return=representation' })
        : rest('POST', '', { body: { user_id: user, data: file }, prefer: 'return=representation' });
      return request.then(function (r) {
        if (r.status === 409) return false;
        if (!r.ok || !Array.isArray(r.body)) throw serverError(r);
        if (!r.body.length) return false;
        synced(Number(r.body[0].revision), hash, r.body[0].updated_at);
        return true;
      });
    }

    // Remplace les données de l'appareil ; l'appelant doit alors recharger la page.
    function pull(remote, keepCopy) {
      var current = env.getState();
      if (keepCopy) {
        var result = Backup.restore(env.storage, remote.data, current);
        if (!result.ok) throw fail('error', result.error);
      } else if (!Backup.apply(env.storage, remote.data, current)) {
        throw fail('error', 'Écriture impossible (stockage plein ou bloqué).');
      }
      synced(remote.revision, remote.hash, remote.updatedAt);
      return { reload: true };
    }

    function ask(reason, remote) {
      set('choose', '', { reason: reason, remote: remote });
      return { reload: false };
    }

    // mayApply : on peut remplacer les données maintenant (pas de saisie en cours).
    function run(mayApply, retry) {
      set('syncing');
      var seen;
      return token(false).then(function () { seen = readMeta().revision; return fetchRemote(); }).then(function (remote) {
        var meta = readMeta();
        // Un autre onglet a synchronisé pendant la lecture : la réponse est peut-être périmée.
        if (meta.revision !== seen && !retry) return run(mayApply, true);
        var what = decide(localHash(), meta, remote);
        if (what === 'first-empty') return ask(meta.baseHash ? 'gone' : 'first-empty', null);
        if (what === 'first' || what === 'conflict') return ask(what, remote);
        if (what === 'same') { synced(remote.revision, remote.hash, remote.updatedAt); return { reload: false }; }
        if (what === 'pull') {
          // Évalué maintenant : une saisie a pu commencer pendant les appels réseau.
          if (typeof mayApply === 'function' ? mayApply() : mayApply) return pull(remote, false);
          set('remote-newer', 'Une version plus récente est sur ton compte.');
          return { reload: false };
        }
        return push(remote).then(function (done) {
          if (done) return { reload: false };
          if (retry) throw fail('error', 'Le compte change en même temps : réessaie.');
          return run(mayApply, true);
        });
      });
    }

    function report(e) {
      if (e.kind === 'signedout') set('idle', e.message);
      else set(e.kind === 'offline' ? 'offline' : 'error', e.kind ? e.message : 'Synchronisation impossible.');
      return { reload: false };
    }

    function ready() { return configError(config) === '' && signedIn(); }

    return {
      onChange: function (f) { listeners.push(f); },
      status: function () {
        var meta = readMeta();
        return {
          signedIn: !!meta.refresh, email: meta.email || '', lastSync: meta.lastSync || 0,
          state: info.state, message: info.message, reason: info.reason, remote: info.remote
        };
      },
      // Y a-t-il quelque chose à envoyer ?
      dirty: function () {
        var meta = readMeta();
        return !!meta.refresh && !!meta.baseHash && localHash() !== meta.baseHash;
      },
      sync: function (options) {
        return serial(function () {
          if (!ready()) return { reload: false };
          return run(options && options.mayApply, false).catch(report);
        });
      },
      // choice : 'local' (envoyer cet appareil) ou 'remote' (prendre le compte), après une question posée.
      choose: function (choice) {
        return serial(function () {
          if (!ready() || info.state !== 'choose') return { reload: false };
          var seen = info.remote;
          set('syncing');
          return fetchRemote().then(function (remote) {
            // Le compte a changé depuis la question : la reposer avec la version actuelle.
            if ((remote && remote.revision) !== (seen && seen.revision)) return ask(remote ? 'conflict' : 'gone', remote);
            if (choice === 'remote') return remote ? pull(remote, true) : ask('gone', null);
            if (remote) {
              // La version du compte qui va être remplacée reste ici, en copie de secours.
              try { env.storage.setItem(Backup.SAFETY, JSON.stringify(Backup.create(remote.data))); } catch (e) {
                throw fail('error', 'Impossible de faire la copie de secours : rien n\'a été envoyé.');
              }
            }
            return push(remote).then(function (done) { return done ? { reload: false } : run(false, true); });
          }).catch(report);
        });
      },
      // Appel d'une Edge Function avec la session du compte -> { status, ok, body }.
      call: function (name, payload) {
        function send(access) { return http('POST', '/functions/v1/' + name, { token: access, body: payload }); }
        return serial(function () { return token(false); }).then(send).then(function (r) {
          if (r.status !== 401) return r;
          return serial(function () { return token(true); }).then(send);
        });
      },
      signIn: function (email, password) {
        return serial(function () {
          if (configError(config)) return { ok: false, error: 'Synchronisation non configurée.' };
          return http('POST', '/auth/v1/token?grant_type=password', { body: { email: email, password: password } }).then(function (r) {
            if (r.status === 400 || r.status === 401 || r.status === 422) return { ok: false, error: 'E-mail ou mot de passe refusé (ou e-mail non confirmé).' };
            if (!r.ok) throw serverError(r);
            var user = r.body && r.body.user;
            if (!user || !user.id) throw fail('error', 'Réponse de connexion inattendue.');
            var meta = readMeta();
            // Autre compte : les repères du précédent ne valent plus.
            if (meta.userId !== user.id) meta = { url: base };
            meta.userId = user.id;
            meta.email = user.email || email;
            writeMeta(keepSession(meta, r.body));
            set('idle');
            return { ok: true };
          }).catch(function (e) {
            return { ok: false, error: e.kind === 'offline' ? 'Pas de réponse : vérifie le réseau (ou le projet est en pause).' : e.message };
          });
        });
      },
      // Efface la session de cet appareil ; prévient Supabase si le réseau le permet. Les données restent.
      signOut: function () {
        return serial(function () {
          // Un jeton expiré serait refusé et la session resterait valable côté Supabase : le renouveler d'abord.
          return token(false).catch(function () { return ''; }).then(function (access) {
            forget(readMeta());
            set('idle');
            if (!access) return;
            return http('POST', '/auth/v1/logout?scope=local', { token: access }).then(function () {}, function () {});
          });
        });
      }
    };
  }

  var api = { META: META, configError: configError, monday: monday, canonical: canonical, fingerprint: fingerprint, decide: decide, create: create };
  root.SportSync = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
