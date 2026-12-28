/* Onglet « Historique » : semaines enregistrées, prévu contre réalisé. */
(function () {
  'use strict';

  var SPORTS = [['velo', 'Vélo'], ['trail', 'Trail'], ['renfo', 'Renfo']];
  var TYPES = { recup: 'Récup après course', dur: 'Entraînement dur', maintien: 'Maintien' };
  var ORIENTATIONS = { velo: 'Orientation vélo', trail: 'Orientation trail', mixte: 'Mixte' };
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var CHART_WEEKS = 12;

  function el(tag, cls, text) { return App.el(tag, cls, text); }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function total(t) { return t.velo + t.trail + t.renfo; }

  function shortDate(iso) {
    var day = Number(iso.slice(8, 10));
    return (day === 1 ? '1er' : day) + ' ' + MONTHS[Number(iso.slice(5, 7)) - 1];
  }

  function button(id, label, onClick) {
    var b = el('button', 'btn', label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function isMonday(key) {
    return /^\d{4}-\d{2}-\d{2}$/.test(key) && Store.mondayOf(key) === key;
  }

  function gap(planned, done) {
    if (!planned) return '—';
    var pct = Math.round((done - planned) / planned * 100);
    return (pct > 0 ? '+' : '') + pct + ' %';
  }

  function renderStatus(data) {
    var box = el('div', 'row hist-status');
    if (data.status === 'off') {
      box.appendChild(el('p', 'meta', 'Seules tes cases cochées sont comptées. Relie intervals.icu pour reprendre tes séances faites.'));
      var link = el('a', '', 'Aller à l’onglet Suivi');
      link.href = '#suivi';
      box.appendChild(link);
      return box;
    }
    var text = data.status === 'loading' ? 'Lecture des activités intervals.icu…'
      : data.status === 'error' ? data.error
        : 'Activités reprises d’intervals.icu.';
    var msg = el('p', data.status === 'error' ? 'warn' : 'meta', text);
    msg.setAttribute('role', data.status === 'error' ? 'alert' : 'status');
    box.appendChild(msg);
    var again = button('hist-reload', 'Actualiser', function () {
      TrainingLog.reload();
      App.refresh();
    });
    again.disabled = data.status === 'loading';
    box.appendChild(again);
    if (data.hidden) {
      box.appendChild(el('p', 'warn', data.hidden + ' activité(s) venant de Strava ne sont pas transmises par intervals.icu : le réalisé est incomplet.'));
    }
    return box;
  }

  function renderChart(weeks) {
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', 'Les ' + CHART_WEEKS + ' dernières semaines'));
    var max = weeks.reduce(function (m, w) {
      return Math.max(m, total(w.result.planned), total(w.result.done));
    }, 60);
    var bars = el('div', 'bars hist-chart');
    weeks.forEach(function (w) {
      var planned = total(w.result.planned), done = total(w.result.done);
      var label = 'Semaine du ' + shortDate(w.monday) + ' : prévu ' + App.formatMinutes(planned) +
        ', réalisé ' + App.formatMinutes(done);
      var col = el('div', 'bar-col');
      col.title = label;
      col.setAttribute('role', 'img');
      col.setAttribute('aria-label', label);
      var track = el('div', 'bar-track');
      [['planned', planned], ['done', done]].forEach(function (b) {
        var fill = el('div', 'bar-fill ' + b[0]);
        fill.style.height = Math.round(b[1] / max * 100) + '%';
        track.appendChild(fill);
      });
      col.appendChild(track);
      col.appendChild(el('div', 'bar-label', w.monday.slice(8, 10) + '\n' + MONTHS[Number(w.monday.slice(5, 7)) - 1]));
      bars.appendChild(col);
    });
    card.appendChild(bars);
    card.appendChild(el('p', 'meta', 'Barre claire : prévu. Barre orange : réalisé. Échelle : ' + App.formatMinutes(max) + '.'));
    return card;
  }

  function renderWeek(week, currentMonday) {
    var monday = week.monday, result = week.result;
    var card = el('article', 'card');
    var title = el('h3', 'card-title', 'Semaine du ' + shortDate(monday) + ' au ' +
      shortDate(Store.addDays(monday, 6)) + ' ' + Store.addDays(monday, 6).slice(0, 4));
    if (monday === currentMonday) title.appendChild(el('span', 'badge', 'en cours'));
    if (monday > currentMonday) title.appendChild(el('span', 'badge', 'à venir'));
    card.appendChild(title);

    var settings = week.settings;
    var about = [];
    if (has(TYPES, settings.type)) about.push(TYPES[settings.type]);
    if (has(ORIENTATIONS, settings.orientation)) about.push(ORIENTATIONS[settings.orientation]);
    if (about.length) card.appendChild(el('p', 'meta', about.join(' · ')));
    if (!week.sessions.length) card.appendChild(el('p', 'meta', 'Aucune séance prévue enregistrée.'));

    var table = el('table', 'hist-table');
    var head = el('tr');
    ['Sport', 'Prévu', 'Réalisé', 'Écart'].forEach(function (h) {
      var th = el('th', '', h);
      th.scope = 'col';
      head.appendChild(th);
    });
    table.appendChild(head);
    var future = monday > currentMonday;
    function line(label, planned, done, cls) {
      var tr = el('tr', cls);
      var th = el('th', '', label);
      th.scope = 'row';
      tr.appendChild(th);
      tr.appendChild(el('td', '', App.formatMinutes(planned)));
      tr.appendChild(el('td', '', future && !done ? '—' : App.formatMinutes(done)));
      // Pas d'écart tant que la semaine n'est pas finie.
      tr.appendChild(el('td', '', monday >= currentMonday ? '—' : gap(planned, done)));
      table.appendChild(tr);
    }
    SPORTS.forEach(function (s) {
      if (result.planned[s[0]] || result.done[s[0]]) line(s[1], result.planned[s[0]], result.done[s[0]]);
    });
    line('Total', total(result.planned), total(result.done), 'hist-total');
    var wrap = el('div', 'table-wrap');
    wrap.appendChild(table);
    card.appendChild(wrap);

    card.appendChild(button('hist-open-' + monday, 'Ouvrir', function () {
      Store.selectWeek(monday);
      App.show('semaine');
    }));
    return card;
  }

  function render(container) {
    if (window.WeekPlan) window.WeekPlan.record();
    var state = Store.get();
    var history = isObject(state.history) ? state.history : {};
    var current = Store.mondayOf();
    var saved = Object.keys(history).filter(function (k) { return isMonday(k) && isObject(history[k]); })
      .sort().reverse();

    var recent = [];
    for (var i = CHART_WEEKS - 1; i >= 0; i--) recent.push(Store.addDays(current, -7 * i));

    // Une seule plage pour tout l'onglet.
    var oldest = saved.length && saved[saved.length - 1] < recent[0] ? saved[saved.length - 1] : recent[0];
    var data = TrainingLog.activities(oldest, Store.addDays(current, 6));

    function week(monday) {
      var entry = isObject(history[monday]) ? history[monday] : {};
      var sessions = Array.isArray(entry.sessions) ? entry.sessions : [];
      return {
        monday: monday,
        settings: isObject(entry.settings) ? entry.settings : {},
        sessions: sessions,
        result: TrainingLog.match(sessions, data.list, monday)
      };
    }

    container.appendChild(renderStatus(data));
    container.appendChild(renderChart(recent.map(week)));

    if (!saved.length) {
      container.appendChild(el('p', 'meta', 'Aucune semaine enregistrée pour l’instant : elles s’ajoutent depuis l’onglet Semaine.'));
      return;
    }
    var grid = el('div', 'grid');
    saved.forEach(function (monday) { grid.appendChild(renderWeek(week(monday), current)); });
    container.appendChild(grid);
  }

  App.registerView({ id: 'historique', title: 'Historique', order: 2.2, parent: 'suivi', render: render });
})();
