/* Sous-onglet « Personnalisation » (SPEC6) : composer sa semaine avec des copies des séances.
   Une seule semaine : la proposition tant que rien n'est changé, sinon state.customWeeks[lundi] = { active, days },
   que le planning, le suivi, l'historique et le calendrier reprennent (MyWeek.followed / MyWeek.planned).
   `active` ne sert plus que pour les semaines passées : un ancien brouillon non suivi n'y réécrit pas l'historique. */
(function (root) {
  'use strict';

  var DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var SPORTS = { velo: 'Vélo', trail: 'Trail', renfo: 'Renfo' };
  var RENFO_LIBRE = 60; // minutes d'un renfo long pas encore composé
  var LOAD_MARGIN = 0.2; // au-delà de +20 % de charge sur la proposition, on le signale

  var picking = '';     // carte dont le choix du jour est ouvert
  var openItems = {};   // détails dépliés, conservés d'un rendu à l'autre
  var poolOpen = true;
  var status = '';      // dernier déplacement, annoncé aux lecteurs d'écran
  var dragged = null;   // { pool: clé } ou { day, uid }
  var baseFilter = { q: '', sport: '', category: '' }; // recherche dans la base de séances
  var menu = null;      // menu « + » ouvert : { day, source, q }
  var report = null;    // compte rendu du dernier complément automatique (et de quoi l'annuler)

  // ---------- Logique (sans DOM) ----------

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function isDay(d) { return Number.isInteger(d) && d >= 0 && d <= 6; }
  function emptyDays() { return [[], [], [], [], [], [], []]; }

  function isItem(it) {
    return isObject(it) && typeof it.uid === 'string' && it.uid !== '' && typeof it.title === 'string' &&
      Object.prototype.hasOwnProperty.call(SPORTS, it.sport) &&
      typeof it.duration === 'number' && it.duration > 0 && it.duration <= 1440;
  }

  // Version enregistrée exploitable, ou null. Les éléments abîmés sont écartés.
  function read(saved) {
    if (!isObject(saved) || !Array.isArray(saved.days)) return null;
    return { active: saved.active === true, days: emptyDays().map(function (empty, d) {
      return Array.isArray(saved.days[d]) ? saved.days[d].filter(isItem) : empty;
    }) };
  }

  function sessionItem(s, day) {
    var it = { title: String(s.title || 'Séance'), sport: s.sport, duration: s.duration };
    ['key', 'steps', 'objective', 'text', 'notes', 'moment', 'intensity', 'targets', 'workoutId'].forEach(function (k) {
      if (s[k] !== undefined && s[k] !== null && s[k] !== '') it[k] = copy(s[k]);
    });
    if (isDay(day) && s.doneKey) { it.src = s.doneKey; it.srcDay = day; }
    return it;
  }

  function workoutItem(w) {
    var s = copy(w);
    s.title = w.name;
    s.workoutId = w.id;
    delete s.doneKey;
    return sessionItem(s);
  }

  function renfoItem(title, bricks, minutes) {
    var list = copy(bricks || []);
    var total = list.reduce(function (t, b) { return t + (b.duration || 0); }, 0);
    return { title: title, sport: 'renfo', duration: total || minutes || RENFO_LIBRE, bricks: list };
  }

  // Les 7 jours de la proposition, sous forme de copies.
  function fromProposal(proposed, newId) {
    var days = emptyDays();
    ((proposed && proposed.days) || []).forEach(function (day) {
      if (!isDay(day.index)) return;
      var items = (day.sessions || []).map(function (s) { return sessionItem(s, day.index); });
      if (day.hasLongRenfo) items.push(renfoItem('Renfo long', day.bricks, day.renfoMinutes));
      days[day.index] = items.map(function (it) { it.uid = newId(); return it; }).filter(isItem);
    });
    return days;
  }

  function add(days, day, item, uid) {
    var next = copy(days);
    var it = copy(item);
    it.uid = uid;
    if (isDay(day) && isItem(it)) next[day].push(it);
    return next;
  }

  function find(days, day, uid) {
    return isDay(day) ? days[day].filter(function (it) { return it.uid === uid; })[0] : undefined;
  }

  function remove(days, day, uid) {
    var next = copy(days);
    if (isDay(day)) next[day] = next[day].filter(function (it) { return it.uid !== uid; });
    return next;
  }

  function move(days, from, uid, to) {
    var it = find(days, from, uid);
    if (!it || !isDay(to) || from === to) return copy(days);
    return add(remove(days, from, uid), to, it, uid);
  }

  // Identifiants de suivi : ceux de la proposition tant que la séance reste à sa place,
  // pour que les cases « Fait » déjà cochées restent justes.
  function doneKeys(days) {
    var used = {}, keys = {};
    days.forEach(function (items, d) {
      items.forEach(function (it) {
        // Les renfos d'un jour forment un seul bloc (comme dans le planning) : une seule clé.
        if (it.sport === 'renfo') { keys[it.uid] = 'renfo:' + d; return; }
        var k = it.src && it.srcDay === d ? it.src
          : it.workoutId ? 'perso:' + d + ':' + it.workoutId : 'mw:' + it.uid;
        if (used[k]) k = 'mw:' + it.uid;
        used[k] = true;
        keys[it.uid] = k;
      });
    });
    return keys;
  }

  // Liste au format de Store.saveSessions.
  function sessionList(days, done) {
    var keys = doneKeys(days), list = [];
    days.forEach(function (items, d) {
      var renfo = null;
      items.forEach(function (it) {
        var k = keys[it.uid];
        if (it.sport === 'renfo') {
          if (renfo) { renfo.minutes += it.duration; return; }
          renfo = { id: k, day: d, sport: 'renfo', minutes: it.duration, flexible: false, manual: !!done && done[k] === true };
          list.push(renfo);
          return;
        }
        list.push({ id: k, day: d, sport: it.sport, minutes: it.duration, flexible: false,
          manual: !!done && done[k] === true });
      });
    });
    return list;
  }

  function loadOf(item) {
    var lib = root.Workouts;
    if (item.sport === 'renfo' || !lib || !lib.load || !item.steps || !item.steps.length) return null;
    try {
      var r = lib.load(item.steps, item.sport);
      return r && typeof r.score === 'number' && isFinite(r.score) ? r : null;
    } catch (e) {
      return null;
    }
  }

  function totals(items) {
    return items.reduce(function (t, it) {
      var load = loadOf(it);
      t.minutes += it.duration;
      t.load += load ? load.score : 0;
      return t;
    }, { minutes: 0, load: 0 });
  }

  function flatten(days) { return days.reduce(function (t, items) { return t.concat(items); }, []); }

  function warnings(days, proposed, settingsType) {
    var lib = root.SportWarnings;
    var out = [];
    if (lib) {
      // La proposition donne l'endurance seule : on ajoute ses renfos longs.
      var target = proposed && proposed.targetMinutes ? proposed.days.reduce(function (t, d) {
        return t + (d.hasLongRenfo ? d.renfoMinutes || 0 : 0);
      }, proposed.targetMinutes) : 0;
      out = lib.check({
        type: settingsType,
        targetMinutes: target,
        pastRun: (proposed && proposed.pastRun) || [],
        days: days.map(function (items, d) {
          var renfo = items.filter(function (it) { return it.sport === 'renfo'; });
          return {
            index: d, name: DAY_NAMES[d],
            sessions: items.filter(function (it) { return it.sport !== 'renfo'; }),
            hasLongRenfo: renfo.length > 0,
            renfoMinutes: totals(renfo).minutes,
            bricks: renfo.reduce(function (t, it) { return t.concat(it.bricks || []); }, [])
          };
        })
      }).map(function (a) { return a.text; });
    }
    if (proposed) {
      var mine = totals(flatten(days)).load;
      var base = totals(flatten(fromProposal(proposed, function () { return 'x'; }))).load;
      if (base > 0 && mine > base * (1 + LOAD_MARGIN)) {
        out.push('Charge estimée ' + Math.round(mine) + ' contre ' + Math.round(base) +
          ' dans la semaine proposée : nettement plus dur, garde de la récupération.');
      }
    }
    return out;
  }

  // ---------- Base de séances (library.js) ----------

  function plain(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Copie autonome d'une séance de la base. Les phrases sur l'échauffement et le retour au calme sont ôtées.
  function baseItem(s) {
    var notes = (String(s.description || '').match(/[^.!?\n]+[.!?]*/g) || []).filter(function (part) {
      return !/echauff|retour au calme/.test(plain(part));
    }).join('').trim();
    return sessionItem({ title: s.name, sport: s.sport, duration: s.duration, steps: s.steps,
      objective: s.objective, notes: notes });
  }

  // Vélo puis trail, puis catégorie et nom ; filtrée par sport, catégorie et mots cherchés.
  function search(list, filter) {
    var f = filter || {};
    var words = plain(f.q).split(/\s+/).filter(Boolean);
    var order = { velo: 0, trail: 1 };
    return (Array.isArray(list) ? list : []).filter(function (s) {
      if (!isObject(s) || !s.id || !s.name || !(s.sport in order) || !(s.duration > 0) || !Array.isArray(s.steps)) return false;
      if (f.sport && s.sport !== f.sport) return false;
      if (f.category && String(s.category) !== f.category) return false;
      var text = plain([s.name, s.category, s.objective, SPORTS[s.sport]].join(' '));
      return words.every(function (w) { return text.indexOf(w) >= 0; });
    }).sort(function (a, b) {
      return order[a.sport] - order[b.sport] || String(a.category).localeCompare(String(b.category), 'fr') ||
        a.duration - b.duration || String(a.name).localeCompare(String(b.name), 'fr', { numeric: true });
    });
  }

  // Sports bloqués par une blessure, pour la semaine en cours et les suivantes.
  function blockedSports(monday) {
    var injury = store().get().injury;
    return isObject(injury) && Array.isArray(injury.blocked) && monday >= store().mondayOf() ? injury.blocked : [];
  }

  // ---------- Compléter automatiquement ----------

  var MIN_MINUTES = { velo: 20, trail: 30 };
  var FILL_MAX = { velo: 120, trail: 75 }; // durée d'une séance facile ajoutée pour boucler le volume

  function isEndurance(it) { return it.sport !== 'renfo'; }

  // Séance exigeante : clé, ou assez d'effort en Z4-Z5 (les séances de la base n'ont pas de marque « clé »).
  function isHard(it) {
    if (!isEndurance(it)) return false;
    if (it.key || it.intensity === 'dur') return true;
    var minutes = 0, meters = 0;
    (it.steps || []).forEach(function (step) {
      if (step.zone !== 'Z4' && step.zone !== 'Z5') return;
      if (step.meters) meters += step.meters * (step.repeat || 1);
      else minutes += (step.minutes || 0) * (step.repeat || 1);
    });
    return minutes >= 8 || meters >= 1500;
  }

  function easyItem(sport, minutes, type) {
    var zone = type === 'recup' ? 'Z1' : 'Z2';
    return { title: sport === 'velo' ? 'Endurance fondamentale' : 'Footing en aisance', sport: sport, duration: minutes,
      intensity: 'facile', objective: 'Compléter le volume de la semaine sans fatigue inutile.',
      steps: [{ phase: 'corps', repeat: 1, minutes: minutes, zone: zone, label: 'Endurance', restMinutes: 0, restZone: 'Z1' }] };
  }

  /* Ajoute à `days` ce qui manque par rapport à la proposition, sans rien déplacer ni retirer.
     opts : { restDay, type, preferences, blocked, firstDay (premier jour non passé, 7 si tous passés), newId }
     -> { days, added: [{ day, item }], notes: [raisons] } */
  function complete(days, proposed, opts) {
    var next = copy(days), added = [], notes = [];
    function done() { return { days: next, added: added, notes: notes }; }
    var first = opts.firstDay || 0;
    if (first > 6) { notes.push('Semaine passée : rien à remplir.'); return done(); }
    var prefs = opts.preferences || {};
    var blocked = opts.blocked || [];
    var rest = isDay(opts.restDay) ? opts.restDay : 0;
    var model = (proposed && proposed.days) || [];

    function open(d) { return d >= first && d !== rest; }
    function room(d) {
      var max = Array.isArray(prefs.maxMinutes) ? Number(prefs.maxMinutes[d]) : 0;
      return max > 0 ? max - totals(next[d]).minutes : Infinity;
    }
    function put(d, item) {
      var it = copy(item);
      it.uid = opts.newId();
      next[d].push(it);
      added.push({ day: d, item: it });
    }

    // Renfos d'abord : ils réduisent le temps disponible du jour.
    var renfoModel = model.filter(function (day) { return day.hasLongRenfo; });
    var missing = renfoModel.length - flatten(next).filter(function (it) { return it.sport === 'renfo'; }).length;
    function hasRenfo(d) { return next[d].some(function (it) { return it.sport === 'renfo'; }); }
    renfoModel.forEach(function (day) {
      if (missing <= 0) return;
      var item = renfoItem('Renfo long', day.bricks, day.renfoMinutes);
      var target = [day.index].concat([0, 1, 2, 3, 4, 5, 6]).filter(function (d) {
        return open(d) && !hasRenfo(d) && room(d) >= item.duration;
      })[0];
      if (target === undefined) return;
      put(target, item);
      missing--;
    });
    if (missing > 0) notes.push('Renfo non ajouté : aucun jour libre (passé, repos ou temps maximal).');

    // Endurance : la référence est la proposition du générateur (réglages, préférences et blessure compris).
    var candidates = [];
    model.forEach(function (day) {
      (day.sessions || []).forEach(function (s) {
        if (s.workoutId || blocked.indexOf(s.sport) >= 0) return;
        candidates.push({ day: day.index, item: sessionItem(s, day.index) });
      });
    });
    function minutes(list, sport) {
      return list.reduce(function (t, it) { return t + (it.sport === sport || (!sport && isEndurance(it)) ? it.duration : 0); }, 0);
    }
    var wanted = candidates.map(function (c) { return c.item; });
    var target = minutes(wanted);
    var mine = minutes(flatten(next));
    var deficit = target - mine;
    // Le volume des jours passés n'est pas reporté sur la fin de semaine.
    var ahead = minutes(candidates.filter(function (c) { return c.day >= first; }).map(function (c) { return c.item; }));
    if (deficit > ahead) {
      deficit = ahead;
      if (first > 0) notes.push('Le volume des jours passés n\'est pas rattrapé.');
    }
    var sportLeft = {
      velo: minutes(wanted, 'velo') - minutes(flatten(next), 'velo'),
      trail: minutes(wanted, 'trail') - minutes(flatten(next), 'trail')
    };
    var keysLeft = wanted.filter(function (it) { return it.key; }).length - flatten(next).filter(isHard).length;

    var doubles = Array.isArray(prefs.doubleDays) ? prefs.doubleDays : [5, 6];
    function count(d) { return next[d].filter(isEndurance).length; }
    function hardOn(d) { return next[d].some(isHard); }
    function keyOk(d) { return !hardOn(d) && !hardOn((d + 1) % 7) && !hardOn((d + 6) % 7); }
    // Jours vides d'abord, puis une deuxième séance sur les jours de double.
    function pick(preferred, fits) {
      var order = [preferred, 0, 1, 2, 3, 4, 5, 6].filter(isDay);
      var empty = order.filter(function (d) { return open(d) && count(d) === 0 && fits(d); });
      if (empty.length) return empty[0];
      return order.filter(function (d) { return open(d) && count(d) === 1 && doubles.indexOf(d) >= 0 && fits(d); })[0];
    }
    function spend(sport, amount) { deficit -= amount; sportLeft[sport] -= amount; }
    function allowance(sport) { return Math.min(deficit, sportLeft[sport]); }

    var placed = flatten(next);
    candidates.sort(function (x, y) { return !!y.item.key - !!x.item.key || y.item.duration - x.item.duration; });
    var keyRefused = false;
    candidates.forEach(function (c) {
      var item = c.item, sport = item.sport, min = MIN_MINUTES[sport];
      if (item.src && placed.some(function (it) { return it.src === item.src; })) return;
      if (allowance(sport) < min) return;
      if (item.key) {
        // Une séance clé est prise entière ou pas du tout.
        var day = keysLeft > 0 && item.duration <= allowance(sport) + 15
          ? pick(c.day, function (d) { return keyOk(d) && room(d) >= item.duration; }) : undefined;
        if (day === undefined) { if (keysLeft > 0) keyRefused = true; return; }
        if (day !== item.srcDay) { delete item.src; delete item.srcDay; }
        put(day, item);
        keysLeft--;
        return spend(sport, item.duration);
      }
      var to = pick(c.day, function (d) { return room(d) >= min; });
      if (to === undefined) return;
      var length = Math.floor(Math.min(item.duration, allowance(sport) + 5, room(to)) / 5) * 5;
      if (length < min) return;
      if (length < item.duration) item = easyItem(sport, length, opts.type);
      else if (to !== item.srcDay) { delete item.src; delete item.srcDay; }
      put(to, item);
      spend(sport, item.duration);
    });

    // Ce qui manque encore est comblé par des séances faciles.
    ['velo', 'trail'].forEach(function (sport) {
      var min = MIN_MINUTES[sport];
      while (blocked.indexOf(sport) < 0 && allowance(sport) >= min) {
        var day = pick(-1, function (d) { return room(d) >= min; });
        if (day === undefined) return;
        var length = Math.floor(Math.min(allowance(sport), room(day), FILL_MAX[sport]) / 5) * 5;
        if (length < min) return;
        put(day, easyItem(sport, length, opts.type));
        spend(sport, length);
      }
    });

    if (keyRefused && keysLeft > 0) notes.push('Une séance clé n\'a pas été ajoutée : pas de jour assez long qui évite deux jours durs de suite.');
    if (blocked.indexOf('velo') >= 0 && blocked.indexOf('trail') >= 0) {
      notes.push('Vélo et trail bloqués par ta blessure : aucune séance d\'endurance.');
    } else if (blocked.length) {
      notes.push((blocked[0] === 'velo' ? 'Vélo' : 'Trail') + ' bloqué par ta blessure : rien n\'a été ajouté dans ce sport.');
    }
    var total = minutes(flatten(next));
    var goal = 'posé ' + hours(total) + ' pour ' + hours(target) + ' prévues';
    if (deficit >= 30) notes.push('Il reste un manque (' + goal + ') : jours passés, repos, doubles non permis ou temps maximal.');
    else if (!added.length && total < target - 30) notes.push('Rien à ajouter en endurance (' + goal + ').');
    else if (!added.length) notes.push('Rien à ajouter : ' + goal + '.');
    return done();
  }

  function hours(min) {
    var m = Math.round(min) % 60;
    return min < 60 ? Math.round(min) + ' min' : Math.floor(Math.round(min) / 60) + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }

  // Retire seulement ce que le complément a ajouté, où qu'il soit maintenant.
  function withoutAdded(days, uids) {
    return days.map(function (items) {
      return copy(items.filter(function (it) { return uids.indexOf(it.uid) < 0; }));
    });
  }

  function firstOpenDay(monday) {
    var now = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var today = now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate());
    for (var d = 0; d < 7; d++) if (store().addDays(monday, d) >= today) return d;
    return 7;
  }

  function runComplete(ctx) {
    var state = store().get(), settings = state.settings || {};
    var result = complete(ctx.week.days, ctx.proposed, {
      restDay: settings.restDay, type: settings.type, preferences: state.preferences,
      blocked: ctx.blocked, firstDay: firstOpenDay(ctx.monday), newId: newId
    });
    var lines = result.added.slice().sort(function (a, b) { return a.day - b.day; }).map(function (a) {
      return 'Ajouté ' + DAY_NAMES[a.day].toLowerCase() + ' : ' + a.item.title + ' (' + fmt(a.item.duration) + ').';
    }).concat(result.notes);
    report = { monday: ctx.monday, lines: lines, uids: result.added.map(function (a) { return a.item.uid; }),
      before: ctx.saved ? null : JSON.stringify(ctx.week.days) };
    if (result.added.length) return ctx.save(result.days, result.added.length + ' ajout(s). Tes séances n\'ont pas bougé.');
    status = '';
    root.App.refresh();
  }

  function undoComplete(ctx) {
    var days = withoutAdded(ctx.week.days, report.uids);
    // Aucune version avant le complément et rien d'autre changé : on revient à la proposition seule.
    var untouched = report.before === JSON.stringify(days);
    report = null;
    if (untouched) return revert(ctx.monday, 'Complément annulé.');
    ctx.save(days, 'Complément annulé.');
  }

  // ---------- Accès à l'état ----------

  function store() { return root.Store; }
  function newId() { return store().newId('mw'); }
  function stored(monday) {
    var all = store().get().customWeeks;
    return read(isObject(all) ? all[monday] : null);
  }

  // Les 7 jours de la version personnalisée qui fait foi, ou null (la proposition fait foi).
  function followed(monday) {
    var mine = stored(monday);
    return mine && (mine.active || monday >= store().mondayOf()) ? mine.days : null;
  }

  function planned(monday) {
    var days = followed(monday);
    if (!days) return null;
    var state = store().get();
    var week = monday === state.weekStart ? state.week : state.history[monday] && state.history[monday].week;
    return sessionList(days, week && week.done);
  }

  // Modification faite depuis le planning : `fn(days)` change une copie de la version suivie.
  function change(monday, fn, also) {
    var days = followed(monday);
    if (!days) return false;
    var next = copy(days);
    fn(next, newId);
    store().update(function (s) {
      s.customWeeks[monday] = { active: true, days: next };
      if (also) also(s);
    });
    return true;
  }

  // Retour à la proposition du générateur.
  function revert(monday, message) {
    status = message || '';
    report = null;
    store().update(function (s) { if (isObject(s.customWeeks)) delete s.customWeeks[monday]; });
  }

  function proposal() {
    try {
      return root.WeekPlan && root.WeekPlan.proposed ? root.WeekPlan.proposed() : null;
    } catch (e) {
      return null;
    }
  }

  // Ce qui est affiché : la version enregistrée, sinon des copies de la proposition.
  function current(monday, proposed) {
    var mine = stored(monday);
    var past = monday < store().mondayOf();
    if (mine) return { active: mine.active || !past, days: mine.days };
    var n = 0;
    // uid stables d'un rendu à l'autre (focus, détails ouverts) ; newId() ne produit jamais cette forme.
    return { active: !past, days: fromProposal(proposed, function () { return 'p' + (++n); }) };
  }

  function write(monday, week, message) {
    status = message || '';
    store().update(function (s) {
      if (!isObject(s.customWeeks)) s.customWeeks = {};
      s.customWeeks[monday] = week;
    });
  }

  // ---------- Rendu ----------

  function el(tag, className, text) { return root.App.el(tag, className, text); }
  function fmt(min) { return root.App.formatMinutes(min); }

  function button(id, label, className, onClick) {
    var b = el('button', 'btn' + (className ? ' ' + className : ''), label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function disclosure(key, label) {
    var node = el('details');
    node.open = !!openItems[key];
    node.addEventListener('toggle', function () { openItems[key] = node.open; });
    var head = el('summary', '', label);
    head.id = 'mw-sum-' + key;
    node.appendChild(head);
    return node;
  }

  function stepText(step) {
    var lib = root.Workouts;
    var length = step.meters ? step.meters + ' m'
      : lib && lib.formatDuration && step.minutes < 60 ? lib.formatDuration(step.minutes) : fmt(step.minutes);
    return (step.repeat > 1 ? step.repeat + ' × ' : '') + length + ' ' + step.zone +
      (step.label ? ' · ' + step.label : '') +
      (step.restMinutes ? ' (récup ' + fmt(step.restMinutes) + ' ' + step.restZone + ')' : '');
  }

  function detail(it) {
    if (it.sport === 'renfo') {
      var box = el('div');
      if (!it.bricks || !it.bricks.length) box.appendChild(el('p', 'meta', 'À composer dans le planning ou « Créer un renfo ».'));
      (it.bricks || []).forEach(function (b) {
        box.appendChild(el('p', '', b.name + ' (' + b.duration + ' min)'));
        var list = el('ul');
        (b.exercises || []).forEach(function (ex) { list.appendChild(el('li', '', ex.name + ' : ' + ex.dose)); });
        box.appendChild(list);
      });
      return box;
    }
    var node = el('div');
    if (it.notes) node.appendChild(el('p', 'meta', it.notes));
    // Même rendu que la semaine proposée (objectif, corps de séance, fourchettes).
    var shared = root.WeekPlan && root.WeekPlan.detail ? root.WeekPlan.detail(it) : null;
    if (shared) {
      node.appendChild(shared);
      return node;
    }
    if (it.objective) node.appendChild(el('p', '', 'Objectif : ' + it.objective));
    var steps = (it.steps || []).filter(function (s) { return s.phase !== 'echauffement' && s.phase !== 'retour'; });
    var lines = el('ul');
    steps.forEach(function (s) { lines.appendChild(el('li', '', stepText(s))); });
    node.appendChild(lines);
    return node;
  }

  function summaryLine(it) {
    var load = loadOf(it);
    return [SPORTS[it.sport], fmt(it.duration), load ? 'charge ' + Math.round(load.score) : '']
      .filter(Boolean).join(' · ');
  }

  // Ligne de résumé avec la plage de charge, colorée et nommée.
  function summaryNode(tag, it, suffix) {
    var node = el(tag, 'meta', summaryLine(it) + (suffix || ''));
    var load = loadOf(it);
    if (load && root.Charts) root.Charts.mark(node, 'charge', load.score);
    return node;
  }

  function makeDraggable(node, data) {
    node.draggable = true;
    node.addEventListener('dragstart', function (e) {
      dragged = data;
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', 'ma-semaine');
        e.dataTransfer.effectAllowed = 'copyMove';
      }
    });
    node.addEventListener('dragend', function () { dragged = null; });
  }

  function itemCard(it, id, lazy) {
    var card = el('div', 'mw-item ' + it.sport);
    var title = el('div', 'mw-title', it.title);
    if (it.key) title.appendChild(el('span', 'badge key', 'clé'));
    card.appendChild(title);
    card.appendChild(summaryNode('div', it));
    var more = disclosure(id, 'Voir la séance');
    var filled = false;
    function fill() {
      if (filled) return;
      filled = true;
      more.appendChild(detail(it));
    }
    if (!lazy || more.open) fill();
    else more.addEventListener('toggle', function () { if (more.open) fill(); });
    card.appendChild(more);
    return card;
  }

  // Bouton qui déplie les 7 jours : l'équivalent du glisser au clavier et au toucher.
  function dayPicker(card, row, id, label, skip, onPick) {
    var open = picking === id;
    var toggle = button('mw-pick-' + id, label, '', function () {
      picking = open ? '' : id;
      root.App.refresh();
    });
    toggle.setAttribute('aria-expanded', String(open));
    row.appendChild(toggle);
    card.appendChild(row);
    if (!open) return;
    var days = el('div', 'mw-days');
    days.setAttribute('role', 'group');
    days.setAttribute('aria-label', label);
    DAY_NAMES.forEach(function (name, d) {
      if (d === skip) return;
      var b = button('mw-to-' + id + '-' + d, name.slice(0, 3), '', function () {
        picking = '';
        onPick(d);
      });
      b.setAttribute('aria-label', name);
      days.appendChild(b);
    });
    card.appendChild(days);
  }

  function pool(proposed) {
    var groups = [], seen = [];
    if (!proposed) return groups;
    (proposed.days || []).forEach(function (day) {
      (day.sessions || []).forEach(function (s) {
        if (s.workoutId) return;
        var it = sessionItem(s);
        seen.push({ key: 'p-' + day.index + '-' + seen.length, item: it });
      });
    });
    groups.push({ title: 'Semaine proposée', entries: seen });
    groups.push({ title: 'Mes séances', entries: (proposed.workouts || []).map(function (w) {
      return { key: 'w-' + w.id, item: workoutItem(w) };
    }) });
    var bricks = proposed.bricks || [];
    var renfos = (proposed.templates || []).map(function (t) {
      var list = (t.brickIds || []).map(function (id) {
        return bricks.filter(function (b) { return b.id === id; })[0];
      }).filter(Boolean);
      return { key: 't-' + t.id, item: renfoItem(t.name, list) };
    });
    (proposed.days || []).forEach(function (day) {
      if (day.hasLongRenfo && day.bricks && day.bricks.length) {
        renfos.push({ key: 'r-' + day.index, item: renfoItem('Renfo du ' + DAY_NAMES[day.index].toLowerCase(),
          day.bricks, day.renfoMinutes) });
      }
    });
    renfos.push({ key: 'r-libre', item: renfoItem('Renfo long (à composer)', []) });
    groups.push({ title: 'Renfos', entries: renfos });
    return groups;
  }

  function poolCard(ctx, key, item, lazy) {
    var node = itemCard(item, key, lazy);
    if (ctx.blocked.indexOf(item.sport) >= 0) node.appendChild(el('p', 'warn', 'Sport bloqué par ta blessure.'));
    makeDraggable(node, { pool: key });
    dayPicker(node, el('div', 'mw-actions'), key, 'Ajouter à…', -1, function (d) { ctx.addTo(d, item); });
    return node;
  }

  function filterSelect(id, label, options, value, onChange) {
    var wrap = el('label', 'field', label);
    var node = el('select');
    node.id = id;
    options.forEach(function (o) {
      var option = el('option', '', o[1]);
      option.value = o[0];
      node.appendChild(option);
    });
    node.value = value;
    node.addEventListener('change', function () { onChange(node.value); });
    wrap.appendChild(node);
    return wrap;
  }

  function fillBase(ctx, box) {
    box.textContent = '';
    var found = search(ctx.library, baseFilter);
    var filtering = !!(baseFilter.q.trim() || baseFilter.category);
    var count = el('p', 'meta', found.length + (found.length > 1 ? ' séances' : ' séance'));
    count.setAttribute('role', 'status');
    box.appendChild(count);
    var groups = [];
    found.forEach(function (s) {
      var last = groups[groups.length - 1];
      if (!last || last.sport !== s.sport || last.category !== String(s.category)) {
        groups.push(last = { sport: s.sport, category: String(s.category), list: [] });
      }
      last.list.push(s);
    });
    var sport = '';
    groups.forEach(function (g) {
      if (g.sport !== sport) {
        sport = g.sport;
        var title = el('h4', 'mw-sport', SPORTS[sport]);
        if (ctx.blocked.indexOf(sport) >= 0) title.appendChild(el('span', 'badge', 'bloqué : blessure'));
        box.appendChild(title);
      }
      var label = g.category + ' (' + g.list.length + ')';
      function cards(into) {
        g.list.forEach(function (s) { into.appendChild(poolCard(ctx, 'b-' + s.id, baseItem(s), true)); });
      }
      // Pendant une recherche, les résultats sont montrés d'office ; sinon une catégorie s'ouvre à la demande.
      if (filtering) {
        box.appendChild(el('p', 'mw-category', label));
        return cards(box);
      }
      var key = 'cat-' + g.sport + '-' + plain(g.category).replace(/[^a-z0-9]+/g, '-');
      var group = disclosure(key, label);
      var done = false;
      function open() {
        if (done) return;
        done = true;
        cards(group);
      }
      if (group.open) open();
      else group.addEventListener('toggle', function () { if (group.open) open(); });
      box.appendChild(group);
    });
  }

  function renderBase(ctx) {
    var base = disclosure('base', 'Base de séances (' + ctx.library.length + ')');
    base.className = 'mw-base';
    var search_ = el('label', 'field', 'Rechercher');
    var input = el('input');
    input.type = 'search';
    input.id = 'mw-base-q';
    input.value = baseFilter.q;
    search_.appendChild(input);
    base.appendChild(search_);
    var results = el('div');
    // Seuls les résultats sont reconstruits pendant la frappe : le champ garde le focus et le curseur.
    input.addEventListener('input', function () {
      baseFilter.q = input.value;
      fillBase(ctx, results);
    });
    base.appendChild(filterSelect('mw-base-sport', 'Sport', [['', 'Tous'], ['velo', 'Vélo'], ['trail', 'Trail']],
      baseFilter.sport, function (v) {
        baseFilter.sport = v;
        baseFilter.category = '';
        root.App.refresh();
      }));
    var categories = search(ctx.library, { sport: baseFilter.sport }).map(function (s) { return String(s.category); })
      .filter(function (c, i, all) { return all.indexOf(c) === i; }).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
    base.appendChild(filterSelect('mw-base-category', 'Catégorie',
      [['', 'Toutes']].concat(categories.map(function (c) { return [c, c]; })), baseFilter.category, function (v) {
        baseFilter.category = v;
        root.App.refresh();
      }));
    base.appendChild(results);
    fillBase(ctx, results);
    return base;
  }

  function renderPool(ctx) {
    var card = el('details', 'card mw-pool');
    card.open = poolOpen;
    card.addEventListener('toggle', function () { poolOpen = card.open; });
    var head = el('summary', 'card-title', 'Réserve de séances');
    head.id = 'mw-pool';
    card.appendChild(head);
    card.appendChild(el('p', 'meta', 'Sous chaque jour, « + » ajoute une séance. Tu peux aussi en glisser une d\'ici.'));
    if (ctx.library.length) card.appendChild(renderBase(ctx));
    ctx.groups.forEach(function (group) {
      card.appendChild(el('h3', '', group.title));
      if (!group.entries.length) card.appendChild(el('p', 'meta', 'Rien pour l\'instant.'));
      group.entries.forEach(function (entry) {
        card.appendChild(poolCard(ctx, entry.key, entry.item));
      });
    });
    return card;
  }

  // ---------- Menu « + » d'un jour ----------

  var SOURCES = [['proposition', 'Proposition'], ['velo', 'Base vélo'], ['trail', 'Base trail'],
    ['perso', 'Mes séances'], ['renfo', 'Renfo']];

  function focus(id) {
    var node = root.document && root.document.getElementById(id);
    if (node && node.focus) node.focus();
  }

  function closeMenu() {
    var day = menu.day;
    menu = null;
    root.App.refresh();
    focus('mw-add-' + day);
  }

  // Choix proposés par une source : [{ key, item, category }]
  function choices(ctx, source, q) {
    if (source === 'velo' || source === 'trail') {
      return search(ctx.library, { sport: source, q: q }).map(function (s) {
        return { key: 'b-' + s.id, item: baseItem(s), category: String(s.category) };
      });
    }
    var group = ctx.groups[source === 'proposition' ? 0 : source === 'perso' ? 1 : 2];
    return group ? group.entries : [];
  }

  function fillChoices(ctx, box) {
    box.textContent = '';
    var found = choices(ctx, menu.source, menu.q);
    if (!found.length) box.appendChild(el('p', 'meta', menu.q ? 'Aucune séance ne correspond.' : 'Rien pour l\'instant.'));
    var category = '', day = menu.day;
    found.forEach(function (c) {
      if (c.category && c.category !== category) {
        category = c.category;
        box.appendChild(el('p', 'mw-category', category));
      }
      var blocked = ctx.blocked.indexOf(c.item.sport) >= 0;
      var option = button('mw-opt-' + c.key, '', 'mw-option ' + c.item.sport, function () {
        menu = null;
        ctx.addTo(day, c.item);
        focus('mw-add-' + day);
      });
      option.appendChild(el('span', 'mw-title', c.item.title));
      option.appendChild(summaryNode('span', c.item, blocked ? ' · bloqué : blessure' : ''));
      option.disabled = blocked;
      box.appendChild(option);
    });
  }

  function renderMenu(ctx) {
    var panel = el('div', 'mw-menu');
    panel.id = 'mw-menu';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Ajouter une séance ' + DAY_NAMES[menu.day].toLowerCase());
    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeMenu();
    });
    var tabs = el('div', 'mw-actions');
    SOURCES.forEach(function (source) {
      var tab = button('mw-src-' + source[0], source[1], source[0] === menu.source ? 'on' : '', function () {
        menu.source = source[0];
        menu.q = '';
        root.App.refresh();
        focus('mw-src-' + source[0]);
      });
      tab.setAttribute('aria-pressed', String(source[0] === menu.source));
      tabs.appendChild(tab);
    });
    panel.appendChild(tabs);
    var results = el('div', 'mw-options');
    if (menu.source === 'velo' || menu.source === 'trail') {
      if (ctx.blocked.indexOf(menu.source) >= 0) {
        panel.appendChild(el('p', 'warn', 'Sport bloqué par ta blessure : rien à ajouter ici pour le moment.'));
      }
      var label = el('label', 'field', 'Rechercher');
      var input = el('input');
      input.type = 'search';
      input.id = 'mw-menu-q';
      input.value = menu.q;
      input.addEventListener('input', function () {
        menu.q = input.value;
        fillChoices(ctx, results);
      });
      label.appendChild(input);
      panel.appendChild(label);
    }
    panel.appendChild(results);
    fillChoices(ctx, results);
    panel.appendChild(button('mw-close', 'Fermer', '', closeMenu));
    return panel;
  }

  function renderDay(ctx, d) {
    var date = store().addDays(ctx.monday, d);
    var items = ctx.week.days[d];
    var sum = totals(items);
    var card = el('section', 'card mw-day');
    var head = el('h2', 'card-title', DAY_NAMES[d] + ' ' + Number(date.slice(8)) + '/' + date.slice(5, 7));
    head.appendChild(el('span', 'meta mw-total', items.length
      ? fmt(sum.minutes) + (sum.load ? ' · charge ' + Math.round(sum.load) : '') : 'Repos'));
    if (sum.load && root.Charts) root.Charts.mark(head, 'charge', sum.load);
    card.appendChild(head);

    card.addEventListener('dragover', function (e) {
      if (!dragged) return;
      e.preventDefault();
      card.classList.add('over');
    });
    card.addEventListener('dragleave', function (e) {
      if (!card.contains(e.relatedTarget)) card.classList.remove('over');
    });
    card.addEventListener('drop', function (e) {
      e.preventDefault();
      card.classList.remove('over');
      var from = dragged;
      dragged = null;
      if (from) ctx.drop(from, d);
    });

    items.forEach(function (it) {
      var node = itemCard(it, 'i-' + it.uid);
      makeDraggable(node, { day: d, uid: it.uid });
      if (ctx.week.active) node.appendChild(doneBox(ctx, it));
      var row = el('div', 'mw-actions');
      var del = button('mw-del-' + it.uid, 'Retirer', 'danger', function () {
        ctx.save(remove(ctx.week.days, d, it.uid), it.title + ' retirée de ' + DAY_NAMES[d].toLowerCase() + '.');
      });
      row.appendChild(del);
      dayPicker(node, row, 'i-' + it.uid, 'Déplacer vers…', d, function (to) { ctx.moveTo(d, it.uid, to); });
      card.appendChild(node);
    });

    var opened = !!menu && menu.day === d;
    var plus = button('mw-add-' + d, '+', 'mw-plus', function () {
      if (opened) return closeMenu();
      menu = { day: d, source: 'proposition', q: '' };
      root.App.refresh();
      focus('mw-src-proposition');
    });
    plus.setAttribute('aria-label', 'Ajouter une séance ' + DAY_NAMES[d].toLowerCase());
    plus.setAttribute('aria-expanded', String(opened));
    card.appendChild(plus);
    if (opened) card.appendChild(renderMenu(ctx));
    return card;
  }

  // Suivi d'une séance de la version active ; verrouillée si intervals.icu l'atteste.
  function doneBox(ctx, it) {
    var key = ctx.keys[it.uid];
    var match = ctx.log[key];
    var auto = !!match && match.status === 'fait';
    var label = el('label', 'mw-done');
    var input = el('input');
    input.type = 'checkbox';
    input.id = 'mw-done-' + it.uid;
    input.checked = auto || store().get().week.done[key] === true;
    input.disabled = auto;
    input.addEventListener('change', function () {
      var checked = input.checked;
      store().update(function (s) {
        if (checked) s.week.done[key] = true;
        else delete s.week.done[key];
      });
    });
    label.appendChild(input);
    label.appendChild(el('span', '', match
      ? (auto ? 'Fait' : 'Partiel') + ' · intervals.icu · ' + fmt(match.minutes) : 'Fait'));
    return label;
  }

  function readLog(week, monday) {
    var lib = root.TrainingLog;
    if (!week.active || !lib) return {};
    try {
      var data = lib.activities(monday, store().addDays(monday, 6));
      return lib.match(sessionList(week.days, store().get().week.done), data.list || [], monday).bySession;
    } catch (e) {
      return {};
    }
  }

  function renderHead(ctx) {
    var card = el('section', 'card');
    var sunday = store().addDays(ctx.monday, 6);
    card.appendChild(el('h2', 'card-title', 'Personnalisation : semaine du ' + ctx.monday.split('-').reverse().slice(0, 2).join('/') +
      ' au ' + sunday.split('-').reverse().slice(0, 2).join('/')));
    var nav = el('div', 'mw-actions');
    [['mw-prev', '← Précédente', -7], ['mw-next', 'Suivante →', 7]].forEach(function (n) {
      nav.appendChild(button(n[0], n[1], '', function () {
        status = picking = '';
        report = menu = null;
        store().selectWeek(store().addDays(ctx.monday, n[2]));
      }));
    });
    card.appendChild(nav);

    card.appendChild(el('p', 'meta', !ctx.saved
      ? 'Semaine proposée. Dès que tu la changes, c\'est ta version qui fait foi partout.'
      : ctx.week.active ? 'Ta version : le planning, le suivi et l\'historique la reprennent.'
        : 'Ancien brouillon non suivi : le planning de cette semaine passée montre la semaine proposée.'));

    var sum = totals(flatten(ctx.week.days));
    card.appendChild(el('p', 'mw-week-total', 'Total : ' + fmt(sum.minutes) +
      (sum.load ? ' · charge ' + Math.round(sum.load) + ' (estimation)' : '')));

    var tools = el('div', 'mw-actions');
    var reset = button('mw-reset', 'Revenir à la semaine proposée', '', function () {
      if (!root.confirm('Abandonner ta version et revenir à la semaine proposée ?')) return;
      revert(ctx.monday, 'Retour à la semaine proposée.');
    });
    var clear = button('mw-clear', 'Vider les jours', 'danger', function () {
      if (!root.confirm('Retirer toutes les séances de ta version ?')) return;
      ctx.save(emptyDays(), 'Tous les jours sont vides.');
    });
    reset.disabled = !ctx.saved || !ctx.proposed;
    var auto = button('mw-complete', 'Compléter automatiquement', '', function () { runComplete(ctx); });
    auto.disabled = !ctx.proposed;
    tools.appendChild(auto);
    tools.appendChild(reset);
    tools.appendChild(clear);
    card.appendChild(tools);
    var live = el('p', 'meta', status);
    live.setAttribute('role', 'status');
    card.appendChild(live);
    if (report && report.monday === ctx.monday) {
      var list = el('ul');
      report.lines.forEach(function (line) { list.appendChild(el('li', '', line)); });
      card.appendChild(list);
      var present = flatten(ctx.week.days).some(function (it) { return report.uids.indexOf(it.uid) >= 0; });
      if (present) {
        var back = el('div', 'mw-actions');
        back.appendChild(button('mw-undo', 'Annuler', '', function () { undoComplete(ctx); }));
        card.appendChild(back);
      }
    }
    return card;
  }

  function render(container) {
    var monday = store().get().weekStart;
    var proposed = proposal();
    var ctx = { monday: monday, proposed: proposed, saved: !!stored(monday), week: current(monday, proposed) };
    ctx.keys = doneKeys(ctx.week.days);
    ctx.log = readLog(ctx.week, monday);
    ctx.groups = pool(proposed);
    ctx.library = search(root.SessionLibrary, {});
    ctx.blocked = blockedSports(monday);
    ctx.save = function (days, message) {
      write(monday, { active: true, days: days }, message);
    };
    ctx.addTo = function (d, item) {
      ctx.save(add(ctx.week.days, d, item, newId()), item.title + ' ajoutée ' + DAY_NAMES[d].toLowerCase() + '.' +
        (ctx.blocked.indexOf(item.sport) >= 0 ? ' Attention : ce sport est bloqué par ta blessure.' : ''));
    };
    ctx.moveTo = function (from, uid, to) {
      var it = find(ctx.week.days, from, uid);
      if (!it || from === to) return;
      ctx.save(move(ctx.week.days, from, uid, to), it.title + ' déplacée à ' + DAY_NAMES[to].toLowerCase() + '.');
    };
    ctx.drop = function (from, d) {
      if (from.pool === undefined) return ctx.moveTo(from.day, from.uid, d);
      ctx.library.forEach(function (s) {
        if ('b-' + s.id === from.pool) ctx.addTo(d, baseItem(s));
      });
      ctx.groups.forEach(function (g) {
        g.entries.forEach(function (e) { if (e.key === from.pool) ctx.addTo(d, e.item); });
      });
    };

    if (root.WeekPlan && root.WeekPlan.record) root.WeekPlan.record();

    var layout = el('div', 'plan-layout');
    var main = el('div', 'plan-main');
    var side = el('div', 'plan-side');
    side.id = 'mw-side';
    main.appendChild(renderHead(ctx));
    if (!proposed) {
      main.appendChild(el('p', 'warn', 'La semaine proposée n\'est pas disponible : recharge la page.'));
    }
    var alerts = warnings(ctx.week.days, proposed, store().get().settings.type);
    ctx.blocked.forEach(function (sport) {
      var n = flatten(ctx.week.days).filter(function (it) { return it.sport === sport; }).length;
      if (n) alerts.unshift('Blessure en cours : ' + n + (n > 1 ? ' séances' : ' séance') + ' ' +
        (sport === 'velo' ? 'à vélo' : 'à pied') + ' dans ta version. Retire-les tant que tu n\'es pas rétabli.');
    });
    if (alerts.length) {
      var box = el('section', 'card alerts');
      box.appendChild(el('h2', 'card-title', 'Attention'));
      var list = el('ul');
      alerts.forEach(function (text) { list.appendChild(el('li', '', text)); });
      box.appendChild(list);
      side.appendChild(box);
      main.appendChild(sideHint(alerts.length > 1 ? alerts.length + ' points d\'attention' : '1 point d\'attention'));
    }
    side.appendChild(renderPool(ctx));
    var days = el('div', 'mw-week');
    DAY_NAMES.forEach(function (name, d) { days.appendChild(renderDay(ctx, d)); });
    main.appendChild(days);
    layout.appendChild(main);
    layout.appendChild(side);
    container.appendChild(layout);
  }

  // Sur petit écran, les alertes sont sous la semaine : une ligne discrète y mène.
  function sideHint(text) {
    var b = button('mw-hint', '⚠ ' + text + ' ↓', 'plan-hint', function () {
      var node = root.document.getElementById('mw-side');
      if (node && node.scrollIntoView) node.scrollIntoView({ behavior: 'smooth' });
    });
    return b;
  }

  var api = {
    planned: planned, followed: followed, change: change, revert: revert, read: read, fromProposal: fromProposal, sessionItem: sessionItem, workoutItem: workoutItem,
    renfoItem: renfoItem, add: add, remove: remove, move: move, doneKeys: doneKeys, sessionList: sessionList,
    totals: totals, warnings: warnings, baseItem: baseItem, search: search,
    complete: complete, isHard: isHard, withoutAdded: withoutAdded
  };
  root.MyWeek = api;
  if (root.App) root.App.registerView({ id: 'ma-semaine', title: 'Personnalisation', parent: 'semaine', order: 1.1, render: render });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
