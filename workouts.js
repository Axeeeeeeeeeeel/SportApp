/* Entraînements perso : validation, durées, descriptions et modèles de départ.
   Module sans DOM. Une répétition = effort puis récupération. Un effort se compte en `minutes`
   ou, en course seulement, en `meters`. Pour la durée et l'allure d'un effort en mètres, on lit
   l'allure 10 km du profil passé en 2e argument, sinon celle de Store s'il existe. */
(function (root) {
  'use strict';

  var ZONES = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];
  var SPORTS = { velo: 'Vélo', trail: 'Trail' };
  var LIEUX = { salle: 'En salle', partout: 'Partout' };
  var AREAS = {
    tronc: 'Tronc', hanches: 'Hanches et fessiers', jambes: 'Jambes', genoux: 'Genoux',
    'chevilles-pieds': 'Chevilles et pieds', haut: 'Haut du corps', mobilite: 'Mobilité'
  };

  var PHASES = { corps: 'Corps de séance', echauffement: 'Échauffement', retour: 'Retour au calme' };
  // Intensité de chaque zone rapportée au seuil (milieu approximatif des zones de puissance).
  var ZONE_INTENSITY = { Z1: 0.5, Z2: 0.65, Z3: 0.83, Z4: 0.97, Z5: 1.1 };
  var LEVELS = [[50, 'facile'], [80, 'modérée'], [150, 'dure'], [Infinity, 'très dure']];

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isText(v, max) { return typeof v === 'string' && v.length <= max; }
  function isName(v) { return isText(v, 80) && v.trim() !== ''; }
  function isNumber(v, min, max) { return typeof v === 'number' && v >= min && v <= max; }
  function has(map, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key); }

  var SportZones = root.SportZones ||
    (typeof module !== 'undefined' && module.exports ? require('./zones.js') : null);

  var DEFAULT_PACE_10K = 300;   // 5:00 /km, seulement pour estimer une durée sans profil
  // Milieu de chaque zone, en % du temps au km sur 10 km (voir zones.js).
  var ZONE_PACE_PCT = { Z1: 135, Z2: 121.5, Z3: 110, Z4: 102.5, Z5: 94.5 };

  function hasMeters(s) { return isObject(s) && s.meters !== undefined && s.meters !== null; }

  // Allure 10 km en secondes par km, ou null. `profile` = {allure10k: '4:30'}.
  function pace10k(profile) {
    var p = profile;
    try {
      if (!isObject(p)) p = root.Store ? root.Store.get().profile : null;
      var seconds = SportZones.parsePace(p && p.allure10k);
      return seconds >= 150 && seconds <= 600 ? seconds : null;
    } catch (e) {
      return null;
    }
  }

  // Allure d'un effort en mètres, en secondes par km. En Z5 : allure de course sur une distance
  // de référence, prédite depuis le 10 km (Riegel : temps proportionnel à distance^1,06).
  // Dans les autres zones : milieu de la zone.
  function paceFor(meters, zone, base) {
    if (zone !== 'Z5') return base * (ZONE_PACE_PCT[zone] || 100) / 100;
    var reference = meters <= 300 ? 1500 : meters <= 600 ? 3000 : meters <= 1600 ? 5000 : 10000;
    return base * Math.pow(reference / 10000, 0.06);
  }

  // Minutes d'un seul effort.
  function effortMinutes(s, profile) {
    if (!hasMeters(s)) return Number(s.minutes) || 0;
    var meters = Number(s.meters) || 0;
    return meters / 1000 * paceFor(meters, s.zone, pace10k(profile) || DEFAULT_PACE_10K) / 60;
  }

  function validate(workout) {
    if (!isObject(workout)) return ['Séance illisible.'];
    var errors = [];
    if (!isName(workout.name)) errors.push('Donne un nom à ta séance (80 caractères au plus).');
    if (!has(SPORTS, workout.sport)) errors.push('Choisis un sport : vélo ou trail.');
    if (typeof workout.key !== 'boolean') errors.push('Indique si c\'est une séance clé.');
    if (!isText(workout.notes, 1000)) errors.push('Les notes sont limitées à 1000 caractères.');
    if (workout.objective !== undefined && !isText(workout.objective, 200)) errors.push('Objectif de 200 caractères au plus.');
    if (workout.description !== undefined && !isText(workout.description, 1000)) errors.push('Description de 1000 caractères au plus.');
    var steps = workout.steps;
    if (!Array.isArray(steps) || !steps.length || steps.length > 30) {
      errors.push('Une séance compte de 1 à 30 blocs.');
      return errors;
    }
    steps.forEach(function (s, i) {
      var p = 'Bloc ' + (i + 1) + ' : ';
      if (!isObject(s)) { errors.push(p + 'illisible.'); return; }
      if (!isNumber(s.repeat, 1, 50) || s.repeat % 1 !== 0) errors.push(p + 'répétitions entre 1 et 50 (nombre entier).');
      if (hasMeters(s)) {
        if (workout.sport !== 'trail') errors.push(p + 'la distance est réservée à la course, saisis une durée.');
        if (s.minutes !== undefined) errors.push(p + 'choisis une durée ou une distance, pas les deux.');
        if (!isNumber(s.meters, 50, 20000) || s.meters % 1 !== 0) errors.push(p + 'distance entre 50 et 20000 mètres (nombre entier).');
      } else if (!isNumber(s.minutes, 1 / 6, 600)) errors.push(p + 'durée entre 10 secondes et 600 minutes.');
      if (ZONES.indexOf(s.zone) < 0) errors.push(p + 'zone de Z1 à Z5.');
      if (!isText(s.label, 80)) errors.push(p + 'intitulé de 80 caractères au plus.');
      if (s.phase !== undefined && !has(PHASES, s.phase)) errors.push(p + 'rôle inconnu.');
      if (!isNumber(s.restMinutes, 0, 600)) errors.push(p + 'récupération entre 0 et 600 minutes.');
      if (ZONES.indexOf(s.restZone) < 0) errors.push(p + 'zone de récupération de Z1 à Z5.');
    });
    return errors;
  }

  function steps(workout) {
    return isObject(workout) && Array.isArray(workout.steps) ? workout.steps.filter(isObject) : [];
  }

  // Minutes entières ; les champs encore vides d'un brouillon comptent pour zéro.
  function duration(workout, profile) {
    return Math.round(steps(workout).reduce(function (total, s) {
      var one = effortMinutes(s, profile) + (Number(s.restMinutes) || 0);
      return total + (Number(s.repeat) || 0) * one;
    }, 0));
  }

  // Rôle d'un bloc : celui enregistré, sinon deviné d'après son intitulé.
  function phaseOf(s) {
    if (isObject(s) && has(PHASES, s.phase)) return s.phase;
    var label = isObject(s) ? String(s.label || '') : '';
    return /chauffement/i.test(label) ? 'echauffement' : /retour au calme/i.test(label) ? 'retour' : 'corps';
  }

  // Charge estimée façon TSS : heures x intensité² x 100, récupérations comprises.
  function load(list, sport, profile) {
    var total = steps({ steps: list }).reduce(function (sum, s) {
      var work = effortMinutes(s, profile) * Math.pow(ZONE_INTENSITY[s.zone] || 0, 2);
      var rest = (Number(s.restMinutes) || 0) * Math.pow(ZONE_INTENSITY[s.restZone] || 0, 2);
      return sum + (Number(s.repeat) || 0) * (work + rest);
    }, 0);
    var score = Math.round(total / 60 * 100);
    var i = 0;
    while (score >= LEVELS[i][0]) i++;
    return { score: score, level: i + 1, label: LEVELS[i][1] };
  }

  function zonesUsed(workout) {
    var used = {};
    steps(workout).forEach(function (s) {
      used[s.zone] = true;
      if (s.restMinutes > 0) used[s.restZone] = true;
    });
    return ZONES.filter(function (z) { return used[z]; }).reverse();
  }

  // 0.5 -> « 30 s », 1.5 -> « 1 min 30 ».
  function formatDuration(minutes) {
    var seconds = Math.round((Number(minutes) || 0) * 60);
    var m = Math.floor(seconds / 60), s = seconds % 60;
    if (!m) return s + ' s';
    return m + ' min' + (s ? ' ' + (s < 10 ? '0' : '') + s : '');
  }

  function describeStep(s, profile) {
    var text = (s.repeat > 1 ? s.repeat + ' x ' : '') +
      (hasMeters(s) ? s.meters + ' m' : formatDuration(s.minutes)) + ' ' + s.zone;
    var base = hasMeters(s) ? pace10k(profile) : null;
    if (base) text += ' à ' + SportZones.formatPace(Math.round(paceFor(s.meters, s.zone, base))) + ' /km';
    if (s.restMinutes > 0) text += ' (récup ' + formatDuration(s.restMinutes) + ' ' + s.restZone + ')';
    return s.label ? s.label + ' : ' + text : text;
  }

  function describe(workout, profile) {
    return steps(workout).map(function (s) { return describeStep(s, profile); }).join('\n');
  }

  function validateBrick(brick) {
    if (!isObject(brick)) return ['Bout illisible.'];
    var errors = [];
    if (!isName(brick.name)) errors.push('Donne un nom au bout (80 caractères au plus).');
    if (!isNumber(brick.duration, 1, 240)) errors.push('Durée entre 1 et 240 minutes.');
    if (!has(LIEUX, brick.lieu)) errors.push('Choisis un lieu : salle ou partout.');
    if (brick.legLoad !== 'faible' && brick.legLoad !== 'fort') errors.push('Indique la charge sur les jambes.');
    if (!isText(brick.goal, 300)) errors.push('Objectif de 300 caractères au plus.');
    if (brick.areas !== undefined && !(Array.isArray(brick.areas) && brick.areas.every(function (a) { return has(AREAS, a); }))) {
      errors.push('Zone travaillée inconnue.');
    }
    var list = brick.exercises;
    if (!Array.isArray(list) || !list.length || list.length > 30) {
      errors.push('Un bout compte de 1 à 30 exercices.');
    } else {
      list.forEach(function (e, i) {
        if (!isObject(e) || !isName(e.name) || !isText(e.dose, 120)) {
          errors.push('Exercice ' + (i + 1) + ' : nom obligatoire (80 caractères), dosage de 120 caractères au plus.');
        }
      });
    }
    return errors;
  }

  function validateTemplate(template) {
    if (!isObject(template)) return ['Séance de renfo illisible.'];
    var errors = [];
    if (!isName(template.name)) errors.push('Donne un nom à la séance (80 caractères au plus).');
    var ids = template.brickIds;
    if (!Array.isArray(ids) || !ids.length || !ids.every(function (id) { return typeof id === 'string' && id; })) {
      errors.push('Ajoute au moins un bout.');
    }
    return errors;
  }

  // Ne garde d'une liste stockée que les éléments exploitables (id texte et contrôle sans erreur).
  function valid(list, check) {
    return (Array.isArray(list) ? list : []).filter(function (item) {
      return isObject(item) && typeof item.id === 'string' && item.id && !check(item).length;
    });
  }

  function step(repeat, minutes, zone, label, restMinutes, restZone) {
    return { repeat: repeat, minutes: minutes, zone: zone, label: label,
      restMinutes: restMinutes || 0, restZone: restZone || 'Z1' };
  }

  function dist(repeat, meters, zone, label, restMinutes, restZone) {
    return { repeat: repeat, meters: meters, zone: zone, label: label,
      restMinutes: restMinutes || 0, restZone: restZone || 'Z1' };
  }

  function model(category, name, sport, key, notes, list) {
    return { category: category, name: name, sport: sport, key: key, notes: notes, steps: list };
  }

  // Séance de vitesse à pied : même échauffement et même retour au calme partout.
  function speed(name, notes, list) {
    return model('Fractionné', name, 'trail', true, notes,
      [step(1, 20, 'Z2', 'Échauffement, gammes et lignes droites')].concat(list, [step(1, 10, 'Z1', 'Retour au calme')]));
  }

  var TRACK = 'Sur piste ou plat roulant. Allure régulière : la dernière répétition aussi vite que la première.';

  var models = [
    speed('Course : 6 x 1000 m', TRACK, [dist(6, 1000, 'Z5', '1000 m', 2)]),
    speed('Course : 5 x 1000 m', TRACK, [dist(5, 1000, 'Z5', '1000 m', 2.5)]),
    speed('Course : 10 x 400 m', TRACK, [dist(10, 400, 'Z5', '400 m', 1.25)]),
    speed('Course : 12 x 200 m', 'Vite et relâché, sans sprinter : la foulée reste propre.', [dist(12, 200, 'Z5', '200 m', 1)]),
    speed('Course : pyramide 200 à 1000 m', TRACK, [
      dist(1, 200, 'Z5', 'Montée', 1), dist(1, 400, 'Z5', 'Montée', 1.5), dist(1, 600, 'Z5', 'Montée', 2),
      dist(1, 800, 'Z5', 'Montée', 2), dist(1, 1000, 'Z5', 'Sommet', 2.5), dist(1, 800, 'Z5', 'Descente', 2),
      dist(1, 600, 'Z5', 'Descente', 1.5), dist(1, 400, 'Z5', 'Descente', 1), dist(1, 200, 'Z5', 'Descente')]),
    speed('Course : 30/30', 'Deux séries de dix 30/30, récupération en trottinant.', [
      step(10, 0.5, 'Z5', 'Série 1', 0.5), step(1, 3, 'Z1', 'Récupération'), step(10, 0.5, 'Z5', 'Série 2', 0.5)]),
    model('Fractionné', 'Vélo : sprints', 'velo', true, 'Sprints à fond, à l\'effort et non aux watts de zone. Récupère complètement.', [
      step(1, 20, 'Z2', 'Échauffement'), step(8, 0.25, 'Z5', 'Sprint', 3), step(1, 15, 'Z1', 'Retour au calme')]),
    model('Fractionné', 'Vélo : 30/30 VO2max', 'velo', true, 'Deux séries de dix 30/30.', [
      step(1, 20, 'Z2', 'Échauffement'), step(10, 0.5, 'Z5', 'Série 1', 0.5), step(1, 5, 'Z1', 'Récupération'),
      step(10, 0.5, 'Z5', 'Série 2', 0.5), step(1, 15, 'Z1', 'Retour au calme')]),
    model('Endurance', 'Vélo : endurance', 'velo', false, 'Cadence souple, on doit pouvoir parler.', [
      step(1, 15, 'Z1', 'Échauffement'), step(1, 90, 'Z2', 'Endurance'), step(1, 10, 'Z1', 'Retour au calme')]),
    model('Endurance', 'Trail : footing facile', 'trail', false, 'Terrain souple, aisance respiratoire.', [
      step(1, 50, 'Z2', 'Footing'), step(1, 5, 'Z1', 'Retour au calme')]),
    model('Seuil et tempo', 'Vélo : 2 x 20 au seuil', 'velo', true, 'Effort régulier, sans partir trop fort.', [
      step(1, 20, 'Z2', 'Échauffement'), step(2, 20, 'Z4', 'Seuil', 5), step(1, 10, 'Z1', 'Retour au calme')]),
    model('Seuil et tempo', 'Trail : tempo vallonné', 'trail', true, 'Allure soutenue mais maîtrisée.', [
      step(1, 20, 'Z2', 'Échauffement'), step(3, 10, 'Z3', 'Tempo', 3), step(1, 10, 'Z1', 'Retour au calme')]),
    model('Côtes', 'Trail : côtes', 'trail', true, 'Monte en puissance, descends en trottinant. Fie-toi à la FC en côte.', [
      step(1, 20, 'Z2', 'Échauffement'), step(8, 2, 'Z5', 'Côtes', 2), step(1, 15, 'Z1', 'Retour au calme')])
  ];

  var GOALS = {
    'Course : 6 x 1000 m': 'Gagner en vitesse sur 5 à 10 km.',
    'Course : 5 x 1000 m': 'Gagner en vitesse sur 5 à 10 km avec un volume un peu réduit.',
    'Course : 10 x 400 m': 'Travailler la vitesse et l\'aisance à allure rapide.',
    'Course : 12 x 200 m': 'Améliorer la foulée et la vitesse de pointe.',
    'Course : pyramide 200 à 1000 m': 'Varier les allures rapides et apprendre à les doser.',
    'Course : 30/30': 'Développer ta VMA.',
    'Vélo : sprints': 'Développer ta puissance de sprint.',
    'Vélo : 30/30 VO2max': 'Développer ta VO2max.',
    'Vélo : endurance': 'Construire la base aérobie.',
    'Trail : footing facile': 'Entretenir la base aérobie en douceur.',
    'Vélo : 2 x 20 au seuil': 'Tenir plus longtemps une puissance élevée.',
    'Trail : tempo vallonné': 'Tenir un rythme soutenu sur terrain vallonné.',
    'Trail : côtes': 'Développer ta VMA et ta force de montée.'
  };
  // Les textes des modèles vont dans « description » ; « notes » reste pour les anciennes séances.
  models.forEach(function (m) {
    m.objective = GOALS[m.name];
    m.description = m.notes;
    m.notes = '';
  });

  var Workouts = {
    ZONES: ZONES, SPORTS: SPORTS, LIEUX: LIEUX, AREAS: AREAS, models: models,
    validate: validate, validateBrick: validateBrick, validateTemplate: validateTemplate, valid: valid,
    duration: duration, zonesUsed: zonesUsed, describe: describe, describeStep: describeStep,
    formatDuration: formatDuration, hasMeters: hasMeters, paceFor: paceFor, effortMinutes: effortMinutes,
    pace10k: pace10k, DEFAULT_PACE_10K: DEFAULT_PACE_10K, load: load, phaseOf: phaseOf, PHASES: PHASES
  };
  root.Workouts = Workouts;
  if (typeof module !== 'undefined' && module.exports) module.exports = Workouts;
})(typeof window !== 'undefined' ? window : globalThis);
