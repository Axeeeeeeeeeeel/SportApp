/* Sous-onglets de Suivi : « Records » et « Bilan ». Aucune donnée d'exemple : seulement les tiennes. */
(function (root) {
  'use strict';

  var PERIODS = [['42d', '42 jours'], ['90d', '90 jours'], ['1y', '1 an']];
  var DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var SPORTS = { velo: 'Vélo', trail: 'Trail', renfo: 'Renfo' };
  var STATUS = { fait: 'Fait', partiel: 'Partiel', avenir: 'À venir' };

  // En mémoire seulement : rien d'intervals.icu n'est écrit dans le stockage.
  var curves = { key: '', items: {} };
  var form = { event: 'power-1200', value: '', date: '', error: '' };
  var weekShown = '';

  function R() { return root.Records; }
  function el(tag, cls, text) { return root.App.el(tag, cls, text); }
  function fmt(min) { return root.App.formatMinutes(min); }
  function shortDate(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
  function longDate(iso) { return shortDate(iso) + '/' + iso.slice(0, 4); }

  function today() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function button(id, text, cls, onClick) {
    var b = el('button', cls || 'btn', text);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function card(title) {
    var section = el('section', 'card');
    section.appendChild(el('h2', 'card-title', title));
    return section;
  }

  function table(headers, rows) {
    var t = el('table', 'rec-table');
    var head = el('tr');
    headers.forEach(function (h) {
      var th = el('th', '', h);
      th.scope = 'col';
      head.appendChild(th);
    });
    t.appendChild(head);
    rows.forEach(function (cells) {
      var tr = el('tr');
      cells.forEach(function (c, i) {
        var cell = el(i ? 'td' : 'th', '', c);
        if (!i) cell.scope = 'row';
        tr.appendChild(cell);
      });
      t.appendChild(tr);
    });
    var wrap = el('div', 'table-wrap');
    wrap.appendChild(t);
    return wrap;
  }

  function credentials() {
    var i = root.Store.get().intervals || {};
    return {
      athleteId: typeof i.athleteId === 'string' ? i.athleteId.trim() : '',
      apiKey: typeof i.apiKey === 'string' ? i.apiKey.trim() : ''
    };
  }

  function value(kind, v) { return kind === 'power' ? Math.round(v) + ' W' : R().formatTime(v); }

  function pace(meters, secs) { return R().formatTime(secs / meters * 1000) + ' /km'; }

  /* ---------- Records : intervals.icu ---------- */

  // Une seule requête par type pour toutes les périodes ; une erreur reste affichée jusqu'à « Actualiser ».
  function curveSet(kind) {
    var items = curves.items;
    if (items[kind]) return items[kind];
    var entry = items[kind] = { status: 'loading', data: {}, error: '' };
    function fail(e) {
      entry.status = 'error';
      entry.error = e && e.message || 'Lecture d’intervals.icu impossible.';
    }
    try {
      var client = root.Intervals.create(credentials());
      var periods = PERIODS.map(function (p) { return p[0]; });
      (kind === 'power' ? client.powerCurves(periods) : client.paceCurves(periods)).then(function (data) {
        entry.status = 'ready';
        entry.data = data;
      }, fail).then(function () {
        if (items === curves.items && root.location.hash === '#records') root.App.refresh();
      });
    } catch (e) {
      fail(e);
    }
    return entry;
  }

  function onlineCard(container, kind, title) {
    var section = card(title);
    var keys = kind === 'power' ? R().POWER_KEYS : R().PACE_KEYS;
    var all = curveSet(kind);
    var reads = PERIODS.map(function (p) { return { status: all.status, error: all.error, data: all.data[p[0]] || [] }; });
    var error = reads.filter(function (r) { return r.status === 'error'; })[0];
    if (error) {
      var warn = el('p', 'warn', error.error);
      warn.setAttribute('role', 'alert');
      section.appendChild(warn);
    } else if (reads.some(function (r) { return r.status === 'loading'; })) {
      section.appendChild(el('p', 'meta', 'Chargement…'));
    } else {
      var rows = [], trend = [];
      keys.forEach(function (k) {
        var values = reads.map(function (r) {
          return kind === 'power' ? R().powerAt(r.data, k[0]) : R().timeAt(r.data, k[0]);
        });
        if (values.every(function (v) { return v === null; })) return;
        rows.push([k[1]].concat(values.map(function (v) {
          if (v === null) return '—';
          return kind === 'power' ? v + ' W' : R().formatTime(v) + ' (' + pace(k[0], v) + ')';
        })));
        var recent = values[1], year = values[2];
        if (recent && year) {
          // Part du meilleur niveau de l'année atteinte sur 90 jours (en vitesse pour la course).
          var share = Math.round(100 * (kind === 'power' ? recent / year : year / recent));
          trend.push(k[1] + ' : ' + Math.min(share, 100) + ' %');
        }
      });
      if (rows.length) {
        section.appendChild(table([kind === 'power' ? 'Durée' : 'Distance'].concat(PERIODS.map(function (p) { return p[1]; })), rows));
        if (trend.length) section.appendChild(el('p', 'meta', 'Sur 90 jours, par rapport à ton meilleur sur 1 an : ' + trend.join(' · ') + '.'));
      } else {
        section.appendChild(el('p', 'meta', 'Aucun effort de ce type sur intervals.icu.'));
      }
    }
    container.appendChild(section);
  }

  /* ---------- Records : saisie manuelle ---------- */

  function stored() { return root.Store.get().records || []; }

  function field(id, text, input) {
    var box = el('div', 'field');
    var l = el('label', '', text);
    l.htmlFor = input.id = id;
    box.appendChild(l);
    box.appendChild(input);
    return box;
  }

  function addCard() {
    var section = card('Noter un record');
    var f = el('form', 'row');
    var event = el('select');
    [['power', 'Puissance', R().POWER_KEYS], ['pace', 'Course', R().PACE_KEYS]].forEach(function (g) {
      g[2].forEach(function (k) {
        var o = el('option', '', g[1] + ' ' + k[1]);
        o.value = g[0] + '-' + k[0];
        event.appendChild(o);
      });
    });
    event.value = form.event;
    event.addEventListener('change', function () { form.event = event.value; form.error = ''; root.App.refresh(); });
    var power = form.event.indexOf('power') === 0;
    var input = el('input');
    input.type = 'text';
    input.value = form.value;
    input.placeholder = power ? 'ex. 250' : 'ex. 4:05';
    input.setAttribute('inputmode', power ? 'numeric' : 'text');
    input.addEventListener('input', function () { form.value = input.value; });
    var date = el('input');
    date.type = 'date';
    date.value = form.date || today();
    date.max = today();
    date.addEventListener('change', function () { form.date = date.value; });
    f.appendChild(field('rec-event', 'Épreuve', event));
    f.appendChild(field('rec-value', power ? 'Puissance (W)' : 'Temps', input));
    f.appendChild(field('rec-date', 'Date', date));
    var submit = el('button', 'btn primary', 'Ajouter');
    submit.type = 'submit';
    submit.id = 'rec-add';
    f.appendChild(submit);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var parts = form.event.split('-');
      var entry = {
        id: root.Store.newId('rec'),
        kind: parts[0],
        key: Number(parts[1]),
        value: parts[0] === 'power' ? Number(String(input.value).replace(',', '.')) : R().parseTime(input.value),
        date: date.value
      };
      var errors = R().validate(entry, today());
      form.error = errors.join(' ');
      if (errors.length) { root.App.refresh(); return; }
      form.value = '';
      root.Store.update(function (s) { s.records = (s.records || []).concat([entry]); });
    });
    section.appendChild(f);
    if (form.error) {
      var warn = el('p', 'warn', form.error);
      warn.setAttribute('role', 'alert');
      section.appendChild(warn);
    }
    return section;
  }

  function manualCards(container) {
    ['power', 'pace'].forEach(function (kind) {
      (kind === 'power' ? R().POWER_KEYS : R().PACE_KEYS).forEach(function (k) {
        var history = R().progress(stored(), kind, k[0]);
        if (!history.length) return;
        var best = R().bestOf(stored(), kind, k[0]);
        var section = card((kind === 'power' ? 'Puissance ' : 'Course ') + k[1]);
        section.appendChild(el('p', 'stat-value', value(kind, best.value)));
        section.appendChild(el('p', 'meta', 'Record du ' + longDate(best.date) + (kind === 'pace' ? ', soit ' + pace(k[0], best.value) : '') + '.'));
        var list = el('ul', 'rec-history');
        history.slice().reverse().forEach(function (p) {
          var item = el('li');
          item.appendChild(el('span', '', longDate(p.date) + ' : ' + value(kind, p.value)));
          if (p.record) item.appendChild(el('span', 'badge', 'record'));
          var drop = button('rec-del-' + p.id, 'Supprimer', 'btn danger', function () {
            if (!root.confirm('Supprimer cette saisie ?')) return;
            root.Store.update(function (s) { s.records = (s.records || []).filter(function (e) { return e.id !== p.id; }); });
          });
          item.appendChild(drop);
          list.appendChild(item);
        });
        section.appendChild(list);
        container.appendChild(section);
      });
    });
  }

  function renderRecords(container) {
    var c = credentials();
    if (c.apiKey) {
      var key = c.athleteId + '|' + c.apiKey;
      if (curves.key !== key) curves = { key: key, items: {} };
      var row = el('div', 'row');
      row.appendChild(el('p', 'meta', 'Meilleurs efforts lus sur intervals.icu (lecture seule).'));
      row.appendChild(button('rec-reload', 'Actualiser', 'btn', function () {
        root.Intervals.clear();
        curves = { key: key, items: {} };
        root.App.refresh();
      }));
      container.appendChild(row);
      container.appendChild(el('p', 'meta', 'Si des activités sont indisponibles dans intervals.icu, ces records peuvent ne pas en tenir compte.'));
      onlineCard(container, 'power', 'Puissance vélo');
      onlineCard(container, 'pace', 'Course');
    } else {
      curves = { key: '', items: {} };
      var p = el('p', 'meta', 'Note tes records à la main, ou ');
      var link = el('a', '', 'relie intervals.icu');
      link.href = '#suivi';
      p.appendChild(link);
      p.appendChild(root.document.createTextNode(' pour les lire automatiquement.'));
      container.appendChild(p);
      container.appendChild(addCard());
    }
    var grid = el('div', 'grid');
    manualCards(grid);
    if (grid.children.length) {
      if (c.apiKey) container.appendChild(el('h2', '', 'Records notés à la main'));
      container.appendChild(grid);
    } else if (!c.apiKey) {
      container.appendChild(el('p', 'meta', 'Aucun record noté pour l’instant.'));
    }
  }

  /* ---------- Bilan ---------- */

  function renderReview(container) {
    if (root.WeekPlan) root.WeekPlan.record();
    var now = today();
    var current = root.Store.mondayOf();
    var monday = weekShown || current;
    var connected = !!credentials().apiKey;
    var data = root.TrainingLog.activities(R().addDays(monday, -28), R().addDays(monday, 6));

    var nav = el('div', 'row');
    nav.appendChild(button('bil-prev', 'Semaine précédente', 'btn', function () {
      weekShown = R().addDays(monday, -7);
      root.App.refresh();
    }));
    var next = button('bil-next', 'Semaine suivante', 'btn', function () {
      weekShown = R().addDays(monday, 7);
      root.App.refresh();
    });
    next.disabled = monday >= current;
    nav.appendChild(next);
    container.appendChild(nav);

    if (connected && data.status === 'loading') {
      container.appendChild(el('p', 'meta', 'Lecture des activités intervals.icu…'));
      return;
    }
    if (data.status === 'error') {
      var warn = el('p', 'warn', data.error + ' Le bilan ne tient compte que de tes cases cochées.');
      warn.setAttribute('role', 'alert');
      container.appendChild(warn);
      container.appendChild(button('bil-retry', 'Réessayer', 'btn', function () {
        root.TrainingLog.reload();
        root.App.refresh();
      }));
    }

    var online = data.status === 'ready';
    var r = R().review({ monday: monday, today: now, history: root.Store.get().history, activities: data.list, connected: online });

    var summary = card('Semaine du ' + shortDate(monday) + ' au ' + longDate(R().addDays(monday, 6)) + ' (' + r.state + ')');
    var stats = el('div', 'stats');
    function stat(text, v) {
      var box = el('div', 'stat');
      box.appendChild(el('span', 'stat-label', text));
      box.appendChild(el('span', 'stat-value', v));
      stats.appendChild(box);
    }
    stat('Prévu', fmt(r.planned));
    stat('Réalisé', fmt(r.done));
    stat('Faites', r.counts.fait + ' / ' + r.sessions.length);
    stat(online ? 'Non faites' : 'Non cochées', String(r.counts.manque));
    if (online) stat('Charge', String(Math.round(r.volume)));
    summary.appendChild(stats);
    if (!online) summary.appendChild(el('p', 'meta', 'Sans intervals.icu, le réalisé vient de tes cases cochées et la charge n’est pas connue.'));
    if (data.hidden) summary.appendChild(el('p', 'warn', root.TrainingLog.hiddenText(data.hidden)));

    var what = r.unit === 'charge' ? 'charge' : 'durée réalisée';
    var trend;
    if (r.usual === null) {
      trend = 'Tendance : pas encore assez de semaines renseignées (' + r.weeks + ' sur 3 nécessaires).';
    } else if (r.state !== 'finie') {
      trend = 'Ta ' + what + ' habituelle : ' + (r.unit === 'charge' ? Math.round(r.usual) : fmt(r.usual)) + ' par semaine.';
    } else {
      var gap = Math.round((r.ratio - 1) * 100);
      trend = 'Tendance : ' + what + ' ' + (gap > 0 ? '+' : '') + gap + ' % par rapport à la moyenne des ' + r.weeks + ' semaines renseignées parmi les 4 précédentes.';
    }
    summary.appendChild(el('p', '', trend));
    container.appendChild(summary);

    if (r.advice) {
      var tip = card('Conseil');
      tip.appendChild(el('p', '', r.advice));
      tip.appendChild(el('p', 'meta', 'Repère simple tiré de tes chiffres, pas un avis médical.'));
      container.appendChild(tip);
    }

    var sessions = card('Séances prévues');
    if (!r.sessions.length) {
      sessions.appendChild(el('p', 'meta', 'Aucune séance prévue enregistrée pour cette semaine.'));
    } else {
      sessions.appendChild(table(['Jour', 'Séance', 'État'], r.sessions.map(function (s) {
        var status = s.status === 'manque' ? (online ? 'Non faite' : 'Non cochée') : STATUS[s.status];
        return [DAYS[s.day], SPORTS[s.sport] + ' ' + fmt(s.minutes), status + (s.done ? ' (' + fmt(s.done) + ')' : '')];
      })));
    }
    if (r.extras) sessions.appendChild(el('p', 'meta', r.extras + ' activité(s) faite(s) en plus du prévu.'));
    container.appendChild(sessions);
  }

  root.App.registerView({ id: 'records', title: 'Records', parent: 'suivi', order: 2.3, render: renderRecords });
  root.App.registerView({ id: 'bilan', title: 'Bilan', parent: 'suivi', order: 2.4, render: renderReview });
})(typeof window !== 'undefined' ? window : globalThis);
