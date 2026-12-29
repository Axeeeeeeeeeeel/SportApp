/* Identité : prénom, nom et photo, affichés dans l'en-tête et réglables depuis le Profil. */
(function (root) {
  'use strict';

  var App = root.App, Store = root.Store;
  var TAILLE = 192; // côté en pixels de la photo enregistrée
  var tentatives = {}; // une seule reprise automatique par identifiants
  var message = '';

  function texte(v) { return typeof v === 'string' ? v.trim() : ''; }

  // Seules une image intégrée ou une adresse https sont affichées.
  function photoValide(v) {
    return typeof v === 'string' && /^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/i.test(v) ? v : '';
  }

  function identite() {
    var p = Store.get().profile;
    return { firstName: texte(p.firstName), lastName: texte(p.lastName), photo: photoValide(p.photo) };
  }

  function cle() {
    var i = Store.get().intervals;
    return texte(i.apiKey) ? texte(i.athleteId) + '|' + texte(i.apiKey) : '';
  }

  // Avec la synchronisation, le nom et la photo sont ceux de la personne connectée : rien sans connexion.
  function connecte() { return !root.Account || root.Account.connected(); }

  function avatar(moi, classe) {
    if (moi.photo) {
      var img = App.el('img', classe);
      img.src = moi.photo;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      return img;
    }
    return App.el('span', classe, (moi.firstName.charAt(0) + moi.lastName.charAt(0)).toUpperCase());
  }

  function entete() {
    var box = root.document.getElementById('identity');
    if (!box) return;
    var moi = connecte() ? identite() : { firstName: '', lastName: '', photo: '' };
    var nom = (moi.firstName + ' ' + moi.lastName).trim();
    box.textContent = '';
    box.hidden = !nom && !moi.photo;
    if (box.hidden) return;
    box.appendChild(avatar(moi, 'avatar'));
    if (nom) box.appendChild(App.el('span', 'identity-name', nom));
  }

  // Reprend d'intervals.icu ; les champs absents là-bas ne sont pas effacés ici.
  function reprendre(automatique) {
    var demande = cle();
    if (!demande) return;
    var client;
    try { client = root.Intervals.create(Store.get().intervals); } catch (e) { return; }
    if (!client.identity) return;
    client.identity().then(function (r) {
      if (demande !== cle()) return; // déconnecté entre-temps
      var moi = identite();
      if (automatique && (moi.firstName || moi.lastName || moi.photo)) return;
      var recu = { firstName: texte(r.firstName), lastName: texte(r.lastName), photo: photoValide(r.photoUrl) };
      if (!recu.firstName && !recu.lastName && !recu.photo) {
        if (!automatique) { message = 'Aucun nom ni photo sur intervals.icu.'; App.refresh(); }
        return;
      }
      message = automatique ? '' : 'Repris d’intervals.icu.';
      Store.update(function (s) {
        Object.keys(recu).forEach(function (k) { if (recu[k]) s.profile[k] = recu[k]; });
      });
    }, function (e) {
      if (!automatique) { message = e && e.message || 'Lecture impossible.'; App.refresh(); }
    });
  }

  // Recadre au centre et réduit, pour tenir dans le stockage du navigateur.
  function chargerPhoto(fichier) {
    var lecteur = new root.FileReader();
    var illisible = function () { message = 'Image illisible : choisis une photo JPEG ou PNG.'; App.refresh(); };
    lecteur.onerror = illisible;
    lecteur.onload = function () {
      var image = new root.Image();
      image.onerror = illisible;
      image.onload = function () {
        var cote = Math.min(image.width, image.height);
        var toile = root.document.createElement('canvas');
        toile.width = toile.height = TAILLE;
        toile.getContext('2d').drawImage(image, (image.width - cote) / 2, (image.height - cote) / 2,
          cote, cote, 0, 0, TAILLE, TAILLE);
        var donnees = toile.toDataURL('image/jpeg', 0.85);
        message = '';
        Store.update(function (s) { s.profile.photo = donnees; });
      };
      image.src = lecteur.result;
    };
    lecteur.readAsDataURL(fichier);
  }

  function champ(id, label, valeur, cleProfil) {
    var box = App.el('div', 'field');
    var l = App.el('label', '', label);
    l.htmlFor = id;
    var input = App.el('input');
    input.id = id;
    input.type = 'text';
    input.value = valeur;
    input.addEventListener('change', function () {
      var saisi = input.value.trim();
      root.setTimeout(function () { Store.update(function (s) { s.profile[cleProfil] = saisi; }); }, 0);
    });
    box.appendChild(l);
    box.appendChild(input);
    return box;
  }

  function bouton(id, label, action) {
    var b = App.el('button', 'btn', label);
    b.id = id;
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  function carte() {
    var moi = identite();
    var card = App.el('section', 'card');
    card.appendChild(App.el('h2', 'card-title', 'Moi'));
    if (!connecte()) {
      var invite = App.el('p', 'meta', 'Ton nom et ta photo s’affichent une fois connecté et synchronisé. ');
      var lien = App.el('a', '', 'Se connecter');
      lien.href = '#compte';
      invite.appendChild(lien);
      card.appendChild(invite);
      return card;
    }
    var ligne = App.el('div', 'row');
    if (moi.photo || moi.firstName || moi.lastName) ligne.appendChild(avatar(moi, 'avatar large'));
    ligne.appendChild(champ('moi-prenom', 'Prénom', moi.firstName, 'firstName'));
    ligne.appendChild(champ('moi-nom', 'Nom', moi.lastName, 'lastName'));
    var photo = App.el('div', 'field');
    var label = App.el('label', '', 'Photo de profil');
    label.htmlFor = 'moi-photo';
    var fichier = App.el('input');
    fichier.id = 'moi-photo';
    fichier.type = 'file';
    fichier.accept = 'image/jpeg,image/png,image/webp';
    fichier.addEventListener('change', function () { if (fichier.files[0]) chargerPhoto(fichier.files[0]); });
    photo.appendChild(label);
    photo.appendChild(fichier);
    ligne.appendChild(photo);
    card.appendChild(ligne);

    var actions = App.el('div', 'row');
    if (cle()) actions.appendChild(bouton('moi-importer', 'Reprendre depuis intervals.icu', function () { reprendre(false); }));
    if (moi.photo) {
      actions.appendChild(bouton('moi-retirer', 'Retirer la photo', function () {
        Store.update(function (s) { s.profile.photo = ''; });
      }));
    }
    card.appendChild(actions);
    if (message) card.appendChild(App.el('p', 'meta', message));
    return card;
  }

  root.Identity = { card: carte, header: entete };

  App.onRefresh = function () {
    entete();
    var k = cle(), moi = identite();
    if (connecte() && k && !tentatives[k] && !moi.firstName && !moi.lastName && !moi.photo) {
      tentatives[k] = true;
      reprendre(true);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
