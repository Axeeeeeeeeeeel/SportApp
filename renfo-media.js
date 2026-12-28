/* Schémas des exercices de renfo : bonshommes dessinés en SVG, départ puis arrivée.
   Dessins originaux, construits élément par élément (aucun innerHTML).

   Une pose est une liste de points « x,y » dans un cadre de 100 x 80 (sol à y = 72) :
   tête épaule bassin coude main genou pied [genou2 pied2 [coude2 main2]]
   Matériel (suite de mots) : db@pt haltère · bar@pt disque de barre · ball@pt ballon · band:a-b élastique
   line:a-b câble, poteau ou dossier · box:x,y,l,h marche, banc ou coussin · a et b sont un point nommé
   (h e k f s p, suivi de 2 pour le second membre) ou des coordonnées « x,y ». */
(function (root) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var STAND = '50,12 50,22 50,44 51,33 52,43 50,58 50,72';
  var SQUAT = '56,28 52,37 40,53 61,43 70,43 58,57 52,72';
  var HINGE = '72,30 63,33 43,45 63,44 63,55 52,58 50,72';
  var SUPINE = '14,66 23,68 45,68 34,70 45,70 58,52 66,72';
  var BRIDGE = '14,66 23,68 45,54 34,70 45,70 62,52 66,72';
  var BRIDGE1 = '14,66 23,68 45,54 34,70 45,70 62,52 66,72 63,46 78,36';
  var PLANK = '21,46 29,52 55,59 29,68 41,70 70,64 84,70';
  var SIDE = '22,38 29,46 54,57 29,69 39,70 69,63 84,70 68,65 84,72 33,34 36,22';
  var QUAD = '24,36 33,42 58,44 33,56 33,70 58,70 74,70 60,70 76,70 35,56 36,70';
  var LUNGE = '48,22 48,32 46,54 50,43 52,53 66,56 66,72 36,70 22,70';
  var HALF = '46,18 46,28 46,50 49,39 56,46 66,54 66,72 36,70 22,70';
  var SEAT = '34,20 36,30 42,52 44,42 52,48';

  // nom : [départ, arrivée ou '', matériel, consigne courte]
  var SPECS = {
    'Planche frontale': [PLANK, '', '', 'Corps aligné, ventre serré.'],
    'Planche latérale': [SIDE, '', '', 'Hanches hautes, corps aligné.'],
    'Dead bug': ['14,66 23,68 45,68 24,56 25,44 46,50 60,50', '14,66 23,68 45,68 15,62 4,58 60,62 76,66 46,50 60,50 24,56 25,44', '', 'Bas du dos collé au sol.'],
    'Bird dog': [QUAD, '24,36 33,42 58,44 20,40 8,38 72,44 88,42 58,70 74,70 35,56 36,70', '', 'Bras et jambe opposés, bassin immobile.'],
    'Pont fessier': [SUPINE, BRIDGE, '', 'Serre les fessiers en haut.'],
    'Montées sur pointes jambes tendues': [STAND, '50,7 50,17 50,39 51,28 52,38 50,54 49,68 line:49,68-54,72', 'box:44,72,16,3', 'Monte haut, redescends lentement.'],
    'Montées sur pointes genou fléchi (soléaire)': ['52,18 50,28 45,48 55,38 60,46 58,60 50,72', '52,13 50,23 45,43 55,33 60,41 58,54 50,66 line:50,66-55,72', '', 'Genoux fléchis tout du long.'],
    'Marche sur les talons': ['50,12 50,22 50,44 51,33 52,43 56,57 62,70 44,58 40,72', '50,12 50,22 50,44 51,33 52,43 44,58 40,72 56,57 62,70', 'line:62,70-69,66', 'Pointes de pieds relevées.'],
    'Short foot (creuser la voûte plantaire)': ['34,20 36,30 42,52 44,42 52,48 62,52 62,72', '34,20 36,30 42,52 44,42 52,48 62,52 62,72 line:62,72-68,69 line:68,69-74,72', 'box:32,52,18,20', 'Rapproche l\'avant du pied du talon, sans crisper les orteils.'],
    'Équilibre sur une jambe': ['50,12 50,22 50,44 40,30 34,40 50,58 50,72 62,52 52,62 60,30 66,40', '', '', 'Regard fixe, bassin droit.'],
    'Équilibre une jambe yeux fermés': ['50,12 50,22 50,44 40,30 34,40 50,58 50,72 62,52 52,62 60,30 66,40', '', 'line:47,11-53,11', 'Yeux fermés, près d\'un appui.'],
    'Clamshell avec élastique': ['16,52 26,58 48,66 30,68 20,58 68,56 54,70 68,58 54,71', '16,52 26,58 48,66 30,68 20,58 66,42 54,70 68,62 54,71', 'band:k-k2', 'Couché sur le côté, pieds joints, ouvre le genou.'],
    'Pont fessier une jambe': ['14,66 23,68 45,68 34,70 45,70 58,52 66,72 60,56 76,48', BRIDGE1, '', 'Bassin bien horizontal.'],
    'Étirement fléchisseurs de hanche en fente': [HALF, '50,19 49,29 52,52 52,40 58,47 68,55 68,72 36,70 22,70', '', 'Bassin rentré, pousse vers l\'avant.'],
    'Étirement fléchisseurs de hanche': [HALF, '50,19 49,29 52,52 50,17 52,6 68,55 68,72 36,70 22,70', '', 'Genou au sol, bassin rentré.'],
    'Mobilité 90/90 des hanches': ['48,28 48,38 48,62 38,50 30,68 70,60 66,72 32,66 16,70', '52,28 52,38 52,62 62,50 70,68 30,60 34,72 68,66 84,70', '', 'Assis, fais basculer les deux genoux d\'un côté à l\'autre.'],
    'Rotations thoraciques à quatre pattes': [QUAD, '24,34 33,42 58,44 33,56 33,70 58,70 74,70 60,70 76,70 40,28 46,14', '', 'Ouvre le coude vers le plafond.'],
    'Chat-vache': ['24,48 33,44 60,44 33,57 33,70 60,70 76,70 line:33,44-46,34 line:46,34-60,44', '24,30 33,42 60,44 33,56 33,70 60,70 76,70 line:33,42-46,52 line:46,52-60,44', '', 'Dos rond puis dos creux, avec la respiration.'],
    'Planche avec touches d\'épaules': ['18,42 27,48 55,58 28,59 29,70 69,64 84,70', '18,42 27,48 55,58 36,58 29,48 69,64 84,70 68,66 82,72 27,59 27,70', '', 'Bassin immobile.'],
    'Planche latérale avec abaissement de hanche': [SIDE, '22,42 29,49 54,68 29,69 39,70 69,70 84,70 68,71 84,72 33,37 36,25', '', 'Descends la hanche puis remonte.'],
    'Hollow hold': ['22,52 30,57 50,68 20,50 8,46 66,62 84,56', '', '', 'Bas du dos plaqué.'],
    'Pallof press à l\'élastique': ['50,12 50,22 50,44 44,36 56,34 56,58 58,72 44,58 42,72', '50,12 50,22 50,44 64,32 78,32 56,58 58,72 44,58 42,72', 'line:8,10-8,72 band:8,32-h', 'Tends les bras sans laisser le buste tourner.'],
    'Pallof press à la poulie': ['50,12 50,22 50,44 44,36 56,34 56,58 58,72 44,58 42,72', '50,12 50,22 50,44 64,32 78,32 56,58 58,72 44,58 42,72', 'line:8,10-8,72 line:8,32-h', 'Tends les bras sans laisser le buste tourner.'],
    'Superman alterné': ['18,66 27,68 50,68 16,68 5,69 66,69 84,69', '18,58 27,65 50,68 16,62 5,56 66,64 84,56 66,70 84,70 38,70 48,71', '', 'Bras et jambe opposés, sans forcer le cou.'],
    'Roulette abdos ou walk-out': ['34,34 40,42 52,52 44,56 46,68 50,70 68,70', '18,52 27,55 52,58 16,62 7,68 62,70 78,70', 'ball@h', 'Va aussi loin que le dos reste plat.'],
    'Relevés de pointes de pieds dos au mur': ['34,14 33,24 33,45 36,35 38,45 44,58 50,72', '34,14 33,24 33,45 36,35 38,45 44,58 50,72 line:50,72-57,65', 'line:27,4-27,72', 'Talons au sol, relève les pointes.'],
    'Inversion de cheville à l\'élastique': [SEAT + ' 62,54 68,70', SEAT + ' 62,54 60,68', 'box:32,52,18,20 band:90,70-f', 'Vue de face : ramène la plante du pied vers l\'intérieur.'],
    'Éversion de cheville à l\'élastique': [SEAT + ' 62,54 62,70', SEAT + ' 62,54 72,67', 'box:32,52,18,20 band:36,70-f', 'Pousse le pied vers l\'extérieur, genou fixe.'],
    'Ramassage de serviette avec les orteils': [SEAT + ' 62,52 66,72', SEAT + ' 60,50 60,70', 'box:32,52,18,20 line:58,72-84,72 box:72,69,14,3', 'Attrape et ramène la serviette avec les orteils.'],
    'Étirement des mollets': ['62,19 58,28 46,48 70,32 80,34 62,56 62,72 36,60 26,72', '66,22 62,31 50,50 72,33 80,32 68,57 64,72 38,62 26,72', 'line:83,4-83,72', 'Talon arrière au sol, pousse le mur.'],
    'Échauffement : vélo doux': ['56,20 52,29 40,44 62,37 70,41 56,52 52,64 44,58 44,68', '', 'ball@30,62 ball@72,62 line:30,62-40,46 line:40,46-70,42 line:70,42-72,62', 'Pédale facile, sans forcer.'],
    'Échauffement : vélo doux et mobilité': ['56,20 52,29 40,44 62,37 70,41 56,52 52,64 44,58 44,68', STAND + ' 50,58 50,72 60,20 66,8', 'ball@18,66', 'Vélo facile, puis quelques mouvements amples.'],
    'Échauffement : vélo doux et montées de marche': ['56,20 52,29 40,44 62,37 70,41 56,52 52,64 44,58 44,68', '54,9 52,19 50,40 56,29 60,37 62,46 62,62 46,54 42,72', 'box:56,62,28,10', 'Vélo facile, puis monte sur la marche en douceur.'],
    'Échauffement : rameur et squats à vide': ['62,30 56,37 50,58 64,44 74,48 68,46 76,62', SQUAT, 'line:20,64-86,64 ball@86,58', 'Rame tranquille, puis squats sans charge.'],
    'Échauffement : rameur et charnière de hanche à vide': ['62,30 56,37 50,58 64,44 74,48 68,46 76,62', HINGE, 'line:20,64-86,64 ball@86,58', 'Rame tranquille, puis bascule du buste dos plat.'],
    'Échauffement : tapis en pente et mobilité': ['52,9 50,19 46,40 58,30 62,40 58,50 62,62 38,56 30,70', STAND + ' 50,58 50,72 60,20 66,8', 'line:18,72-80,58', 'Marche en côte facile, puis mobilité.'],
    'Presse à cuisses une jambe': ['22,34 26,43 36,62 34,52 42,58 48,42 68,44 50,66 56,70', '22,34 26,43 36,62 34,52 42,58 56,50 78,38 50,66 56,70', 'line:18,38-34,70 line:f-84,30', 'Pousse sans verrouiller le genou.'],
    'Presse à cuisses (descente 4 s)': ['22,34 26,43 36,62 34,52 42,58 56,50 78,40', '22,34 26,43 36,62 34,52 42,58 44,40 64,46', 'line:18,38-34,70 line:f-84,30', 'Freine la descente sur 4 secondes.'],
    'Leg extension à la machine, charge modérée': [SEAT + ' 62,52 62,70', SEAT + ' 62,52 82,50', 'line:32,26-38,54 box:34,54,26,4 line:46,58-46,72 ball@f', 'Charge modérée, mouvement sans à-coups.'],
    'Leg curl à la machine': [SEAT + ' 62,52 82,50', SEAT + ' 62,52 60,70', 'line:32,26-38,54 box:34,54,26,4 line:46,58-46,72 ball@f', 'Ramène les talons sous le siège, freine le retour.'],
    'Step-down contrôlé sur marche': ['48,4 48,14 48,36 54,24 62,30 48,49 48,62 58,48 62,60', '52,12 50,22 44,42 56,32 66,36 54,52 48,62 62,58 66,72', 'box:30,62,24,10', 'Genou dans l\'axe du pied.'],
    'Step-down lent avec haltères (descente 3 s)': ['48,4 48,14 48,36 49,26 50,38 48,49 48,62 58,48 62,60', '52,12 50,22 44,42 52,34 54,46 54,52 48,62 62,58 66,72', 'box:30,62,24,10 db@h', 'Descends en 3 secondes.'],
    'Marche latérale à l\'élastique': ['50,16 50,26 50,46 40,36 46,42 42,58 40,72 58,58 60,72 60,36 54,42', '50,16 50,26 50,46 40,36 46,42 34,58 28,72 58,58 60,72 60,36 54,42', 'band:k-k2', 'Vue de face : pas de côté, genoux fléchis.'],
    'Fente arrière avec haltères': [STAND, LUNGE, 'db@h', 'Grand pas en arrière, buste droit.'],
    'Fente avant avec haltères': [STAND, '54,22 54,32 52,54 56,43 58,53 72,56 72,72 42,70 28,70', 'db@h', 'Freine l\'impact, puis repousse.'],
    'Hip thrust à la barre': ['20,44 28,50 46,68 38,58 46,64 62,52 66,72', '20,48 28,50 48,50 38,48 48,48 66,52 66,72', 'box:14,52,16,20 bar@p', 'Menton rentré, serre les fessiers en haut.'],
    'Step-up sur box avec haltères': ['44,16 42,26 38,46 43,36 45,46 58,46 58,60 38,59 36,72', '58,4 58,14 58,36 59,25 60,36 58,48 58,60', 'box:48,60,28,12 db@h', 'Pousse sur la jambe du dessus.'],
    'Step-up lourd avec haltères': ['44,16 42,26 38,46 43,36 45,46 58,46 58,60 38,59 36,72', '58,4 58,14 58,36 59,25 60,36 58,48 58,60', 'box:48,60,28,12 db@h', 'Charge lourde, montée franche, descente freinée.'],
    'Tirage horizontal à la poulie': ['44,28 42,37 34,58 56,42 70,44 50,48 64,60', '30,24 32,34 34,58 24,48 40,46 50,48 64,60', 'box:24,60,20,6 line:86,30-86,72 line:h-86,46', 'Tire les coudes en arrière, dos droit.'],
    'Planche sur les coudes, position aéro': ['24,48 32,52 58,58 34,69 22,62 72,64 84,70', '', '', 'Coudes serrés, comme sur les prolongateurs.'],
    'Squat ou presse à cuisses': ['50,12 50,22 50,44 58,28 52,22 50,58 50,72', '56,28 52,37 40,53 60,42 54,36 58,57 52,72', 'bar@s', 'Dos gainé, genoux dans l\'axe.'],
    'Soulevé de terre roumain': [STAND, HINGE, 'bar@h', 'Recule les hanches, dos plat.'],
    'Soulevé de terre à la trap bar ou à la barre': ['66,32 58,37 40,52 60,48 60,62 56,56 50,72', STAND, 'bar@h', 'Pousse le sol, dos plat, barre près du corps.'],
    'Soulevé de terre une jambe sans charge': [STAND, '74,32 65,34 46,40 66,46 66,58 52,56 50,72 28,40 12,38', '', 'Bascule en gardant les hanches droites.'],
    'Fente bulgare': ['48,12 48,22 48,44 49,33 50,44 56,58 56,72 36,56 22,52', '50,22 49,32 44,54 50,43 52,53 64,55 58,72 34,68 22,52', 'box:10,52,16,20 db@h', 'Pied arrière sur le banc, descends droit.'],
    'Mollets debout chargés': [STAND, '50,7 50,17 50,39 51,28 52,38 50,54 49,68 line:49,68-54,72', 'db@h box:44,72,16,3', 'Amplitude complète, sans rebond.'],
    'Extensions lombaires au banc': ['66,58 60,50 44,42 56,54 62,54 30,56 20,70', '74,20 66,26 44,42 62,36 58,34 30,56 20,70', 'line:30,72-48,46 line:14,70-24,70', 'Remonte jusqu\'à l\'alignement, pas plus.'],
    'Pull-through à la poulie': ['70,32 61,35 40,46 52,50 40,58 52,58 50,72', '54,12 53,22 52,44 54,33 52,46 52,58 50,72', 'line:12,50-12,72 line:12,68-h', 'Hanches en arrière puis vers l\'avant.'],
    'Split squat à la barre guidée': ['48,14 48,24 46,45 56,32 50,26 60,57 66,72 36,58 26,70', LUNGE, 'line:30,4-30,72 bar@s', 'Pieds écartés, descends à la verticale.'],
    'Mollets debout à la machine': ['50,14 50,24 50,45 58,30 52,24 50,59 50,72', '50,9 50,19 50,40 58,25 52,19 50,54 49,68 line:49,68-54,72', 'box:44,20,12,3 line:30,4-30,72 line:30,21-44,21 box:44,72,16,3', 'Monte haut, pause, redescends.'],
    'Mollets assis à la machine (soléaire)': [SEAT + ' 62,52 62,72', SEAT + ' 62,47 62,67 line:62,67-67,72', 'box:32,52,18,20 box:54,46,16,3', 'Coussin sur les genoux, monte les talons.'],
    'Marche du fermier avec haltères': ['50,12 50,22 50,44 51,33 52,44 58,57 62,72 42,58 36,70', '50,12 50,22 50,44 51,33 52,44 42,58 36,70 58,57 62,72', 'db@h', 'Grandi, épaules basses.'],
    'Abduction de hanche debout à l\'élastique': ['50,12 50,22 50,44 60,34 70,38 48,58 46,72 54,58 56,72', '48,12 49,22 50,44 60,34 70,38 49,58 48,72 66,54 80,62', 'line:72,10-72,72 band:f-f2', 'Écarte la jambe sans pencher le buste.'],
    'Fire hydrant': [QUAD, '24,36 33,42 58,44 33,56 33,70 70,36 76,52 58,70 74,70 35,56 36,70', '', 'Ouvre la hanche, genou fléchi.'],
    'Étoile d\'équilibre (toucher devant, côté, arrière)': ['52,18 50,28 46,48 40,36 34,44 56,60 50,72 66,62 84,72', '58,24 54,33 44,50 40,40 32,44 56,61 50,72 28,62 12,72', '', 'Touche du bout du pied sans poser le poids.'],
    'Équilibre sur coussin avec passes de balle': ['50,8 50,18 50,40 58,28 66,30 50,54 50,68 60,50 52,58', '50,8 50,18 50,40 62,26 72,22 50,54 50,68 60,50 52,58', 'box:40,68,22,4 ball@84,22', 'Sur une jambe, lance et rattrape la balle.'],
    'Fente avec rotation thoracique': ['44,30 46,40 46,58 56,54 60,70 68,56 68,72 30,66 14,70', '44,30 46,40 46,58 40,26 36,12 68,56 68,72 30,66 14,70 54,56 60,70', '', 'Ouvre le bras vers le plafond.'],
    'Nordic curl assisté': ['44,18 44,28 44,50 52,38 58,36 44,70 24,70', '68,36 60,42 48,54 66,54 68,66 44,70 24,70', 'box:18,62,12,6', 'Pieds bloqués, descends lentement, mains prêtes.'],
    'Mollets excentriques sur marche avec haltère (descente 3 s)': ['50,3 50,13 50,35 51,24 52,35 50,48 50,60 40,48 38,58 line:50,60-55,62', '50,11 50,21 50,43 51,32 52,43 50,56 50,68 40,56 38,66 line:50,68-55,62', 'box:54,62,22,10 db@h', 'Monte à deux pieds, descends sur un seul en 3 secondes.'],
    'Développé couché avec haltères': ['18,48 28,50 50,50 34,62 32,46 64,50 68,72', '18,48 28,50 50,50 30,38 30,26 64,50 68,72', 'box:12,53,42,5 line:20,58-20,72 line:46,58-46,72 db@h', 'Pieds au sol, descends avec contrôle.'],
    'Tirage vertical à la poulie': ['46,22 46,32 46,54 54,22 56,10 62,54 62,72', '46,22 46,32 46,54 40,44 52,34 62,54 62,72', 'box:36,56,20,16 line:h-56,2', 'Coudes vers les côtes.'],
    'Rowing un bras avec haltère': ['70,30 61,34 40,40 60,46 60,58 44,56 44,72 28,52 16,54 66,44 72,52', '70,30 61,34 40,40 48,28 56,42 44,56 44,72 28,52 16,54 66,44 72,52', 'box:8,54,24,18 box:66,54,20,18 db@h', 'Tire le coude vers la hanche, dos plat.'],
    'Développé épaules avec haltères': ['50,14 50,24 50,46 58,34 58,22 50,59 50,72', '50,14 50,24 50,46 54,12 54,1 50,59 50,72', 'db@h', 'Ventre gainé, sans cambrer.'],
    'Extension triceps à la poulie': ['46,12 46,22 46,44 48,34 58,27 46,58 46,72', '46,12 46,22 46,44 48,34 54,45 46,58 46,72', 'line:76,2-76,72 line:h-76,4', 'Coudes collés au corps.'],
    'Face pull à la poulie': ['44,16 43,26 42,46 56,26 68,26 46,59 48,72 36,59 32,72', '44,16 43,26 42,46 32,18 50,16 46,59 48,72 36,59 32,72', 'line:86,4-86,72 line:h-86,20', 'Tire vers le visage, coudes hauts.'],
    'Étirement ischios allongé': ['14,66 23,68 45,68 36,58 50,52 56,56 66,72 50,68 68,70', '14,66 23,68 45,68 36,52 51,40 54,46 62,24 58,62 66,72', 'band:h-f', 'Dos au sol, jambe tendue sans forcer.'],
    'Abduction de hanche couché sur le côté': ['16,58 26,62 50,68 30,70 18,66 66,69 82,70 66,66 82,62', '16,58 26,62 50,68 30,70 18,66 66,69 82,70 64,56 78,44', '', 'Couché sur le côté, lève la jambe du dessus tendue.'],
    'Adduction de hanche couché sur le côté': ['16,58 26,62 50,68 30,70 18,66 66,70 82,71 56,52 68,72', '16,58 26,62 50,68 30,70 18,66 66,63 82,58 56,52 68,72', '', 'Lève la jambe du dessous, l\'autre pied posé devant.'],
    'Extension de hanche à plat ventre': ['18,66 27,68 50,68 26,70 16,68 66,69 84,70', '18,66 27,68 50,68 26,70 16,68 66,60 80,50 66,69 84,70', '', 'Serre le fessier, sans cambrer.'],
    'Élévation de jambe tendue': ['14,66 23,68 46,68 34,70 45,70 62,69 80,70 58,54 66,70', '14,66 23,68 46,68 34,70 45,70 60,58 74,48 58,54 66,70', '', 'Cuisse contractée, genou tendu.'],
    'Donkey kick': [QUAD, '24,36 33,42 58,44 33,56 33,70 74,40 74,24 58,70 74,70 35,56 36,70', '', 'Pousse le talon vers le plafond, bassin fixe.'],
    'Demi-squat à la barre guidée': [STAND, '54,20 51,29 43,48 60,40 54,30 56,60 52,72', 'line:30,4-30,72 bar@s', 'Descends à mi-course, remonte vite.'],
    'Flexion de hanche une jambe à la poulie': [STAND + ' 50,58 50,72', '50,12 50,22 50,44 51,33 52,43 66,44 64,60 50,58 50,72', 'line:14,40-14,72 line:14,68-f', 'Monte le genou contre la résistance du câble.'],
    'Fente latérale': ['50,14 50,24 50,46 44,34 56,36 44,59 40,72 56,59 60,72', '40,22 42,32 46,52 36,42 50,42 28,60 30,72 62,62 78,72', '', 'Vue de face : un genou fléchi, l\'autre jambe tendue.'],
    'Squat sauté': [SQUAT, '50,4 50,14 50,36 44,24 40,12 52,50 50,64', '', 'Saute haut, réception souple.'],
    'Sauts latéraux (patineur)': ['36,22 38,32 36,50 28,40 22,46 30,62 34,72 50,58 62,62', '64,22 62,32 64,50 72,40 78,46 70,62 66,72 50,58 38,62', '', 'D\'un pied sur l\'autre, réception stable.'],
    'Sauts sur une jambe': ['50,14 50,24 48,46 58,34 62,26 56,60 50,72 40,56 30,52', '54,6 54,16 52,38 62,26 66,18 58,52 54,66 44,48 34,44', '', 'Petits sauts toniques, genou souple.'],
    'Saut en contrebas d\'une marche': ['34,6 34,16 34,38 36,27 38,37 36,50 34,62', '60,28 58,37 48,54 66,42 74,38 64,58 58,72', 'box:22,62,20,10', 'Tombe de la marche, amortis des deux pieds.'],
    'Étirement du quadriceps debout': ['50,12 50,22 50,44 44,36 38,46 50,58 50,72 52,58 40,46 60,34 70,36', '', 'line:72,10-72,72 line:44,36-40,46', 'Talon vers la fesse, genoux serrés.'],
    'Genou vers la poitrine': ['14,66 23,68 46,68 30,60 42,54 36,52 48,60 62,69 80,70', '', '', 'Sur le dos, ramène un genou avec les mains.'],
    'Posture de l\'enfant': ['26,66 36,62 60,58 22,68 8,70 46,70 66,70', '', '', 'Fesses vers les talons, respire.']
  };

  function has(name) { return Object.prototype.hasOwnProperty.call(SPECS, String(name)); }

  function numbers(text) { return text.split(',').map(Number); }

  // Sépare les points de la pose des traits écrits à la suite (line:, …).
  function readPose(text) {
    var points = [], extras = [];
    text.split(' ').forEach(function (word) {
      if (/^-?\d+,-?\d+$/.test(word)) points.push(numbers(word));
      else if (word) extras.push(word);
    });
    var names = ['h_', 's', 'p', 'e', 'h', 'k', 'f', 'k2', 'f2', 'e2', 'h2'];
    var at = {};
    points.forEach(function (pt, i) { at[names[i]] = pt; });
    return { at: at, extras: extras };
  }

  function point(token, at) { return token.indexOf(',') >= 0 ? numbers(token) : at[token]; }

  function node(doc, tag, attrs) {
    var n = doc.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    return n;
  }

  function line(doc, a, b, cls) { return node(doc, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], 'class': cls }); }

  function circle(doc, c, r, cls) { return node(doc, 'circle', { cx: c[0], cy: c[1], r: r, 'class': cls }); }

  function path(doc, list, cls) {
    return node(doc, 'polyline', { points: list.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), 'class': cls });
  }

  function gear(doc, word, at) {
    var i = word.search(/[@:]/);
    var kind = word.slice(0, i), rest = word.slice(i + 1);
    if (kind === 'box') {
      var v = numbers(rest);
      return [node(doc, 'rect', { x: v[0], y: v[1], width: v[2], height: v[3], rx: 1, 'class': 'rm-box' })];
    }
    if (kind === 'line' || kind === 'band') {
      var ends = rest.split('-').map(function (t) { return point(t, at); });
      return [line(doc, ends[0], ends[1], kind === 'band' ? 'rm-band' : 'rm-gear')];
    }
    var c = point(rest, at);
    if (kind === 'ball') return [circle(doc, c, rest.indexOf(',') >= 0 ? 8 : 4, 'rm-gear')];
    if (kind === 'bar') return [circle(doc, c, 7, 'rm-weight'), circle(doc, c, 1.5, 'rm-hub')];
    return [ // haltère
      line(doc, [c[0] - 5, c[1]], [c[0] + 5, c[1]], 'rm-gear'),
      line(doc, [c[0] - 5, c[1] - 3], [c[0] - 5, c[1] + 3], 'rm-gear'),
      line(doc, [c[0] + 5, c[1] - 3], [c[0] + 5, c[1] + 3], 'rm-gear')
    ];
  }

  function frame(doc, text, equipment, x) {
    var g = node(doc, 'g', { transform: 'translate(' + x + ',4)' });
    var pose = readPose(text), at = pose.at;
    g.appendChild(line(doc, [2, 73], [98, 73], 'rm-floor'));
    var words = equipment.split(' ').concat(pose.extras).filter(Boolean);
    words.filter(function (w) { return w.indexOf('box:') === 0; }).forEach(function (w) {
      gear(doc, w, at).forEach(function (n) { g.appendChild(n); });
    });
    if (at.k2) g.appendChild(path(doc, [at.p, at.k2, at.f2], 'rm-body rm-far'));
    if (at.e2) g.appendChild(path(doc, [at.s, at.e2, at.h2], 'rm-body rm-far'));
    g.appendChild(path(doc, [at.h_, at.s, at.p], 'rm-body'));
    g.appendChild(path(doc, [at.p, at.k, at.f], 'rm-body'));
    g.appendChild(path(doc, [at.s, at.e, at.h], 'rm-body'));
    g.appendChild(circle(doc, at.h_, 5, 'rm-head'));
    words.filter(function (w) { return w.indexOf('box:') !== 0; }).forEach(function (w) {
      gear(doc, w, at).forEach(function (n) { g.appendChild(n); });
    });
    return g;
  }

  // Schéma SVG de l'exercice, ou null s'il n'y en a pas (exercice perso).
  function draw(name, doc) {
    if (!has(name)) return null;
    doc = doc || root.document;
    var spec = SPECS[name];
    var two = !!spec[1];
    var svg = node(doc, 'svg', { viewBox: '0 0 ' + (two ? 220 : 100) + ' 82', 'class': two ? 'rm-svg' : 'rm-svg rm-single', role: 'img' });
    var title = node(doc, 'title', {});
    title.textContent = name + (two ? ' : départ puis arrivée' : ' : position à tenir');
    svg.appendChild(title);
    svg.appendChild(frame(doc, spec[0], spec[2], 0));
    if (two) {
      svg.appendChild(path(doc, [[104, 40], [115, 40]], 'rm-arrow'));
      svg.appendChild(path(doc, [[111, 36], [115, 40], [111, 44]], 'rm-arrow'));
      svg.appendChild(frame(doc, spec[1], spec[2], 120));
    }
    return svg;
  }

  var RenfoMedia = {
    has: has,
    draw: draw,
    cue: function (name) { return has(name) ? SPECS[name][3] : ''; },
    names: function () { return Object.keys(SPECS); },
    specs: SPECS,
    readPose: readPose
  };

  root.RenfoMedia = RenfoMedia;
  if (typeof module !== 'undefined' && module.exports) module.exports = RenfoMedia;
})(typeof window !== 'undefined' ? window : globalThis);
