// Avertissements de la semaine : rien tant que la situation est saine, une raison courte sinon.
// Module pur (ni DOM, ni stockage, ni horloge). Script classique (global SportWarnings) et module Node.
(function (root) {
  'use strict';

  // Repères choisis pour l'application, affichés tels quels dans l'onglet « À propos ».
  var LIMITS = {
    longSession: 120,   // min : à partir de là, une séance est une « sortie longue »
    keyPerWeek: 2,      // au-delà, trop de séances clés
    overRatio: 0.10,    // volume prévu au-dessus de l'objectif : 10 % ...
    overMinutes: 45,    // ... et au moins 45 min
    underMinutes: 60,   // objectif hors d'atteinte : manque de plus d'une heure
    runRatio: 0.30,     // hausse de la course à pied : plus de 30 % ...
    runMinutes: 30,     // ... et au moins 30 min
    runWeeks: 2         // semaines précédentes nécessaires pour comparer
  };

  function list(v) { return Array.isArray(v) ? v : []; }
  function number(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  function fmt(min) {
    var total = Math.round(min), h = Math.floor(total / 60), m = total % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }

  function lower(text) { return String(text).toLowerCase(); }

  var SPORT_NAMES = { trail: 'course à pied', velo: 'vélo' };

  // Sports bloqués par la blessure en cours, seulement pour la semaine affichée si elle n'est pas passée.
  // Sert aux onglets qui ne passent pas `blocked` (« Ma semaine »).
  function currentBlocked() {
    var store = root.Store;
    if (!store) return [];
    var state = store.get();
    return state.injury && state.weekStart >= store.mondayOf() ? list(state.injury.blocked) : [];
  }

  /*
   * input = {
   *   type: 'dur'|'recup'|'maintien',
   *   days: [7 x { index, name, sessions: [{sport:'velo'|'trail', duration, key}],
   *                hasLongRenfo, renfoMinutes, bricks: [{name, legLoad}],
   *                otherActivity /* activité faite en plus du prévu * / }],
   *   targetMinutes,  // objectif de la semaine, renfo long compris
   *   pastRun: [minutes de course des semaines précédentes connues],
   *   blocked: ['trail'|'velo'] /* blessure ; lu dans l'état de l'application si absent * /
   * }
   * -> [{ id, day: 0-6 ou null, text }]
   */
  function check(input) {
    var o = input || {};
    var days = list(o.days);
    var out = [];
    var keyDays = [];
    var blocked = (Array.isArray(o.blocked) ? o.blocked : currentBlocked())
      .filter(function (s) { return Object.prototype.hasOwnProperty.call(SPORT_NAMES, s); });
    var keys = 0, planned = 0, run = 0, active = 0;

    function add(id, day, text) { out.push({ id: id, day: day, text: text }); }

    days.forEach(function (day, i) {
      var sessions = list(day.sessions);
      var dayKeys = sessions.filter(function (s) { return s.key === true; }).length;
      keys += dayKeys;
      keyDays[i] = dayKeys > 0;
      sessions.forEach(function (s) {
        planned += number(s.duration);
        if (s.sport === 'trail') run += number(s.duration);
      });
      if (day.hasLongRenfo) planned += number(day.renfoMinutes);
      if (sessions.length || day.hasLongRenfo || day.otherActivity) active++;

      blocked.forEach(function (sport) {
        if (sessions.some(function (s) { return s.sport === sport; })) {
          add('sport-bloque', day.index, day.name + ' : séance de ' + SPORT_NAMES[sport] +
            ' prévue alors que ce sport est bloqué pour ta blessure.');
        }
      });

      if (dayKeys > 1) {
        add('cles-meme-jour', day.index, day.name + ' : deux séances clés le même jour, la seconde se fera sur la fatigue.');
      }
      if (dayKeys && keyDays[i - 1]) {
        add('cles-consecutives', day.index, days[i - 1].name + ' et ' + lower(day.name) +
          ' : deux séances clés d\'affilée, pas le temps de récupérer entre les deux.');
      }
      if (dayKeys && o.type === 'recup') {
        add('cle-en-recup', day.index, day.name + ' : séance clé en semaine de récup, elle retarde ta récupération.');
      }
    });

    days.forEach(function (day, i) {
      var heavy = day.hasLongRenfo ? list(day.bricks).filter(function (b) { return b.legLoad === 'fort'; }) : [];
      if (!heavy.length) return;
      var names = heavy.map(function (b) { return b.name; }).join(', ');
      var next = days[i + 1];
      var when = '';
      if (keyDays[i]) when = 'le jour d\'une séance clé';
      else if (keyDays[i + 1]) when = 'la veille d\'une séance clé';
      else if (next && list(next.sessions).some(function (s) { return number(s.duration) >= LIMITS.longSession; })) {
        when = 'la veille d\'une sortie longue';
      }
      if (when) {
        add('renfo-jambes', day.index, day.name + ' : renfo lourd pour les jambes (' + names + ') ' + when +
          ', tu l\'aborderas les jambes fatiguées.');
      }
    });

    if (keys > LIMITS.keyPerWeek) {
      add('trop-de-cles', null, keys + ' séances clés cette semaine (repère : ' + LIMITS.keyPerWeek +
        ' au plus) : la fatigue s\'accumule.');
    }
    if (days.length === 7 && active === 7) {
      add('sans-repos', null, 'Entraînement les 7 jours : sans jour de repos, le corps ne récupère pas.');
    }

    var target = number(o.targetMinutes);
    if (target) {
      var diff = planned - target;
      if (diff > Math.max(LIMITS.overMinutes, target * LIMITS.overRatio)) {
        add('volume-haut', null, 'Volume prévu ' + fmt(planned) + ', soit ' + fmt(diff) + ' de plus que ton objectif (' +
          fmt(target) + ') : risque de surcharge.');
      } else if (-diff > LIMITS.underMinutes && !blocked.length) { // blessé, le volume réduit est voulu
        add('objectif-hors-atteinte', null, 'Volume prévu ' + fmt(planned) + ' pour un objectif de ' + fmt(target) +
          ' : la semaine reste en dessous.');
      }
    }

    var past = list(o.pastRun).filter(function (v) { return typeof v === 'number' && isFinite(v) && v >= 0; });
    if (past.length >= LIMITS.runWeeks) {
      var mean = past.reduce(function (t, v) { return t + v; }, 0) / past.length;
      if (run - mean >= LIMITS.runMinutes && run > mean * (1 + LIMITS.runRatio)) {
        add('course-hausse', null, 'Course à pied : ' + fmt(run) + ' prévues contre ' + fmt(mean) +
          ' en moyenne avant : hausse brutale, mieux vaut monter par paliers.');
      }
    }
    return out;
  }

  var api = { check: check, LIMITS: LIMITS };
  root.SportWarnings = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
