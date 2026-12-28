/* Paramètres > Compte : connexion et synchronisation. Absent tant que sync-config.js est vide. */
(function (root) {
  'use strict';

  var App = root.App, Store = root.Store, Sync = root.SportSync;
  if (!App || !Sync) return;
  var config = root.SPORT_SYNC_CONFIG || {};
  var problem = Sync.configError(config);
  if (problem === 'absente') return;

  var doc = root.document;
  var storage = null;
  try { storage = root.localStorage; } catch (e) { /* stockage bloqué */ }
  var engine = !problem && storage && root.fetch ? Sync.create({
    config: config, storage: storage, fetch: function (url, options) { return root.fetch(url, options); },
    getState: function () { return Store.get(); }
  }) : null;

  var email = '', formError = '', busy = false;

  // Pour l'en-tête et le Profil : connecté, et les données de l'appareil déjà rattachées à ce compte.
  if (engine) root.Account = {
    connected: function () { var s = engine.status(); return s.signedIn && s.lastSync > 0; },
    signedIn: function () { return engine.status().signedIn; },
    call: function (name, payload) { return engine.call(name, payload); }
  };

  function typing() {
    var a = doc.activeElement;
    return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox';
  }

  // Remplacer les données recharge la page : pas pendant une saisie ni une séance de renfo guidée.
  function mayApply() {
    return !typing() && !/^#renfo/.test(root.location.hash);
  }

  function after(result) {
    if (result && result.reload) root.location.reload();
    return result;
  }

  function sync() {
    return engine.sync({ mayApply: mayApply }).then(after);
  }

  function button(id, label, className, onClick) {
    var b = App.el('button', 'btn' + (className ? ' ' + className : ''), label);
    b.type = 'button';
    b.id = id;
    b.disabled = busy;
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function card(title) {
    var c = App.el('section', 'card account-card');
    c.appendChild(App.el('h2', 'card-title', title));
    return c;
  }

  function row(list) {
    var r = App.el('div', 'row account-actions');
    list.forEach(function (b) { r.appendChild(b); });
    return r;
  }

  function when(ms) {
    return new Date(ms).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function field(id, label, type, autocomplete) {
    var box = App.el('div', 'field');
    var l = App.el('label', '', label);
    l.htmlFor = id;
    var input = App.el('input');
    input.id = id;
    input.type = type;
    input.required = true;
    input.setAttribute('autocomplete', autocomplete);
    box.appendChild(l);
    box.appendChild(input);
    return { box: box, input: input };
  }

  function loginCard(status) {
    var c = card('Se connecter');
    c.appendChild(App.el('p', '', 'Connecte-toi pour retrouver les mêmes données sur ton PC et ton téléphone. Sans connexion, l\'application marche comme avant.'));
    var form = App.el('form', 'account-form');
    var mail = field('account-email', 'E-mail', 'email', 'username');
    var pass = field('account-password', 'Mot de passe', 'password', 'current-password');
    mail.input.value = email;
    mail.input.addEventListener('input', function () { email = mail.input.value; });
    var submit = button('account-login', busy ? 'Connexion…' : 'Se connecter', 'primary');
    submit.type = 'submit';
    form.appendChild(mail.box);
    form.appendChild(pass.box);
    form.appendChild(row([submit]));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var password = pass.input.value;
      busy = true;
      formError = '';
      App.refresh();
      engine.signIn(email.trim(), password).then(function (result) {
        busy = false;
        formError = result.ok ? '' : result.error;
        App.refresh();
        if (result.ok) sync();
      });
    });
    c.appendChild(form);
    var error = formError || status.message;
    if (error) {
      var p = App.el('p', 'warn', error);
      p.setAttribute('role', 'alert');
      c.appendChild(p);
    }
    return c;
  }

  function choose(choice) {
    busy = true;
    App.refresh();
    engine.choose(choice).then(function (result) {
      busy = false;
      after(result);
      App.refresh();
    });
  }

  function counts(data) {
    function n(k) { return (data[k] || []).length; }
    return n('races') + ' course(s), ' + n('workouts') + ' séance(s) perso, ' + n('strengthLog') + ' charge(s), ' +
      Object.keys(data.history || {}).length + ' semaine(s) d\'historique';
  }

  function choiceCard(status) {
    var c = card('À toi de choisir');
    var remote = status.remote;
    var intro = {
      'first-empty': 'Ton compte ne contient encore rien. Envoie les données de cet appareil seulement si ce sont les bonnes (sur un appareil neuf, synchronise d\'abord l\'autre).',
      gone: 'Les données du compte ont disparu depuis la dernière synchronisation.',
      first: 'Première synchronisation : cet appareil et ton compte ont des données différentes.',
      conflict: 'Les données ont changé à la fois ici et sur ton compte.'
    }[status.reason];
    c.appendChild(App.el('p', '', intro));
    var list = App.el('ul');
    list.appendChild(App.el('li', '', 'Cet appareil : ' + counts(Store.get())));
    if (remote) {
      var date = Date.parse(remote.updatedAt);
      list.appendChild(App.el('li', '', 'Compte' + (date ? ' (' + when(date) + ')' : '') + ' : ' + counts(remote.data)));
    }
    c.appendChild(list);
    if (remote) c.appendChild(App.el('p', 'warn', 'La version que tu ne gardes pas reste sur cet appareil en copie de secours (onglet Sauvegarde). Elle remplace la copie précédente.'));
    var buttons = [button('account-keep-local', remote ? 'Garder cet appareil' : 'Envoyer les données de cet appareil', '', function () { choose('local'); })];
    if (remote) buttons.unshift(button('account-keep-remote', 'Prendre le compte', '', function () { choose('remote'); }));
    c.appendChild(row(buttons));
    return c;
  }

  var LABELS = {
    idle: 'En attente.', syncing: 'Synchronisation…', synced: 'À jour.', offline: 'Hors ligne.',
    error: 'Erreur.', choose: 'Un choix t\'attend.', 'remote-newer': 'Une version plus récente est sur ton compte.'
  };

  function accountCard(status) {
    var c = card('Mon compte');
    c.appendChild(App.el('p', '', 'Connecté : ' + status.email));
    var line = App.el('p', status.state === 'error' ? 'warn' : '', status.message || LABELS[status.state]);
    line.id = 'account-state';
    line.setAttribute('role', 'status');
    c.appendChild(line);
    if (status.lastSync) c.appendChild(App.el('p', 'meta', 'Dernière synchronisation : ' + when(status.lastSync)));
    var buttons = [];
    if (status.state !== 'choose') {
      buttons.push(button('account-sync', status.state === 'remote-newer' ? 'Récupérer maintenant' : 'Synchroniser', 'primary', function () {
        engine.sync({ mayApply: true }).then(after);
      }));
    }
    buttons.push(button('account-logout', 'Se déconnecter', '', function () {
      engine.signOut().then(function () { App.refresh(); });
    }));
    c.appendChild(row(buttons));
    c.appendChild(App.el('p', 'meta', 'Les données Strava ne sont ni envoyées ni synchronisées : chaque appareil les lit directement. Se déconnecter ne supprime aucune donnée, ni ici ni sur le compte.'));
    return c;
  }

  function render(container) {
    if (!engine) {
      var c = card('Compte');
      c.appendChild(App.el('p', 'warn', problem || 'Ce navigateur ne permet pas la synchronisation.'));
      container.appendChild(c);
      return;
    }
    var status = engine.status();
    if (!status.signedIn) { container.appendChild(loginCard(status)); return; }
    if (status.state === 'choose') container.appendChild(choiceCard(status));
    container.appendChild(accountCard(status));
  }

  App.registerView({ id: 'compte', title: 'Compte', parent: 'profil', order: 6.3, render: render });
  if (!engine) return;

  // Rappel discret sous le titre quand une action est attendue.
  var banner = App.el('a', 'account-banner');
  banner.href = '#compte';
  banner.hidden = true;
  var header = doc.querySelector('.header-inner');
  if (header) header.appendChild(banner);

  function showStatus() {
    var status = engine.status();
    var text = status.state === 'choose' ? 'Synchronisation : un choix t\'attend'
      : status.state === 'remote-newer' ? 'Une version plus récente est sur ton compte'
        : !status.signedIn && status.message ? status.message : '';
    banner.textContent = text;
    banner.hidden = !text;
    if (root.Identity && root.Identity.header) root.Identity.header();
    // Ne pas effacer un formulaire en cours de saisie.
    if (root.location.hash === '#compte' && !typing()) App.refresh();
  }
  engine.onChange(showStatus);

  function resume() {
    if (engine.status().signedIn && doc.visibilityState !== 'hidden') sync();
  }
  root.setTimeout(resume, 0); // après App.start()
  doc.addEventListener('visibilitychange', function () {
    if (doc.visibilityState === 'hidden') { if (engine.dirty()) sync(); }
    else resume();
  });
  root.addEventListener('online', resume);
  // core.js ne prévient pas des changements : on regarde régulièrement s'il y a quelque chose à envoyer.
  root.setInterval(function () {
    var status = engine.status();
    if (!status.signedIn || status.state === 'choose' || doc.visibilityState === 'hidden') return;
    if (status.state === 'offline' || engine.dirty()) sync();
  }, 15000);
})(typeof window !== 'undefined' ? window : globalThis);
