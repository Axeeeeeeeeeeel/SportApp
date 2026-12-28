/* Paramètres > Sauvegarde : exporter, restaurer, installer sur le téléphone. */
(function (root) {
  'use strict';

  var App = root.App, Store = root.Store, Backup = root.Backup;
  var pending = null;   // fichier lu et contrôlé, en attente de confirmation
  var undoing = false;  // confirmation du retour en arrière
  var message = '';
  var problem = '';

  // iPhone et iPad (ce dernier se présente comme un Mac tactile).
  var IOS = /iPhone|iPad|iPod/.test(root.navigator.userAgent) ||
    (/Mac/.test(root.navigator.userAgent) && root.navigator.maxTouchPoints > 1);

  function storage() {
    try { return root.localStorage; } catch (e) { return null; }
  }

  function button(id, label, className, onClick) {
    var b = App.el('button', 'btn' + (className ? ' ' + className : ''), label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function card(title) {
    var c = App.el('section', 'card backup-card');
    c.appendChild(App.el('h2', 'card-title', title));
    return c;
  }

  function actions(list) {
    var row = App.el('div', 'row backup-actions');
    list.forEach(function (b) { row.appendChild(b); });
    return row;
  }

  function say(text, error) {
    message = error ? '' : text;
    problem = error ? text : '';
    App.refresh();
  }

  function exportText() {
    return JSON.stringify(Backup.create(Store.get()), null, 1);
  }

  function download() {
    var url = root.URL.createObjectURL(new root.Blob([exportText()], { type: 'application/json' }));
    var link = App.el('a');
    link.href = url;
    link.download = Backup.filename();
    root.document.body.appendChild(link);
    link.click();
    link.remove();
    root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 30000);
    say('Fichier demandé au navigateur : vérifie qu\'il est bien dans tes téléchargements.');
  }

  // Sur téléphone, envoyer le fichier (messagerie, drive…) est souvent plus simple que de le retrouver.
  function shareFile() {
    var nav = root.navigator;
    if (!nav.share || !nav.canShare || !root.File) return null;
    var file = new root.File([exportText()], Backup.filename(), { type: 'application/json' });
    return nav.canShare({ files: [file] }) ? file : null;
  }

  function exportCard() {
    var c = card('Sauvegarder');
    c.appendChild(App.el('p', '', 'Tes données ne sont que dans ce navigateur. Exporte-les de temps en temps, et avant de changer d\'appareil.'));
    c.appendChild(App.el('p', 'meta', 'La clé API intervals.icu n\'est pas dans le fichier. Le reste y est en clair (nom, photo, séances, courses) : garde-le pour toi.'));
    var file = shareFile();
    // Sur iPhone, la feuille de partage est la voie fiable, surtout dans l'application installée.
    var shareFirst = IOS && !!file;
    var list = [button('backup-export', 'Télécharger la sauvegarde', shareFirst ? '' : 'primary', download)];
    if (file) {
      list[shareFirst ? 'unshift' : 'push'](button('backup-share', shareFirst ? 'Enregistrer ou envoyer…' : 'Envoyer le fichier…', shareFirst ? 'primary' : '', function () {
        root.navigator.share({ files: [file] }).catch(function (e) {
          if (!e || e.name !== 'AbortError') say('Envoi impossible : utilise le téléchargement.', true);
        });
      }));
    }
    c.appendChild(actions(list));
    if (shareFirst) c.appendChild(App.el('p', 'meta', 'Choisis « Enregistrer dans Fichiers » pour garder le fichier.'));
    return c;
  }

  function choose(file) {
    pending = null;
    undoing = false;
    if (file.size > 20 * 1000 * 1000) return say('Fichier trop gros pour être une sauvegarde.', true);
    var reader = new root.FileReader();
    reader.onerror = function () { say('Lecture du fichier impossible.', true); };
    reader.onload = function () {
      var result = Backup.parse(String(reader.result));
      if (!result.ok) return say(result.error, true);
      pending = result;
      say('');
    };
    reader.readAsText(file);
  }

  function apply(data) {
    var store = storage();
    var result = store ? Backup.restore(store, data, Store.get()) : { ok: false, error: 'Stockage du navigateur bloqué : rien n\'a été modifié.' };
    pending = null;
    undoing = false;
    if (!result.ok) return say(result.error, true);
    // Recharger : l'application repart des données restaurées, sans les réécraser avec celles en mémoire.
    root.location.reload();
  }

  function describe(result) {
    var s = result.summary;
    var date = result.exportedAt
      ? result.exportedAt.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'date inconnue';
    var box = App.el('div');
    box.appendChild(App.el('p', '', 'Sauvegarde du ' + date + (s.name ? ' (' + s.name + ')' : '') + '.'));
    var list = App.el('ul');
    [['Courses', s.races], ['Séances perso', s.workouts], ['Charges de renfo', s.strength],
      ['Suivis personnalisés', s.widgets], ['Semaines d\'historique', s.weeks]].forEach(function (row) {
      list.appendChild(App.el('li', '', row[0] + ' : ' + row[1]));
    });
    box.appendChild(list);
    return box;
  }

  function restoreCard() {
    var c = card('Restaurer');
    var field = App.el('div', 'field');
    var label = App.el('label', '', 'Fichier de sauvegarde (.json)');
    label.htmlFor = 'backup-file';
    var input = App.el('input');
    input.type = 'file';
    input.id = 'backup-file';
    // Pas de filtre « accept » : iOS peut griser un .json valable ; le contenu est contrôlé après.
    input.addEventListener('change', function () { if (input.files[0]) choose(input.files[0]); });
    field.appendChild(label);
    field.appendChild(input);
    c.appendChild(field);
    if (IOS) c.appendChild(App.el('p', 'meta', 'Choisis « Choisir le fichier » : ta sauvegarde est dans Fichiers (iCloud Drive, ou Téléchargements).'));

    if (pending) {
      var confirm = App.el('div', 'backup-confirm');
      confirm.appendChild(describe(pending));
      confirm.appendChild(App.el('p', 'warn', 'Restaurer remplace toutes les données de cet appareil. Une copie de secours est faite juste avant ; la clé API d\'ici est conservée.'));
      confirm.appendChild(actions([
        button('backup-confirm', 'Remplacer mes données', 'primary', function () { apply(pending.data); }),
        button('backup-cancel', 'Annuler', '', function () { pending = null; say(''); })
      ]));
      c.appendChild(confirm);
    }

    var previous = storage() && Backup.safety(storage());
    if (previous && !pending) {
      var undo = App.el('div', 'backup-undo');
      if (undoing) {
        undo.appendChild(describe(previous));
        undo.appendChild(App.el('p', 'warn', 'Les données actuelles deviendront à leur tour la copie de secours.'));
        undo.appendChild(actions([
          button('backup-undo-confirm', 'Revenir à cette copie', 'primary', function () { apply(previous.data); }),
          button('backup-undo-cancel', 'Annuler', '', function () { undoing = false; say(''); })
        ]));
      } else {
        undo.appendChild(actions([button('backup-undo', 'Revenir aux données d\'avant la restauration', '', function () {
          undoing = true;
          say('');
        })]));
      }
      c.appendChild(undo);
    }
    return c;
  }

  function phoneCard() {
    var c = card('Sur téléphone');
    var pwa = root.PWA ? root.PWA.status() : { state: 'fichier' };
    if (pwa.state === 'installee') {
      c.appendChild(App.el('p', '', 'L\'application est installée. Importe ta sauvegarde ici : ses données sont séparées de celles du navigateur sur certains téléphones.'));
    } else if (pwa.state === 'fichier') {
      c.appendChild(App.el('p', '', 'Ouverte depuis un fichier, l\'application ne peut pas s\'installer : il faut la servir en https. Les options sont décrites dans le fichier telephone.md.'));
    } else if (pwa.state === 'http') {
      c.appendChild(App.el('p', '', 'Cette adresse n\'est pas en https : ni installation ni usage hors ligne. Voir telephone.md.'));
    } else {
      c.appendChild(App.el('p', '', IOS
        ? 'Sur iPhone : ouvre cette page dans Safari, touche Partager puis « Sur l\'écran d\'accueil ». Importe ta sauvegarde dans l\'application ainsi ajoutée, pas dans Safari : leurs données sont séparées.'
        : 'Sur iPhone : dans Safari, Partager puis « Sur l\'écran d\'accueil ». Sur Android : menu du navigateur puis « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».'));
      c.appendChild(App.el('p', 'meta', 'Ensuite, ouvre l\'application installée et restaure ta sauvegarde. La clé API intervals.icu se saisit à nouveau sur le téléphone.'));
      if (pwa.state === 'installable') {
        c.appendChild(actions([button('backup-install', 'Installer l\'application', 'primary', function () { root.PWA.install(); })]));
      }
    }
    return c;
  }

  function render(container) {
    var status = App.el('p', problem ? 'card backup-status warn' : 'card backup-status', problem || message);
    status.setAttribute('role', problem ? 'alert' : 'status');
    if (problem || message) container.appendChild(status);
    container.appendChild(exportCard());
    container.appendChild(restoreCard());
    container.appendChild(phoneCard());
  }

  App.registerView({ id: 'sauvegarde', title: 'Sauvegarde', parent: 'profil', order: 6.2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
