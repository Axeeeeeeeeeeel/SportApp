/* Installation et usage hors ligne. Ne fait rien en file:// ni en http (hors localhost). */
(function (root) {
  'use strict';

  var nav = root.navigator, location = root.location;
  var deferred = null; // invite d'installation proposée par le navigateur (Android, ordinateur)
  var installed = false;

  function secure() {
    return root.isSecureContext === true && /^https?:$/.test(location.protocol);
  }

  function standalone() {
    return installed || nav.standalone === true ||
      !!(root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);
  }

  function redraw() {
    // Seul l'écran Sauvegarde affiche cet état : ne pas interrompre une saisie ailleurs.
    if (location.hash === '#sauvegarde' && root.App) root.App.refresh();
  }

  root.PWA = {
    // 'installee' | 'fichier' | 'http' | 'installable' | 'disponible'
    status: function () {
      if (standalone()) return { state: 'installee' };
      if (location.protocol === 'file:') return { state: 'fichier' };
      if (!secure()) return { state: 'http' };
      return { state: deferred ? 'installable' : 'disponible' };
    },
    install: function () {
      if (!deferred) return;
      var prompt = deferred;
      deferred = null;
      prompt.prompt();
      redraw();
    }
  };

  // Nom court sous l'icône de l'écran d'accueil iOS (sinon le titre complet, tronqué).
  if (root.document) {
    var meta = root.document.createElement('meta');
    meta.name = 'apple-mobile-web-app-title';
    meta.content = 'Entraînement';
    root.document.head.appendChild(meta);
  }

  if (!secure()) return;

  root.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    redraw();
  });
  root.addEventListener('appinstalled', function () {
    installed = true;
    deferred = null;
    redraw();
  });

  if (nav.serviceWorker) {
    nav.serviceWorker.register('sw.js').catch(function () { /* l'application marche sans */ });
  }
  // Demande au navigateur de ne pas effacer les données quand la place manque.
  if (nav.storage && nav.storage.persist) nav.storage.persist().catch(function () {});
})(typeof window !== 'undefined' ? window : globalThis);
