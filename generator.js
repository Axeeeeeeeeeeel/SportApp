(function (root) {
  'use strict';

  var DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var FACTORS = { dur: 1.0, maintien: 0.9, recup: 0.65 };
  var BIKE_SHARE = { velo: 0.75, mixte: 0.55, trail: 0.40 };
  var TRAIL_SESSIONS = { velo: 2, mixte: 3, trail: 4 };
  var MIN = { velo: 20, trail: 30, key: 40 };
  var MAX = { velo: 300, trail: 180, trailRecup: 75 };

  function round5(x) { return Math.round(x / 5) * 5; }

  function fmt(min) {
    if (min < 60) return min + ' min';
    var m = min % 60;
    return Math.floor(min / 60) + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }

  // Répartit `total` minutes entre les séances selon leur poids, dans les bornes, au pas de 5.
  function allocate(list, total) {
    if (!list.length) return;
    function at(l) {
      return list.map(function (s) { return Math.min(s.max, Math.max(s.min, l * s.weight)); });
    }
    var lo = 0, hi = 10000, i;
    for (i = 0; i < 50; i++) {
      var mid = (lo + hi) / 2;
      var sum = at(mid).reduce(function (a, b) { return a + b; }, 0);
      if (sum < total) lo = mid; else hi = mid;
    }
    at(lo).forEach(function (d, j) { list[j].duration = round5(d); });
    var diff = total - list.reduce(function (a, s) { return a + s.duration; }, 0);
    var step = diff > 0 ? 5 : -5;
    var moved = true;
    while (Math.abs(diff) >= 5 && moved) {
      moved = false;
      for (i = 0; i < list.length && Math.abs(diff) >= 5; i++) {
        var next = list[i].duration + step;
        if (next >= list[i].min && next <= list[i].max) {
          list[i].duration = next;
          diff -= step;
          moved = true;
        }
      }
    }
  }

  // Découpe d'une séance : échauffement, corps, retour au calme (la somme vaut la durée).
  function frame(d) {
    var warm = d >= 75 ? 20 : d >= 50 ? 15 : 10;
    var cool = d >= 60 ? 10 : 5;
    return { warm: warm, cool: cool, body: d - warm - cool };
  }

  function step(phase, minutes, zone, label, repeat, rest, restZone) {
    return { phase: phase, repeat: repeat || 1, minutes: minutes, zone: zone, label: label,
      restMinutes: rest || 0, restZone: restZone || 'Z1' };
  }

  function metersStep(repeat, meters, label, rest) {
    return { phase: 'corps', repeat: repeat, meters: meters, zone: 'Z5', label: label,
      restMinutes: rest || 0, restZone: 'Z1' };
  }

  // Ajoute le temps restant du corps de séance, s'il y en a.
  function fill(steps, minutes, zone, label) {
    var rounded = Math.round(minutes * 4) / 4;
    if (rounded >= 0.25) steps.push(step('corps', rounded, zone, label));
    return steps;
  }

  // n répétitions de (work + rest) qui tiennent dans le corps, le reste en endurance.
  function intervals(body, work, rest, maxReps, zone, label, restLabel, filler) {
    var reps = Math.max(1, Math.min(maxReps, Math.floor(body / (work + rest))));
    var left = body - reps * (work + rest);
    return {
      text: reps + ' x ' + work + ' min ' + label + ', récupération ' + rest + ' min ' + restLabel +
        (left > 0 ? ', puis ' + left + ' min ' + filler : '') + '.',
      steps: fill([step('corps', work, zone, 'Effort', reps, rest, 'Z1')], left, 'Z2', 'Endurance')
    };
  }

  var KEYS = {
    velo: [
      { title: 'PMA : intervalles courts', goal: 'Augmenter ta puissance maximale aérobie (PMA).', targets: ['Z5', 'Z2', 'Z1'],
        tips: ['Cadence : 95 à 105 tr/min pendant les efforts, assis, buste calme.',
          'Dosage : même intensité du premier au dernier intervalle ; arrête la série si tu ne la tiens plus.'],
        plan: function (b) { return intervals(b, 4, 3, 6, 'Z5', 'en Z5', 'en Z1', 'en Z2'); } },
      { title: 'Seuil : blocs longs', goal: 'Tenir plus longtemps une puissance élevée, au seuil.', targets: ['Z4', 'Z2', 'Z1'],
        tips: ['Cadence : 85 à 95 tr/min, mains en haut du cintre ou en position de course.',
          'Dosage : pars sur le bas de la zone et finis sur le haut, sans à-coups.'],
        plan: function (b) { return intervals(b, 10, 5, 4, 'Z4', 'en Z4, cadence 85-95', 'en Z1', 'en Z2'); } }
    ],
    trail: [
      { title: 'VMA en côte', goal: 'Développer ta VMA et ta force de montée.', targets: ['Z5', 'Z2', 'Z1'],
        tips: ['Technique : foulée courte et dynamique, regard vers le haut de la pente, bras actifs.',
          'Choisis une pente régulière ; en descente, récupère vraiment.'],
        plan: function (b) {
          return intervals(b, 2, 2, 10, 'Z5', 'en montée en Z5 (RPE 8-9)', 'en redescendant en Z1', 'de footing en Z2');
        } },
      { title: 'Seuil en côte', goal: 'Tenir un effort au seuil en montée.', targets: ['Z4', 'Z2', 'Z1'],
        tips: ['Technique : appuis sous le bassin, mains libres, allure de montée tenable jusqu\'au bout.'],
        plan: function (b) {
          return intervals(b, 8, 4, 5, 'Z4', 'en Z4 sur montée régulière', 'en trottinant en Z1', 'de footing vallonné en Z2');
        } }
    ]
  };

  // Séances de vitesse sur le plat (semaine dure, trail ou mixte). Le temps de chaque répétition est
  // estimé avec l'allure 10 km reçue (sinon 5:00 /km), pour que le total des étapes vaille la durée.
  var SPEED_TARGETS = ['Z5', 'Z2', 'Z1'];
  var SPEED_TIPS = ['Technique : buste droit, pied qui se pose sous le bassin, relâche épaules et mâchoire.',
    'Dosage : la dernière répétition aussi vite que la première ; arrête si la foulée se dégrade.'];
  var SPEED = [
    { title: 'Vitesse : répétitions de 1000 m', goal: 'Gagner en vitesse sur 5 à 10 km.', targets: SPEED_TARGETS, tips: SPEED_TIPS,
      plan: function (b, c) { return repeats(b, c, 1000, 6, 2, 'allure d\'un 5 km', '2 min'); } },
    { title: 'Vitesse : répétitions de 400 m', goal: 'Travailler la vitesse et l\'aisance à allure rapide.', targets: SPEED_TARGETS, tips: SPEED_TIPS,
      plan: function (b, c) { return repeats(b, c, 400, 10, 1.25, 'allure d\'un 3 km', '1 min 15'); } },
    { title: 'Vitesse : pyramide', goal: 'Varier les allures rapides et apprendre à les doser.', targets: SPEED_TARGETS, tips: SPEED_TIPS, plan: function (b, c) {
      var choices = [[200, 400, 600, 800, 1000, 800, 600, 400, 200], [200, 400, 600, 800, 600, 400, 200],
        [200, 400, 600, 400, 200]];
      var rests = { 200: 1, 400: 1.5, 600: 2, 800: 2, 1000: 2.5 };
      var list, used, i = 0;
      do {
        list = choices[i++];
        used = list.reduce(function (t, m) { return t + c.effort(m) + rests[m]; }, 0);
      } while (used > b && i < choices.length);
      var steps = fill(list.map(function (m) { return metersStep(1, m, m + ' m', rests[m]); }), b - used, 'Z2', 'Footing');
      return {
        text: c.ground + ', ' + list.join('-') + ' m en Z5, récupération 1 min à 2 min 30 en trottinant en Z1' +
          (b - used >= 1 ? ', puis footing en Z2 pour finir' : '') + '.',
        steps: steps
      };
    } }
  ];

  function repeats(body, c, meters, maxReps, restMinutes, pace, restText) {
    var each = c.effort(meters) + restMinutes;
    var reps = Math.max(1, Math.min(maxReps, Math.floor(body / each)));
    var left = body - reps * each;
    var shown = Math.floor(left);
    return {
      text: c.ground + ', ' + reps + ' x ' + meters + ' m en Z5 (' + pace + '), récupération ' + restText +
        ' en trottinant en Z1' + (shown > 0 ? ', puis environ ' + shown + ' min de footing en Z2' : '') + '.',
      steps: fill([metersStep(reps, meters, meters + ' m', restMinutes)], left, 'Z2', 'Footing')
    };
  }

  // Numéro de semaine depuis le lundi 5 janvier 1970, ou null si la date manque.
  function weekNumber(monday) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(monday || ''));
    return m ? Math.floor((Date.UTC(+m[1], m[2] - 1, +m[3]) / 86400000 - 4) / 7) : null;
  }

  function longBikeKey(b) {
    var block = Math.max(5, round5(b * 0.12));
    var rest = Math.floor((b - 3 * block) / 3);
    return {
      text: 'endurance vallonnée en Z2 avec 3 x ' + block + ' min en Z3 (tempo) répartis dans les côtes.',
      steps: fill([step('corps', block, 'Z3', 'Tempo', 3, rest, 'Z2')], b - 3 * (block + rest), 'Z2', 'Endurance')
    };
  }

  function longTrailKey(b, c) {
    var block = Math.max(5, round5(b * 0.15));
    var rest = Math.floor((b - 2 * block) / 2);
    return {
      text: (c.hills ? 'terrain vallonné en Z2, avec 2 x ' + block + ' min en Z3 (effort de course) dans les ' +
        'montées et descentes travaillées. Marcher les raides.' :
        'terrain roulant en Z2, avec 2 x ' + block + ' min en Z3 (effort de course).'),
      steps: fill([step('corps', block, 'Z3', 'Effort de course', 2, rest, 'Z2')], b - 2 * (block + rest), 'Z2', 'Endurance')
    };
  }

  var LONG_KEYS = {
    velo: { title: 'Sortie longue avec blocs au tempo', goal: 'Construire ton endurance et tenir un tempo sur la fatigue.', targets: ['Z3', 'Z2', 'Z1'], plan: longBikeKey,
      tips: ['Cadence : 80 à 90 tr/min dans les blocs, sans forcer en danseuse.'] },
    trail: { title: 'Sortie longue trail spécifique', goal: 'Te préparer à la durée et au rythme de course.', targets: ['Z3', 'Z2', 'Z1'], plan: longTrailKey,
      tips: ['Technique : petits pas, appuis sous le bassin, regard loin devant.',
        'Teste le matériel et le ravitaillement prévus en course.'] }
  };

  // Séance d'une seule zone : une seule étape de la durée totale.
  function steady(d, zone, label) { return [step('corps', d, zone, label)]; }

  function z2(d) { return steady(d, 'Z2', 'Endurance'); }
  function z1(d) { return steady(d, 'Z1', 'Récupération'); }

  function spin(d) {
    var warm = d >= 30 ? 10 : 5, body = d - warm - 5;
    var reps = Math.max(1, Math.min(6, Math.floor(body / 3)));
    var steps = [step('echauffement', warm, 'Z2', 'Mise en route'),
      step('corps', 1, 'Z2', 'Vélocité', reps, 2, 'Z1')];
    fill(steps, body - reps * 3, 'Z2', 'Endurance');
    return steps.concat(step('retour', 5, 'Z2', 'Fin souple'));
  }

  function ride(d) {
    return [step('echauffement', 5, 'Z1', 'Mise en route'), step('corps', d - 10, 'Z2', 'Au plaisir'),
      step('retour', 5, 'Z1', 'Fin souple')];
  }

  function runWalk(d) {
    var reps = Math.floor(d / 5);
    var steps = reps ? [step('corps', 4, 'Z1', 'Footing lent', reps, 1, 'Z1')] : [];
    return fill(steps, d - reps * 5, 'Z1', 'Footing lent');
  }

  var BIKE_CADENCE = 'Cadence : 85 à 95 tr/min, braquet qui tourne facilement.';
  var RUN_FORM = 'Technique : foulée courte et légère, épaules relâchées.';

  var EASY = {
    velo: [
      { title: 'Endurance fondamentale', goal: 'Construire la base aérobie sans fatigue inutile.', targets: ['Z2'], plan: z2, tips: [BIKE_CADENCE],
        text: 'Z2, conversation possible, parcours roulant à vallonné, cadence 85-95.' },
      { title: 'Vélocité', goal: 'Améliorer l\'aisance et la régularité du pédalage.', targets: ['Z2', 'Z1'], plan: spin,
        tips: ['Pendant les accélérations, bassin immobile sur la selle et pédalage rond.'],
        text: 'Z2 avec des accélérations d\'1 min à 100-110 rpm sans forcer (6 au plus), 2 min en Z1 entre chaque.' },
      { title: 'Endurance vallonnée', goal: 'Endurance avec un peu de force dans les montées.', targets: ['Z2'], plan: z2, hilly: true, tips: [BIKE_CADENCE],
        text: 'Z2, monter assis en souplesse, travailler les trajectoires en descente.' }
    ],
    trail: [
      { title: 'Footing en aisance', goal: 'Entretenir la base aérobie en douceur.', targets: ['Z2'], plan: z2, tips: [RUN_FORM],
        text: 'Z2 : aisance respiratoire totale sur chemins souples, foulée relâchée.' },
      { title: 'Footing technique', goal: 'Améliorer tes appuis et ta lecture du terrain.', targets: ['Z2'], plan: z2, tips: ['Choisis des appuis sûrs plutôt que la vitesse.'],
        text: 'Z2 sur sentiers faciles : appuis, regard loin devant, petites foulées.' },
      { title: 'Footing vallonné', goal: 'Endurance et habitude du relief.', targets: ['Z2'], plan: z2, hilly: true, tips: [RUN_FORM],
        text: 'Z2, marcher les pentes raides, finir par 4 lignes droites de 15 s.' }
    ]
  };

  var LONG_EASY = {
    velo: { title: 'Sortie longue endurance', goal: 'Allonger la durée que tu tiens sans forcer.', targets: ['Z2'], plan: z2, tips: [BIKE_CADENCE],
      text: 'Z2 régulière, sans relances.' },
    trail: { title: 'Sortie longue nature', goal: 'Habituer jambes et pieds à la durée.', targets: ['Z2'], plan: z2, tips: [RUN_FORM],
      text: 'Z2 : aisance, marche active dès que nécessaire.' }
  };

  var RECUP = {
    velo: [
      { title: 'Vélo de décrassage', goal: 'Récupérer en faisant tourner les jambes.', targets: ['Z1'], plan: z1, tips: ['Cadence : libre et souple, petit plateau.'],
        text: 'Z1 sur le plat, petit braquet, aucune relance.' },
      { title: 'Balade souple', goal: 'Récupérer en te faisant plaisir.', targets: ['Z2'], plan: ride, tips: ['Aucun objectif de vitesse.'],
        text: 'Z2 très souple au plaisir, cadence libre, s\'arrêter si les jambes restent lourdes.' }
    ],
    trail: [
      { title: 'Footing de récupération', goal: 'Récupérer sans ajouter de fatigue.', targets: ['Z1'], plan: z1, tips: [RUN_FORM],
        text: 'Z1, très lent sur sol souple et plat, pas de descente marquée.' },
      { title: 'Marche-course douce', goal: 'Reprendre en douceur avec peu d\'impacts.', targets: ['Z1'], plan: runWalk, tips: ['La marche fait partie de la séance.'],
        text: 'En Z1, alterner 4 min de footing lent et 1 min de marche, sans dénivelé.' }
    ]
  };

  var FREE = {
    velo: [
      'Au choix : route, gravel ou VTT, à l\'envie (balade, côtes, sortie en groupe). Repère : Z2.',
      'Libre : endurance tranquille (repère Z2) ou quelques relances selon les sensations. Remplaçable par du trail.'
    ],
    trail: [
      'Au choix : footing, sentiers techniques ou rando-course, selon l\'envie. Repère : Z2.',
      'Libre : allure au feeling (repère Z2), un peu de dénivelé si l\'envie est là. Remplaçable par du vélo.'
    ]
  };

  var FREE_GOAL = 'Bouger selon tes envies en entretenant ta forme.';

  // Zones du seul corps de séance, la principale en premier.
  function bodyZones(steps, main) {
    var used = library().zonesUsed({ steps: steps.filter(function (s) { return s.phase === 'corps'; }) });
    return used.indexOf(main) < 0 ? used : [main].concat(used.filter(function (z) { return z !== main; }));
  }

  function fuel(d, sport) {
    if (d >= 150) return 'Ravitaillement : bois régulièrement et mange dès la première heure, environ 60 g de ' +
      'glucides par heure.';
    if (d >= 75) return 'Ravitaillement : un bidon' + (sport === 'trail' ? ' ou une flasque' : '') +
      ' par heure environ, et de quoi manger.';
    return '';
  }

  // Séance de remplacement quand un sport est bloqué : toujours facile.
  var SUBSTITUTE = {
    velo: { title: 'Vélo facile à la place du trail',
      tips: ['Petit braquet, cadence souple, parcours plat, sans forcer dans les bosses.'] },
    trail: { title: 'Footing facile à la place du vélo', tips: ['Sol souple et plat, foulée courte.'] }
  };
  var SUBSTITUTE_MAX = { velo: 90, trail: 45 };
  var SPORT_NAMES = { velo: 'vélo', trail: 'trail' };

  function substitute(slot, type) {
    var sport = slot.sport, zone = type === 'recup' ? 'Z1' : 'Z2';
    return {
      title: SUBSTITUTE[sport].title, intensity: 'facile', targets: [zone],
      objective: 'Entretenir ta forme sans solliciter le sport bloqué.',
      description: [zone + ' : très à l\'aise. Arrête si une douleur apparaît.'].concat(SUBSTITUTE[sport].tips,
        fuel(slot.duration, sport)).filter(Boolean).join('\n'),
      steps: steady(slot.duration, zone, 'Endurance facile')
    };
  }

  // Passe les séances d'un sport bloqué sur l'autre, sans clé et avec la moitié du temps au plus.
  // Les deux sports bloqués : plus aucune séance d'endurance.
  function applyBlocked(list, blocked) {
    if (blocked.velo && blocked.trail) return [];
    list.forEach(function (s) {
      if (!blocked[s.sport]) return;
      var sport = s.sport === 'velo' ? 'trail' : 'velo';
      var half = Math.min(SUBSTITUTE_MAX[sport], Math.max(MIN[sport], round5(s.duration / 2)));
      s.duration = Math.min(s.duration, half);
      s.sport = sport;
      s.key = false;
      s.replaced = true;
    });
    return list;
  }

  function blockedNotes(blocked, renfoDays, heavyDays, planned, target) {
    var notes = [];
    if (blocked.velo && blocked.trail) {
      notes.push('Vélo et trail bloqués : aucune séance d\'endurance, renfo seulement.');
    } else {
      var off = blocked.velo ? 'velo' : 'trail', on = blocked.velo ? 'trail' : 'velo';
      notes.push(SPORT_NAMES[off].charAt(0).toUpperCase() + SPORT_NAMES[off].slice(1) + ' bloqué : remplacé par du ' +
        SPORT_NAMES[on] + ' facile, volume volontairement réduit (' + fmt(planned) + ' au lieu de ' + fmt(target) + ').');
    }
    var days = Array.isArray(heavyDays) ? renfoDays.filter(function (d) { return heavyDays.indexOf(d) >= 0; }) : renfoDays;
    if (days.length) {
      notes.push('Renfo long ' + days.map(lower).join(', ') + ' : retire les exercices qui chargent la zone douloureuse.');
    }
    if (blocked.trail && !blocked.velo) notes.push('Si tu as mal au genou en pédalant, arrête aussi le vélo.');
    notes.push('Si la douleur dure, consulte un professionnel de santé.');
    return notes;
  }

  // ctx : { week, hills, ground, homeTrainer, effort(mètres) -> minutes }
  function describe(slot, type, counters, ctx) {
    var sport = slot.sport, d = slot.duration, n = counters[sport]++;
    var item, plan;
    if (slot.replaced) return substitute(slot, type);
    // Sport bloqué : pas de texte libre qui propose de passer à l'autre sport.
    if (ctx.blocked) n = 0;
    if (type === 'maintien') {
      return {
        title: (sport === 'velo' ? 'Vélo' : 'Trail') + (slot.role === 'long' ? ' libre, format long' : ' libre'),
        intensity: 'libre',
        targets: ['Z2'],
        objective: FREE_GOAL,
        description: [FREE[sport][n % FREE[sport].length], fuel(d, sport)].filter(Boolean).join('\n'),
        steps: z2(d)
      };
    }
    if (slot.key) {
      item = slot.role === 'long' ? LONG_KEYS[sport] : KEYS[sport][slot.variant % KEYS[sport].length];
      // Qualité à pied : vitesse une semaine sur deux, côtes l'autre ; toujours vitesse sans côtes ou sans date.
      if (slot.speed && sport === 'trail') {
        var w = ctx.week;
        if (w === null) item = SPEED[0];
        else if (!ctx.hills) item = SPEED[(w % 3 + 3) % 3];
        else if (w % 2 === 0) item = SPEED[((w / 2) % 3 + 3) % 3];
      }
      var f = frame(d);
      plan = item.plan(f.body, ctx);
      var text = plan.text.charAt(0).toUpperCase() + plan.text.slice(1);
      var lines = [text].concat(item.tips || []);
      if (sport === 'velo' && ctx.homeTrainer && slot.role !== 'long') lines.push('Faisable sur home trainer, avec un ventilateur.');
      lines.push(fuel(d, sport));
      var all = [step('echauffement', f.warm, 'Z2', 'Échauffement')].concat(plan.steps,
        step('retour', f.cool, 'Z1', 'Retour au calme'));
      return {
        title: item.title, intensity: 'dur', targets: bodyZones(all, item.targets[0]), objective: item.goal,
        description: lines.filter(Boolean).join('\n'),
        steps: all
      };
    }
    var list = type === 'recup' ? RECUP[sport] : null;
    if (!list && slot.role !== 'long') list = EASY[sport].filter(function (e) { return ctx.hills || !e.hilly; });
    item = list ? list[n % list.length] : LONG_EASY[sport];
    var steps = item.plan(d);
    return {
      title: item.title,
      intensity: type !== 'recup' && slot.role === 'long' ? 'modere' : 'facile',
      targets: bodyZones(steps, item.targets[0]),
      objective: item.goal,
      description: [item.text].concat(item.tips, fuel(d, sport)).filter(Boolean).join('\n'),
      steps: steps
    };
  }

  // ---------- Préférences ----------

  var DEFAULT_PACE = 300;
  var RUN_INJURIES = /periostite|genou|achill|bandelette|plantaire|cheville|hanche|fracture|tendin|mollet|pied/i;

  function isDay(v) { return Number.isInteger(v) && v >= 0 && v <= 6; }

  function dayList(v) {
    return Array.isArray(v) ? v.filter(function (d, i) { return isDay(d) && v.indexOf(d) === i; }) : null;
  }

  function readPrefs(p) {
    p = p && typeof p === 'object' ? p : {};
    var max = [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      var v = Array.isArray(p.maxMinutes) ? Number(p.maxMinutes[i]) : 0;
      return v > 0 ? v : 0;
    });
    var out = {
      doubleDays: dayList(p.doubleDays),
      maxMinutes: max,
      longRideDay: isDay(p.longRideDay) ? p.longRideDay : null,
      longTrailDay: isDay(p.longTrailDay) ? p.longTrailDay : null,
      keyDays: dayList(p.keyDays) || [],
      gymDays: dayList(p.gymDays),
      moment: Array.isArray(p.moment) ? p.moment : [],
      homeTrainer: p.homeTrainer === true,
      track: typeof p.track === 'boolean' ? p.track : null,
      hills: p.hills !== false,
      prudent: Array.isArray(p.injuries) && p.injuries.some(function (i) { return RUN_INJURIES.test(String(i)); })
    };
    out.placement = out.doubleDays !== null || max.some(Boolean) || out.longRideDay !== null ||
      out.longTrailDay !== null || out.keyDays.length > 0;
    return out;
  }

  function floor5(x) { return Math.floor(x / 5) * 5; }

  function lower(day) { return DAY_NAMES[day].toLowerCase(); }

  function slot(day, role, weight) {
    return { day: day, role: role, weight: weight, key: false, variant: 0, cap: Infinity };
  }

  // Place les séances d'une semaine selon les préférences (jours, temps disponible, doubles).
  function place(c) {
    var P = c.prefs, notes = c.notes, recup = c.type === 'recup', dur = c.type === 'dur';
    var average = c.renfoDays.length ? c.renfoMinutes / c.renfoDays.length : 0;
    // Minutes de renfo du jour : celles du jour si elles sont données, sinon la moyenne.
    function renfoOn(d) {
      if (c.renfoDays.indexOf(d) < 0) return 0;
      var own = c.renfoByDay ? Number(c.renfoByDay[d]) : NaN;
      return own >= 0 ? own : average;
    }
    function cap(d) {
      if (!P.maxMinutes[d]) return Infinity;
      return Math.max(0, floor5(P.maxMinutes[d] - renfoOn(d)));
    }
    var open = c.trainDays.filter(function (d) { return cap(d) >= 20; });
    c.trainDays.forEach(function (d) {
      if (cap(d) < 20) notes.push('Pas de séance ' + lower(d) + ' : le temps disponible ne le permet pas' +
        (c.renfoDays.indexOf(d) >= 0 ? ' une fois le renfo compté.' : '.'));
    });
    // Jours candidats : week-end d'abord, puis les jours où tu as le plus de temps.
    var roomy = open.slice().sort(function (x, y) {
      return (y >= 5) - (x >= 5) || (cap(y) === cap(x) ? x - y : cap(y) > cap(x) ? 1 : -1);
    });
    function wanted(d, what) {
      if (d === null) return null;
      if (open.indexOf(d) >= 0) return d;
      notes.push(what + ' demandée ' + lower(d) + ' : ce jour est un repos ou n\'a pas assez de temps, elle est déplacée.');
      return null;
    }
    var ride = wanted(P.longRideDay, 'Sortie longue vélo'), trail = wanted(P.longTrailDay, 'Sortie longue trail');
    var mine = c.main === 'trail' ? trail : ride, theirs = c.main === 'trail' ? ride : trail;
    var aDay = mine !== null ? mine : roomy.filter(function (d) { return d !== theirs; })[0];
    if (aDay === undefined) aDay = theirs;
    var doubles = P.doubleDays === null ? open.filter(function (d) { return d >= 5; }) :
      open.filter(function (d) { return P.doubleDays.indexOf(d) >= 0; });
    var secondDay = theirs !== null ? theirs :
      roomy.filter(function (d) { return d >= 5 && d !== aDay; })[0];
    if (secondDay === aDay && doubles.indexOf(aDay) < 0) {
      notes.push('Les deux sorties longues tombent ' + lower(aDay) + ', sans double possible : la deuxième est déplacée.');
      secondDay = roomy.filter(function (d) { return d !== aDay; })[0];
    }

    var a = aDay === undefined || aDay === null ? null : slot(aDay, 'long', recup ? 1.4 : 2.6);
    var second = secondDay === undefined || secondDay === null ? null : slot(secondDay, 'long', recup ? 1.3 : 2.0);
    function free(d) { return d !== aDay && d !== secondDay; }
    // Dimanche et lundi se suivent aussi, d'une semaine à la suivante.
    function apart(d) { var gap = Math.abs(d - aDay); return gap > 1 && gap < 6; }
    var candidates = P.keyDays.concat([1, 2, 3, 4, 0, 5, 6]).filter(function (d) { return open.indexOf(d) >= 0 && free(d); });
    var qDay = candidates.filter(function (d) { return apart(d) && cap(d) >= 40; })[0];
    var qualityOk = qDay !== undefined;
    if (qDay === undefined) qDay = candidates[0];
    var quality = qDay === undefined ? null : slot(qDay, 'quality', recup ? 1 : 1.3);
    var easy = open.filter(function (d) { return free(d) && d !== qDay; }).map(function (d) { return slot(d, 'easy', 1); });

    var base = [a, second, quality].concat(easy).filter(Boolean);
    function onDay(list, d) { return list.filter(function (s) { return s.day === d; }).length; }
    // Une séance en plus sur un jour de double, de préférence le week-end et hors séance clé.
    var spare = doubles.filter(function (d) { return onDay(base, d) === 1 && (cap(d) === Infinity || cap(d) >= 40); })
      .sort(function (x, y) { return (x === qDay) - (y === qDay) || (y >= 5) - (x >= 5) || (y === aDay) - (x === aDay); });
    var extra = spare.length ? slot(spare.shift(), 'extra', recup ? 0.7 : 0.6) : null;
    if (P.doubleDays === null) spare = [];

    if (dur) {
      if (a) a.key = cap(a.day) >= 40;
      if (quality) quality.key = qualityOk;
      if (!(a && a.key && quality && quality.key)) {
        notes.push('Une seule séance clé au plus : pas assez de jours ou de temps pour deux clés non consécutives.');
      } else if (P.keyDays.length && P.keyDays.indexOf(qDay) < 0) {
        notes.push('Aucun de tes jours de séance clé ne convient (repos, temps ou sortie longue voisine) : elle est placée ' +
          lower(qDay) + '.');
      }
    }
    return { a: a, second: second, quality: quality, easy: easy, extra: extra, spare: spare, cap: cap,
      pinTrail: second && theirs !== null && c.main !== 'trail' && second.day === theirs,
      pinBike: second && theirs !== null && c.main === 'trail' && second.day === theirs };
  }

  // Partage le temps disponible d'un jour entre ses séances ; retire celle qui n'a plus 20 min.
  function applyCaps(list, cap) {
    var out = [];
    [0, 1, 2, 3, 4, 5, 6].forEach(function (d) {
      var day = list.filter(function (s) { return s.day === d; });
      if (!day.length) return;
      var room = cap(d);
      // La séance clé d'abord, puis la principale : c'est toujours la séance en plus qui cède.
      day.sort(function (x, y) { return y.key - x.key || (x.role === 'extra') - (y.role === 'extra'); });
      day.forEach(function (s) { s.cap = room; });
      if (day.length > 1 && room !== Infinity) {
        var minor = Math.max(20, floor5(room * 0.35));
        if (room - minor >= (day[0].key ? 40 : 20)) {
          day[0].cap = floor5(room - minor);
          day[1].cap = minor;
        } else day = [day[0]];
      }
      out = out.concat(day);
    });
    return out;
  }

  function generateWeek(options) {
    var o = options || {};
    var orientation = BIKE_SHARE.hasOwnProperty(o.orientation) ? o.orientation : 'mixte';
    var type = FACTORS.hasOwnProperty(o.type) ? o.type : 'maintien';
    var targetHours = o.targetHours > 0 ? o.targetHours : 12;
    var restDay = o.restDay >= 0 && o.restDay <= 6 ? o.restDay : 0;
    var renfoMinutes = o.renfoMinutes > 0 ? o.renfoMinutes : 0;
    var renfoDays = (o.renfoDays || []).filter(function (d) { return d !== restDay; });

    var targetMinutes = Math.max(0, Math.round(targetHours * 60 * FACTORS[type] - renfoMinutes));
    var dur = type === 'dur';
    var recup = type === 'recup';
    var prefs = readPrefs(o.preferences);
    var constraints = [];
    // Blessure du bas du corps : les séances clés passent à vélo et la part de trail baisse.
    var sporting = prefs.prudent ? 'velo' : orientation;
    var main = sporting === 'trail' ? 'trail' : 'velo';

    var trainDays = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return d !== restDay; });
    var weekend = trainDays.filter(function (d) { return d >= 5; });
    var weekdays = trainDays.filter(function (d) { return d < 5; });

    var plan;
    if (prefs.placement) {
      plan = place({ prefs: prefs, type: type, main: main, trainDays: trainDays, renfoDays: renfoDays,
        renfoMinutes: renfoMinutes, renfoByDay: o.renfoByDay, notes: constraints });
    } else {
      var keyDay = restDay === 1 ? 2 : 1;
      plan = {
        a: slot(weekend[0], 'long', recup ? 1.4 : 2.6),
        extra: slot(weekend[0], 'extra', recup ? 0.7 : 0.6),
        second: weekend.length > 1 ? slot(weekend[1], 'long', recup ? 1.3 : 2.0) : null,
        quality: slot(keyDay, 'quality', recup ? 1 : 1.3),
        easy: weekdays.filter(function (d) { return d !== keyDay; }).map(function (d) { return slot(d, 'easy', 1); }),
        spare: [], cap: function () { return Infinity; }
      };
      if (dur) {
        plan.a.key = true;
        plan.quality.key = true;
      }
    }
    var a = plan.a, extra = plan.extra, second = plan.second, quality = plan.quality, easy = plan.easy;
    if (quality) {
      // Variantes différentes quand les deux clés sont dans le même sport.
      quality.variant = sporting === 'velo' ? 1 : 0;
      quality.speed = dur && sporting !== 'velo';
    }

    // Ordre de priorité pour placer les séances de trail ; le reste est du vélo.
    var order;
    if (sporting === 'trail') {
      order = [a, quality].concat(easy, [second]);
    } else if (sporting === 'mixte') {
      order = dur ? [quality, extra] : [extra];
      order = order.concat([second], easy, dur ? [] : [quality]);
    } else {
      order = [extra].concat([second], easy.slice().reverse(), dur ? [] : [quality]);
    }
    if (plan.pinTrail) order = [second].concat(order.filter(function (x) { return x !== second; }));
    if (plan.pinBike) order = order.filter(function (x) { return x !== second; });
    if (prefs.prudent) order = order.filter(function (x) { return x !== quality && !(x === a && dur); });

    var trailMax = prefs.prudent ? Math.min(90, recup ? MAX.trailRecup : MAX.trail) : recup ? MAX.trailRecup : MAX.trail;
    var share = prefs.prudent ? Math.max(BIKE_SHARE[orientation], 0.75) : BIKE_SHARE[orientation];
    var trailGoal = round5(targetMinutes * (1 - share));

    function distribute() {
      var all = applyCaps([a, extra, quality].concat(easy, [second], plan.more || []).filter(Boolean), plan.cap);
      var wishes = order.filter(function (x) { return x && all.indexOf(x) >= 0; });
      var count = Math.max(TRAIL_SESSIONS[sporting], Math.ceil(trailGoal / trailMax));
      count = Math.min(count, Math.floor((trailGoal + 15) / MIN.trail), wishes.length);
      // Petit volume : chaque séance de trail en plus coûte 10 min de plancher.
      while (count > 1 && all.length * MIN.velo + count * (MIN.trail - MIN.velo) > targetMinutes + 30) count--;
      count = Math.max(1, count);

      all.forEach(function (s) { s.sport = 'velo'; });
      wishes.slice(0, count).forEach(function (s) { s.sport = 'trail'; });
      all.forEach(function (s) {
        s.max = Math.min(s.sport === 'trail' ? trailMax : MAX.velo, s.cap);
        s.min = Math.min(s.key ? MIN.key : MIN[s.sport], s.max);
      });

      var trails = all.filter(function (s) { return s.sport === 'trail'; });
      var bikes = all.filter(function (s) { return s.sport === 'velo'; });
      function sum(list, field) { return list.reduce(function (t, x) { return t + x[field]; }, 0); }
      var trailFloor = sum(trails, 'min');
      var trailTotal = Math.min(sum(trails, 'max'), Math.max(trailFloor, trailGoal));
      // Le plancher des séances vélo passe avant la répartition.
      trailTotal = Math.max(trailFloor, Math.min(trailTotal, round5(targetMinutes) - sum(bikes, 'min')));
      // Temps vélo plafonné : le trail reprend ce qui reste.
      if (prefs.placement) trailTotal = Math.max(trailTotal, Math.min(sum(trails, 'max'), round5(targetMinutes) - sum(bikes, 'max')));
      allocate(trails, trailTotal);
      allocate(bikes, Math.max(0, round5(targetMinutes) - trailTotal));
      return all;
    }

    var all = distribute();
    function planned() { return all.reduce(function (t, s) { return t + s.duration; }, 0); }
    while (planned() < targetMinutes - 30 && plan.spare.length) {
      plan.more = (plan.more || []).concat(slot(plan.spare.shift(), 'extra', recup ? 0.7 : 0.6));
      all = distribute();
    }

    var blocked = {};
    (Array.isArray(o.blocked) ? o.blocked : []).forEach(function (sport) {
      if (sport === 'velo' || sport === 'trail') blocked[sport] = true;
    });
    var isBlocked = !!(blocked.velo || blocked.trail);
    if (isBlocked) all = applyBlocked(all, blocked);

    var days = DAY_NAMES.map(function (name, index) {
      return { index: index, name: name, isRest: index === restDay,
        hasLongRenfo: renfoDays.indexOf(index) !== -1, sessions: [] };
    });
    var counters = { velo: 0, trail: 0 };
    var totals = { velo: 0, trail: 0 };
    var paceSeconds = paceOf(o.profile);
    var context = {
      week: weekNumber(o.weekStart),
      hills: prefs.hills,
      ground: prefs.track === false ? 'sur du plat (route ou chemin roulant), distance mesurée à la montre' :
        prefs.track ? 'sur piste' : 'sur le plat ou piste',
      homeTrainer: prefs.homeTrainer,
      blocked: isBlocked,
      effort: function (meters) { return meters / 1000 * library().paceFor(meters, 'Z5', paceSeconds) / 60; }
    };
    all.sort(function (x, y) {
      return x.day - y.day || (x.role === 'extra' ? 1 : 0) - (y.role === 'extra' ? 1 : 0);
    });
    all.forEach(function (s) {
      var day = days[s.day];
      var text = describe(s, type, counters, context);
      var rank = day.sessions.length;
      var double = all.filter(function (x) { return x.day === s.day; }).length > 1;
      var wish = prefs.moment[s.day];
      var moment;
      if (wish === 'matin' || wish === 'midi' || wish === 'soir') {
        moment = rank === 0 ? wish : day.sessions[0].moment === 'soir' ? 'matin' : 'soir';
      } else if (rank > 0) moment = 'soir';
      else if (day.hasLongRenfo || double) moment = 'matin';
      else if (s.day >= 5) moment = s.role === 'long' ? 'journée' : 'matin';
      else moment = 'soir';
      totals[s.sport] += s.duration;
      day.sessions.push({
        id: 'j' + s.day + '-' + rank,
        sport: s.sport,
        title: text.title,
        duration: s.duration,
        intensity: text.intensity,
        moment: moment,
        key: s.key,
        targets: text.targets.slice(),
        objective: text.objective,
        description: text.description,
        steps: text.steps
      });
    });

    // Les notes de répartition et de volume n'ont plus de sens quand un sport est bloqué.
    if (isBlocked) {
      constraints = blockedNotes(blocked, renfoDays, o.heavyRenfoDays, totals.velo + totals.trail, targetMinutes);
    }
    if (prefs.prudent && !isBlocked) {
      constraints.push('Blessure signalée : séances clés à vélo, moins de trail et sorties à pied de 1 h 30 au plus. ' +
        'Ce n\'est pas un avis médical : si la douleur persiste, consulte.');
    }
    if (prefs.gymDays && !isBlocked) {
      renfoDays.filter(function (d) { return prefs.gymDays.indexOf(d) < 0; }).forEach(function (d) {
        constraints.push('Renfo long ' + lower(d) + ' sans accès à la salle : choisis des bouts faisables partout.');
      });
    }
    if (prefs.doubleDays && !isBlocked) {
      renfoDays.filter(function (d) { return prefs.doubleDays.indexOf(d) < 0 && days[d].sessions.length; }).forEach(function (d) {
        constraints.push('Renfo long ' + lower(d) + ' en plus d\'une séance, un jour sans double : déplace l\'un des deux.');
      });
    }

    var notes = [];
    if (dur) {
      notes.push('Deux séances clés, jamais deux jours de suite : arriver frais, sinon transformer en endurance.');
      notes.push('Éviter un renfo lourd pour les jambes la veille ou le jour d\'une séance clé.');
    } else if (recup) {
      notes.push('Récupération : tout en facile, priorité au sommeil et à l\'alimentation.');
      notes.push('Douleur ou fatigue persistante : remplacer le trail par du vélo très souple ou du repos.');
    } else {
      notes.push('Semaine sans séance clé : sports et durées sont des suggestions, faites selon l\'envie.');
    }
    if (renfoDays.length) notes.push('Jour de renfo long : endurance le matin, renfo le soir.');
    var bikePart = totals.velo / (totals.velo + totals.trail);
    if (!isBlocked && Math.abs(bikePart - share) > 0.08) {
      notes.push('Volume d\'endurance trop faible pour respecter la répartition vélo / trail (30 min minimum ' +
        'par sortie trail) : augmenter les heures ou ne pas compter le renfo.');
    }
    var total = totals.velo + totals.trail;
    if (!isBlocked && Math.abs(total - targetMinutes) > 30) {
      constraints.push('Volume visé (' + fmt(targetMinutes) + ') impossible à tenir avec ' +
        (prefs.placement ? 'ton temps disponible et tes jours de double' : '6 jours d\'entraînement') +
        ' : total proposé ' + fmt(total) + '.');
    }

    return { days: days, targetMinutes: targetMinutes, totals: totals, notes: notes.concat(constraints),
      constraintNotes: constraints };
  }

  function library() {
    return root.Workouts || require('./workouts.js');
  }

  // Allure 10 km du profil en secondes par km, sinon 5:00.
  function paceOf(profile) {
    return library().pace10k(profile && typeof profile === 'object' ? profile : {}) || DEFAULT_PACE;
  }

  var SportGenerator = { generateWeek: generateWeek, freeText: { velo: FREE.velo[0], trail: FREE.trail[0] } };
  root.SportGenerator = SportGenerator;
  if (typeof module !== 'undefined' && module.exports) module.exports = SportGenerator;
})(typeof window !== 'undefined' ? window : globalThis);
