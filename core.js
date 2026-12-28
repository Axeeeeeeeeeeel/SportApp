/* Socle commun : état persistant, registre des onglets, petits utilitaires. */
(function (root) {
  'use strict';

  var KEY = 'sportapp.v2';
  var OLD_KEY = 'sportapp.v1';

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  function defaults() {
    return {
      settings: { orientation: 'mixte', type: 'dur', hours: 12, restDay: 0, renfoDays: [2, 3] },
      profile: { fcSeuil: '', ftp: '', allure10k: '', firstName: '', lastName: '', photo: '' },
      week: { daily: {}, bricks: {}, done: {}, sport: {}, added: {} },
      customBricks: [],
      renfoTemplates: [],
      workouts: [],
      widgets: [],     // « Suivi personnalisé »
      preferences: {}, // questionnaire « Personnalisation des séances »
      customWeeks: {}, // lundi -> semaine composée à la main (« Ma semaine »)
      races: [],       // courses du calendrier
      strengthLog: [], // charges soulevées à la salle
      records: [],     // records saisis à la main
      injury: null,    // blessure en cours : { blocked: [sports], since, note }
      weekStart: '',   // lundi (AAAA-MM-JJ) de la semaine affichée, dont `settings` et `week` sont le contenu
      history: {}      // lundi -> { settings, week, sessions }
    };
  }

  function iso(date) {
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate());
  }

  // Midi local : insensible aux changements d'heure.
  function parseDay(text) {
    var p = String(text).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
  }

  function addDays(day, n) {
    var d = parseDay(day);
    d.setDate(d.getDate() + n);
    return iso(d);
  }

  function mondayOf(day) {
    var d = day ? parseDay(day) : new Date();
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return iso(d);
  }

  function copy(v) { return JSON.parse(JSON.stringify(v)); }

  function hasContent(week) {
    return ['daily', 'bricks', 'done', 'sport', 'added'].some(function (k) { return Object.keys(week[k] || {}).length; });
  }

  // Les semaines passées simplement feuilletées ne sont pas gardées.
  function worthKeeping(s) {
    return s.weekStart >= mondayOf() || !!s.history[s.weekStart] || hasContent(s.week);
  }

  function switchWeek(s, monday) {
    if (s.weekStart === monday) return;
    if (worthKeeping(s)) {
      var old = s.history[s.weekStart] || {};
      s.history[s.weekStart] = { settings: copy(s.settings), week: copy(s.week), sessions: old.sessions || [] };
    }
    var target = s.history[monday];
    s.weekStart = monday;
    if (isObject(target)) {
      s.settings = merge(defaults().settings, copy(target.settings || {}));
      s.week = merge(defaults().week, copy(target.week || {}));
    } else {
      s.week = defaults().week; // les réglages sont repris de la semaine quittée
    }
  }

  // Complète `saved` avec les valeurs par défaut, en ignorant les types inattendus.
  function merge(base, saved) {
    if (!isObject(saved)) return base;
    Object.keys(base).forEach(function (k) {
      var b = base[k], s = saved[k];
      if (s === undefined || s === null) return;
      if (Array.isArray(b)) { if (Array.isArray(s)) base[k] = s; }
      else if (isObject(b)) {
        if (isObject(s)) base[k] = Object.keys(b).length ? merge(b, s) : s;
      } else if (typeof b === typeof s) base[k] = s;
    });
    return base;
  }

  function readKey(key) {
    try { return JSON.parse(root.localStorage.getItem(key)); } catch (e) { return null; }
  }

  // Reprend les réglages, le profil et les renfos composés de la première version.
  function migrate(old) {
    var s = defaults();
    if (!isObject(old)) return s;
    merge(s.settings, old);
    merge(s.profile, old.profile);
    merge(s.week, old);
    return s;
  }

  var state = (function () {
    var saved = readKey(KEY);
    return saved ? merge(defaults(), saved) : migrate(readKey(OLD_KEY));
  })();

  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* utilisable sans sauvegarde */ }
  }

  // intervals.icu n'est plus utilisé : sa clé est effacée du navigateur.
  var stored = readKey(KEY);
  if (stored && stored.intervals) { delete state.intervals; save(); }
  var oldest = readKey(OLD_KEY);
  if (oldest && oldest.intervals) {
    delete oldest.intervals;
    try { root.localStorage.setItem(OLD_KEY, JSON.stringify(oldest)); } catch (e) { /* stockage bloqué */ }
  }

  // À l'ouverture, on arrive toujours sur la semaine en cours.
  if (!state.weekStart) state.weekStart = mondayOf();
  else if (state.weekStart !== mondayOf()) { switchWeek(state, mondayOf()); save(); }

  var views = [];
  var current = null;

  var Store = {
    get: function () { return state; },
    // Modifie l'état, sauvegarde et réaffiche l'onglet courant.
    update: function (fn) {
      var monday = state.weekStart, before = JSON.stringify(state.settings);
      fn(state);
      if (state.weekStart === monday && !state.history[monday] && JSON.stringify(state.settings) !== before) {
        state.history[monday] = { settings: copy(state.settings), week: copy(state.week), sessions: [] };
      }
      save();
      App.refresh();
    },
    // Sauvegarde sans réafficher (saisie en cours).
    save: function (fn) { if (fn) fn(state); save(); },
    allBricks: function () {
      var base = root.SPORT_DATA ? root.SPORT_DATA.bricks : [];
      return base.concat(state.customBricks);
    },
    mondayOf: mondayOf,
    addDays: addDays,
    selectWeek: function (monday) {
      Store.update(function (s) { switchWeek(s, mondayOf(monday)); });
    },
    // Mémorise les séances prévues de la semaine affichée, sans réafficher :
    // [{ id, day: 0-6, sport: 'velo'|'trail'|'renfo', minutes, flexible, manual }]
    saveSessions: function (sessions) {
      if (!worthKeeping(state)) return;
      state.history[state.weekStart] = { settings: copy(state.settings), week: copy(state.week), sessions: copy(sessions) };
      save();
    },
    brick: function (id) {
      return Store.allBricks().filter(function (b) { return b.id === id; })[0];
    },
    newId: function (prefix) {
      return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }
  };

  function el(tag, className, text) {
    var node = root.document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatMinutes(min) {
    var total = Math.round(min);
    var h = Math.floor(total / 60), m = total % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }

  var App = {
    // view = { id, title, order, render(container), parent?, sub? }
    // `parent` : id d'un onglet principal, la vue devient son sous-onglet. `sub` : libellé du sous-onglet principal.
    registerView: function (view) {
      views.push(view);
      views.sort(function (a, b) { return a.order - b.order; });
    },
    views: function () { return views.slice(); },
    show: function (id) {
      if (root.location.hash !== '#' + id) root.location.hash = id;
      else App.refresh();
    },
    refresh: function () {
      var doc = root.document;
      var nav = doc.getElementById('tabs');
      var main = doc.getElementById('view');
      if (!nav || !main || !views.length) return;
      var id = root.location.hash.slice(1);
      var view = views.filter(function (v) { return v.id === id; })[0] || views[0];
      var sameView = current === view.id;
      var focused = sameView && doc.activeElement ? doc.activeElement.id : '';
      var scroll = root.scrollY;
      current = view.id;

      var topId = view.parent || view.id;
      function tab(v, label, active) {
        var link = el('a', 'tab' + (active ? ' active' : ''), label);
        link.href = '#' + v.id;
        if (v === view) link.setAttribute('aria-current', 'page');
        return link;
      }
      nav.textContent = '';
      views.forEach(function (v) {
        if (!v.parent) nav.appendChild(tab(v, v.title, v.id === topId));
      });
      var subnav = doc.getElementById('subtabs');
      if (subnav) {
        var group = views.filter(function (v) { return v.id === topId || v.parent === topId; });
        subnav.textContent = '';
        subnav.hidden = group.length < 2;
        if (group.length > 1) {
          group.forEach(function (v) { subnav.appendChild(tab(v, v.parent ? v.title : v.sub || v.title, v === view)); });
        }
      }
      main.textContent = '';
      view.render(main);
      if (App.onRefresh) App.onRefresh();
      root.scrollTo(0, sameView ? scroll : 0);
      var target = focused && doc.getElementById(focused);
      if (target) target.focus({ preventScroll: true });
    },
    start: function () {
      root.addEventListener('hashchange', App.refresh);
      // Un autre onglet a enregistré : repartir de ses données pour ne pas les écraser.
      root.addEventListener('storage', function (e) {
        if (e.key !== KEY) return;
        var saved = readKey(KEY);
        if (saved) { state = merge(defaults(), saved); App.refresh(); }
      });
      App.refresh();
    },
    el: el,
    formatMinutes: formatMinutes
  };

  root.Store = Store;
  root.App = App;
  if (typeof module !== 'undefined' && module.exports) module.exports = { Store: Store, App: App };
})(typeof window !== 'undefined' ? window : globalThis);
