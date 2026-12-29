/* Onglet Semaine : réglages, tableau de bord et les 7 jours (voir SPEC2.md, « Semaine »). */
(function (root) {
  'use strict';

  var DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var SPORTS = { velo: 'Vélo', trail: 'Trail' };
  var ORIENTATIONS = { velo: 'Orienté vélo', trail: 'Orienté trail', mixte: 'Mixte' };
  var TYPES = { recup: 'Récup après course', dur: 'Entraînement dur', maintien: 'Maintien (sans séance clé)' };
  var INTENSITIES = { facile: 'facile', modere: 'modéré', dur: 'dur', libre: 'libre' };
  var LIEUX = { salle: 'salle', partout: 'partout' };
  var PHASES = { echauffement: true, corps: true, retour: true };
  var NEEDS = { velo: [['power', 'ta FTP'], ['fc', 'ta FC seuil']], trail: [['pace', 'ton allure 10 km'], ['fc', 'ta FC seuil']] };
  var ZONES = ['Z5', 'Z4', 'Z3', 'Z2', 'Z1'];
  var LONG_DEFAULT = 60; // minutes comptées pour un renfo long pas encore composé
  var ACTIVE_MIN = 30; // activité non prévue à partir de laquelle un jour n'est plus un repos
  var PAST_WEEKS = 4; // semaines précédentes auxquelles comparer la course à pied
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  var openDetails = {}; // détails dépliés, conservés d'un rendu à l'autre
  var el = function (tag, className, text) { return root.App.el(tag, className, text); };
  var fmt = function (min) { return root.App.formatMinutes(min); };

  // ---------- Lecture validée de l'état ----------

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function isDayIndex(v) { return Number.isInteger(v) && v >= 0 && v <= 6; }
  function isText(v) { return typeof v === 'string' && v !== ''; }
  function isDuration(v) { return typeof v === 'number' && isFinite(v) && v > 0 && v <= 1440; }
  function unique(list) { return list.filter(function (v, i) { return list.indexOf(v) === i; }); }
  function byId(list, id) { return list.filter(function (item) { return item.id === id; })[0]; }
  function sum(items) { return items.reduce(function (t, item) { return t + item.duration; }, 0); }

  function readSettings() {
    var s = root.Store.get().settings;
    return {
      orientation: has(ORIENTATIONS, s.orientation) ? s.orientation : 'mixte',
      type: has(TYPES, s.type) ? s.type : 'dur',
      hours: typeof s.hours === 'number' && s.hours >= 4 && s.hours <= 25 ? s.hours : 12,
      restDay: isDayIndex(s.restDay) ? s.restDay : 0,
      renfoDays: unique((Array.isArray(s.renfoDays) ? s.renfoDays : []).filter(isDayIndex)).sort()
    };
  }

  function longDays(settings) {
    return settings.renfoDays.filter(function (d) { return d !== settings.restDay; });
  }

  function cleanExercises(list) {
    return (Array.isArray(list) ? list : []).filter(isObject).map(function (ex) {
      return { name: String(ex.name || ''), dose: String(ex.dose || '') };
    });
  }

  function readBricks() {
    var seen = {};
    return root.Store.allBricks().filter(function (b) {
      if (!isObject(b) || !isText(b.id) || !isText(b.name) || !isDuration(b.duration) || has(seen, b.id)) return false;
      seen[b.id] = true;
      return true;
    }).map(function (b) {
      return { id: b.id, name: b.name, duration: b.duration, goal: isText(b.goal) ? b.goal : '',
        lieu: has(LIEUX, b.lieu) ? b.lieu : '', legLoad: b.legLoad === 'fort' ? 'fort' : 'faible',
        exercises: cleanExercises(b.exercises) };
    });
  }

  // ---------- Blessure ----------

  var BLOCKABLE = { trail: 'Course à pied (trail)', velo: 'Vélo' };

  function readInjury() {
    var raw = root.Store.get().injury;
    if (!isObject(raw) || !Array.isArray(raw.blocked)) return null;
    var blocked = unique(raw.blocked).filter(function (s) { return has(BLOCKABLE, s); });
    if (!blocked.length) return null;
    return { blocked: blocked, since: isText(raw.since) ? raw.since : '', note: isText(raw.note) ? raw.note : '' };
  }

  // La blessure ne change que la semaine en cours et les suivantes, jamais le passé.
  function blockedFor(monday) {
    var injury = readInjury();
    return injury && monday >= root.Store.mondayOf() ? injury.blocked : [];
  }

  // Bouts choisis pour un jour, dans l'ordre où ils ont été cochés.
  function bricksFor(bricks, index) {
    var ids = root.Store.get().week.bricks[index];
    return unique(Array.isArray(ids) ? ids : [])
      .map(function (id) { return byId(bricks, id); }).filter(Boolean);
  }

  function readTemplates(bricks) {
    return root.Store.get().renfoTemplates.filter(function (t) {
      return isObject(t) && isText(t.id) && isText(t.name) && Array.isArray(t.brickIds);
    }).map(function (t) {
      return { id: t.id, name: t.name,
        brickIds: unique(t.brickIds).filter(function (id) { return byId(bricks, id); }) };
    }).filter(function (t) { return t.brickIds.length; });
  }

  function cleanStep(step) {
    if (!isObject(step) || ZONES.indexOf(step.zone) < 0) return null;
    // Un effort se compte en minutes, ou en mètres (séances de vitesse).
    var meters = typeof step.meters === 'number' && step.meters >= 50 && step.meters <= 20000 ? step.meters : 0;
    if (!meters && !isDuration(step.minutes)) return null;
    var rest = isDuration(step.restMinutes) ? step.restMinutes : 0;
    return {
      phase: has(PHASES, step.phase) ? step.phase : '',
      repeat: Number.isInteger(step.repeat) && step.repeat > 0 && step.repeat <= 100 ? step.repeat : 1,
      minutes: meters ? undefined : step.minutes,
      meters: meters || undefined,
      zone: step.zone,
      label: typeof step.label === 'string' ? step.label : '',
      restMinutes: rest,
      restZone: ZONES.indexOf(step.restZone) >= 0 ? step.restZone : 'Z1'
    };
  }

  // Appelle Workouts.<name> s'il existe et répond correctement, sinon null.
  function fromWorkouts(name, workout, isValid) {
    try {
      var lib = root.Workouts;
      var result = lib && lib[name](workout);
      return isValid(result) ? result : null;
    } catch (e) {
      return null;
    }
  }

  function localDuration(w) {
    return w.steps.reduce(function (t, s) { return t + s.repeat * ((s.minutes || 0) + s.restMinutes); }, 0);
  }

  function localZones(w) {
    var used = [];
    w.steps.forEach(function (s) {
      used.push(s.zone);
      if (s.restMinutes) used.push(s.restZone);
    });
    return ZONES.filter(function (z) { return used.indexOf(z) >= 0; });
  }

  function localDescribe(w) {
    return w.steps.map(function (s) {
      return (s.repeat > 1 ? s.repeat + ' x ' : '') + (s.meters ? s.meters + ' m' : fmt(s.minutes)) + ' ' + s.zone +
        (s.label ? ' ' + s.label : '') +
        (s.restMinutes ? ' (récup ' + fmt(s.restMinutes) + ' ' + s.restZone + ')' : '');
    }).join('\n');
  }

  function readWorkouts() {
    var seen = {};
    var result = [];
    root.Store.get().workouts.forEach(function (raw) {
      if (!isObject(raw) || !isText(raw.id) || !isText(raw.name) || !has(SPORTS, raw.sport) ||
        !Array.isArray(raw.steps) || has(seen, raw.id)) return;
      var w = { id: raw.id, name: raw.name, sport: raw.sport, key: raw.key === true,
        notes: typeof raw.notes === 'string' ? raw.notes : '',
        objective: typeof raw.objective === 'string' ? raw.objective : '',
        description: typeof raw.description === 'string' ? raw.description : '',
        steps: raw.steps.map(cleanStep).filter(Boolean) };
      if (!w.steps.length) return;
      seen[w.id] = true;
      var text = fromWorkouts('describe', w, function (r) { return isText(r) || (Array.isArray(r) && r.length); });
      if (Array.isArray(text)) text = text.join('\n');
      result.push({
        id: w.id, name: w.name, sport: w.sport, key: w.key, notes: w.notes,
        objective: w.objective, description: w.description,
        duration: fromWorkouts('duration', w, isDuration) || localDuration(w),
        steps: w.steps,
        targets: fromWorkouts('zonesUsed', w, function (r) { return Array.isArray(r) && r.length; }) || localZones(w),
        text: text || localDescribe(w)
      });
    });
    return result;
  }

  // Chaque métrique est testée seule : une valeur invalide n'écarte que la sienne.
  function readZones(warnings) {
    var lib = root.SportZones;
    if (!lib) return null;
    var p = root.Store.get().profile;
    var values = { fcSeuil: p.fcSeuil, ftp: p.ftp, allure10k: p.allure10k };
    var valid = {};
    Object.keys(values).forEach(function (k) {
      try {
        var one = {};
        one[k] = k === 'allure10k' ? lib.parsePace(values[k]) : values[k];
        lib.compute(one);
        valid[k] = one[k];
      } catch (e) {
        warnings.push(e.message);
      }
    });
    try {
      return lib.compute(valid);
    } catch (e) {
      warnings.push(e.message);
      return null;
    }
  }

  // ---------- Construction de la semaine ----------

  function buildWeek(ctx) {
    var settings = ctx.settings;
    var state = root.Store.get();
    var days = longDays(settings);
    var renfoByDay = {}; // le temps disponible d'un jour se réduit de son propre renfo
    var renfoMinutes = days.reduce(function (t, d) {
      renfoByDay[d] = sum(bricksFor(ctx.bricks, d)) || LONG_DEFAULT;
      return t + renfoByDay[d];
    }, 0);
    var blocked = blockedFor(state.weekStart);
    var generated = root.SportGenerator.generateWeek({
      blocked: blocked,
      // Renfo à surveiller quand on est blessé : jambes chargées, ou pas encore composé.
      heavyRenfoDays: days.filter(function (d) {
        var chosen = bricksFor(ctx.bricks, d);
        return !chosen.length || chosen.some(function (b) { return b.legLoad === 'fort'; });
      }),
      orientation: settings.orientation,
      type: settings.type,
      targetHours: settings.hours,
      restDay: settings.restDay,
      renfoDays: days,
      renfoMinutes: renfoMinutes,
      renfoByDay: renfoByDay,
      weekStart: state.weekStart, // à pied, vitesse et côtes alternent d'une semaine à l'autre
      preferences: state.preferences,
      profile: state.profile // allure 10 km, pour la durée des efforts en mètres
    });

    generated.days.forEach(function (day) {
      day.sessions = day.sessions.map(function (s) {
        var key = [settings.orientation, settings.type, settings.restDay, day.index, s.id].join(':');
        var chosen = state.week.sport[key];
        var sport = settings.type === 'maintien' && has(SPORTS, chosen) && blocked.indexOf(chosen) < 0 ? chosen : s.sport;
        var switched = sport !== s.sport;
        return {
          key: s.key, doneKey: key, sport: sport, duration: s.duration,
          title: switched ? 'Séance libre ' + SPORTS[sport].toLowerCase() : s.title,
          moment: s.moment, intensity: INTENSITIES[s.intensity] || s.intensity,
          targets: Array.isArray(s.targets) ? s.targets : [],
          // Sport basculé : les étapes d'origine ne valent plus, il reste une sortie libre en Z2.
          steps: (switched ? [{ phase: 'corps', repeat: 1, minutes: s.duration, zone: 'Z2', label: 'Sortie libre' }]
            : Array.isArray(s.steps) ? s.steps : []).map(cleanStep).filter(Boolean),
          objective: !switched && typeof s.objective === 'string' ? s.objective : '',
          text: switched ? root.SportGenerator.freeText[sport] : s.description
        };
      });
      var added = state.week.added[day.index];
      unique(Array.isArray(added) ? added : []).forEach(function (id) {
        var w = byId(ctx.workouts, id);
        if (!w) return;
        day.sessions.push({
          key: w.key, doneKey: 'perso:' + day.index + ':' + w.id, workoutId: w.id, sport: w.sport,
          duration: w.duration, title: w.name, targets: w.targets, steps: w.steps, objective: w.objective,
          text: w.description, notes: w.notes
        });
      });
      day.hasLongRenfo = days.indexOf(day.index) >= 0;
      day.bricks = day.hasLongRenfo ? bricksFor(ctx.bricks, day.index) : [];
      day.renfoMinutes = day.hasLongRenfo ? sum(day.bricks) || LONG_DEFAULT : 0;
    });
    return generated;
  }

  // La semaine personnalisée remplace les jours proposés : il n'y a qu'une semaine.
  function applyMine(week, monday) {
    var mine = root.MyWeek && root.MyWeek.followed ? root.MyWeek.followed(monday) : null;
    if (!mine) return false;
    var keys = root.MyWeek.doneKeys(mine);
    week.days.forEach(function (day) {
      var items = mine[day.index];
      var renfo = items.filter(function (it) { return it.sport === 'renfo'; });
      day.sessions = items.filter(function (it) { return it.sport !== 'renfo'; }).map(function (it) {
        return {
          uid: it.uid, key: it.key === true, doneKey: keys[it.uid], workoutId: it.workoutId, sport: it.sport,
          duration: it.duration, title: it.title, moment: it.moment, intensity: it.intensity,
          targets: Array.isArray(it.targets) ? it.targets : [],
          steps: (Array.isArray(it.steps) ? it.steps : []).map(cleanStep).filter(Boolean),
          objective: typeof it.objective === 'string' ? it.objective : '',
          text: it.text, notes: it.notes
        };
      });
      day.hasLongRenfo = renfo.length > 0;
      day.bricks = renfo.reduce(function (t, it) { return t.concat(Array.isArray(it.bricks) ? it.bricks : []); }, []);
      day.renfoMinutes = sum(renfo);
      if (items.length) day.isRest = false;
    });
    return true;
  }

  // Bouts du renfo long d'un jour, dans la version suivie sinon dans la semaine proposée.
  function setBricks(ctx, day, ids) {
    var chosen = ids.map(function (id) { return byId(ctx.bricks, id); }).filter(Boolean);
    if (!ctx.custom) return root.Store.update(function (s) { s.week.bricks[day.index] = ids.slice(); });
    root.MyWeek.change(ctx.monday, function (days) {
      var first = days[day.index].filter(function (it) { return it.sport === 'renfo'; })[0];
      if (!first) return;
      first.bricks = JSON.parse(JSON.stringify(chosen));
      first.duration = sum(chosen) || LONG_DEFAULT;
      days[day.index] = days[day.index].filter(function (it) { return it.sport !== 'renfo' || it === first; });
    });
  }

  function isDone(key) { return root.Store.get().week.done[key] === true; }
  function renfoKey(index) { return 'renfo:' + index; }

  // ---------- Dates et réalisé ----------

  function todayIso() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function shortDate(iso, withMonth) {
    var p = iso.split('-');
    var day = Number(p[2]) === 1 ? '1er' : String(Number(p[2]));
    return withMonth === false ? day : day + ' ' + MONTHS[Number(p[1]) - 1];
  }

  function weekLabel(monday) {
    var sunday = root.Store.addDays(monday, 6);
    var year = todayIso().slice(0, 4);
    return 'Semaine du ' + shortDate(monday, monday.slice(5, 7) !== sunday.slice(5, 7)) + ' au ' + shortDate(sunday) +
      (monday.slice(0, 4) !== year && sunday.slice(0, 4) !== year ? ' ' + sunday.slice(0, 4) : '');
  }

  // Séances prévues au format de Store.saveSessions (le renfo quotidien n'y figure pas).
  function plannedSessions(week, settings) {
    var list = [];
    week.days.forEach(function (day) {
      day.sessions.forEach(function (s) {
        list.push({ id: s.doneKey, day: day.index, sport: s.sport, minutes: s.duration,
          flexible: !week.custom && settings.type === 'maintien' && !s.workoutId, manual: isDone(s.doneKey) });
      });
      if (day.hasLongRenfo) {
        var key = renfoKey(day.index);
        list.push({ id: key, day: day.index, sport: 'renfo', minutes: day.renfoMinutes, flexible: false, manual: isDone(key) });
      }
    });
    return list;
  }

  // Lecture intervals.icu et rapprochement. Sans history.js (ou s'il échoue), on reste en cases manuelles.
  function readLog(sessions, monday) {
    var result = { status: 'off', hidden: 0, error: '', bySession: {}, extras: [], done: null };
    var lib = root.TrainingLog;
    if (!lib) return result;
    try {
      var read = lib.activities(monday, root.Store.addDays(monday, 6));
      var matched = lib.match(sessions, Array.isArray(read.list) ? read.list : [], monday);
      result.status = read.status;
      result.hidden = read.hidden > 0 ? read.hidden : 0;
      result.error = String((read.error && read.error.message) || read.error || '');
      result.bySession = matched.bySession;
      result.extras = matched.extras;
      result.done = matched.done;
    } catch (e) {
      result.status = 'error';
      result.error = 'le réalisé n\'a pas pu être calculé.';
    }
    return result;
  }

  function matchOf(ctx, key) { return has(ctx.log.bySession, key) ? ctx.log.bySession[key] : null; }
  function isAutoDone(ctx, key) { var m = matchOf(ctx, key); return !!m && m.status === 'fait'; }
  function isComplete(ctx, key) { return isDone(key) || isAutoDone(ctx, key); }

  function sportOf(activity) {
    if (activity.renfo === true) return 'renfo';
    return has(SPORTS, activity.sport) ? activity.sport : '';
  }

  function logLine(ctx, key) {
    var m = matchOf(ctx, key);
    if (!m) return null;
    var full = m.status === 'fait';
    return el('div', 'log' + (full ? '' : ' partial'), (full ? 'Fait' : 'Partiel') + ' · intervals.icu · ' + fmt(m.minutes) + ' réalisées');
  }

  // ---------- Petits composants ----------

  function details(key, summary) {
    var node = el('details');
    node.open = !!openDetails[key];
    node.addEventListener('toggle', function () { openDetails[key] = node.open; });
    var head = el('summary', '', summary);
    head.id = 'sum-' + key;
    node.appendChild(head);
    return node;
  }

  function checkbox(id, checked, label, onChange) {
    var wrapper = el('label');
    var input = el('input');
    input.type = 'checkbox';
    input.id = id;
    input.checked = checked;
    input.addEventListener('change', function () { onChange(input.checked); });
    wrapper.appendChild(input);
    wrapper.appendChild(el('span', '', label));
    return wrapper;
  }

  // Case verrouillée quand intervals.icu atteste la séance.
  function doneBox(ctx, key) {
    var box = el('div', 'checks');
    var auto = isAutoDone(ctx, key);
    var label = checkbox('done-' + key, auto || isDone(key), 'Fait', function (checked) {
      root.Store.update(function (s) {
        if (checked) s.week.done[key] = true;
        else delete s.week.done[key];
      });
    });
    label.firstChild.disabled = auto;
    box.appendChild(label);
    return box;
  }

  function button(id, className, text, onClick) {
    var node = el('button', className, text);
    node.type = 'button';
    node.id = id;
    node.addEventListener('click', onClick);
    return node;
  }

  // options : [[valeur, texte], …]
  function select(id, options, value) {
    var node = el('select');
    node.id = id;
    options.forEach(function (o) {
      var option = el('option', '', o[1]);
      option.value = o[0];
      node.appendChild(option);
    });
    node.value = value;
    return node;
  }

  function field(label, control) {
    var node = el('label', 'field', label);
    node.htmlFor = control.id;
    node.appendChild(control);
    return node;
  }

  function entries(map) { return Object.keys(map).map(function (k) { return [k, map[k]]; }); }

  function exerciseList(block) {
    var list = el('ul');
    block.exercises.forEach(function (ex) {
      list.appendChild(el('li', '', ex.name + ' : ' + ex.dose));
    });
    return list;
  }

  // ---------- Navigation entre les semaines et état de la lecture ----------

  function renderWeekNav(ctx) {
    var monday = ctx.monday;
    var current = root.Store.mondayOf();
    var card = el('section', 'card weeknav');
    card.appendChild(el('h2', 'card-title', weekLabel(monday)));
    var row = el('div', 'row');
    function go(id, text, target) {
      var node = button(id, 'btn', text, function () { root.Store.selectWeek(target); });
      row.appendChild(node);
      return node;
    }
    go('week-prev', '← Semaine précédente', root.Store.addDays(monday, -7));
    go('week-now', 'Cette semaine', current).disabled = monday === current;
    go('week-next', 'Semaine suivante →', root.Store.addDays(monday, 7));
    card.appendChild(row);
    return card;
  }

  function renderSource(ctx) {
    var log = ctx.log;
    var box = el('div', 'source');
    box.setAttribute('role', 'status');
    if (log.status === 'off') {
      var line = el('p', 'meta', 'Coche tes séances à la main, ou connecte intervals.icu pour les reprendre automatiquement : ');
      var link = el('a', '', 'onglet Suivi');
      link.href = '#suivi';
      line.appendChild(link);
      box.appendChild(line);
      return box;
    }
    if (log.status === 'loading') {
      box.appendChild(el('p', 'meta', 'Lecture des activités intervals.icu…'));
    } else if (log.status === 'error') {
      box.appendChild(el('p', 'warn', 'intervals.icu : ' + (log.error || 'lecture impossible.') +
        ' Les cases manuelles restent disponibles.'));
    } else {
      box.appendChild(el('p', 'meta', ctx.monday > todayIso()
        ? 'Semaine à venir : rien à reprendre d\'intervals.icu pour l\'instant.'
        : 'Activités intervals.icu reprises.'));
      if (log.hidden) {
        box.appendChild(el('p', 'warn', root.TrainingLog.hiddenText(log.hidden)));
      }
    }
    var reload = button('log-reload', 'btn', 'Actualiser', function () {
      root.TrainingLog.reload();
      root.App.refresh();
    });
    reload.disabled = log.status === 'loading';
    box.appendChild(reload);
    return box;
  }

  // ---------- Réglages et tableau de bord ----------

  function renderSettings(settings) {
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', 'Réglages de la semaine'));
    var row = el('div', 'row');

    function setting(id, label, options, key, convert) {
      var control = select(id, options, String(settings[key]));
      control.addEventListener('change', function () {
        root.Store.update(function (s) { s.settings[key] = convert ? convert(control.value) : control.value; });
      });
      row.appendChild(field(label, control));
    }
    setting('set-orientation', 'Orientation', entries(ORIENTATIONS), 'orientation');
    setting('set-type', 'Type de semaine', entries(TYPES), 'type');

    var hours = el('input');
    hours.type = 'number';
    hours.id = 'set-hours';
    hours.min = '4';
    hours.max = '25';
    hours.step = '0.5';
    hours.value = String(settings.hours);
    hours.addEventListener('change', function () {
      var value = parseFloat(hours.value);
      root.Store.update(function (s) {
        s.settings.hours = isNaN(value) ? settings.hours : Math.min(25, Math.max(4, value));
      });
    });
    row.appendChild(field('Heures par semaine', hours));
    setting('set-rest', 'Jour de repos', DAY_NAMES.map(function (n, i) { return [String(i), n]; }), 'restDay', Number);
    card.appendChild(row);
    if (!readInjury()) card.appendChild(renderInjuryForm());

    var group = el('fieldset', 'renfo-days');
    group.appendChild(el('legend', '', 'Jours de renfo long'));
    var checks = el('div', 'pills');
    DAY_NAMES.forEach(function (name, i) {
      var label = checkbox('set-renfo-' + i, i !== settings.restDay && settings.renfoDays.indexOf(i) >= 0, name.slice(0, 3), function (checked) {
        var next = settings.renfoDays.filter(function (d) { return d !== i; });
        if (checked) next.push(i);
        root.Store.update(function (s) { s.settings.renfoDays = next.sort(); });
      });
      label.firstChild.disabled = i === settings.restDay; // pas de renfo long le jour de repos
      label.firstChild.setAttribute('aria-label', name);
      label.title = i === settings.restDay ? name + ' : jour de repos' : name;
      checks.appendChild(label);
    });
    group.appendChild(checks);
    card.appendChild(group);

    card.appendChild(button('new-week', 'btn danger', 'Réinitialiser cette semaine', function () {
      if (!root.confirm('Réinitialiser cette semaine ? Les cases « Fait » et les changements de sport seront effacés. ' +
        'Les séances ajoutées et les renfos composés restent.')) return;
      // Les séances perso ajoutées restent en place : seuls le suivi et les bascules de sport repartent de zéro.
      root.Store.update(function (s) {
        s.week.done = {};
        s.week.sport = {};
      });
    }));
    return card;
  }

  // Formulaire replié : discret, mais à portée sous les réglages de la semaine.
  function renderInjuryForm() {
    var more = details('injury', 'Signaler une blessure');
    more.className = 'injury-form';
    var group = el('fieldset', 'renfo-days');
    group.appendChild(el('legend', '', 'Sport(s) à bloquer'));
    var pills = el('div', 'pills');
    var chosen = {};
    Object.keys(BLOCKABLE).forEach(function (sport) {
      pills.appendChild(checkbox('injury-' + sport, false, BLOCKABLE[sport], function (on) { chosen[sport] = on; }));
    });
    group.appendChild(pills);
    more.appendChild(group);
    var note = el('input');
    note.type = 'text';
    note.id = 'injury-note';
    note.maxLength = 200;
    note.placeholder = 'ex. douleur aux genoux';
    more.appendChild(field('Note (facultative)', note));
    var message = el('p', 'warn');
    message.setAttribute('role', 'alert');
    more.appendChild(button('injury-save', 'btn', 'Bloquer', function () {
      var blocked = Object.keys(BLOCKABLE).filter(function (s) { return chosen[s]; });
      if (!blocked.length) { message.textContent = 'Coche au moins un sport.'; return; }
      openDetails.injury = false;
      root.Store.update(function (s) { s.injury = { blocked: blocked, since: todayIso(), note: note.value.trim() }; });
    }));
    more.appendChild(message);
    return more;
  }

  function renderInjury(injury) {
    var box = el('div', 'card injury-banner');
    var names = injury.blocked.map(function (s) { return s === 'trail' ? 'course à pied' : 'vélo'; }).join(' et ');
    var since = /^\d{4}-\d{2}-\d{2}$/.test(injury.since) ? ' depuis le ' + shortDate(injury.since) : '';
    box.appendChild(el('p', '', 'Blessure signalée' + since + ' : pas de ' + names + '.' +
      (injury.note ? ' Note : ' + injury.note : '')));
    box.appendChild(button('injury-end', 'btn', 'Je suis rétabli', function () {
      root.Store.update(function (s) { s.injury = null; });
    }));
    return box;
  }

  // ---------- Avertissements ----------

  // Minutes de course des semaines précédentes : le réalisé d'intervals.icu si la semaine est finie
  // et la lecture complète, sinon le prévu enregistré. Une semaine inconnue est ignorée.
  function pastRunMinutes(monday) {
    var history = root.Store.get().history;
    var lib = root.TrainingLog;
    var read = null;
    var result = [];
    try {
      if (lib) read = lib.activities(root.Store.addDays(monday, -7 * PAST_WEEKS), root.Store.addDays(monday, -1));
    } catch (e) {
      read = null;
    }
    for (var i = 1; i <= PAST_WEEKS; i++) {
      var start = root.Store.addDays(monday, -7 * i);
      var entry = history && has(history, start) ? history[start] : null;
      var sessions = isObject(entry) && Array.isArray(entry.sessions) ? entry.sessions : [];
      if (read && read.status === 'ready' && !read.hidden && root.Store.addDays(start, 6) < todayIso()) {
        result.push(lib.match(sessions, read.list, start).done.trail);
      } else if (sessions.length) {
        result.push(sessions.reduce(function (t, s) {
          return t + (isObject(s) && s.sport === 'trail' && isDuration(s.minutes) ? s.minutes : 0);
        }, 0));
      }
    }
    return result;
  }

  function findAlerts(week, ctx) {
    if (!root.SportWarnings) return [];
    var days = week.days.map(function (day) {
      return {
        index: day.index, name: day.name, sessions: day.sessions, hasLongRenfo: day.hasLongRenfo,
        renfoMinutes: day.renfoMinutes, bricks: day.bricks,
        otherActivity: ctx.log.extras.some(function (a) {
          return a.day === day.index && !!sportOf(a) && a.minutes >= ACTIVE_MIN;
        })
      };
    });
    return root.SportWarnings.check({
      blocked: blockedFor(ctx.monday),
      type: ctx.settings.type,
      days: days,
      targetMinutes: week.targetMinutes + days.reduce(function (t, d) { return t + d.renfoMinutes; }, 0),
      pastRun: pastRunMinutes(ctx.monday)
    });
  }

  function renderConstraints(constraints, title) {
    var card = el('section', 'card alerts');
    card.appendChild(el('h2', 'card-title', title));
    var list = el('ul');
    constraints.forEach(function (text) { list.appendChild(el('li', '', text)); });
    card.appendChild(list);
    return card;
  }

  function renderAlerts(alerts) {
    var card = el('section', 'card alerts');
    card.setAttribute('role', 'status');
    card.appendChild(el('h2', 'card-title', 'Attention'));
    var list = el('ul');
    alerts.forEach(function (a) { list.appendChild(el('li', '', a.text)); });
    card.appendChild(list);
    return card;
  }

  // ---------- Tableau de bord ----------

  function renderDashboard(week, ctx) {
    var planned = { velo: 0, trail: 0, renfo: 0 };
    var done = { velo: 0, trail: 0, renfo: 0 };
    var daily = 0;
    var reserved = 0;
    var perDay = week.days.map(function (day) {
      var p = 0, d = 0;
      function count(sport, minutes, key) {
        planned[sport] += minutes;
        p += minutes;
        var m = matchOf(ctx, key);
        var real = m ? m.minutes : isDone(key) ? minutes : 0;
        done[sport] += real;
        d += real;
      }
      day.sessions.forEach(function (s) { count(s.sport, s.duration, s.doneKey); });
      if (day.hasLongRenfo) {
        count('renfo', day.renfoMinutes, renfoKey(day.index));
        if (!day.bricks.length) reserved += day.renfoMinutes;
      }
      ctx.log.extras.forEach(function (a) {
        // Comme le total : un renfo de 20 min ou moins (le quotidien) n'est pas compté.
        if (a.day === day.index && sportOf(a) && !(a.renfo && a.minutes <= 20)) d += a.minutes;
      });
      var renfo = dailyFor(ctx.settings, day.index);
      if (renfo) daily += renfo.duration;
      return { name: day.name, planned: p, done: d };
    });

    if (ctx.log.done) done = ctx.log.done; // TrainingLog fait foi (activités en plus comprises)
    var total = planned.velo + planned.trail + planned.renfo;
    var card = el('section', 'card');
    card.appendChild(el('h2', 'card-title', 'Tableau de bord'));

    var stats = el('div', 'stats');
    function stat(className, label, value, extra) {
      var box = el('div', 'stat' + (className ? ' ' + className : ''));
      box.appendChild(el('div', 'stat-label', label));
      box.appendChild(el('div', 'stat-value', value));
      if (extra) box.appendChild(el('div', 'meta', extra));
      stats.appendChild(box);
    }
    stat('', 'Volume prévu', fmt(total), 'objectif ' + fmt(week.targetMinutes + week.days.reduce(function (t, d) {
      return t + d.renfoMinutes;
    }, 0)));
    stat('', 'Réalisé', fmt(done.velo + done.trail + done.renfo),
      (total ? Math.round((done.velo + done.trail + done.renfo) * 100 / total) : 0) + ' % du prévu');
    stat('velo', 'Vélo (fait / prévu)', fmt(done.velo) + ' / ' + fmt(planned.velo));
    stat('trail', 'Trail (fait / prévu)', fmt(done.trail) + ' / ' + fmt(planned.trail));
    stat('renfo', 'Renfo long (fait / prévu)', fmt(done.renfo) + ' / ' + fmt(planned.renfo),
      reserved ? 'dont ' + fmt(reserved) + ' réservées, non composé' : '');
    stat('renfo', 'Renfo quotidien (à part)', fmt(daily), 'hors volume');
    card.appendChild(stats);

    var max = Math.max.apply(null, perDay.map(function (d) { return Math.max(d.planned, d.done); }).concat(1));
    var bars = el('div', 'bars');
    perDay.forEach(function (d) {
      var column = el('div', 'bar-col');
      column.title = d.name + ' : ' + fmt(d.done) + ' faites sur ' + fmt(d.planned);
      column.setAttribute('role', 'img');
      column.setAttribute('aria-label', column.title);
      var track = el('div', 'bar-track');
      [['planned', d.planned], ['done', d.done]].forEach(function (part) {
        var fill = el('div', 'bar-fill ' + part[0]);
        fill.style.height = Math.round(part[1] * 100 / max) + '%';
        track.appendChild(fill);
      });
      column.appendChild(track);
      column.appendChild(el('div', 'bar-label', d.name.slice(0, 3)));
      bars.appendChild(column);
    });
    card.appendChild(bars);

    ctx.warnings.forEach(function (w) { card.appendChild(el('div', 'warn', 'Profil : ' + w)); });
    return card;
  }

  // ---------- Jours ----------

  // ---------- Étapes et téléchargement ----------

  function stepDuration(minutes) {
    var lib = root.Workouts;
    return lib && lib.formatDuration && minutes < 60 ? lib.formatDuration(minutes) : fmt(minutes);
  }

  // [watts ou allure, fréquence cardiaque] d'une zone ; en mètres, l'allure visée remplace la fourchette.
  function targetsOf(ctx, sport, zoneId, meters) {
    var zone = (ctx.zones || []).filter(function (z) { return z.id === zoneId; })[0];
    var main = '—';
    var fc = '—';
    if (zone) {
      var lib = root.SportZones;
      if (sport === 'velo' && zone.power) main = lib.formatRange(zone.power, 'W');
      if (sport === 'trail' && zone.pace) {
        // Même cible que le fichier exporté pour un effort en mètres.
        var range = meters && root.WorkoutExport
          ? root.WorkoutExport.paceRange({ meters: meters, zone: zoneId }, root.Store.get().profile) : null;
        main = lib.formatPaceRange(range || zone.pace);
      }
      if (zone.fc) fc = lib.formatRange(zone.fc, 'bpm');
    }
    return [main, fc];
  }

  // Échauffement et retour au calme ne sont pas affichés (les fichiers téléchargés les gardent).
  function isBody(step) {
    if (step.phase) return step.phase === 'corps';
    return !/^\s*([ée]chauffement|retour au calme)/i.test(step.label);
  }

  // Charge estimée par Workouts.load, ou null.
  function loadOf(session) {
    try {
      var lib = root.Workouts;
      var load = lib && lib.load && session.steps.length ? lib.load(session.steps, session.sport) : null;
      return load && isFinite(load.score) && load.score >= 0 ? load : null;
    } catch (e) {
      return null;
    }
  }

  function renderSteps(session, ctx) {
    var box = el('div', 'steps');
    var steps = session.steps.filter(isBody);
    if (!steps.length) steps = session.steps;
    var easy = steps.every(function (st) { return st.zone === 'Z2' && !st.restMinutes && !st.meters; });

    if (easy) {
      var cible = targetsOf(ctx, session.sport, 'Z2').filter(function (t) { return t !== '—'; });
      box.appendChild(el('p', 'target-line', [fmt(session.duration) + ' en Z2'].concat(cible).join(' · ')));
    } else {
      var heads = ['Effort', 'Durée', 'Zone', session.sport === 'velo' ? 'Watts' : 'Allure', 'Cœur'];
      var table = el('table', 'steps-table');
      var head = el('tr');
      heads.forEach(function (h) {
        var th = el('th', '', h);
        th.scope = 'col';
        head.appendChild(th);
      });
      table.appendChild(head);
      var line = function (className, cells) {
        var tr = el('tr', className);
        cells.forEach(function (text, i) {
          var td = el('td', '', text);
          td.setAttribute('data-label', heads[i]);
          tr.appendChild(td);
        });
        table.appendChild(tr);
      };
      steps.forEach(function (step) {
        var length = step.meters ? step.meters + ' m' : stepDuration(step.minutes);
        line('', [step.label || 'Effort', (step.repeat > 1 ? step.repeat + ' × ' : '') + length, step.zone]
          .concat(targetsOf(ctx, session.sport, step.zone, step.meters)));
        if (step.restMinutes) {
          line('rest-row', ['Récupération' + (step.repeat > 1 ? ' après chaque' : ''), stepDuration(step.restMinutes), step.restZone]
            .concat(targetsOf(ctx, session.sport, step.restZone)));
        }
      });
      box.appendChild(table);
    }

    var first = ctx.zones && ctx.zones[0];
    var missing = NEEDS[session.sport].filter(function (n) { return !first || !first[n[0]]; })
      .map(function (n) { return n[1]; });
    if (missing.length) {
      var note = el('p', 'meta', 'Pour voir toutes les valeurs, renseigne ' + missing.join(' et ') + ' dans ');
      var link = el('a', '', 'Paramètres');
      link.href = '#profil';
      note.appendChild(link);
      box.appendChild(note);
    }
    if (session.sport === 'trail') {
      box.appendChild(el('p', 'meta', 'L\'allure ne vaut que sur le plat : en côte et en descente, fie-toi au cœur.'));
    }
    return box;
  }

  function renderExport(day, session, ctx) {
    var lib = root.WorkoutExport;
    if (!lib || !session.steps.length) return null;
    var data = { name: session.title, sport: session.sport, steps: session.steps,
      date: root.Store.addDays(ctx.monday, day.index) };
    var options;
    try {
      options = lib.options(data, root.Store.get().profile);
    } catch (e) {
      return null;
    }
    if (!Array.isArray(options) || !options.length) return null;
    var more = details('x:' + session.doneKey, 'Envoyer sur mon compteur ou ma montre');
    var message = el('p', 'meta');
    message.setAttribute('role', 'status');
    function show(className, text) {
      message.className = className;
      message.textContent = text;
    }
    options.forEach(function (option) {
      var row = el('div', 'export-option');
      row.appendChild(button('export-' + session.doneKey + '-' + option.id, 'btn', String(option.label), function () {
        try {
          var file = lib.download(option.id, data, root.Store.get().profile);
          show('meta', file ? 'Fichier téléchargé : ' + file : '');
        } catch (e) {
          show('warn', e && e.message || 'Téléchargement impossible.');
        }
      }));
      if (option.hint) row.appendChild(el('p', 'meta', String(option.hint)));
      more.appendChild(row);
    });
    more.appendChild(message);
    return more;
  }

  function renderSession(day, session, ctx) {
    var node = el('div', 'session ' + session.sport + (isComplete(ctx, session.doneKey) ? ' done' : ''));
    var title = el('h3', '', session.title);
    if (session.key) title.appendChild(el('span', 'badge key', 'clé'));
    if (session.workoutId) title.appendChild(el('span', 'badge', 'perso'));
    node.appendChild(title);
    node.appendChild(el('div', 'meta', [SPORTS[session.sport], fmt(session.duration), session.moment, session.intensity]
      .filter(Boolean).join(' · ')));
    var load = loadOf(session);
    if (load) {
      var line = el('div', 'meta', 'Charge ≈ ' + Math.round(load.score) + ' (estimation)');
      if (root.Charts) root.Charts.mark(line, 'charge', load.score);
      node.appendChild(line);
    }
    var logged = logLine(ctx, session.doneKey);
    if (logged) node.appendChild(logged);
    if (session.objective) node.appendChild(el('p', 'objective', 'Objectif : ' + session.objective));

    if (session.steps.length) {
      node.appendChild(renderSteps(session, ctx));
    } else {
      session.targets.forEach(function (id, i) {
        var text = ctx.zones ? root.SportZones.describe(ctx.zones, session.sport, id) : '';
        node.appendChild(el('div', 'meta', (i ? '' : 'Cibles : ') + id + (text ? ' : ' + text : '')));
      });
    }

    var lines = String(session.text || '').split('\n').filter(Boolean);
    if (lines.length || session.notes) {
      var more = details('s:' + session.doneKey, 'Consignes');
      lines.forEach(function (line) { more.appendChild(el('p', '', line)); });
      if (session.notes) more.appendChild(el('p', 'meta', session.notes));
      node.appendChild(more);
    }

    var other = session.sport === 'velo' ? 'trail' : 'velo';
    if (ctx.settings.type === 'maintien' && !session.workoutId && blockedFor(ctx.monday).indexOf(other) < 0) {
      node.appendChild(button('sport-' + session.doneKey, 'btn', 'Passer en ' + SPORTS[other].toLowerCase(), function () {
        if (!ctx.custom) return root.Store.update(function (s) { s.week.sport[session.doneKey] = other; });
        root.MyWeek.change(ctx.monday, function (days) {
          days[day.index].forEach(function (it) {
            if (it.uid !== session.uid) return;
            it.sport = other;
            it.title = 'Séance libre ' + SPORTS[other].toLowerCase();
            it.steps = [{ phase: 'corps', repeat: 1, minutes: it.duration, zone: 'Z2', label: 'Sortie libre' }];
            it.text = root.SportGenerator.freeText[other];
            delete it.objective;
            delete it.notes;
          });
        });
      }));
    }
    var send = renderExport(day, session, ctx);
    if (send) node.appendChild(send);
    node.appendChild(doneBox(ctx, session.doneKey));

    if (session.workoutId) {
      node.appendChild(button('remove-' + session.doneKey, 'btn danger', 'Retirer', function () {
        function forget(s) {
          var list = s.week.added[day.index];
          if (Array.isArray(list)) s.week.added[day.index] = list.filter(function (id) { return id !== session.workoutId; });
          delete s.week.done[session.doneKey];
        }
        if (!ctx.custom) return root.Store.update(forget);
        root.MyWeek.change(ctx.monday, function (days) {
          days[day.index] = days[day.index].filter(function (it) { return it.uid !== session.uid; });
        }, forget);
      }));
    }
    return node;
  }

  function renderAdd(day, ctx) {
    var used = day.sessions.map(function (s) { return s.workoutId; });
    var free = ctx.workouts.filter(function (w) { return used.indexOf(w.id) < 0; });
    if (!free.length) return null;
    var row = el('div', 'row');
    var control = select('add-' + day.index, [['', 'Choisir une séance perso']].concat(free.map(function (w) {
      return [w.id, w.name + ' (' + SPORTS[w.sport] + ', ' + fmt(w.duration) + ')'];
    })), '');
    row.appendChild(field('Ajouter une séance', control));
    row.appendChild(button('add-btn-' + day.index, 'btn', 'Ajouter', function () {
      var id = control.value;
      if (!byId(free, id)) return;
      function remember(s) {
        var list = Array.isArray(s.week.added[day.index]) ? s.week.added[day.index] : [];
        s.week.added[day.index] = list.concat(id);
        delete s.week.done['perso:' + day.index + ':' + id];
      }
      if (!ctx.custom) return root.Store.update(remember);
      root.MyWeek.change(ctx.monday, function (days, newId) {
        var item = root.MyWeek.workoutItem(byId(free, id));
        item.uid = newId();
        days[day.index].push(item);
      }, remember);
    }));
    return row;
  }

  function dailyFor(settings, index) {
    var list = root.SPORT_DATA.dailyRenfo;
    var id = root.Store.get().week.daily[index];
    if (id === '') return undefined;
    var chosen = id === undefined ? undefined : byId(list, id);
    if (chosen) return chosen;
    // Rien de choisi (ou id inconnu) : proposition par défaut, sauf le jour de repos.
    return index === settings.restDay ? undefined : list[index % list.length];
  }

  function renderDaily(day, ctx) {
    var box = el('div', 'renfo');
    var chosen = dailyFor(ctx.settings, day.index);
    var control = select('daily-' + day.index, [['', 'Aucun']].concat(root.SPORT_DATA.dailyRenfo.map(function (r) {
      return [r.id, r.name + ' (' + r.duration + ' min)'];
    })), chosen ? chosen.id : '');
    control.addEventListener('change', function () {
      root.Store.update(function (s) { s.week.daily[day.index] = control.value; });
    });
    box.appendChild(field(day.isRest ? 'Renfo quotidien (optionnel)' : 'Renfo quotidien', control));
    if (chosen) {
      var more = details('d:' + day.index + ':' + chosen.id, 'Détail');
      more.appendChild(el('p', '', chosen.goal));
      more.appendChild(exerciseList(chosen));
      box.appendChild(more);
    }
    return box;
  }

  function renderComposer(day, ctx) {
    var box = el('div', 'renfo composer' + (isComplete(ctx, renfoKey(day.index)) ? ' done' : ''));
    var chosen = day.bricks;
    var ids = chosen.map(function (b) { return b.id; });
    var total = sum(chosen);
    box.appendChild(el('h3', '', 'Renfo long (soir)'));
    var logged = logLine(ctx, renfoKey(day.index));
    if (logged) box.appendChild(logged);

    var templates = readTemplates(ctx.bricks);
    if (templates.length) {
      var current = templates.filter(function (t) { return t.brickIds.join() === ids.join(); })[0];
      var control = select('tpl-' + day.index, [['', 'Choisir une séance']].concat(templates.map(function (t) {
        return [t.id, t.name];
      })), current ? current.id : '');
      var row = el('div', 'row');
      row.appendChild(field('Séance enregistrée', control));
      row.appendChild(button('tpl-btn-' + day.index, 'btn', 'Charger', function () {
        var template = byId(templates, control.value);
        if (!template) return;
        setBricks(ctx, day, template.brickIds);
      }));
      box.appendChild(row);
    }

    var pick = details('c:' + day.index, 'Choisir les bouts');
    var checks = el('div', 'checks');
    ctx.bricks.forEach(function (brick) {
      var label = brick.name + ' (' + brick.duration + ' min' + (brick.lieu ? ', ' + LIEUX[brick.lieu] : '') +
        (brick.legLoad === 'fort' ? ', jambes' : '') + ')';
      checks.appendChild(checkbox('brick-' + day.index + '-' + brick.id, ids.indexOf(brick.id) >= 0, label, function (checked) {
        var next = ids.filter(function (id) { return id !== brick.id; });
        if (checked) next.push(brick.id);
        setBricks(ctx, day, next);
      }));
    });
    pick.appendChild(checks);
    box.appendChild(pick);
    box.appendChild(el('div', 'meta', 'Durée : ' + fmt(chosen.length ? total : LONG_DEFAULT) + (chosen.length ? '' : ' réservées') + ' (repère ≈ 1 h)'));

    if (!chosen.length) {
      box.appendChild(el('div', 'meta', 'Aucun bout choisi.'));
    } else {
      if (total < 45) box.appendChild(el('div', 'warn', 'Séance courte : moins de 45 min.'));
      if (total > 75) box.appendChild(el('div', 'warn', 'Séance longue : plus de 75 min.'));
      var more = details('e:' + day.index, 'Exercices dans l\'ordre');
      var list = el('ol');
      chosen.forEach(function (brick) {
        var item = el('li', '', brick.name + ' (' + brick.duration + ' min' +
          (brick.lieu ? ', ' + LIEUX[brick.lieu] : '') + ')' + (brick.goal ? ' : ' + brick.goal : ''));
        item.appendChild(exerciseList(brick));
        list.appendChild(item);
      });
      more.appendChild(list);
      box.appendChild(more);
    }
    box.appendChild(doneBox(ctx, renfoKey(day.index)));
    return box;
  }

  function renderExtras(day, ctx) {
    var list = ctx.log.extras.filter(function (a) { return a.day === day.index; });
    if (!list.length) return null;
    var box = el('div', 'extras');
    box.appendChild(el('h3', '', 'Non prévu · intervals.icu'));
    var items = el('ul');
    list.forEach(function (a) {
      var sport = sportOf(a);
      var line = el('li', '', [sport === 'renfo' ? 'Renfo' : SPORTS[sport] || 'Autre sport', fmt(a.minutes),
        a.load > 0 ? 'charge ' + Math.round(a.load) : ''].filter(Boolean).join(' · '));
      if (root.Charts) root.Charts.mark(line, 'charge', a.load);
      items.appendChild(line);
    });
    box.appendChild(items);
    return box;
  }

  // Ligne repliée d'un jour : date, titres, durée, charge et ce qui demande attention.
  function daySummary(day, date, today, ctx) {
    var head = el('summary', 'day-head');
    head.id = 'sum-day-' + day.index;
    var title = el('h2', 'card-title', day.name + ' ' + shortDate(date));
    if (today) title.appendChild(el('span', 'badge today-badge', 'aujourd\'hui'));
    head.appendChild(title);

    var names = day.sessions.map(function (s) { return s.title; });
    var keys = day.sessions.map(function (s) { return s.doneKey; });
    var minutes = day.sessions.reduce(function (t, s) { return t + s.duration; }, 0);
    if (day.hasLongRenfo) {
      names.push('Renfo long');
      keys.push(renfoKey(day.index));
      minutes += day.renfoMinutes;
    }
    var score = day.sessions.reduce(function (t, s) {
      var load = loadOf(s);
      return t + (load ? load.score : 0);
    }, 0);
    head.appendChild(el('span', 'day-titles', names.join(' + ') || (day.isRest ? 'Repos' : 'Rien de prévu')));
    var facts = [minutes ? fmt(minutes) : '', score ? 'charge ≈ ' + Math.round(score) : ''].filter(Boolean).join(' · ');
    if (facts) {
      var summary = el('span', 'meta', facts);
      if (score && root.Charts) root.Charts.mark(summary, 'charge', score);
      head.appendChild(summary);
    }
    if (keys.length && keys.every(function (k) { return isComplete(ctx, k); })) {
      head.appendChild(el('span', 'badge done-badge', '✓ fait'));
    }
    if (ctx.alerts.some(function (a) { return a.day === day.index; })) {
      head.appendChild(el('span', 'badge warn-badge', 'attention'));
    }
    return head;
  }

  function renderDay(day, ctx) {
    var date = root.Store.addDays(ctx.monday, day.index);
    var today = date === todayIso();
    var card = el('details', 'card day' + (day.isRest ? ' rest' : '') + (today ? ' today' : ''));
    if (today) card.setAttribute('aria-current', 'date');
    var key = 'day:' + date;
    card.open = has(openDetails, key) ? openDetails[key] : today;
    card.addEventListener('toggle', function () { openDetails[key] = card.open; });
    card.appendChild(daySummary(day, date, today, ctx));
    ctx.alerts.forEach(function (a) {
      if (a.day === day.index) card.appendChild(el('div', 'warn alert-day', a.text));
    });
    day.sessions.forEach(function (session) { card.appendChild(renderSession(day, session, ctx)); });
    if (day.hasLongRenfo) card.appendChild(renderComposer(day, ctx));
    var extras = renderExtras(day, ctx);
    if (extras) card.appendChild(extras);
    card.appendChild(renderDaily(day, ctx));
    var add = renderAdd(day, ctx);
    if (add) card.appendChild(add);
    return card;
  }

  // Ce que le suivi doit retenir : « Ma version » si elle est suivie, sinon la proposition.
  function mySessions(monday) {
    try {
      var mine = root.MyWeek && root.MyWeek.planned ? root.MyWeek.planned(monday) : null;
      return Array.isArray(mine) ? mine : null;
    } catch (e) {
      return null;
    }
  }

  function renderMine(ctx) {
    var card = el('div', 'card mine-banner');
    card.appendChild(el('p', '', 'Semaine personnalisée : un changement de réglages ou une blessure ne la modifie plus.'));
    var link = el('a', '', 'La modifier dans Personnalisation');
    link.href = '#ma-semaine';
    card.appendChild(link);
    card.appendChild(button('week-revert', 'btn', 'Revenir à la semaine proposée', function () {
      if (!root.confirm('Abandonner ta version et revenir à la semaine proposée ?')) return;
      root.MyWeek.revert(ctx.monday);
    }));
    return card;
  }

  // Sur petit écran, les alertes sont sous la semaine : une ligne discrète y mène.
  function renderHint(count) {
    return button('plan-hint', 'btn plan-hint', '⚠ ' + (count > 1 ? count + ' points d\'attention' : '1 point d\'attention') + ' ↓',
      function () {
        var node = root.document.getElementById('plan-side');
        if (node && node.scrollIntoView) node.scrollIntoView({ behavior: 'smooth' });
      });
  }

  function render(container) {
    var ctx = { settings: readSettings(), bricks: readBricks(), workouts: readWorkouts(), warnings: [] };
    ctx.zones = readZones(ctx.warnings);
    var week = buildWeek(ctx);
    ctx.monday = root.Store.get().weekStart;
    ctx.custom = applyMine(week, ctx.monday);
    week.custom = ctx.custom;
    var sessions = mySessions(ctx.monday) || plannedSessions(week, ctx.settings);
    root.Store.saveSessions(sessions);
    ctx.log = readLog(sessions, ctx.monday);
    // Les notes du générateur décrivent la proposition, pas une version personnalisée.
    var constraints = !ctx.custom && Array.isArray(week.constraintNotes) ? week.constraintNotes.filter(isText) : [];
    // Le générateur explique déjà un volume impossible : ne pas le répéter en avertissement.
    var explained = constraints.some(function (text) { return text.indexOf('Volume visé') === 0; });
    ctx.alerts = findAlerts(week, ctx).filter(function (a) { return !(explained && a.id === 'objectif-hors-atteinte'); });

    var layout = el('div', 'plan-layout');
    var main = el('div', 'plan-main');
    var side = el('div', 'plan-side');
    side.id = 'plan-side';
    main.appendChild(renderWeekNav(ctx));
    var injury = readInjury();
    var count = ctx.alerts.length + constraints.length + (injury ? 1 : 0);
    if (count) main.appendChild(renderHint(count));
    var grid = el('div', 'week');
    week.days.forEach(function (day) { grid.appendChild(renderDay(day, ctx)); });
    main.appendChild(grid);
    if (injury) side.appendChild(renderInjury(injury));
    if (ctx.alerts.length) side.appendChild(renderAlerts(ctx.alerts));
    if (constraints.length) side.appendChild(renderConstraints(constraints,
      blockedFor(ctx.monday).length ? 'Semaine adaptée à ta blessure' : 'Ce que ta semaine ne peut pas tenir'));
    if (ctx.custom) side.appendChild(renderMine(ctx));
    var source = el('section', 'card');
    source.appendChild(renderSource(ctx));
    side.appendChild(source);
    side.appendChild(renderDashboard(week, ctx));
    side.appendChild(renderSettings(ctx.settings));
    layout.appendChild(main);
    layout.appendChild(side);
    container.appendChild(layout);
  }

  // Le prévu enregistré des autres semaines personnalisées (en cours et à venir) suit la version.
  function recordOthers() {
    var state = root.Store.get();
    var changed = false;
    Object.keys(isObject(state.customWeeks) ? state.customWeeks : {}).forEach(function (monday) {
      if (monday === state.weekStart || monday < root.Store.mondayOf() || !isObject(state.history[monday])) return;
      var list = mySessions(monday);
      if (!list || JSON.stringify(list) === JSON.stringify(state.history[monday].sessions)) return;
      state.history[monday].sessions = list;
      changed = true;
    });
    if (changed) root.Store.save();
  }

  function context() {
    return { settings: readSettings(), bricks: readBricks(), workouts: readWorkouts(), warnings: [] };
  }

  // Pour les autres onglets.
  root.WeekPlan = {
    // Remet à jour le prévu enregistré de la semaine affichée.
    record: function () {
      var ctx = context();
      var week = buildWeek(ctx);
      root.Store.saveSessions(mySessions(root.Store.get().weekStart) || plannedSessions(week, ctx.settings));
      recordOthers();
    },
    // La semaine proposée, en lecture seule (rien n'est enregistré).
    proposed: function () {
      var ctx = context();
      var week = buildWeek(ctx);
      return {
        monday: root.Store.get().weekStart,
        blocked: blockedFor(root.Store.get().weekStart),
        targetMinutes: week.targetMinutes, // endurance seule : ajouter les renfoMinutes des jours pour le total
        pastRun: pastRunMinutes(root.Store.get().weekStart),
        days: week.days,
        workouts: ctx.workouts,
        bricks: ctx.bricks,
        templates: readTemplates(ctx.bricks)
      };
    },
    // Objectif et corps d'une séance, tels qu'affichés dans la semaine ; null s'il n'y a rien à montrer.
    detail: function (session) {
      if (!isObject(session) || !has(SPORTS, session.sport)) return null;
      var steps = (Array.isArray(session.steps) ? session.steps : []).map(cleanStep).filter(Boolean);
      var objective = typeof session.objective === 'string' ? session.objective : '';
      if (!steps.length && !objective) return null;
      var box = el('div', 'session-detail');
      if (objective) box.appendChild(el('p', 'objective', 'Objectif : ' + objective));
      if (steps.length) {
        box.appendChild(renderSteps({ sport: session.sport, duration: session.duration, steps: steps },
          { zones: readZones([]) }));
      }
      return box;
    }
  };

  root.App.registerView({ id: 'semaine', title: 'Semaine', sub: 'Planning', order: 1, render: render });
})(typeof window !== 'undefined' ? window : globalThis);
