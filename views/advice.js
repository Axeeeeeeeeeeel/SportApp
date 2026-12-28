/* Onglet « Conseils » : affiche le contenu de advice-data.js. */
(function () {
  'use strict';

  // Niveaux du plus solide au moins solide.
  var LEVELS = [
    ['fort', 'advice-fort', 'Fort', 'résultats solides et concordants, ou consensus officiel.'],
    ['modéré', 'advice-modere', 'Modéré', 'des méta-analyses ou de grandes études, avec des limites.'],
    ['faible', 'advice-faible', 'Faible', 'études petites, courtes, indirectes ou éloignées de ton cas.'],
    ['avis d\'experts', 'advice-experts', 'Avis d’experts', 'pratique ou opinion de spécialistes, peu ou pas testée.'],
    ['non sourcé', 'advice-none', 'Choix pratique, non sourcé', 'aucune source lue ne le soutient.']
  ];

  // Les dépliants ouverts le restent quand App.refresh() reconstruit la vue.
  var open = {};

  function el(tag, cls, text) { return App.el(tag, cls, text); }

  function badge(level) {
    var found = LEVELS.filter(function (l) { return l[0] === level; })[0] || LEVELS[LEVELS.length - 1];
    var label = found[0] === 'non sourcé' || found[0] === 'avis d\'experts' ? found[2] : 'Preuve : ' + found[2].toLowerCase();
    return el('span', 'advice-badge ' + found[1], label);
  }

  function details(key, summary) {
    var box = el('details', 'advice-details');
    if (open[key]) box.open = true;
    box.addEventListener('toggle', function () { open[key] = box.open; });
    var head = el('summary', '', summary);
    head.id = 'advice-sum-' + key;
    box.appendChild(head);
    return box;
  }

  function readLabel(source) {
    return source.read === 'résumé' ? 'lu : résumé seul' : 'lu : résumé et extraits du texte';
  }

  function sourceEntry(source) {
    var li = el('li', 'advice-source');
    var link = el('a', '', source.title);
    link.href = source.url;
    link.target = '_blank';
    link.rel = 'noopener';
    li.appendChild(link);
    li.appendChild(el('div', 'advice-small', source.authors + ' — ' + source.journal + ', ' + source.year));
    li.appendChild(el('div', 'advice-small', source.type + '. Population : ' + source.population + '.'));
    li.appendChild(el('div', 'advice-small advice-read', readLabel(source)));
    return li;
  }

  function renderItem(data, item, key) {
    var li = el('li', 'advice-item');
    li.appendChild(badge(item.level));
    li.appendChild(el('p', 'advice-text', item.text));
    li.appendChild(el('p', 'advice-why', item.why));
    if (item.sources.length) {
      var summaryOnly = item.sources.filter(function (id) { return data.sources[id].read === 'résumé'; }).length;
      var count = item.sources.length;
      var note = !summaryOnly ? 'résumé et extraits' : summaryOnly === count ? 'résumé seul' : summaryOnly + ' en résumé seul';
      var box = details(key, (count > 1 ? count + ' sources' : '1 source') + ' (' + note + ')');
      var list = el('ul', 'advice-sources');
      item.sources.forEach(function (id) { list.appendChild(sourceEntry(data.sources[id])); });
      box.appendChild(list);
      li.appendChild(box);
    }
    return li;
  }

  // Défile sans toucher à location.hash, réservé aux onglets.
  function goTo(id) {
    var target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }

  function jumpButton(id, label, targetId, cls) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', function () { goTo(targetId); });
    return b;
  }

  function render(container) {
    var data = window.SPORT_ADVICE;
    if (!data) {
      container.appendChild(el('p', 'warn', 'Les conseils n’ont pas pu être chargés.'));
      return;
    }
    var root = el('div', 'advice-page');

    var banner = el('div', 'card advice-banner');
    banner.setAttribute('role', 'note');
    banner.appendChild(el('strong', '', 'Ce ne sont pas des avis médicaux.'));
    banner.appendChild(el('p', '', 'Une douleur qui persiste, ou une douleur sur l’os à un endroit précis : consulte.'));
    banner.appendChild(el('p', '', 'Aucune source retenue ne porte sur des athlètes combinant trail et vélo à environ 12 h par semaine : adapte avec prudence.'));
    var parts = data.checked.split('-');
    banner.appendChild(el('p', 'advice-small', 'Sources vérifiées le ' + parts[2] + '/' + parts[1] + '/' + parts[0] + '.'));
    root.appendChild(banner);

    var legend = details('levels', 'Que veulent dire les niveaux de preuve ?');
    var levels = el('ul', 'advice-levels');
    LEVELS.forEach(function (l) {
      var li = el('li');
      li.appendChild(badge(l[0]));
      li.appendChild(el('span', '', ' ' + l[3]));
      levels.appendChild(li);
    });
    legend.appendChild(levels);
    legend.appendChild(el('p', 'advice-small', 'Ces niveaux sont un jugement du rédacteur, pas une cotation scientifique officielle.'));
    var legendCard = el('div', 'card');
    legendCard.appendChild(legend);
    root.appendChild(legendCard);

    var toc = el('nav', 'card advice-toc');
    toc.id = 'advice-toc';
    toc.tabIndex = -1;
    toc.setAttribute('aria-label', 'Sommaire des conseils');
    toc.appendChild(el('h2', 'card-title', 'Sommaire'));
    var buttons = el('div', 'advice-toc-list');
    data.topics.forEach(function (t) {
      buttons.appendChild(jumpButton('advice-go-' + t.id, t.title, 'advice-' + t.id, 'advice-toc-btn'));
    });
    toc.appendChild(buttons);
    root.appendChild(toc);

    data.topics.forEach(function (t) {
      var section = el('section', 'card advice-topic');
      var title = el('h2', 'card-title', t.title);
      title.id = 'advice-' + t.id;
      title.tabIndex = -1;
      section.appendChild(title);
      if (t.intro) section.appendChild(el('p', 'advice-intro', t.intro));
      var list = el('ul', 'advice-list');
      t.items.forEach(function (item, i) { list.appendChild(renderItem(data, item, t.id + '-' + i)); });
      section.appendChild(list);
      section.appendChild(jumpButton('advice-back-' + t.id, 'Retour au sommaire', 'advice-toc', 'advice-back'));
      root.appendChild(section);
    });

    container.appendChild(root);
  }

  App.registerView({ id: 'conseils', title: 'Conseils', order: 5, render: render });
})();
