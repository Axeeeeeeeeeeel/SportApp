/* SportApp : catalogue des renfos (voir SPEC.md, « Contrat data.js »).
   Durées en minutes. `knee` : contrainte sur les genoux (faible, modere, fort), estimation de l'application.
   Les doses incluent la récupération et, si besoin, la mise en route. */
var SPORT_DATA = {
  dailyRenfo: [
    {
      id: 'quotidien-gainage',
      knee: 'faible',
      material: 'tapis',
      areas: ['tronc'],
      name: 'Gainage et tronc',
      duration: 15,
      goal: 'Tenir la position sur le vélo et la posture en fin de trail.',
      exercises: [
        { name: 'Planche frontale', dose: '2 x 40 s, récup 20 s' },
        { name: 'Planche latérale', dose: '2 x 30 s par côté, récup 15 s' },
        { name: 'Dead bug', dose: '2 x 10 reps par côté, récup 30 s' },
        { name: 'Bird dog', dose: '2 x 8 reps par côté, récup 30 s' },
        { name: 'Pont fessier', dose: '2 x 15 reps, récup 30 s' }
      ]
    },
    {
      id: 'quotidien-pieds',
      knee: 'faible',
      material: 'une marche (facultatif)',
      areas: ['chevilles-pieds'],
      name: 'Pieds, chevilles et mollets',
      duration: 18,
      goal: 'Renforcer l\'appui et préparer tendons et mollets aux terrains techniques.',
      exercises: [
        { name: 'Montées sur pointes jambes tendues', dose: '2 x 15 reps, récup 45 s' },
        { name: 'Montées sur pointes genou fléchi (soléaire)', dose: '2 x 15 reps, récup 45 s' },
        { name: 'Marche sur les talons', dose: '2 x 30 s, récup 30 s' },
        { name: 'Short foot (creuser la voûte plantaire)', dose: '2 x 10 reps par pied, tenue 5 s, récup 20 s' },
        { name: 'Équilibre sur une jambe', dose: '2 x 40 s par côté, récup 15 s' }
      ]
    },
    {
      id: 'quotidien-hanches',
      knee: 'modere',
      material: 'élastique, tapis',
      areas: ['hanches', 'mobilite'],
      name: 'Hanches et mobilité',
      duration: 20,
      goal: 'Activer les fessiers et délier hanches et dos après les heures de selle.',
      exercises: [
        { name: 'Clamshell avec élastique', dose: '2 x 15 reps par côté, récup 20 s' },
        { name: 'Pont fessier une jambe', dose: '2 x 10 reps par côté, récup 30 s' },
        { name: 'Étirement fléchisseurs de hanche en fente', dose: '2 x 45 s par côté, récup 10 s' },
        { name: 'Mobilité 90/90 des hanches', dose: '2 x 8 reps par côté, récup 20 s' },
        { name: 'Rotations thoraciques à quatre pattes', dose: '2 x 10 reps par côté, récup 20 s' },
        { name: 'Chat-vache', dose: '2 x 10 reps, récup 15 s' }
      ]
    }
  ],

  bricks: [
    {
      id: 'core',
      knee: 'faible',
      material: 'élastique, tapis (roulette facultative)',
      areas: ['tronc'],
      name: 'Core training',
      duration: 20,
      goal: 'Gainage dynamique et anti-rotation pour transmettre la puissance.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Planche avec touches d\'épaules', dose: '3 x 40 s, récup 30 s' },
        { name: 'Planche latérale avec abaissement de hanche', dose: '2 x 30 s par côté, récup 20 s' },
        { name: 'Hollow hold', dose: '3 x 25 s, récup 35 s' },
        { name: 'Pallof press à l\'élastique', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Superman alterné', dose: '2 x 12 reps, récup 30 s' },
        { name: 'Roulette abdos ou walk-out', dose: '2 x 8 reps, récup 60 s' }
      ]
    },
    {
      id: 'periostites',
      knee: 'faible',
      material: 'élastique, serviette',
      areas: ['chevilles-pieds'],
      name: 'Prévention périostites',
      duration: 18,
      goal: 'Renforcer tibial antérieur, mollets et voûte pour encaisser les impacts. En cas de douleur au tibia, consulter.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Relevés de pointes de pieds dos au mur', dose: '2 x 20 reps, récup 45 s' },
        { name: 'Montées sur pointes genou fléchi (soléaire)', dose: '2 x 15 reps, récup 60 s' },
        { name: 'Inversion de cheville à l\'élastique', dose: '2 x 15 reps par côté, récup 20 s' },
        { name: 'Marche sur les talons', dose: '2 x 30 s, récup 30 s' },
        { name: 'Ramassage de serviette avec les orteils', dose: '1 x 45 s par pied, récup 20 s' },
        { name: 'Étirement des mollets', dose: '2 x 30 s par côté, récup 10 s' }
      ]
    },
    {
      id: 'genoux',
      knee: 'fort',
      material: 'presse, machines, marche, élastique',
      areas: ['genoux', 'jambes', 'hanches'],
      name: 'Renfo genoux',
      duration: 25,
      goal: 'Stabiliser le genou (quadriceps, ischios, hanches) avec les machines. Rester sans douleur.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux', dose: '5 min' },
        { name: 'Presse à cuisses une jambe', dose: '3 x 10 reps par côté, récup 45 s' },
        { name: 'Leg extension à la machine, charge modérée', dose: '2 x 12 reps, récup 60 s' },
        { name: 'Leg curl à la machine', dose: '3 x 10 reps, récup 60 s' },
        { name: 'Step-down contrôlé sur marche', dose: '2 x 10 reps par côté, récup 45 s' },
        { name: 'Marche latérale à l\'élastique', dose: '2 x 30 s, récup 30 s' }
      ]
    },
    {
      id: 'renfo-velo',
      knee: 'fort',
      material: 'haltères, barre, box, poulie, rameur',
      areas: ['jambes', 'hanches', 'tronc', 'haut'],
      name: 'Renfo spécifique vélo',
      duration: 35,
      goal: 'Fessiers, quadriceps, dos et tronc pour tenir la position et pousser sur les pédales.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : rameur et squats à vide', dose: '5 min' },
        { name: 'Fente arrière avec haltères', dose: '3 x 10 reps par côté, récup 60 s' },
        { name: 'Hip thrust à la barre', dose: '3 x 10 reps, récup 90 s' },
        { name: 'Step-up sur box avec haltères', dose: '2 x 10 reps par côté, récup 60 s' },
        { name: 'Tirage horizontal à la poulie', dose: '3 x 12 reps, récup 60 s' },
        { name: 'Pallof press à la poulie', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Planche sur les coudes, position aéro', dose: '2 x 45 s, récup 30 s' }
      ]
    },
    {
      id: 'force-velo-salle',
      knee: 'fort',
      material: 'barre ou presse, haltères, banc',
      areas: ['jambes', 'hanches'],
      name: 'Force vélo (en salle)',
      duration: 40,
      goal: 'Force maximale des jambes avec charges, en salle (pas sur le vélo). Technique propre, garder 2 reps en réserve.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux et mobilité', dose: '8 min' },
        { name: 'Squat ou presse à cuisses', dose: '4 x 6 reps, récup 2 min 30' },
        { name: 'Soulevé de terre roumain', dose: '3 x 8 reps, récup 2 min' },
        { name: 'Fente bulgare', dose: '3 x 6 reps par côté, récup 90 s' },
        { name: 'Mollets debout chargés', dose: '3 x 10 reps, récup 60 s' }
      ]
    },
    {
      id: 'chaine-posterieure',
      knee: 'modere',
      material: 'barre, machine, banc lombaire, poulie',
      areas: ['hanches', 'jambes', 'tronc'],
      name: 'Chaîne postérieure en charge',
      duration: 34,
      goal: 'Ischios, fessiers et bas du dos pour la montée et la puissance. Technique propre, garder 2 reps en réserve.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : rameur et charnière de hanche à vide', dose: '6 min' },
        { name: 'Soulevé de terre à la trap bar ou à la barre', dose: '4 x 5 reps, récup 2 min 30' },
        { name: 'Leg curl à la machine', dose: '3 x 8 reps, récup 75 s' },
        { name: 'Extensions lombaires au banc', dose: '3 x 12 reps, récup 60 s' },
        { name: 'Pull-through à la poulie', dose: '3 x 12 reps, récup 60 s' }
      ]
    },
    {
      id: 'force-trail',
      knee: 'fort',
      material: 'barre guidée, haltères, machines',
      areas: ['jambes', 'chevilles-pieds'],
      name: 'Force jambes trail',
      duration: 38,
      goal: 'Force unilatérale et mollets en charge pour les montées et les relances.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : tapis en pente et mobilité', dose: '8 min' },
        { name: 'Split squat à la barre guidée', dose: '3 x 8 reps par côté, récup 75 s' },
        { name: 'Step-up lourd avec haltères', dose: '3 x 8 reps par côté, récup 75 s' },
        { name: 'Mollets debout à la machine', dose: '3 x 12 reps, récup 75 s' },
        { name: 'Mollets assis à la machine (soléaire)', dose: '3 x 12 reps, récup 75 s' },
        { name: 'Marche du fermier avec haltères', dose: '3 x 40 s, récup 60 s' }
      ]
    },
    {
      id: 'hanches-fessiers',
      knee: 'faible',
      material: 'élastique, tapis',
      areas: ['hanches'],
      name: 'Hanches et fessiers',
      duration: 18,
      goal: 'Stabilité du bassin en appui sur une jambe.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Pont fessier une jambe', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Clamshell avec élastique', dose: '2 x 15 reps par côté, récup 20 s' },
        { name: 'Abduction de hanche debout à l\'élastique', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Fire hydrant', dose: '2 x 15 reps par côté, récup 20 s' },
        { name: 'Soulevé de terre une jambe sans charge', dose: '2 x 10 reps par côté, récup 30 s' }
      ]
    },
    {
      id: 'chevilles-proprio',
      knee: 'modere',
      material: 'coussin, balle, élastique',
      areas: ['chevilles-pieds'],
      name: 'Chevilles et proprioception',
      duration: 14,
      goal: 'Réactivité et équilibre pour les sentiers techniques.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Équilibre une jambe yeux fermés', dose: '2 x 30 s par côté, récup 15 s' },
        { name: 'Étoile d\'équilibre (toucher devant, côté, arrière)', dose: '2 x 6 reps par côté, récup 30 s' },
        { name: 'Équilibre sur coussin avec passes de balle', dose: '2 x 40 s par côté, récup 15 s' },
        { name: 'Éversion de cheville à l\'élastique', dose: '2 x 15 reps par côté, récup 20 s' }
      ]
    },
    {
      id: 'excentrique-descente',
      knee: 'fort',
      material: 'presse, haltères, marche',
      areas: ['jambes', 'genoux', 'chevilles-pieds'],
      name: 'Excentrique descente trail',
      duration: 30,
      goal: 'Habituer quadriceps et mollets au freinage en descente. Courbatures possibles : à éviter avant course ou séance clé.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux et montées de marche', dose: '5 min' },
        { name: 'Presse à cuisses (descente 4 s)', dose: '3 x 8 reps, récup 90 s' },
        { name: 'Step-down lent avec haltères (descente 3 s)', dose: '2 x 8 reps par côté, récup 60 s' },
        { name: 'Fente avant avec haltères', dose: '2 x 8 reps par côté, récup 60 s' },
        { name: 'Nordic curl assisté', dose: '2 x 5 reps, récup 90 s' },
        { name: 'Mollets excentriques sur marche avec haltère (descente 3 s)', dose: '2 x 10 reps par côté, récup 45 s' }
      ]
    },
    {
      id: 'haut-du-corps',
      knee: 'faible',
      material: 'haltères, banc, poulies',
      areas: ['haut'],
      name: 'Haut du corps',
      duration: 30,
      goal: 'Soutenir le guidon, les bâtons et la posture.',
      legLoad: 'faible',
      lieu: 'salle',
      exercises: [
        { name: 'Développé couché avec haltères', dose: '3 x 10 reps, récup 75 s' },
        { name: 'Tirage vertical à la poulie', dose: '3 x 10 reps, récup 75 s' },
        { name: 'Rowing un bras avec haltère', dose: '3 x 10 reps par côté, récup 45 s' },
        { name: 'Développé épaules avec haltères', dose: '2 x 10 reps, récup 75 s' },
        { name: 'Extension triceps à la poulie', dose: '2 x 12 reps, récup 60 s' },
        { name: 'Face pull à la poulie', dose: '3 x 15 reps, récup 45 s' }
      ]
    },
    {
      id: 'mobilite',
      knee: 'modere',
      material: 'tapis',
      areas: ['mobilite'],
      name: 'Mobilité et relâchement',
      duration: 12,
      goal: 'Retrouver de l\'amplitude et finir la séance au calme.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Fente avec rotation thoracique', dose: '2 x 6 reps par côté, récup 10 s' },
        { name: 'Étirement fléchisseurs de hanche', dose: '2 x 45 s par côté, récup 10 s' },
        { name: 'Étirement ischios allongé', dose: '2 x 45 s par côté, récup 10 s' },
        { name: 'Posture de l\'enfant', dose: '2 x 60 s, récup 10 s' }
      ]
    },
    {
      id: 'bloc-gainage',
      knee: 'faible',
      material: 'tapis',
      areas: ['tronc'],
      name: 'Bloc gainage et dos',
      duration: 10,
      goal: 'Tronc stable et dos solide, sans charge.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Planche frontale', dose: '3 x 30 s, récup 20 s' },
        { name: 'Planche latérale', dose: '3 x 15 s par côté, récup 10 s' },
        { name: 'Bird dog', dose: '2 x 5 reps par côté, récup 20 s' },
        { name: 'Pont fessier', dose: '2 x 10 reps, récup 30 s' }
      ]
    },
    {
      id: 'bloc-hanches',
      knee: 'faible',
      material: 'tapis, élastique',
      areas: ['hanches'],
      name: 'Bloc hanches sans flexion profonde',
      duration: 12,
      goal: 'Fessiers et stabilité du bassin, genoux peu sollicités.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Clamshell avec élastique', dose: '1 x 15 reps par côté, récup 20 s' },
        { name: 'Abduction de hanche couché sur le côté', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Extension de hanche à plat ventre', dose: '2 x 12 reps par côté, récup 30 s' },
        { name: 'Fire hydrant', dose: '1 x 10 reps par côté, récup 30 s' },
        { name: 'Donkey kick', dose: '1 x 10 reps par côté, récup 30 s' }
      ]
    },
    {
      id: 'bloc-mollets-pieds',
      knee: 'faible',
      material: 'serviette, une marche (facultatif)',
      areas: ['chevilles-pieds'],
      name: 'Bloc mollets, pieds et chevilles',
      duration: 12,
      goal: 'Appuis et mollets pour les sentiers.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Montées sur pointes jambes tendues', dose: '2 x 10 reps, récup 45 s' },
        { name: 'Montées sur pointes genou fléchi (soléaire)', dose: '2 x 10 reps, récup 45 s' },
        { name: 'Relevés de pointes de pieds dos au mur', dose: '2 x 10 reps, récup 45 s' },
        { name: 'Ramassage de serviette avec les orteils', dose: '1 x 45 s par pied, récup 20 s' },
        { name: 'Équilibre sur une jambe', dose: '3 x 30 s par côté, récup 15 s' }
      ]
    },
    {
      id: 'bloc-genou-doux',
      knee: 'faible',
      material: 'tapis',
      areas: ['genoux', 'hanches'],
      name: 'Bloc jambe tendue (genou ménagé)',
      duration: 15,
      goal: 'Entretenir cuisses et hanches sans plier le genou sous charge. Ce n\'est pas un traitement : arrête si douleur.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Élévation de jambe tendue', dose: '3 x 10 reps par côté, récup 30 s' },
        { name: 'Extension de hanche à plat ventre', dose: '2 x 10 reps par côté, récup 30 s' },
        { name: 'Abduction de hanche couché sur le côté', dose: '2 x 10 reps par côté, récup 30 s' },
        { name: 'Adduction de hanche couché sur le côté', dose: '2 x 10 reps par côté, récup 30 s' }
      ]
    },
    {
      id: 'bloc-force-velo',
      knee: 'fort',
      material: 'barre guidée, presse, poulie, haltères',
      areas: ['jambes', 'hanches'],
      name: 'Bloc force lourde cycliste',
      duration: 30,
      goal: 'Force maximale : monter vite, descendre lentement. Charges lourdes, à aborder progressivement.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux', dose: '5 min' },
        { name: 'Demi-squat à la barre guidée', dose: '3 x 8 reps, récup 2 min' },
        { name: 'Presse à cuisses une jambe', dose: '3 x 8 reps par côté, récup 2 min' },
        { name: 'Flexion de hanche une jambe à la poulie', dose: '3 x 8 reps par côté, récup 2 min' },
        { name: 'Mollets debout chargés', dose: '3 x 8 reps, récup 2 min' }
      ]
    },
    {
      id: 'bloc-jambes-trail',
      knee: 'fort',
      material: 'barre, haltères, box',
      areas: ['jambes', 'chevilles-pieds'],
      name: 'Bloc jambes coureur avec charges',
      duration: 25,
      goal: 'Force générale pour la montée et les relances. Arrête la série quand le mouvement ralentit.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux', dose: '5 min' },
        { name: 'Squat ou presse à cuisses', dose: '3 x 8 reps, récup 90 s' },
        { name: 'Soulevé de terre roumain', dose: '2 x 8 reps, récup 90 s' },
        { name: 'Fente latérale', dose: '2 x 8 reps par côté, récup 60 s' },
        { name: 'Step-up sur box avec haltères', dose: '2 x 8 reps par côté, récup 60 s' },
        { name: 'Mollets debout chargés', dose: '2 x 10 reps, récup 60 s' }
      ]
    },
    {
      id: 'bloc-ischios',
      knee: 'modere',
      material: 'barre, machine, banc lombaire',
      areas: ['hanches', 'jambes', 'tronc'],
      name: 'Bloc arrière de cuisse et dos',
      duration: 18,
      goal: 'Ischios, fessiers et lombaires.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux', dose: '5 min' },
        { name: 'Soulevé de terre roumain', dose: '3 x 8 reps, récup 90 s' },
        { name: 'Leg curl à la machine', dose: '3 x 10 reps, récup 60 s' },
        { name: 'Extensions lombaires au banc', dose: '3 x 10 reps, récup 60 s' }
      ]
    },
    {
      id: 'bloc-excentrique',
      knee: 'fort',
      material: 'banc, marche, haltères',
      areas: ['jambes', 'genoux'],
      name: 'Bloc freinage en descente',
      duration: 18,
      goal: 'Excentrique court pour les descentes. Courbatures possibles : pas avant une course ou une séance clé.',
      legLoad: 'fort',
      lieu: 'salle',
      exercises: [
        { name: 'Échauffement : vélo doux', dose: '5 min' },
        { name: 'Fente bulgare', dose: '2 x 6 reps par côté, récup 90 s' },
        { name: 'Step-down lent avec haltères (descente 3 s)', dose: '2 x 6 reps par côté, récup 60 s' },
        { name: 'Nordic curl assisté', dose: '2 x 5 reps, récup 90 s' }
      ]
    },
    {
      id: 'bloc-plyo',
      knee: 'fort',
      material: 'petite marche',
      areas: ['jambes', 'chevilles-pieds'],
      name: 'Bloc pliométrie (sauts)',
      duration: 12,
      goal: 'Réactivité et puissance. Sol souple, seulement sans aucune douleur.',
      legLoad: 'fort',
      lieu: 'partout',
      exercises: [
        { name: 'Squat sauté', dose: '2 x 8 reps, récup 90 s' },
        { name: 'Sauts latéraux (patineur)', dose: '2 x 8 reps par côté, récup 90 s' },
        { name: 'Sauts sur une jambe', dose: '2 x 10 reps par côté, récup 60 s' },
        { name: 'Saut en contrebas d\'une marche', dose: '2 x 5 reps, récup 90 s' }
      ]
    },
    {
      id: 'bloc-retour-calme',
      knee: 'faible',
      material: 'tapis, un appui',
      areas: ['mobilite'],
      name: 'Bloc étirements de fin',
      duration: 8,
      goal: 'Finir au calme.',
      legLoad: 'faible',
      lieu: 'partout',
      exercises: [
        { name: 'Étirement des mollets', dose: '2 x 30 s par côté, récup 10 s' },
        { name: 'Étirement ischios allongé', dose: '2 x 30 s par côté, récup 10 s' },
        { name: 'Étirement du quadriceps debout', dose: '2 x 30 s par côté, récup 10 s' },
        { name: 'Genou vers la poitrine', dose: '2 x 30 s par côté, récup 10 s' }
      ]
    }
  ],

  // Séances complètes toutes faites : des blocs ci-dessus, dans l'ordre (voir renfo-sources.md).
  sessions: [
    { id: 's-genoux-epargnes', sport: 'Trail et vélo', name: 'Genoux ménagés : hanches, tronc, pieds',
      goal: 'Garder du renfo sans plier le genou sous charge.',
      brickIds: ['bloc-hanches', 'bloc-gainage', 'bloc-mollets-pieds', 'bloc-retour-calme'] },
    { id: 's-genoux-haut', sport: 'Trail et vélo', name: 'Genoux ménagés : haut du corps et tronc',
      goal: 'Une heure en salle en laissant les genoux tranquilles.',
      brickIds: ['haut-du-corps', 'bloc-gainage', 'bloc-genou-doux'] },
    { id: 's-velo-force', sport: 'Vélo', name: 'Force cycliste complète',
      goal: 'Force lourde des jambes puis tronc, en période de préparation.',
      brickIds: ['bloc-force-velo', 'bloc-gainage', 'bloc-retour-calme'] },
    { id: 's-velo-tronc', sport: 'Vélo', name: 'Force cycliste et core',
      goal: 'Jambes lourdes et gainage dynamique.',
      brickIds: ['bloc-force-velo', 'core'] },
    { id: 's-trail-force', sport: 'Trail', name: 'Force trail complète',
      goal: 'Jambes chargées, appuis et tronc.',
      brickIds: ['bloc-jambes-trail', 'bloc-mollets-pieds', 'bloc-gainage'] },
    { id: 's-trail-descente', sport: 'Trail', name: 'Descentes : excentrique et stabilité',
      goal: 'Préparer les cuisses au freinage.',
      brickIds: ['bloc-excentrique', 'bloc-hanches', 'bloc-retour-calme'] },
    { id: 's-trail-plyo', sport: 'Trail', name: 'Pliométrie et stabilité',
      goal: 'Réactivité du pied et du bassin.',
      brickIds: ['bloc-plyo', 'bloc-hanches', 'bloc-gainage'] },
    { id: 's-arriere', sport: 'Trail et vélo', name: 'Arrière de cuisse, fessiers et dos',
      goal: 'Chaîne postérieure pour monter et tenir la position.',
      brickIds: ['bloc-ischios', 'bloc-hanches', 'bloc-gainage'] }
  ]
};

if (typeof module !== 'undefined') { module.exports = SPORT_DATA; }
