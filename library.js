/* Base de séances typiques (vélo, course à pied et trail), au format des séances perso.
   Chaque entrée est rattachée à une page lue : voir library-sources.md. L'échauffement et le retour
   au calme sont ceux de l'application, pas forcément ceux de la source. */
(function (root) {
  'use strict';

  var Workouts = root.Workouts ||
    (typeof module !== 'undefined' && module.exports ? require('./workouts.js') : null);

  function etape(phase, repeat, minutes, zone, label, rest, restZone) {
    return { phase: phase, repeat: repeat, minutes: minutes, zone: zone, label: label,
      restMinutes: rest || 0, restZone: restZone || 'Z1' };
  }
  function bloc(minutes, zone, label) { return etape('corps', 1, minutes, zone, label); }
  function solo(minutes, zone, label) { return [bloc(minutes, zone, label)]; }
  function corps(repeat, minutes, zone, label, rest, restZone) {
    return etape('corps', repeat, minutes, zone, label, rest, restZone);
  }
  function metres(repeat, meters, zone, rest) {
    return { phase: 'corps', repeat: repeat, meters: meters, zone: zone, label: meters + ' m',
      restMinutes: rest, restZone: 'Z1' };
  }
  // Séance de qualité : mise en route avant, fin facile après.
  function cadre() {
    return [etape('echauffement', 1, 15, 'Z2', 'Échauffement')].concat(Array.prototype.slice.call(arguments),
      etape('retour', 1, 10, 'Z1', 'Retour au calme'));
  }

  function seance(id, sport, category, name, objective, description, steps) {
    var entry = { id: id, sport: sport, category: category, name: name, objective: objective,
      description: description, steps: steps };
    // Calculée à la lecture : les blocs en mètres suivent l'allure 10 km du profil.
    Object.defineProperty(entry, 'duration', { enumerable: true, get: function () {
      return (root.Workouts || Workouts).duration({ steps: steps });
    } });
    return entry;
  }

  var SessionLibrary = [
    seance('v-recup-45', 'velo', 'Endurance', 'Récupération active 45 min',
      'Faire tourner les jambes sans fatigue.', 'Très facile, petit braquet, aucune relance.',
      solo(45, 'Z1', 'Récupération')),
    seance('v-endurance-60', 'velo', 'Endurance', 'Endurance 1 h',
      'Construire la base aérobie.', 'Allure de conversation, cadence souple. Mange et bois régulièrement au-delà de 1 h 30.',
      solo(60, 'Z2', 'Endurance')),
    seance('v-endurance-90', 'velo', 'Endurance', 'Endurance 1 h 30',
      'Construire la base aérobie.', 'Allure de conversation, cadence souple. Mange et bois régulièrement au-delà de 1 h 30.',
      solo(90, 'Z2', 'Endurance')),
    seance('v-endurance-120', 'velo', 'Endurance', 'Endurance 2 h',
      'Construire la base aérobie.', 'Allure de conversation, cadence souple. Mange et bois régulièrement au-delà de 1 h 30.',
      solo(120, 'Z2', 'Endurance')),
    seance('v-endurance-180', 'velo', 'Endurance', 'Endurance 3 h',
      'Construire la base aérobie.', 'Allure de conversation, cadence souple. Mange et bois régulièrement au-delà de 1 h 30.',
      solo(180, 'Z2', 'Endurance')),
    seance('v-endurance-240', 'velo', 'Endurance', 'Endurance 4 h',
      'Construire la base aérobie.', 'Allure de conversation, cadence souple. Mange et bois régulièrement au-delà de 1 h 30.',
      solo(240, 'Z2', 'Endurance')),
    seance('v-tempo-45', 'velo', 'Tempo et sweet spot', 'Tempo continu 45 min',
      'Tenir un rythme soutenu longtemps.', 'Effort régulier, soutenu mais maîtrisé.',
      cadre(corps(1, 45, 'Z3', 'Tempo', 0, 'Z1'))),
    seance('v-tempo-3x12', 'velo', 'Tempo et sweet spot', 'Tempo 3 x 12 min',
      'Habituer les jambes à un effort soutenu.', 'Cadence régulière, 5 min faciles entre les blocs.',
      cadre(corps(3, 12, 'Z3', 'Tempo', 5, 'Z1'))),
    seance('v-ss-3x10', 'velo', 'Tempo et sweet spot', 'Sweet spot 3 x 10 min',
      'Développer le seuil avec une fatigue mesurée.', 'Vise le haut de la zone, juste sous le seuil, cadence 85 à 95 tr/min.',
      cadre(corps(3, 10, 'Z3', 'Sweet spot', 5, 'Z1'))),
    seance('v-ss-2x15', 'velo', 'Tempo et sweet spot', 'Sweet spot 2 x 15 min',
      'Développer le seuil avec une fatigue mesurée.', 'Vise le haut de la zone, juste sous le seuil, cadence 85 à 95 tr/min.',
      cadre(corps(2, 15, 'Z3', 'Sweet spot', 10, 'Z1'))),
    seance('v-ss-2x20', 'velo', 'Tempo et sweet spot', 'Sweet spot 2 x 20 min',
      'Développer le seuil avec une fatigue mesurée.', 'Vise le haut de la zone, juste sous le seuil, cadence 85 à 95 tr/min.',
      cadre(corps(2, 20, 'Z3', 'Sweet spot', 5, 'Z1'))),
    seance('v-seuil-4x8', 'velo', 'Seuil', 'Seuil 4 x 8 min',
      'Tenir plus longtemps au seuil.', 'Effort stable d\'un bloc à l\'autre.',
      cadre(corps(4, 8, 'Z4', 'Seuil', 4, 'Z1'))),
    seance('v-seuil-2x20', 'velo', 'Seuil', 'Seuil 2 x 20 min',
      'Tenir plus longtemps au seuil.', 'Pars sur le bas de la zone, finis sur le haut.',
      cadre(corps(2, 20, 'Z4', 'Seuil', 5, 'Z1'))),
    seance('v-over-unders', 'velo', 'Seuil', 'Over-unders 2 x 12 min',
      'Apprendre à récupérer en restant proche du seuil.', 'Chaque bloc enchaîne 4 fois 1 min au-dessus du seuil puis 2 min juste en dessous.',
      cadre(corps(4, 1, 'Z5', 'Au-dessus', 2, 'Z4'), corps(1, 10, 'Z1', 'Récupération', 0, 'Z1'), corps(4, 1, 'Z5', 'Au-dessus', 2, 'Z4'))),
    seance('v-vo2-5x3', 'velo', 'VO2max', 'VO2max 5 x 3 min',
      'Augmenter la puissance maximale aérobie.', 'Intensité égale sur les cinq efforts.',
      cadre(corps(5, 3, 'Z5', 'Effort', 3, 'Z1'))),
    seance('v-vo2-4x4', 'velo', 'VO2max', '4 x 4 min',
      'Développer la VO2max.', 'Effort dur mais tenable, récupération en pédalant.',
      cadre(corps(4, 4, 'Z5', 'Effort', 3, 'Z1'))),
    seance('v-30-30', 'velo', 'VO2max', '30/30 : 2 séries de 10',
      'Accumuler du temps à haute intensité.', '30 s dures, 30 s faciles ; 5 min faciles entre les séries.',
      cadre(corps(10, 0.5, 'Z5', 'Série 1', 0.5, 'Z1'), corps(1, 5, 'Z1', 'Récupération', 0, 'Z1'), corps(10, 0.5, 'Z5', 'Série 2', 0.5, 'Z1'))),
    seance('v-40-20', 'velo', 'VO2max', '40/20 : 3 séries de 6',
      'Travailler la puissance aérobie avec de courtes pauses.', '40 s dures, 20 s faciles ; 5 min faciles entre les séries.',
      cadre(corps(6, 2 / 3, 'Z5', 'Série 1', 1 / 3, 'Z1'), corps(1, 5, 'Z1', 'Récupération', 0, 'Z1'), corps(6, 2 / 3, 'Z5', 'Série 2', 1 / 3, 'Z1'), corps(1, 5, 'Z1', 'Récupération', 0, 'Z1'), corps(6, 2 / 3, 'Z5', 'Série 3', 1 / 3, 'Z1'))),
    seance('v-30-15', 'velo', 'VO2max', '30/15 : 3 séries de 8',
      'Accumuler du temps à haute intensité.', '30 s dures, 15 s faciles ; 5 min faciles entre les séries.',
      cadre(corps(8, 0.5, 'Z5', 'Série 1', 0.25, 'Z1'), corps(1, 5, 'Z1', 'Récupération', 0, 'Z1'), corps(8, 0.5, 'Z5', 'Série 2', 0.25, 'Z1'), corps(1, 5, 'Z1', 'Récupération', 0, 'Z1'), corps(8, 0.5, 'Z5', 'Série 3', 0.25, 'Z1'))),
    seance('v-tabata', 'velo', 'Sprints et anaérobie', 'Tabata 8 x 20 s',
      'Effort maximal très court, pauses très courtes.', 'Huit fois 20 s à fond, 10 s de pause. Réservé aux jours de forme.',
      cadre(corps(8, 1 / 3, 'Z5', 'Effort', 1 / 6, 'Z1'))),
    seance('v-anaerobie-6x1', 'velo', 'Sprints et anaérobie', 'Anaérobie 6 x 1 min',
      'Encaisser des efforts courts et très durs.', 'Très dur sur chaque minute, récupération large.',
      cadre(corps(6, 1, 'Z5', 'Effort', 3.5, 'Z1'))),
    seance('v-sprints-8x10', 'velo', 'Sprints et anaérobie', 'Sprints 8 x 10 s',
      'Développer la puissance de sprint.', 'À fond, sans te fier aux watts de zone, récupération complète.',
      cadre(corps(8, 1 / 6, 'Z5', 'Sprint', 3, 'Z1'))),
    seance('c-recup-30', 'trail', 'Endurance', 'Footing de récupération 30 min',
      'Récupérer sans ajouter de fatigue.', 'Trot très lent, sur sol souple.',
      solo(30, 'Z1', 'Récupération')),
    seance('c-endurance-45', 'trail', 'Endurance', 'Footing 45 min',
      'Construire la base aérobie.', 'Aisance respiratoire.',
      solo(45, 'Z2', 'Endurance')),
    seance('c-endurance-60', 'trail', 'Endurance', 'Footing 1 h',
      'Construire la base aérobie.', 'Aisance respiratoire.',
      solo(60, 'Z2', 'Endurance')),
    seance('c-longue-105', 'trail', 'Endurance', 'Sortie longue 1 h 45',
      'Habituer les jambes à la durée.', 'Allure facile et continue ; prévois de quoi boire et manger.',
      solo(105, 'Z2', 'Sortie longue')),
    seance('c-longue-120', 'trail', 'Endurance', 'Sortie longue 2 h',
      'Habituer les jambes à la durée.', 'Allure facile et continue ; prévois de quoi boire et manger.',
      solo(120, 'Z2', 'Sortie longue')),
    seance('c-strides', 'trail', 'Endurance', 'Footing et lignes droites',
      'Entretenir la foulée rapide.', 'Après le footing, 6 accélérations relâchées de 20 s.',
      solo(40, 'Z2', 'Footing').concat(corps(6, 1 / 3, 'Z5', 'Ligne droite', 1.5, 'Z1'))),
    seance('c-progressive', 'trail', 'Endurance', 'Sortie progressive 30 min',
      'Apprendre à accélérer en fin de sortie.', 'Cinq paliers de 6 min, chacun un peu plus soutenu.',
      [bloc(6, 'Z2', 'Palier 1'), bloc(6, 'Z2', 'Palier 2'), bloc(6, 'Z3', 'Palier 3'), bloc(6, 'Z3', 'Palier 4'), bloc(6, 'Z4', 'Palier 5')]),
    seance('c-steady-45', 'trail', 'Seuil et tempo', 'Allure soutenue 45 min',
      'Tenir une allure soutenue, sous le seuil.', 'Effort continu et régulier.',
      cadre(corps(1, 45, 'Z3', 'Allure soutenue', 0, 'Z1'))),
    seance('c-tempo-20', 'trail', 'Seuil et tempo', 'Tempo 20 min',
      'Élever le seuil.', 'Allure « confortablement dure », sans t\'écraser.',
      cadre(corps(1, 20, 'Z4', 'Tempo', 0, 'Z1'))),
    seance('c-tempo-3x10', 'trail', 'Seuil et tempo', 'Tempo 3 x 10 min',
      'Élever le seuil avec un volume plus grand.', 'Même allure sur les trois blocs, 3 min en trottinant.',
      cadre(corps(3, 10, 'Z4', 'Seuil', 3, 'Z1'))),
    seance('c-cruise-5x5', 'trail', 'Seuil et tempo', 'Intervalles au seuil 5 x 5 min',
      'Passer du temps au seuil.', 'Récupération courte : 1 min en trottinant.',
      cadre(corps(5, 5, 'Z4', 'Seuil', 1, 'Z1'))),
    seance('c-mile-5', 'trail', 'Seuil et tempo', 'Seuil 5 x 1600 m',
      'Passer du temps au seuil sur distance.', 'Allure régulière.',
      cadre(metres(5, 1600, 'Z4', 1.5))),
    seance('c-1000-8', 'trail', 'Seuil et tempo', 'Seuil 8 x 1000 m',
      'Passer du temps au seuil sur distance.', 'Allure de seuil, pas une allure de course courte.',
      cadre(metres(8, 1000, 'Z4', 1.5))),
    seance('c-800-6', 'trail', 'Piste et VMA', '6 x 800 m',
      'Gagner en vitesse sur 5 km.', 'Un peu plus vite que ton allure 5 km.',
      cadre(metres(6, 800, 'Z5', 2.5))),
    seance('c-400-8', 'trail', 'Piste et VMA', '8 x 400 m',
      'Travailler la vitesse.', 'Rapide mais relâché, 1 min de trot.',
      cadre(metres(8, 400, 'Z5', 1))),
    seance('c-400-10', 'trail', 'Piste et VMA', '10 x 400 m',
      'Travailler la vitesse.', 'Rapide mais relâché, 1 min de trot.',
      cadre(metres(10, 400, 'Z5', 1.5))),
    seance('c-yasso', 'trail', 'Piste et VMA', 'Yasso 800 : 10 x 800 m',
      'Séance repère classique avant un marathon.', 'Récupération en trottinant aussi longtemps que l\'effort. La valeur prédictive de cette séance n\'est pas démontrée.',
      cadre(metres(10, 800, 'Z5', 4))),
    seance('c-pyramide-800', 'trail', 'Piste et VMA', 'Pyramide 200 à 800 m',
      'Varier les allures rapides et apprendre à les doser.', 'Monte puis redescends les distances sans partir trop vite.',
      cadre(metres(1, 200, 'Z5', 1.5), metres(1, 400, 'Z5', 1.5), metres(1, 600, 'Z5', 1.5), metres(1, 800, 'Z5', 1.5), metres(1, 600, 'Z5', 1.5), metres(1, 400, 'Z5', 1.5), metres(1, 200, 'Z5', 0))),
    seance('c-pyramide-1200', 'trail', 'Piste et VMA', 'Pyramide 400 à 1200 m',
      'Varier les allures rapides et apprendre à les doser.', 'Monte puis redescends les distances sans partir trop vite.',
      cadre(metres(1, 400, 'Z5', 1.5), metres(1, 800, 'Z5', 1.5), metres(1, 1200, 'Z5', 2), metres(1, 800, 'Z5', 1.5), metres(1, 400, 'Z5', 0))),
    seance('c-pyramide-temps', 'trail', 'Piste et VMA', 'Pyramide 1-2-3-2-1 min',
      'Découvrir le travail rapide à la durée.', 'Effort soutenu, 1 min 30 de récupération.',
      cadre(corps(1, 1, 'Z5', 'Effort', 1.5, 'Z1'), corps(1, 2, 'Z5', 'Effort', 1.5, 'Z1'), corps(1, 3, 'Z5', 'Effort', 1.5, 'Z1'), corps(1, 2, 'Z5', 'Effort', 1.5, 'Z1'), corps(1, 1, 'Z5', 'Effort', 1.5, 'Z1'))),
    seance('c-30-30', 'trail', 'Piste et VMA', '30/30 (Billat) x 16',
      'Passer du temps à la VO2max.', '30 s vite, 30 s de trot, sans t\'arrêter.',
      cadre(corps(16, 0.5, 'Z5', 'Vite', 0.5, 'Z1'))),
    seance('c-4x4', 'trail', 'Piste et VMA', '4 x 4 min',
      'Développer la VO2max.', 'Effort dur mais tenable, 3 min en trottinant.',
      cadre(corps(4, 4, 'Z5', 'Effort', 3, 'Z1'))),
    seance('c-5x3', 'trail', 'Piste et VMA', '5 x 3 min',
      'Développer la VO2max.', 'Vite et régulier, 3 min en trottinant.',
      cadre(corps(5, 3, 'Z5', 'Effort', 3, 'Z1'))),
    seance('c-mona', 'trail', 'Fartlek', 'Fartlek « Mona » 20 min',
      'Jouer avec les allures sans montre de piste.', 'Récupération aussi longue que l\'effort, en courant. Plus l\'effort est court, plus il est rapide.',
      cadre(corps(2, 1.5, 'Z4', '90 s', 1.5, 'Z2'), corps(4, 1, 'Z4', '60 s', 1, 'Z2'), corps(4, 0.5, 'Z5', '30 s', 0.5, 'Z2'), corps(4, 0.25, 'Z5', '15 s', 0.25, 'Z2'))),
    seance('t-cotes-courtes', 'trail', 'Côtes et descentes', 'Côtes courtes 6 x 45 s',
      'Développer la force et la foulée en montée.', 'Monte vite et droit, redescends en trottinant.',
      cadre(corps(6, 0.75, 'Z4', 'Montée', 1, 'Z1'))),
    seance('t-cotes-3x4', 'trail', 'Côtes et descentes', 'Côtes 3 x 4 min',
      'Tenir un effort en montée.', 'Effort modéré et régulier, redescente tranquille.',
      cadre(corps(3, 4, 'Z3', 'Montée', 2, 'Z1'))),
    seance('t-cotes-3x5', 'trail', 'Côtes et descentes', 'Côtes 3 x 5 min',
      'Tenir un effort en montée.', 'Effort modéré et régulier, redescente tranquille.',
      cadre(corps(3, 5, 'Z3', 'Montée', 3, 'Z1'))),
    seance('t-montee-3x12', 'trail', 'Côtes et descentes', 'Montée contrôlée 3 x 12 min',
      'Construire la résistance en longue montée.', 'Effort maîtrisé ; marche si la pente l\'impose, redescends facilement.',
      cadre(corps(3, 12, 'Z3', 'Montée', 5, 'Z1'))),
    seance('t-descente-5x4', 'trail', 'Côtes et descentes', 'Descente technique 5 x 4 min',
      'Gagner en aisance en descente et préparer les cuisses.', 'Regard loin, petites foulées. À placer loin d\'une course, les courbatures sont fréquentes.',
      cadre(corps(5, 4, 'Z2', 'Descente', 4, 'Z1'))),
    seance('t-boucles', 'trail', 'Sorties longues trail', 'Boucles montée-descente 3 x 25 min',
      'Répéter le relief de la course.', 'Trois tours d\'une même boucle vallonnée, allure maîtrisée.',
      cadre(corps(3, 25, 'Z2', 'Boucle', 0, 'Z1'))),
    seance('t-simulation', 'trail', 'Sorties longues trail', 'Sortie longue avec allure de course',
      'Se préparer à l\'allure visée.', 'Quatre blocs de 5 min à l\'effort de course au milieu d\'une sortie facile.',
      [bloc(40, 'Z2', 'Endurance'), corps(4, 5, 'Z3', 'Allure de course', 5, 'Z2'), bloc(20, 'Z2', 'Endurance')])
  ];

  root.SessionLibrary = SessionLibrary;
  if (typeof module !== 'undefined' && module.exports) module.exports = SessionLibrary;
})(typeof window !== 'undefined' ? window : globalThis);
