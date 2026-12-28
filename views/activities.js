/* Sous-onglet « Activités » de Semaine : le réalisé, du plus récent au plus ancien, 10 par page.
   Sources : activités intervals.icu et séances cochées à la main (sans doublon).
   Les deux premières fonctions sont pures et testées (module.exports). */
(function (root) {
  'use strict';

  var VIEW = 'activites';
  var PAGE = 10;
  var SPORTS = { velo: 'Vélo', trail: 'Trail', renfo: 'Renfo', autre: 'Autre' };

  var page = 1;
  var years = 1;      // profondeur lue sur intervals.icu
  var identity = '';

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  function addDays(day, n) {
    return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  }

  // input : {history, activities, today, match?}. Une séance cochée qui correspond à une activité
  // (rapprochement de l'application) n'apparaît qu'une fois, sous la forme de l'activité.
  function timeline(input) {
    var match = input.match || root.TrainingLog.match;
    var history = isObject(input.history) ? input.history : {};
    var out = list(input.activities).filter(function (a) {
      return isObject(a) && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && a.date <= input.today;
    }).map(function (a) {
      return {
        date: a.date,
        sport: a.renfo ? 'renfo' : SPORTS[a.sport] ? a.sport : 'autre',
        name: typeof a.name === 'string' ? a.name : '',
        minutes: num(a.minutes), distance: num(a.distance), elevation: num(a.elevation), load: num(a.load),
        manual: false
      };
    });
    Object.keys(history).forEach(function (monday) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(monday) || isNaN(Date.parse(monday)) || !isObject(history[monday])) return;
      var sessions = list(history[monday].sessions).filter(function (s) {
        return isObject(s) && SPORTS[s.sport] && s.day >= 0 && s.day <= 6 && Math.floor(s.day) === s.day;
      });
      var found = match(sessions, list(input.activities), monday).bySession;
      sessions.forEach(function (s) {
        var date = addDays(monday, s.day);
        if (!s.manual || found[s.id] || date > input.today) return;
        out.push({ date: date, sport: s.sport, name: '', minutes: num(s.minutes),
          distance: 0, elevation: 0, load: 0, manual: true });
      });
    });
    // Tri stable : à date égale, l'ordre reçu est gardé.
    return out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  // Numéros affichés : première, dernière, voisines de la page courante ; 0 = points de suspension.
  function pageNumbers(current, count) {
    var out = [];
    for (var i = 1; i <= count; i++) {
      if (i === 1 || i === count || Math.abs(i - current) <= 1) out.push(i);
      else if (i === 2 && current === 4) out.push(i);
      else if (i === count - 1 && current === count - 3) out.push(i);
      else if (out[out.length - 1] !== 0) out.push(0);
    }
    return out;
  }

  var api = { timeline: timeline, pageNumbers: pageNumbers, PAGE: PAGE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.App) return;

  /* ---------- Affichage ---------- */

  function el(tag, cls, text) { return root.App.el(tag, cls, text); }

  function today() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function button(id, label, cls, onClick) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function longDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR',
      { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function card(item) {
    var box = el('article', 'card act-card ' + (item.sport === 'autre' ? '' : item.sport));
    var head = el('div', 'act-head');
    head.appendChild(el('span', 'meta', longDate(item.date)));
    head.appendChild(el('span', 'badge', SPORTS[item.sport]));
    if (item.manual) head.appendChild(el('span', 'badge', 'cochée à la main'));
    box.appendChild(head);
    box.appendChild(el('h3', '', item.name || (item.manual ? 'Séance ' + SPORTS[item.sport].toLowerCase() + ' prévue' : 'Activité sans nom')));
    var facts = [];
    if (item.minutes) facts.push((item.manual ? 'Durée prévue ' : 'Durée ') + root.App.formatMinutes(item.minutes));
    if (item.distance) facts.push((Math.round(item.distance / 100) / 10).toString().replace('.', ',') + ' km');
    if (item.elevation) facts.push('D+ ' + Math.round(item.elevation) + ' m');
    if (item.load) facts.push('Charge ' + Math.round(item.load));
    if (facts.length) box.appendChild(el('p', 'act-facts', facts.join(' · ')));
    return box;
  }

  function go(n) {
    page = n;
    root.App.refresh();
    root.scrollTo(0, 0);
  }

  function pager(count) {
    var nav = el('nav', 'act-pager');
    nav.setAttribute('aria-label', 'Pages des activités');
    var prev = button('act-prev', 'Précédent', 'btn', function () { go(page - 1); });
    prev.disabled = page <= 1;
    nav.appendChild(prev);
    pageNumbers(page, count).forEach(function (n) {
      if (!n) { nav.appendChild(el('span', 'meta', '…')); return; }
      var b = button('act-page-' + n, String(n), n === page ? 'btn primary' : 'btn', function () { go(n); });
      if (n === page) b.setAttribute('aria-current', 'page');
      nav.appendChild(b);
    });
    var next = button('act-next', 'Suivant', 'btn', function () { go(page + 1); });
    next.disabled = page >= count;
    nav.appendChild(next);
    return nav;
  }

  function render(container) {
    if (root.WeekPlan) root.WeekPlan.record();
    var now = today();
    var creds = root.Store.get().intervals || {};
    var signature = String(creds.athleteId || '') + '|' + String(creds.apiKey || '');
    if (signature !== identity) { identity = signature; page = 1; years = 1; }
    var data = root.TrainingLog.activities(addDays(now, -365 * years), now);

    if (data.status === 'off') {
      var intro = el('p', 'meta', 'Seules tes séances cochées à la main apparaissent. ');
      var link = el('a', '', 'Connecter intervals.icu');
      link.href = '#suivi';
      intro.appendChild(link);
      container.appendChild(intro);
    } else if (data.status === 'loading') {
      var wait = el('p', 'meta', 'Lecture des activités intervals.icu…');
      wait.setAttribute('role', 'status');
      container.appendChild(wait);
    } else {
      if (data.status === 'error') {
        var warn = el('p', 'warn', data.error);
        warn.setAttribute('role', 'alert');
        container.appendChild(warn);
      }
      if (data.hidden) {
        container.appendChild(el('p', 'warn', data.hidden + ' activité(s) venant de Strava ne sont pas transmises par intervals.icu.'));
      }
      container.appendChild(button('act-reload', 'Actualiser', 'btn', function () {
        root.TrainingLog.reload();
        root.App.refresh();
      }));
    }

    var items = timeline({ history: root.Store.get().history, activities: data.list, today: now });
    var count = Math.max(Math.ceil(items.length / PAGE), 1);
    // Pendant une lecture la liste est partielle : la page demandée est gardée pour l'arrivée.
    var shown = Math.min(page, count);
    if (data.status !== 'loading') page = shown;

    if (!items.length && data.status !== 'loading') {
      var empty = el('section', 'card');
      empty.appendChild(el('h2', 'card-title', 'Aucune activité pour l’instant'));
      empty.appendChild(el('p', '', data.status === 'off'
        ? 'Coche tes séances faites dans l’onglet Semaine, ou connecte intervals.icu pour retrouver tes activités.'
        : 'Rien sur la période lue.'));
      if (data.status === 'off') {
        var connect = el('a', 'btn primary', 'Connecter intervals.icu');
        connect.href = '#suivi';
        empty.appendChild(connect);
      }
      container.appendChild(empty);
    } else {
      items.slice((shown - 1) * PAGE, shown * PAGE).forEach(function (item) { container.appendChild(card(item)); });
      if (count > 1) container.appendChild(pager(count));
    }

    if (data.status === 'ready') {
      var older = el('p', 'meta', 'Activités lues sur ' + (years > 1 ? years + ' ans. ' : '1 an. '));
      older.appendChild(button('act-older', 'Charger une année de plus', 'btn', function () {
        years++;
        root.App.refresh();
      }));
      container.appendChild(older);
    }
  }

  root.App.registerView({ id: VIEW, title: 'Activités', parent: 'semaine', order: 1.2, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
