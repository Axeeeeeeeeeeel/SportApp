/* Sous-onglets de « Renfo » : « Mode guidé » (chrono, séries, repos) et « Charges » (suivi et progression). */
(function (root) {
  'use strict';

  /* ---------- Lecture des dosages ---------- */

  function obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }

  // « 3 x 10 reps par côté, récup 2 min 30 » -> séries, reps ou secondes, côtés, repos (s).
  // Un dosage libre non reconnu donne une seule série à valider à la main.
  function parseDose(dose) {
    var t = String(dose || '').toLowerCase();
    var out = { sets: 1, reps: null, seconds: null, sides: 1, rest: 0 };
    var rest = /r[ée]cup[^\d,]*(\d+)\s*(min|s)(?:\s*(\d+))?/.exec(t);
    if (rest) out.rest = Math.min(600, rest[2] === 'min' ? Number(rest[1]) * 60 + Number(rest[3] || 0) : Number(rest[1]));
    var main = rest ? t.slice(0, rest.index) : t;
    // « 1 min 30 » devient « 90 s ».
    main = main.replace(/(\d+)\s*min\s*(\d+)/, function (all, a, b) { return (Number(a) * 60 + Number(b)) + ' s'; });
    var m = /(\d+)\s*[x×]\s*(\d+)\s*(s\b|sec|min|reps?|m\b)?/.exec(main);
    if (m) {
      out.sets = Math.max(1, Math.min(20, Number(m[1])));
      if (m[3] === 'min') out.seconds = Number(m[2]) * 60;
      else if (m[3] === 's' || m[3] === 'sec') out.seconds = Number(m[2]);
      else if (m[3] !== 'm') out.reps = Number(m[2]); // des mètres : à valider à la main
    } else {
      var solo = /^\s*(\d+)\s*(min|s\b|sec)/.exec(main);
      if (solo) out.seconds = Number(solo[1]) * (solo[2] === 'min' ? 60 : 1);
    }
    if (out.seconds !== null) out.seconds = Math.max(1, Math.min(3600, out.seconds));
    if (/par (c[ôo]t[ée]|pied|jambe|bras)/.test(main)) out.sides = 2;
    return out;
  }

  var PREP = 5; // secondes pour se placer avant un effort chronométré

  function buildSteps(exercises) {
    var steps = [];
    var list = arr(exercises).filter(function (e) { return obj(e) && e.name; });
    list.forEach(function (e, x) {
      var d = parseDose(e.dose);
      for (var set = 1; set <= d.sets; set++) {
        for (var side = 1; side <= d.sides; side++) {
          var base = {
            exercise: x, name: String(e.name), dose: String(e.dose || ''), set: set, sets: d.sets,
            side: d.sides === 2 ? side : 0, reps: d.reps
          };
          var before = steps[steps.length - 1];
          if (d.seconds !== null && (!before || before.type !== 'rest')) steps.push(assign(base, 'prep', PREP));
          steps.push(assign(base, 'work', d.seconds));
        }
        if (d.rest && !(x === list.length - 1 && set === d.sets)) steps.push(assign(base, 'rest', d.rest));
      }
    });
    return steps;
  }

  function assign(base, type, seconds) {
    var s = { type: type, seconds: seconds };
    Object.keys(base).forEach(function (k) { s[k] = base[k]; });
    return s;
  }

  /* ---------- Chrono : basé sur l'heure, il ne dérive pas quand l'onglet ralentit ---------- */

  function enter(r, index, now) {
    r.done = index >= r.steps.length;
    r.index = Math.max(0, Math.min(index, r.steps.length));
    var step = r.steps[r.index];
    r.left = step && step.seconds ? step.seconds * 1000 : 0;
    r.endAt = now + r.left;
    return r;
  }

  var Runner = {
    create: function (steps, now) { return enter({ steps: steps, paused: false }, 0, now); },
    step: function (r) { return r.steps[r.index] || null; },
    remaining: function (r, now) {
      return Math.max(0, Math.ceil((r.paused ? r.left : r.endAt - now) / 1000));
    },
    // Passe à l'étape suivante quand le temps est écoulé ; renvoie true dans ce cas.
    tick: function (r, now) {
      var step = Runner.step(r);
      if (!step || r.paused || !step.seconds || now < r.endAt) return false;
      enter(r, r.index + 1, now);
      return true;
    },
    pause: function (r, now) {
      if (r.paused) return;
      r.left = Math.max(0, r.endAt - now);
      r.paused = true;
    },
    resume: function (r, now) {
      if (!r.paused) return;
      r.endAt = now + r.left;
      r.paused = false;
    },
    next: function (r, now) { enter(r, r.index + 1, now); },
    // Revient à l'effort précédent (les repos et mises en place sont sautés).
    previous: function (r, now) {
      var i = r.index - 1;
      while (i > 0 && r.steps[i].type !== 'work') i--;
      if (i > 0 && r.steps[i - 1].type === 'prep') i--;
      enter(r, Math.max(0, i), now);
    }
  };

  /* ---------- Charges et progression ---------- */

  var RESERVES = { '0-1': '0 ou 1 (très dur)', '2': '2 (bien dosé)', '3+': '3 ou plus (facile)' };

  function isDay(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var t = Date.parse(v + 'T12:00:00Z');
    return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
  }
  function between(v, min, max) { return typeof v === 'number' && isFinite(v) && v >= min && v <= max; }

  function validEntry(e) {
    return obj(e) && typeof e.id === 'string' && isDay(e.date) && typeof e.exercise === 'string' && !!e.exercise.trim() &&
      between(e.sets, 1, 30) && between(e.reps, 1, 200) && between(e.weight, 0, 500) &&
      Object.prototype.hasOwnProperty.call(RESERVES, e.reserve);
  }

  function days(from, to) {
    return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86400000);
  }

  // Une séance par date : la série la plus lourde ; douleur et fatigue les plus fortes du jour.
  function sessions(entries) {
    var byDate = {};
    arr(entries).filter(validEntry).forEach(function (e) {
      var s = byDate[e.date];
      if (!s) { byDate[e.date] = { date: e.date, weight: e.weight, reps: e.reps, sets: e.sets, reserve: e.reserve, pain: !!e.pain }; return; }
      if (e.weight > s.weight || (e.weight === s.weight && e.reps > s.reps)) { s.weight = e.weight; s.reps = e.reps; s.sets = e.sets; }
      if (e.reserve === '0-1') s.reserve = '0-1';
      if (e.pain) s.pain = true;
    });
    return Object.keys(byDate).sort().map(function (d) { return byDate[d]; });
  }

  function kg(w) { return w ? String(w).replace('.', ',') + ' kg' : 'poids du corps'; }

  // Proposition prudente pour la prochaine séance d'un exercice, à partir des seules saisies.
  function suggest(entries, today, races) {
    var list = sessions(entries);
    if (!list.length) {
      return { weight: null, reps: null, text: 'Pas encore de saisie : commence léger, garde au moins 2 répétitions en réserve et note ce que tu fais.' };
    }
    var last = list[list.length - 1];
    var same = last.sets + ' x ' + last.reps + ' à ' + kg(last.weight);
    function keep(why) { return { weight: last.weight, reps: last.reps, text: why + ' : ' + same + '.' }; }
    if (last.pain) {
      return { weight: null, reps: null, text: 'Douleur notée la dernière fois : pas de hausse. Baisse la charge ou saute l\'exercice, et consulte si la douleur persiste.' };
    }
    var gap = days(last.date, today);
    if (gap > 21) {
      var lighter = Math.round(last.weight * 0.9 * 2) / 2;
      return { weight: lighter, reps: last.reps, text: 'Reprise après ' + gap + ' jours : repars un peu plus bas, ' + last.sets + ' x ' + last.reps + ' à ' + kg(lighter) + '.' };
    }
    var race = arr(races).some(function (r) {
      return obj(r) && isDay(r.date) && days(today, r.date) >= 0 && days(today, r.date) <= 7;
    });
    if (race) return keep('Course dans les 7 jours : pas de hausse, au plus');
    if (last.reserve === '0-1') return keep('C\'était très dur : reste à');
    var prev = list[list.length - 2];
    if (!prev || prev.pain || days(prev.date, last.date) > 21 || prev.weight !== last.weight || prev.reserve === '0-1' || last.reps < prev.reps || last.sets < prev.sets) {
      return keep('Confirme encore une fois avant d\'augmenter');
    }
    var step = last.weight < 20 ? 1 : last.weight <= 60 ? 2.5 : 5;
    if (!last.weight || step > last.weight * 0.1) {
      return { weight: last.weight, reps: last.reps + 1, text: 'Deux séances réussies : essaie une répétition de plus, ' + last.sets + ' x ' + (last.reps + 1) + ' à ' + kg(last.weight) + '.' };
    }
    var heavier = last.weight + step;
    return { weight: heavier, reps: last.reps, text: 'Deux séances réussies : essaie ' + last.sets + ' x ' + last.reps + ' à ' + kg(heavier) + ' si la technique reste propre.' };
  }

  function isLoaded(name) {
    var n = String(name).toLowerCase();
    return !/échauffement|sans charge|à vide|sauté|poids du corps/.test(n) &&
      /haltère|barre|machine|poulie|presse|chargé|squat|soulevé|hip thrust|leg |fente bulgare/.test(n);
  }

  var api = { parseDose: parseDose, buildSteps: buildSteps, Runner: Runner, validEntry: validEntry, suggest: suggest, isLoaded: isLoaded, PREP: PREP };
  root.RenfoGuide = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  var App = root.App, Store = root.Store;
  if (!App || !Store) return;

  /* ---------- Vues ---------- */

  function el(tag, cls, text) { return App.el(tag, cls, text); }

  function button(id, label, cls, onClick) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', onClick);
    return b;
  }

  function field(id, label, control) {
    var wrap = el('div', 'field');
    var l = el('label', '', label);
    l.htmlFor = id;
    control.id = id;
    wrap.appendChild(l);
    wrap.appendChild(control);
    return wrap;
  }

  function option(parent, value, label) {
    var o = el('option', '', label);
    o.value = value;
    parent.appendChild(o);
  }

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function frDay(day) { return day.slice(8) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4); }

  function schema(name) {
    var box = el('div', 'rg-schema');
    var svg = root.RenfoMedia && root.RenfoMedia.draw(name, root.document);
    if (svg) {
      box.appendChild(svg);
      box.appendChild(el('p', 'meta', root.RenfoMedia.cue(name)));
    } else box.appendChild(el('p', 'meta', 'Pas de schéma pour cet exercice perso.'));
    return box;
  }

  // Séances proposées : enregistrées, quotidiennes, puis bouts.
  function sources() {
    var W = root.Workouts;
    var bricks = W.valid(Store.allBricks(), W.validateBrick);
    var out = [];
    W.valid(Store.get().renfoTemplates, W.validateTemplate).forEach(function (t) {
      var ex = [];
      t.brickIds.forEach(function (id) {
        bricks.forEach(function (b) { if (b.id === id) ex = ex.concat(b.exercises); });
      });
      if (ex.length) out.push({ id: 't:' + t.id, group: 'Mes séances', name: t.name, exercises: ex });
    });
    arr(root.SPORT_DATA && root.SPORT_DATA.dailyRenfo).forEach(function (r) {
      out.push({ id: 'd:' + r.id, group: 'Renfo quotidien', name: r.name, exercises: r.exercises });
    });
    arr(root.SPORT_DATA && root.SPORT_DATA.sessions).forEach(function (s) {
      var ex = [];
      arr(s.brickIds).forEach(function (id) {
        bricks.forEach(function (b) { if (b.id === id) ex = ex.concat(b.exercises); });
      });
      if (ex.length) out.push({ id: 's:' + s.id, group: 'Séances toutes faites', name: s.name, exercises: ex });
    });
    bricks.forEach(function (b) { out.push({ id: 'b:' + b.id, group: 'Blocs', name: b.name, exercises: b.exercises }); });
    return out;
  }

  var choice = '';
  var run = null;       // { title, exercises, r }
  var sound = true;
  var audio = null;
  var timer = null;
  var lock = null;
  var lastSecond = 0;

  function beep(freq, ms) {
    if (!sound || !audio) return;
    try {
      var osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.2;
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + ms / 1000);
    } catch (e) { /* pas de son sur cet appareil */ }
  }

  // Le son n'est autorisé qu'après un geste : on le prépare au clic.
  function wakeAudio() {
    try {
      var Ctx = root.AudioContext || root.webkitAudioContext;
      if (!audio && Ctx) audio = new Ctx();
      if (audio && audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }

  // Garde l'écran allumé quand le navigateur le permet (https).
  function keepAwake(on) {
    try {
      if (on && !lock && root.navigator && root.navigator.wakeLock) {
        lock = root.navigator.wakeLock.request('screen').then(function (s) {
          s.addEventListener('release', function () { lock = null; });
          return s;
        }, function () { lock = null; return null; });
      } else if (!on && lock) {
        lock.then(function (s) { if (s) s.release(); });
        lock = null;
      }
    } catch (e) { lock = null; }
  }

  function stopTimer() {
    if (timer !== null) root.clearInterval(timer);
    timer = null;
  }

  function startTimer(card, display) {
    stopTimer();
    var step = run && Runner.step(run.r);
    if (!step || !step.seconds || run.r.paused) return;
    lastSecond = Runner.remaining(run.r, Date.now());
    timer = root.setInterval(function () {
      var now = Date.now();
      // On a quitté l'onglet : la séance attend.
      if (!card.isConnected) { stopTimer(); if (run) Runner.pause(run.r, now); keepAwake(false); return; }
      if (Runner.tick(run.r, now)) { signal(); App.refresh(); return; }
      var s = Runner.remaining(run.r, now);
      if (s !== lastSecond) {
        lastSecond = s;
        display.textContent = clock(s);
        if (s <= 3 && s > 0) beep(660, 90);
      }
    }, 200);
  }

  function signal() {
    var step = run && Runner.step(run.r);
    beep(!step || step.type === 'work' ? 990 : 520, step ? 280 : 700);
    try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(150); } catch (e) { /* sans vibreur */ }
  }

  function clock(s) { return s >= 60 ? Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) : String(s); }

  function start(source) {
    var steps = buildSteps(source.exercises);
    if (!steps.length) return;
    wakeAudio();
    run = { title: source.name, exercises: source.exercises, r: Runner.create(steps, Date.now()) };
    App.refresh();
  }

  function quit() { stopTimer(); keepAwake(false); run = null; }

  // Ouvre le mode guidé sur une séance donnée, sans la démarrer.
  api.launch = function (id) {
    if (run && !run.r.done && !root.confirm('Arrêter la séance guidée en cours ?')) return;
    quit();
    choice = id;
    App.show('renfo-guide');
  };

  function soundToggle() {
    var label = el('label', 'tr-check');
    var box = el('input');
    box.type = 'checkbox';
    box.id = 'rg-sound';
    box.checked = sound;
    box.addEventListener('change', function () { sound = box.checked; if (sound) wakeAudio(); });
    label.appendChild(box);
    label.appendChild(el('span', '', ' Signal sonore'));
    return label;
  }

  function renderChooser(container) {
    var list = sources();
    if (!list.length) { container.appendChild(el('p', 'card', 'Aucune séance disponible.')); return; }
    var current = list.filter(function (s) { return s.id === choice; })[0] || list[0];
    choice = current.id;
    var card = el('section', 'card renfo');
    card.appendChild(el('h2', 'card-title', 'Mode guidé'));
    var select = el('select');
    var groups = {};
    list.forEach(function (s) {
      if (!groups[s.group]) {
        groups[s.group] = el('optgroup');
        groups[s.group].label = s.group;
        select.appendChild(groups[s.group]);
      }
      option(groups[s.group], s.id, s.name);
    });
    select.value = choice;
    select.addEventListener('change', function () { choice = select.value; App.refresh(); });
    card.appendChild(field('rg-source', 'Séance à suivre', select));
    card.appendChild(soundToggle());
    var actions = el('div', 'tr-actions');
    actions.appendChild(button('rg-start', 'Démarrer', 'btn primary', function () { start(current); }));
    card.appendChild(actions);
    var ul = el('ul', 'rg-list');
    arr(current.exercises).filter(obj).forEach(function (e) {
      var li = el('li');
      li.appendChild(el('strong', '', e.name));
      li.appendChild(el('p', 'meta', e.dose || ''));
      li.appendChild(schema(e.name));
      ul.appendChild(li);
    });
    card.appendChild(ul);
    container.appendChild(card);
  }

  function renderFinished(container) {
    var card = el('section', 'card renfo rg-run');
    card.appendChild(el('h2', 'card-title', 'Séance terminée'));
    card.appendChild(el('p', '', run.title + ' : bien joué.'));
    var loaded = run.exercises.filter(function (e) { return obj(e) && isLoaded(e.name); });
    var actions = el('div', 'rg-actions');
    if (loaded.length) {
      card.appendChild(el('p', 'meta', 'Note tes charges tant que tu les as en tête.'));
      loaded.forEach(function (e, i) {
        actions.appendChild(button('rg-log-' + i, 'Noter : ' + e.name, 'btn', function () {
          prefill(e.name, e.dose);
          App.show('renfo-charges');
        }));
      });
    }
    actions.appendChild(button('rg-again', 'Nouvelle séance', 'btn primary', function () { quit(); App.refresh(); }));
    card.appendChild(actions);
    container.appendChild(card);
  }

  function renderRunning(container) {
    var r = run.r, step = Runner.step(r);
    // Pendant le repos ou la mise en place, on montre le prochain effort.
    var work = step;
    for (var i = r.index; i < r.steps.length; i++) {
      if (r.steps[i].type === 'work') { work = r.steps[i]; break; }
    }
    var card = el('section', 'card renfo rg-run');
    card.appendChild(el('p', 'meta', run.title + ' · exercice ' + (work.exercise + 1) + ' sur ' + (r.steps[r.steps.length - 1].exercise + 1)));
    var phase = el('p', 'rg-phase' + (step.type === 'rest' ? ' rest' : ''),
      (r.paused ? 'En pause · ' : '') + (step.type === 'rest' ? 'Repos, puis' : step.type === 'prep' ? 'Place-toi' : 'À toi'));
    phase.setAttribute('aria-live', 'polite');
    card.appendChild(phase);
    card.appendChild(el('h2', '', work.name));
    card.appendChild(el('p', '', 'Série ' + work.set + ' sur ' + work.sets + (work.side ? ' · côté ' + work.side + ' sur 2' : '') +
      (work.dose ? ' · ' + work.dose : '')));
    var display = el('p', 'rg-time', step.seconds ? clock(Runner.remaining(r, Date.now())) :
      step.reps ? step.reps + ' reps' : 'À ton rythme');
    display.id = 'rg-time';
    card.appendChild(display);

    function act(fn) {
      return function () { wakeAudio(); fn(); App.refresh(); };
    }
    var actions = el('div', 'rg-actions');
    if (!step.seconds) actions.appendChild(button('rg-done', 'Série terminée', 'btn primary', act(function () { Runner.next(r, Date.now()); })));
    actions.appendChild(button('rg-pause', r.paused ? 'Reprendre' : 'Pause', step.seconds ? 'btn primary' : 'btn', act(function () {
      if (r.paused) Runner.resume(r, Date.now()); else Runner.pause(r, Date.now());
    })));
    actions.appendChild(button('rg-skip', 'Passer', 'btn', act(function () { Runner.next(r, Date.now()); })));
    actions.appendChild(button('rg-prev', 'Précédent', 'btn', act(function () { Runner.previous(r, Date.now()); })));
    actions.appendChild(button('rg-stop', 'Arrêter', 'btn danger', function () {
      if (!root.confirm('Arrêter la séance en cours ?')) return;
      quit();
      App.refresh();
    }));
    card.appendChild(actions);
    card.appendChild(schema(work.name));
    card.appendChild(soundToggle());
    container.appendChild(card);
    keepAwake(!r.paused);
    startTimer(card, display);
  }

  // En quittant le mode guidé, la séance attend tout de suite.
  if (root.addEventListener) {
    root.addEventListener('hashchange', function () {
      if (root.location.hash === '#renfo-guide') return;
      stopTimer();
      if (run) Runner.pause(run.r, Date.now());
      keepAwake(false);
    });
  }

  App.registerView({
    id: 'renfo-guide', title: 'Mode guidé', parent: 'renfo', order: 5.1,
    render: function (container) {
      stopTimer();
      if (!run) renderChooser(container);
      else if (run.r.done) { keepAwake(false); renderFinished(container); }
      else renderRunning(container);
    }
  });

  /* ---------- Onglet « Charges » ---------- */

  var draft = null;
  var shown = '';
  var error = '';

  function blank() { return { exercise: '', date: todayIso(), sets: '3', reps: '8', weight: '', reserve: '2', pain: false }; }

  function prefill(name, dose) {
    var d = parseDose(dose);
    draft = blank();
    draft.exercise = name;
    draft.sets = String(d.sets);
    if (d.reps) draft.reps = String(d.reps);
    shown = name;
  }

  function entries() { return arr(Store.get().strengthLog).filter(validEntry); }

  function exerciseNames() {
    var names = [];
    function add(n) { if (n && names.indexOf(n) < 0) names.push(n); }
    entries().forEach(function (e) { add(e.exercise); });
    Store.allBricks().forEach(function (b) {
      arr(obj(b) && b.exercises).forEach(function (e) { if (obj(e) && isLoaded(e.name)) add(e.name); });
    });
    return names;
  }

  function number(v) { return Number(String(v).replace(',', '.')); }

  function saveEntry() {
    var e = {
      id: Store.newId('s'), date: draft.date, exercise: draft.exercise.trim().slice(0, 80), sets: number(draft.sets),
      reps: number(draft.reps), weight: draft.weight === '' ? 0 : number(draft.weight), reserve: draft.reserve, pain: !!draft.pain
    };
    if (draft.badWeight || !validEntry(e) || e.date > todayIso()) {
      error = 'Vérifie la saisie : exercice, date (pas dans le futur), 1 à 30 séries, 1 à 200 reps, 0 à 500 kg.';
      App.refresh();
      return;
    }
    error = '';
    shown = e.exercise;
    draft.pain = false;
    draft.weight = String(e.weight);
    Store.update(function (s) { s.strengthLog = arr(s.strengthLog).concat([e]); });
  }

  function input(id, label, key, type) {
    var i = el('input');
    i.type = type;
    if (type === 'number') { i.min = 0; i.step = key === 'weight' ? '0.5' : '1'; i.inputMode = 'decimal'; }
    i.value = draft[key];
    i.addEventListener('input', function () {
      draft[key] = i.value;
      // Saisie illisible : le champ se dit vide, ce n'est pas « sans charge ».
      if (key === 'weight') draft.badWeight = !!(i.validity && i.validity.badInput);
    });
    return field(id, label, i);
  }

  function renderForm(container, names) {
    var card = el('section', 'card renfo');
    card.appendChild(el('h2', 'card-title', 'Noter une charge'));
    var form = el('div', 'ch-form');
    var name = input('ch-exercise', 'Exercice', 'exercise', 'text');
    name.children[1].setAttribute('list', 'ch-names');
    var dl = el('datalist');
    dl.id = 'ch-names';
    names.forEach(function (n) { option(dl, n, n); });
    name.appendChild(dl);
    form.appendChild(name);
    form.appendChild(input('ch-date', 'Date', 'date', 'date'));
    form.appendChild(input('ch-sets', 'Séries', 'sets', 'number'));
    form.appendChild(input('ch-reps', 'Reps', 'reps', 'number'));
    form.appendChild(input('ch-weight', 'Charge (kg, 0 = sans)', 'weight', 'number'));
    var sel = el('select');
    Object.keys(RESERVES).forEach(function (k) { option(sel, k, RESERVES[k]); });
    sel.value = draft.reserve;
    sel.addEventListener('change', function () { draft.reserve = sel.value; });
    form.appendChild(field('ch-reserve', 'Reps en réserve', sel));
    card.appendChild(form);
    var pain = el('label', 'tr-check');
    var check = el('input');
    check.type = 'checkbox';
    check.id = 'ch-pain';
    check.checked = draft.pain;
    check.addEventListener('change', function () { draft.pain = check.checked; });
    pain.appendChild(check);
    pain.appendChild(el('span', '', ' Douleur pendant l\'exercice'));
    card.appendChild(pain);
    if (error) {
      var p = el('p', 'warn', error);
      p.setAttribute('role', 'alert');
      card.appendChild(p);
    }
    var actions = el('div', 'tr-actions');
    actions.appendChild(button('ch-save', 'Enregistrer', 'btn primary', saveEntry));
    card.appendChild(actions);
    container.appendChild(card);
  }

  function renderHistory(container) {
    var all = entries();
    if (!all.length) {
      container.appendChild(el('p', 'card', 'Aucune charge notée pour l\'instant. La progression sera proposée à partir de tes saisies.'));
      return;
    }
    var logged = [];
    all.forEach(function (e) { if (logged.indexOf(e.exercise) < 0) logged.push(e.exercise); });
    logged.sort();
    if (logged.indexOf(shown) < 0) shown = all[all.length - 1].exercise;
    var card = el('section', 'card renfo');
    card.appendChild(el('h2', 'card-title', 'Historique'));
    var sel = el('select');
    logged.forEach(function (n) { option(sel, n, n); });
    sel.value = shown;
    sel.addEventListener('change', function () { shown = sel.value; App.refresh(); });
    card.appendChild(field('ch-shown', 'Exercice', sel));
    var mine = all.filter(function (e) { return e.exercise === shown; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var advice = el('div', 'card ch-advice');
    advice.appendChild(el('strong', '', 'Prochaine fois (proposition)'));
    advice.appendChild(el('p', '', suggest(mine, todayIso(), Store.get().races).text));
    card.appendChild(advice);
    card.appendChild(schema(shown));
    var wrap = el('div', 'table-wrap');
    var table = el('table', 'ch-table');
    var head = el('tr');
    ['Date', 'Séries x reps', 'Charge', 'Réserve', ''].forEach(function (t) { head.appendChild(el('th', '', t)); });
    table.appendChild(head);
    mine.forEach(function (e) {
      var tr = el('tr');
      [frDay(e.date), e.sets + ' x ' + e.reps, kg(e.weight), e.reserve + (e.pain ? ' · douleur' : '')].forEach(function (t) {
        tr.appendChild(el('td', '', t));
      });
      var td = el('td');
      var del = button('ch-del-' + e.id, 'Supprimer', 'btn danger', function () {
        if (!root.confirm('Supprimer la saisie du ' + frDay(e.date) + ' ?')) return;
        Store.update(function (s) {
          var list = arr(s.strengthLog).slice();
          for (var i = 0; i < list.length; i++) {
            if (obj(list[i]) && list[i].id === e.id && list[i].date === e.date) { list.splice(i, 1); break; }
          }
          s.strengthLog = list;
        });
      });
      td.appendChild(del);
      tr.appendChild(td);
      table.appendChild(tr);
    });
    wrap.appendChild(table);
    card.appendChild(wrap);
    container.appendChild(card);
  }

  App.registerView({
    id: 'renfo-charges', title: 'Charges', parent: 'renfo', order: 5.2,
    render: function (container) {
      if (!draft) draft = blank();
      renderForm(container, exerciseNames());
      renderHistory(container);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
