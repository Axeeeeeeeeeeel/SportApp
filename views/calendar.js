/* Onglet « Calendrier » (SPEC7) : mois et année, semaines prévues et faites, courses.
   state.races = [{ id, date, name, sport, distanceKm, elevation, priority, notes }]. Aucun plan généré. */
(function (root) {
  'use strict';

  var MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre',
    'Octobre', 'Novembre', 'Décembre'];
  var DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  var SPORTS = { trail: 'Trail', velo: 'Vélo', autre: 'Autre' };
  var ALL_SPORTS = { trail: 'Trail', velo: 'Vélo', renfo: 'Renfo', autre: 'Autre' };
  var PRIORITIES = { A: 'A · objectif principal', B: 'B · importante', C: 'C · pour s\'entraîner' };

  var mode = 'mois';
  var shown = null;    // { year, month } affiché
  var selected = '';   // jour détaillé (AAAA-MM-JJ)
  var draft = null;    // course en cours de saisie : textes du formulaire, id vide = nouvelle
  var errors = [];
  var notice = '';

  // ---------- Logique (sans DOM) ----------

  function has(map, key) { return Object.prototype.hasOwnProperty.call(map, key); }
  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function parse(day) { var p = day.split('-'); return new Date(+p[0], p[1] - 1, +p[2], 12); }
  function addDays(day, n) { var d = parse(day); d.setDate(d.getDate() + n); return iso(d); }
  function mondayOf(day) { return addDays(day, -((parse(day).getDay() + 6) % 7)); }
  function today() { return iso(new Date()); }
  function isDate(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && iso(parse(v)) === v; }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }

  // Les semaines (lundis) qui couvrent le mois, `month` de 0 à 11.
  function monthWeeks(year, month) {
    var first = iso(new Date(year, month, 1, 12));
    var last = iso(new Date(year, month + 1, 0, 12));
    var list = [];
    for (var m = mondayOf(first); m <= last; m = addDays(m, 7)) list.push(m);
    return list;
  }

  // Champ facultatif : '' -> null, sinon nombre borné ; NaN si la saisie est inutilisable.
  function number(v, max) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    var n = Number(String(v).replace(',', '.'));
    return isFinite(n) && n >= 0 && n <= max ? n : NaN;
  }

  // -> { errors: [...], race: {...} | null }
  function check(input) {
    var o = isObject(input) ? input : {};
    var out = [];
    var name = typeof o.name === 'string' ? o.name.trim() : '';
    var notes = typeof o.notes === 'string' ? o.notes.trim() : '';
    var km = number(o.distanceKm, 2000);
    var up = number(o.elevation, 50000);
    if (!name || name.length > 80) out.push('Donne un nom à la course (80 caractères au plus).');
    if (!isDate(o.date)) out.push('Choisis une date valide.');
    if (!has(SPORTS, o.sport)) out.push('Choisis un sport.');
    if (!has(PRIORITIES, o.priority)) out.push('Choisis une priorité : A, B ou C.');
    if (km !== null && isNaN(km)) out.push('Distance : un nombre de kilomètres entre 0 et 2000.');
    if (up !== null && isNaN(up)) out.push('Dénivelé : un nombre de mètres entre 0 et 50 000.');
    if (notes.length > 500) out.push('Notes : 500 caractères au plus.');
    return { errors: out, race: out.length ? null : {
      id: typeof o.id === 'string' ? o.id : '', date: o.date, name: name, sport: o.sport,
      distanceKm: km, elevation: up, priority: o.priority, notes: notes
    } };
  }

  // Courses exploitables, par date puis priorité.
  function races(list) {
    return (Array.isArray(list) ? list : []).map(function (r) {
      var c = check(r);
      return c.race && c.race.id ? c.race : null;
    }).filter(Boolean).sort(function (a, b) {
      return a.date.localeCompare(b.date) || a.priority.localeCompare(b.priority) || a.name.localeCompare(b.name);
    });
  }

  function saveRace(list, race) {
    var next = (Array.isArray(list) ? list : []).slice();
    var at = next.map(function (r) { return r && r.id; }).indexOf(race.id);
    if (at < 0) next.push(race);
    else next[at] = race;
    return next;
  }

  function removeRace(list, id) {
    return (Array.isArray(list) ? list : []).filter(function (r) { return !r || r.id !== id; });
  }

  function countdown(date, from) {
    var n = daysBetween(from, date);
    if (n === 0) return 'aujourd\'hui';
    if (n === 1) return 'demain';
    if (n < 0) return 'passée';
    return n < 14 ? 'dans ' + n + ' jours' : 'dans ' + Math.floor(n / 7) + ' semaines';
  }

  // Prévu et fait d'une semaine. `data` : réponse de TrainingLog.activities.
  function weekData(monday, sessions, data) {
    var list = Array.isArray(sessions) ? sessions : [];
    var result = root.TrainingLog.match(list, (data && data.list) || [], monday);
    var days = [0, 1, 2, 3, 4, 5, 6].map(function (d) {
      return {
        date: addDays(monday, d),
        sessions: list.filter(function (s) { return isObject(s) && s.day === d && has(ALL_SPORTS, s.sport); })
          .map(function (s) {
            var m = has(result.bySession, s.id) ? result.bySession[s.id] : null;
            return { sport: s.sport, minutes: s.minutes || 0,
              status: m ? m.status : s.manual === true ? 'fait' : '' };
          }),
        extras: result.extras.filter(function (a) { return a.day === d; })
      };
    });
    function total(o) { return (o.velo || 0) + (o.trail || 0) + (o.renfo || 0); }
    return { monday: monday, planned: total(result.planned), done: total(result.done), days: days };
  }

  // ---------- Accès à l'état ----------

  function store() { return root.Store; }

  // « Ma version » suivie, sinon le prévu enregistré ; une semaine jamais ouverte n'a rien.
  function sessionsOf(monday) {
    var mine = root.MyWeek && root.MyWeek.planned ? root.MyWeek.planned(monday) : null;
    if (mine) return mine;
    var history = store().get().history;
    var entry = isObject(history) && has(history, monday) ? history[monday] : null;
    return isObject(entry) && Array.isArray(entry.sessions) ? entry.sessions : [];
  }

  function readActivities(from, to) {
    try {
      return root.TrainingLog.activities(from, to);
    } catch (e) {
      return { status: 'error', list: [], error: 'lecture impossible' };
    }
  }

  // ---------- Rendu ----------

  function el(tag, className, text) { return root.App.el(tag, className, text); }
  function fmt(min) { return root.App.formatMinutes(min); }
  function shortDate(day) { return Number(day.slice(8)) + ' ' + MONTHS[Number(day.slice(5, 7)) - 1].toLowerCase(); }

  function button(id, label, className, onClick) {
    var b = el('button', 'btn' + (className ? ' ' + className : ''), label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function refresh() { root.App.refresh(); }

  function openForm(race, date) {
    draft = race ? {
      id: race.id, date: race.date, name: race.name, sport: race.sport, priority: race.priority, notes: race.notes,
      distanceKm: race.distanceKm === null ? '' : String(race.distanceKm),
      elevation: race.elevation === null ? '' : String(race.elevation)
    } : { id: '', date: date || '', name: '', sport: 'trail', priority: 'B', distanceKm: '', elevation: '', notes: '' };
    errors = [];
    notice = '';
    refresh();
    var first = root.document.getElementById('cal-f-name');
    if (first && first.focus) first.focus();
  }

  function submit() {
    var result = check(draft);
    errors = result.errors;
    if (!result.race) return refresh();
    var race = result.race;
    var isNew = !race.id;
    if (isNew) race.id = store().newId('race');
    draft = null;
    notice = race.name + (isNew ? ' ajoutée' : ' modifiée') + ' au ' + shortDate(race.date) + ' ' + race.date.slice(0, 4) + '.';
    shown = { year: Number(race.date.slice(0, 4)), month: Number(race.date.slice(5, 7)) - 1 };
    selected = race.date;
    store().update(function (s) { s.races = saveRace(s.races, race); });
  }

  function renderForm() {
    var card = el('section', 'card cal-form');
    card.appendChild(el('h2', 'card-title', draft.id ? 'Modifier la course' : 'Nouvelle course'));
    var form = el('form');
    form.noValidate = true;
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    var grid = el('div', 'cal-fields');

    function field(key, label, control) {
      var wrap = el('label', 'field', label);
      control.id = 'cal-f-' + key;
      control.value = draft[key];
      control.addEventListener(control.tagName === 'SELECT' || control.tagName === 'select' ? 'change' : 'input',
        function () { draft[key] = control.value; });
      wrap.appendChild(control);
      grid.appendChild(wrap);
    }
    function input(type) { var i = el('input'); i.type = type; return i; }
    function select(options) {
      var s = el('select');
      Object.keys(options).forEach(function (k) {
        var o = el('option', '', options[k]);
        o.value = k;
        s.appendChild(o);
      });
      return s;
    }
    field('name', 'Nom', input('text'));
    field('date', 'Date', input('date'));
    field('sport', 'Sport', select(SPORTS));
    field('priority', 'Priorité', select(PRIORITIES));
    var km = input('text');
    km.inputMode = 'decimal';
    field('distanceKm', 'Distance (km, facultatif)', km);
    var up = input('text');
    up.inputMode = 'numeric';
    field('elevation', 'Dénivelé + (m, facultatif)', up);
    field('notes', 'Notes', el('textarea'));
    form.appendChild(grid);
    errors.forEach(function (text) {
      var p = el('p', 'warn', text);
      p.setAttribute('role', 'alert');
      form.appendChild(p);
    });
    var actions = el('div', 'cal-actions');
    var ok = el('button', 'btn primary', 'Enregistrer');
    ok.type = 'submit';
    ok.id = 'cal-save';
    actions.appendChild(ok);
    actions.appendChild(button('cal-cancel', 'Annuler', '', function () {
      draft = null;
      errors = [];
      refresh();
    }));
    form.appendChild(actions);
    card.appendChild(form);
    return card;
  }

  function raceItem(race, prefix) {
    var item = el('li', 'cal-race');
    var head = el('div');
    head.appendChild(el('span', 'cal-prio prio-' + race.priority, race.priority));
    head.appendChild(el('strong', '', race.name));
    item.appendChild(head);
    item.appendChild(el('div', 'meta', [shortDate(race.date) + ' ' + race.date.slice(0, 4), SPORTS[race.sport],
      race.distanceKm === null ? '' : race.distanceKm + ' km',
      race.elevation === null ? '' : race.elevation + ' m D+',
      countdown(race.date, today())].filter(Boolean).join(' · ')));
    if (race.notes) item.appendChild(el('div', 'meta cal-notes', race.notes));
    var actions = el('div', 'cal-actions');
    var edit = button(prefix + '-edit-' + race.id, 'Modifier', '', function () { openForm(race); });
    var del = button(prefix + '-del-' + race.id, 'Supprimer', 'danger', function () {
      if (!root.confirm('Supprimer la course « ' + race.name + ' » ?')) return;
      if (draft && draft.id === race.id) draft = null;
      notice = race.name + ' supprimée.';
      store().update(function (s) { s.races = removeRace(s.races, race.id); });
    });
    edit.setAttribute('aria-label', 'Modifier ' + race.name);
    del.setAttribute('aria-label', 'Supprimer ' + race.name);
    actions.appendChild(edit);
    actions.appendChild(del);
    item.appendChild(actions);
    return item;
  }

  function raceList(list, prefix) {
    var ul = el('ul', 'cal-races');
    list.forEach(function (r) { ul.appendChild(raceItem(r, prefix)); });
    return ul;
  }

  function renderRaces(all) {
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', 'Mes courses'));
    var now = today();
    var next = all.filter(function (r) { return r.date >= now; });
    var past = all.filter(function (r) { return r.date < now; }).reverse();
    if (next.length) card.appendChild(raceList(next, 'next'));
    else card.appendChild(el('p', 'meta', 'Aucune course à venir.'));
    if (past.length) {
      var more = el('details');
      var head = el('summary', '', 'Courses passées (' + past.length + ')');
      head.id = 'cal-past';
      more.appendChild(head);
      more.appendChild(raceList(past, 'past'));
      card.appendChild(more);
    }
    return card;
  }

  function renderHead(data) {
    var card = el('section', 'card');
    var title = mode === 'mois' ? MONTHS[shown.month] + ' ' + shown.year : 'Année ' + shown.year;
    card.appendChild(el('h2', 'card-title', title));
    var modes = el('div', 'cal-actions');
    [['mois', 'Mois'], ['annee', 'Année']].forEach(function (m) {
      var b = button('cal-mode-' + m[0], m[1], mode === m[0] ? 'primary' : '', function () {
        mode = m[0];
        refresh();
      });
      b.setAttribute('aria-pressed', String(mode === m[0]));
      modes.appendChild(b);
    });
    function step(n) {
      var d = mode === 'mois' ? new Date(shown.year, shown.month + n, 1, 12) : new Date(shown.year + n, shown.month, 1, 12);
      shown = { year: d.getFullYear(), month: d.getMonth() };
      selected = '';
      notice = '';
      refresh();
    }
    modes.appendChild(button('cal-prev', '← Avant', '', function () { step(-1); }));
    modes.appendChild(button('cal-now', 'Aujourd\'hui', '', function () {
      shown = null;
      selected = today();
      refresh();
    }));
    modes.appendChild(button('cal-next', 'Après →', '', function () { step(1); }));
    modes.appendChild(button('cal-add', 'Ajouter une course', '', function () { openForm(null, selected); }));
    card.appendChild(modes);
    var live = el('p', 'meta', notice);
    live.setAttribute('role', 'status');
    card.appendChild(live);
    if (data.status === 'off') {
      card.appendChild(el('p', 'meta', '« Fait » reprend tes cases cochées. Connecte intervals.icu (onglet Suivi) pour le réalisé.'));
    } else if (data.status === 'loading') {
      card.appendChild(el('p', 'meta', 'Lecture des activités intervals.icu…'));
    } else if (data.status === 'error') {
      card.appendChild(el('p', 'warn', 'intervals.icu : ' + (data.error || 'lecture impossible.')));
    }
    return card;
  }

  function dayLabel(day, info, list) {
    var parts = [shortDate(day)];
    list.forEach(function (r) { parts.push('course ' + r.priority + ' : ' + r.name); });
    info.sessions.forEach(function (s) {
      parts.push(ALL_SPORTS[s.sport] + ' ' + fmt(s.minutes) + (s.status ? ', ' + s.status : ''));
    });
    if (info.extras.length) parts.push(info.extras.length + ' activité(s) en plus');
    return parts.join(', ');
  }

  function renderMonth(data, byDate) {
    var card = el('section', 'card cal-month');
    var head = el('div', 'cal-row cal-head');
    DAYS.forEach(function (d) { head.appendChild(el('span', '', d)); });
    card.appendChild(head);
    var now = today();
    monthWeeks(shown.year, shown.month).forEach(function (monday) {
      var week = weekData(monday, sessionsOf(monday), data);
      var row = el('div', 'cal-row');
      week.days.forEach(function (info) {
        var day = info.date;
        var list = byDate[day] || [];
        var inMonth = Number(day.slice(5, 7)) === shown.month + 1;
        var cell = button('cal-d-' + day, '', 'cal-day' + (inMonth ? '' : ' out') + (day === now ? ' today' : '') +
          (day === selected ? ' selected' : '') + (list.length ? ' race' : ''), function () {
          selected = day;
          refresh();
        });
        cell.setAttribute('aria-label', dayLabel(day, info, list));
        cell.setAttribute('aria-pressed', String(day === selected));
        cell.appendChild(el('span', 'cal-num', Number(day.slice(8))));
        if (list.length) {
          cell.appendChild(el('span', 'cal-prio prio-' + list[0].priority, list[0].priority));
          cell.appendChild(el('span', 'cal-name', list[0].name));
        }
        var dots = el('span', 'cal-dots');
        info.sessions.forEach(function (s) {
          dots.appendChild(el('i', 'dot ' + s.sport + (s.status ? ' ' + s.status : '')));
        });
        info.extras.forEach(function () { dots.appendChild(el('i', 'dot extra')); });
        cell.appendChild(dots);
        row.appendChild(cell);
      });
      card.appendChild(row);
      var line = week.planned || week.done
        ? 'Semaine : prévu ' + fmt(week.planned) + (monday <= now ? ' · fait ' + fmt(week.done) : '')
        : 'Semaine : rien d\'enregistré';
      card.appendChild(el('p', 'meta cal-week', line));
    });
    card.appendChild(el('p', 'meta', 'Point plein : fait. Point vide : prévu. Couleurs : bleu vélo, vert trail, violet renfo.'));
    return card;
  }

  function renderSelected(data, byDate) {
    var monday = mondayOf(selected);
    var info = weekData(monday, sessionsOf(monday), data).days[daysBetween(monday, selected)];
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', DAYS[daysBetween(monday, selected)] + ' ' + shortDate(selected)));
    var list = byDate[selected] || [];
    if (list.length) card.appendChild(raceList(list, 'day'));
    var lines = el('ul');
    info.sessions.forEach(function (s) {
      var state = s.status === 'fait' ? 'fait' : s.status === 'partiel' ? 'partiel'
        : selected < today() ? 'non fait' : 'prévu';
      lines.appendChild(el('li', '', ALL_SPORTS[s.sport] + ' · ' + fmt(s.minutes) + ' · ' + state));
    });
    info.extras.forEach(function (a) {
      var sport = a.renfo ? 'renfo' : a.sport;
      lines.appendChild(el('li', '', 'En plus : ' + (has(ALL_SPORTS, sport) ? ALL_SPORTS[sport] : 'Autre') + ' · ' + fmt(a.minutes)));
    });
    if (info.sessions.length || info.extras.length) card.appendChild(lines);
    else if (!list.length) card.appendChild(el('p', 'meta', 'Rien ce jour-là.'));
    card.appendChild(button('cal-add-day', 'Ajouter une course ce jour', '', function () { openForm(null, selected); }));
    return card;
  }

  function renderYear(data, all) {
    var grid = el('div', 'cal-year');
    var weeks = {};
    MONTHS.forEach(function (name, month) {
      var prefix = shown.year + '-' + two(month + 1);
      var planned = 0, done = 0;
      monthWeeks(shown.year, month).forEach(function (monday) {
        var week = weeks[monday] || (weeks[monday] = weekData(monday, sessionsOf(monday), data));
        // Compté jour par jour, pour ne pas compter deux fois une semaine à cheval.
        week.days.forEach(function (info) {
          if (info.date.slice(0, 7) !== prefix) return;
          info.sessions.forEach(function (s) {
            planned += s.minutes;
            if (s.status) done += s.minutes;
          });
        });
      });
      var card = el('section', 'card cal-mini');
      var open = button('cal-m-' + (month + 1), name, '', function () {
        mode = 'mois';
        shown = { year: shown.year, month: month };
        selected = '';
        refresh();
      });
      card.appendChild(open);
      card.appendChild(el('p', 'meta', planned ? 'Prévu ' + fmt(planned) + ' · séances faites ' + fmt(done) : 'Rien d\'enregistré'));
      var list = el('ul');
      all.filter(function (r) { return r.date.slice(0, 7) === prefix; }).forEach(function (r) {
        var item = el('li');
        item.appendChild(el('span', 'cal-prio prio-' + r.priority, r.priority));
        item.appendChild(el('span', '', Number(r.date.slice(8)) + ' · ' + r.name));
        list.appendChild(item);
      });
      card.appendChild(list);
      grid.appendChild(card);
    });
    return grid;
  }

  function render(container) {
    // Le prévu de la semaine affichée ailleurs est remis à jour avant lecture.
    if (root.WeekPlan && root.WeekPlan.record) root.WeekPlan.record();
    if (!shown) {
      var now = new Date();
      shown = { year: now.getFullYear(), month: now.getMonth() };
    }
    var all = races(store().get().races);
    var byDate = {};
    all.forEach(function (r) { (byDate[r.date] = byDate[r.date] || []).push(r); });

    var from, to;
    if (mode === 'mois') {
      var mondays = monthWeeks(shown.year, shown.month);
      from = mondays[0];
      to = addDays(mondays[mondays.length - 1], 6);
    } else {
      from = mondayOf(shown.year + '-01-01');
      to = addDays(mondayOf(shown.year + '-12-31'), 6);
    }
    var data = readActivities(from, to);

    container.appendChild(renderHead(data));
    if (draft) container.appendChild(renderForm());
    if (mode === 'mois') {
      container.appendChild(renderMonth(data, byDate));
      if (selected) container.appendChild(renderSelected(data, byDate));
    } else {
      container.appendChild(renderYear(data, all));
    }
    container.appendChild(renderRaces(all));
  }

  var api = { check: check, races: races, saveRace: saveRace, removeRace: removeRace, monthWeeks: monthWeeks,
    countdown: countdown, weekData: weekData };
  root.RaceCalendar = api;
  if (root.App) root.App.registerView({ id: 'calendrier', title: 'Calendrier', order: 1.5, render: render });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
