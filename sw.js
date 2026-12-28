/* Usage hors ligne : le réseau d'abord (toujours la dernière version), le cache s'il ne répond pas.
   Seuls les fichiers de l'application sont gardés : les appels à Supabase et à Strava ne passent pas par ici. */
'use strict';

var CACHE = 'sportapp-fichiers-v1';
var DELAY = 4000;

// La liste des fichiers est lue dans index.html : rien à tenir à jour ici.
function filesOf(html) {
  var list = ['./', 'index.html', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
  var pattern = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^":]+)"/g, found;
  while ((found = pattern.exec(html))) list.push(found[1]);
  return list;
}

function precache() {
  return caches.open(CACHE).then(function (cache) {
    return fetch('index.html', { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('index.html introuvable');
      return response.text();
    }).then(function (html) {
      // Un fichier manquant n'empêche pas de garder les autres.
      return Promise.all(filesOf(html).map(function (url) {
        return cache.add(new Request(url, { cache: 'no-cache' })).catch(function () {});
      }));
    });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(precache().then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf('sportapp-') === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

function answer(request) {
  return caches.open(CACHE).then(function (cache) {
    var cached = function () {
      return cache.match(request, { ignoreSearch: true }).then(function (hit) {
        return hit || (request.mode === 'navigate' ? cache.match('index.html') : undefined);
      });
    };
    var network = fetch(request, { cache: 'no-cache' }).then(function (response) {
      // Pas d'adresse à paramètres (retour de Strava avec son code).
      if (response.ok && request.url.indexOf('?') === -1) cache.put(request, response.clone()).catch(function () {});
      return response;
    });
    // Réseau trop lent : servir le cache, sinon attendre quand même le réseau.
    var slow = new Promise(function (resolve) {
      setTimeout(function () { cached().then(function (hit) { if (hit) resolve(hit); }); }, DELAY);
    });
    return Promise.race([network, slow]).catch(function () {
      return cached().then(function (hit) { return hit || Response.error(); });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET' || request.url.indexOf(self.registration.scope) !== 0) return;
  event.respondWith(answer(request));
});
