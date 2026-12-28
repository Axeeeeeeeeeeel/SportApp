/* Navigation sur téléphone : quatre onglets en bas et un menu (☰) vers toutes les pages.
   Chargé après les vues et avant App.start(). Sur grand écran, style : nav.css masque tout. */
(function (root) {
  'use strict';

  var App = root.App, doc = root.document;
  if (!App || !doc) return;

  var el = App.el;
  var MAIN = [ // id, tracé de l'icône (24 × 24)
    ['semaine', 'M4 6h16M4 12h16M4 18h10'],
    ['calendrier', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
    ['suivi', 'M4 20V4M4 20h16M7 15l4-5 3 3 5-6'],
    ['renfo', 'M3 10v4M6 7v10M6 12h12M18 7v10M21 10v4']
  ];

  function icon(path) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = doc.createElementNS(ns, 'path');
    p.setAttribute('d', path);
    svg.appendChild(p);
    return svg;
  }

  var burger = el('button', 'nav-burger');
  burger.type = 'button';
  burger.setAttribute('aria-label', 'Menu');
  burger.setAttribute('aria-controls', 'nav-menu');
  burger.appendChild(icon('M4 6h16M4 12h16M4 18h16'));

  var menu = el('nav', 'nav-menu');
  menu.id = 'nav-menu';
  menu.setAttribute('aria-label', 'Toutes les pages');

  var backdrop = el('div', 'nav-backdrop');
  var bottom = el('nav', 'nav-bottom');
  bottom.setAttribute('aria-label', 'Onglets principaux');

  function open(yes) {
    menu.hidden = backdrop.hidden = !yes;
    burger.setAttribute('aria-expanded', String(yes));
  }

  function link(view, label, current, cls) {
    var a = el('a', cls, label);
    a.href = '#' + view.id;
    if (view.id === current) a.setAttribute('aria-current', 'page');
    a.addEventListener('click', function () { open(false); });
    return a;
  }

  function draw() {
    var views = App.views();
    var id = root.location.hash.slice(1);
    var view = views.filter(function (v) { return v.id === id; })[0] || views[0];
    if (!view) return;
    var top = view.parent || view.id;

    menu.textContent = '';
    views.filter(function (v) { return !v.parent; }).forEach(function (parent) {
      var group = el('div', 'nav-group');
      group.appendChild(link(parent, parent.title, view.id, 'nav-title'));
      var children = views.filter(function (v) { return v.parent === parent.id; });
      if (children.length) {
        [parent].concat(children).forEach(function (v) {
          group.appendChild(link(v, v.parent ? v.title : v.sub || v.title, view.id, 'nav-sub'));
        });
      }
      menu.appendChild(group);
    });

    bottom.textContent = '';
    MAIN.forEach(function (entry) {
      var target = views.filter(function (v) { return v.id === entry[0]; })[0];
      if (!target) return;
      var a = link(target, '', view.id, top === target.id ? 'active' : '');
      a.appendChild(icon(entry[1]));
      a.appendChild(el('span', '', target.title));
      bottom.appendChild(a);
    });
  }

  burger.addEventListener('click', function () { open(menu.hidden); });
  backdrop.addEventListener('click', function () { open(false); });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { open(false); burger.focus(); }
  });

  var header = doc.querySelector('.header-inner');
  header.insertBefore(burger, header.firstChild);
  doc.body.appendChild(backdrop);
  doc.body.appendChild(menu);
  doc.body.appendChild(bottom);
  open(false);

  // App.start() écoute hashchange avec App.refresh : remplacé ici avant son appel.
  var refresh = App.refresh;
  App.refresh = function () { refresh.apply(App, arguments); draw(); };
})(typeof window !== 'undefined' ? window : globalThis);
