/* Onglet « À propos » : les méthodes de calcul telles qu'elles sont codées, avec leurs limites.
   Texte fixe. Les zones et les seuils d'alerte sont lus dans les modules pour ne pas diverger. */
(function (root) {
  'use strict';

  function el(tag, className, text) { return root.App.el(tag, className, text); }

  // Blocs : texte = paragraphe, {list} = puces, {table} = [en-tête, lignes], {limits} = limites.
  function block(node, item) {
    if (typeof item === 'string') {
      node.appendChild(el('p', '', item));
    } else if (item.list || item.limits) {
      if (item.limits) node.appendChild(el('h3', '', 'Limites'));
      var ul = el('ul');
      (item.list || item.limits).forEach(function (text) { ul.appendChild(el('li', '', text)); });
      node.appendChild(ul);
    } else if (item.table) {
      var wrap = el('div', 'table-wrap');
      var table = el('table');
      item.table.forEach(function (cells, i) {
        var tr = el('tr');
        cells.forEach(function (cell, j) {
          var node2 = el(i === 0 || j === 0 ? 'th' : 'td', '', cell);
          if (i === 0) node2.scope = 'col';
          else if (j === 0) node2.scope = 'row';
          tr.appendChild(node2);
        });
        table.appendChild(tr);
      });
      wrap.appendChild(table);
      node.appendChild(wrap);
    }
  }

  function section(id, title, items) {
    var card = el('section', 'card about');
    card.id = 'about-' + id;
    card.appendChild(el('h2', 'card-title', title));
    items.forEach(function (item) { block(card, item); });
    return card;
  }

  // Les pourcentages sortent de SportZones lui-même : une base de 100 (ou 200 s) les rend lisibles.
  function zoneTable() {
    var zones = root.SportZones.compute({ fcSeuil: 100, ftp: 100, allure10k: 200 });
    function range(min, max) {
      if (min === null) return 'moins de ' + max + ' %';
      return min + ' à ' + max + ' %';
    }
    var rows = [['Zone', '% FC seuil', '% FTP', '% du temps au km sur 10 km']];
    zones.forEach(function (z) {
      var pace = z.pace.fast === null ? 'plus de ' + z.pace.slow / 2 + ' %' : range(z.pace.fast / 2, z.pace.slow / 2);
      rows.push([z.id + ' ' + z.name, range(z.fc.min, z.fc.max), range(z.power.min, z.power.max), pace]);
    });
    return { table: rows };
  }

  function alertRules() {
    var l = root.SportWarnings.LIMITS;
    var percent = function (r) { return Math.round(r * 100) + ' %'; };
    return [
      'Les avertissements apparaissent en haut de la vue Semaine (et sur le jour concerné) uniquement quand l\'une de ces situations se produit :',
      { list: [
        'Renfo long avec un bout à charge « forte » sur les jambes le jour ou la veille d\'une séance clé, ou la veille d\'une séance d\'au moins ' + l.longSession + ' min.',
        'Deux séances clés deux jours de suite, ou le même jour.',
        'Plus de ' + l.keyPerWeek + ' séances clés dans la semaine.',
        'Séance clé en semaine de récup.',
        'Sept jours sur sept avec une séance, un renfo long ou une activité non prévue d\'au moins 30 min (vélo, trail ou renfo).',
        'Volume prévu au-dessus de l\'objectif de plus de ' + percent(l.overRatio) + ' et de plus de ' + l.overMinutes + ' min.',
        'Volume prévu inférieur à l\'objectif de plus de ' + l.underMinutes + ' min.',
        'Course à pied prévue supérieure de plus de ' + percent(l.runRatio) + ' et d\'au moins ' + l.runMinutes +
          ' min à la moyenne des 4 semaines précédentes (au moins ' + l.runWeeks + ' semaines connues). Pour une semaine finie, on prend le réalisé d\'intervals.icu ; sinon le prévu enregistré.'
      ] },
      { limits: [
        'Ces seuils sont des repères de prudence choisis pour l\'application. Ils ne sont pas validés scientifiquement et ne prédisent pas une blessure.',
        'La hausse hebdomadaire de course est un choix pratique : l\'étude de cohorte retenue dans « Conseils » ne la relie pas aux blessures. Elle relie en revanche (association, sans preuve de cause) une sortie dépassant de plus de 10 % la plus longue distance des 30 derniers jours à un risque plus élevé, ce que l\'application ne vérifie pas.',
        'Pour le repos, les doubles séances et le volume au-dessus de l\'objectif, aucun seuil sourcé n\'a été trouvé.',
        'La règle des clés et celle du renfo ne regardent que la semaine affichée : un dimanche et le lundi suivant ne sont pas comparés.',
        'La comparaison de course à pied porte sur des durées, sans dénivelé, intensité ni distance.',
        'La fatigue, le sommeil, la douleur et ton calendrier de courses ne sont pas pris en compte. Ce n\'est pas un avis médical.'
      ] }
    ];
  }

  function sections() {
    return [
      section('zones', 'Zones d\'entraînement', [
        'Trois valeurs du Profil, chacune facultative : FC seuil (100 à 220 bpm), FTP (50 à 600 W) et allure sur 10 km (2:30 à 10:00 /km). Aucune valeur n\'est inventée : une métrique absente est simplement omise.',
        zoneTable(),
        'Exemple : avec une FC seuil de 170 bpm, Z2 va de 138 à 151 bpm. Les bornes sont arrondies à l\'unité (bpm, watts, secondes par km).',
        { limits: [
          'Les bornes sont des pourcentages fixes, inspirés pour la puissance des zones de Coggan (ramenées à 5) ; elles ne remplacent pas un test ou un suivi.',
          'L\'allure ne vaut que sur le plat : en côte et en descente, fie-toi à la fréquence cardiaque.',
          'Une FC seuil, une FTP ou une allure périmée décale toutes les zones.'
        ] }
      ]),

      section('etapes', 'Fourchettes des étapes d\'une séance', [
        'Chaque étape d\'une séance affiche les valeurs de sa zone calculées depuis ton Profil : watts à vélo, allure en course, et fréquence cardiaque.',
        { list: [
          'La vue Semaine montre l\'objectif et le corps de la séance avec ses récupérations : la mise en route et la fin n\'y figurent pas, mais comptent dans la durée et restent dans les fichiers téléchargés.',
          'Une séance entièrement en Z2 tient sur une seule ligne de cible.',
          'Pour un effort en mètres à pied avec une allure 10 km connue, la cible est l\'allure visée (voir « Vitesse ») à ± 3 s/km, à l\'écran comme dans les fichiers exportés.',
          'Une valeur absente du Profil est remplacée par un tiret et signalée.',
          'En maintien, une séance dont tu changes le sport devient une sortie libre en Z2.'
        ] },
        { limits: [
          'La fréquence cardiaque réagit avec retard : sur les efforts courts, fie-toi aux watts ou à l\'allure.',
          'L\'allure ne vaut que sur le plat.'
        ] }
      ]),

      section('masemaine', 'Personnalisation (semaine composée à la main)', [
        'Tu composes ta version en déplaçant ou en ajoutant des copies des séances. Il n\'y a qu\'une semaine : celle proposée tant que tu ne changes rien, ensuite la tienne.',
        { list: [
          'Dès que tu la changes, le planning, le tableau de bord, le suivi, l\'historique, le bilan et le calendrier reprennent ta version. « Revenir à la semaine proposée » l\'abandonne.',
          'Une séance restée à sa place garde sa case « Fait ».',
          'Totaux : durée de tout, charge estimée des séances (sans le renfo).',
          'Les avertissements sont les mêmes que pour la proposition, plus un quand la charge dépasse de plus de 20 % celle de la semaine proposée.'
        ] },
        { limits: ['Ta version est faite de copies : changer un réglage ensuite ne la met pas à jour.'] }
      ]),

      section('blessure', 'Blessure : bloquer un sport', [
        'Dans Semaine, sous les réglages, « Signaler une blessure » permet de bloquer la course à pied, le vélo ou les deux. Un bandeau reste affiché jusqu\'à « Je suis rétabli ».',
        { list: [
          'Semaine en cours et suivantes : aucune séance générée dans un sport bloqué. Elles sont remplacées par l\'autre sport, en facile, sans reporter tout le volume ni l\'intensité. Les deux sports bloqués : renfo seulement.',
          'Le prévu enregistré pour le suivi en tient compte. Les semaines passées ne sont pas recalculées avec le blocage.',
          'Une séance perso ou de « Personnalisation » dans un sport bloqué reste en place, avec un avertissement.'
        ] },
        { limits: [
          'L\'application ne connaît pas ta blessure et ne donne pas d\'avis médical. Consulte si la douleur dure, et arrête le vélo si le genou fait mal en pédalant.'
        ] }
      ]),

      section('preferences', 'Préférences de planification', [
        'Les réponses de « Personnalisation des séances » déplacent ou limitent les séances. Sans réponse, le calcul décrit dans « Génération d\'une semaine » s\'applique. Heures, orientation, jour de repos et jours de renfo viennent des réglages de la semaine.',
        { list: [
          'Doubles : une séance en plus sur un des jours permis (week-end d\'abord), d\'autres jours seulement si le volume ne tient pas. Aucun jour coché : jamais de double.',
          'Temps disponible : plafond du jour, le renfo long de ce jour déduit ; sous 20 min, pas de séance. Jour double : environ deux tiers et un tiers.',
          'Jours des sorties longues et des séances clés respectés quand c\'est possible ; une clé demande 40 min et n\'est pas raccourcie un jour double. Pour placer les clés, le dimanche et le lundi comptent comme deux jours consécutifs.',
          'Sans côtes : pas de VMA en côte (vitesse à chaque semaine dure à pied). Piste, home trainer et créneaux changent surtout le texte et le moment affiché.',
          'Blessure du bas du corps signalée : clés à vélo, au moins 75 % de vélo, sorties à pied de 1 h 30 au plus.',
          'Ce qui ne peut pas être tenu est écrit en haut de la semaine.'
        ] },
        { limits: [
          'Les blessures ne sont que des mots-clés cochés : ce n\'est pas un avis médical, et les autres blessures n\'ont aucun effet.',
          'Les préférences valent pour toutes les semaines, pas pour un imprévu d\'un jour.'
        ] }
      ]),

      section('export', 'Envoyer une séance sur ses appareils', [
        { list: [
          'Deux fichiers : une séance au format FIT, et une fiche texte à recopier dans l\'application de ton appareil.',
          'Cibles du fichier FIT : puissance (FTP) à vélo, allure (10 km) en course ; à défaut la FC seuil ; sinon effort libre.'
        ] },
        { limits: [
          'Le fichier FIT n\'a été essayé ni sur un appareil, ni dans intervals.icu, ni avec le décodeur officiel Garmin : vérifie la séance avant de partir.',
          'La zone 1 n\'a pas de vraie borne basse.',
          'L\'import direct sur le BiNavi Air n\'est pas confirmé : au besoin, recopie la fiche dans l\'application iGPSPORT.',
          'Coros ne documente pas d\'import de fichier de séance : le chemin proposé passe par le calendrier intervals.icu, avec l\'envoi vers Coros activé.',
          'L\'application n\'écrit rien sur ton compte intervals.icu : tu importes le fichier toi-même.'
        ] }
      ]),

      section('semaine','Génération d\'une semaine', [
        'La semaine est calculée par des règles fixes : mêmes réglages, préférences et date, même résultat. Elle ne s\'adapte pas à ta forme du moment. Les jours décrits ici valent sans préférences.',
        'Volume d\'endurance visé = heures choisies × facteur − durée des renfos longs.',
        { table: [
          ['Type', 'Facteur', 'Séances clés'],
          ['Entraînement dur', '1,00', '2'],
          ['Maintien', '0,90', 'aucune, sport au choix'],
          ['Récup après course', '0,65', 'aucune, tout en facile']
        ] },
        { table: [
          ['Orientation', 'Part vélo visée', 'Séances trail minimum'],
          ['Vélo', '75 %', '2'],
          ['Mixte', '55 %', '3'],
          ['Trail', '40 %', '4']
        ] },
        { list: [
          'Jours : une sortie longue et une seconde séance le premier jour de week-end disponible, une sortie longue l\'autre jour, une séance de qualité le mardi (mercredi si le repos est le mardi), des séances faciles les autres jours.',
          'En semaine dure, les séances clés sont la première sortie longue et la séance de qualité.',
          'Le volume est réparti selon des poids (longue 2,6 et 2,0 ; qualité 1,3 ; facile 1 ; seconde séance 0,6 ; en récup 1,4 / 1,3 / 1 / 1 / 0,7), arrondi à 5 min.',
          'Bornes par séance : vélo 20 à 300 min ; trail 30 à 180 min (75 en récup) ; séance clé 40 min minimum.',
          'Une séance clé à intervalles comprend un échauffement (10, 15 à partir de 50 min, 20 à partir de 75 min) et un retour au calme (5, ou 10 à partir de 60 min) ; le nombre de répétitions est celui qui tient dans le reste.'
        ] },
        { limits: [
          'Les planchers de durée peuvent empêcher de respecter la répartition vélo / trail quand le volume est petit.',
          'Aucune périodisation sur plusieurs semaines ni préparation d\'une date de course.'
        ] }
      ]),

      section('vitesse', 'Vitesse et séances sur distance', [
        'En semaine dure, orientation trail ou mixte, la séance de qualité à pied alterne : une semaine de vitesse sur le plat, une semaine de côtes. Les semaines de vitesse tournent entre 1000 m, 400 m et pyramide.',
        { list: [
          '1000 m : 3 à 6 répétitions (une par tranche de 7 min du corps de séance), récupération 2 min.',
          '400 m : 5 à 10 répétitions (une par tranche de 3 min 30), récupération 1 min 15.',
          'Au plus une séance de vitesse par semaine générée : elle remplace la VMA en côte. Les répétitions ne dépendent pas du profil.',
          'Pyramide : 200 à 1000 m si le corps de séance dure au moins 38 min, sinon 200 à 800 m.'
        ] },
        'Durée d\'une séance perso = somme de répétitions × (effort + récupération), arrondie à la minute.',
        'Effort en mètres : distance × allure estimée depuis ton allure 10 km. Sans profil, 5:00 /km est utilisé pour la durée seulement et aucune allure n\'est affichée.',
        { table: [
          ['Zone du bloc', 'Allure utilisée'],
          ['Z5, jusqu\'à 300 m', 'allure estimée sur 1500 m'],
          ['Z5, 301 à 600 m', 'allure estimée sur 3000 m'],
          ['Z5, 601 à 1600 m', 'allure estimée sur 5000 m'],
          ['Z5, au-delà', 'allure 10 km'],
          ['Z1 / Z2 / Z3 / Z4', '135 / 121,5 / 110 / 102,5 % du temps au km sur 10 km']
        ] },
        'L\'allure sur une autre distance suit la formule de Riegel : allure = allure 10 km × (distance / 10 km)^0,06.',
        { limits: [
          'La formule de Riegel est une estimation : elle peut être nettement fausse selon ton profil (plus rapide ou plus endurant), et elle est moins fiable sur 200 à 400 m.',
          'La distance n\'existe que pour la course ; à vélo les efforts se saisissent en durée.'
        ] }
      ]),

      section('renfo', 'Renfo et durées comptées', [
        { list: [
          'Renfo long : somme des durées annoncées des bouts choisis. Un jour de renfo pas encore composé réserve 60 min. Le repère est d\'environ 1 h (signalé sous 45 min et au-delà de 75 min).',
          'Le renfo quotidien (15 à 20 min) est affiché à part et ne compte pas dans le volume.',
          'La « charge sur les jambes » (faible ou forte) est un classement fixé pour chaque bout, pas une mesure.'
        ] },
        { limits: ['Les durées des bouts sont des estimations : ton temps réel dépend des charges et des récupérations.'] }
      ]),

      section('realise', 'Prévu contre réalisé', [
        'Avec intervals.icu, les activités sont rapprochées des séances prévues par jour et par sport. La durée d\'une activité est son temps en mouvement (à défaut le temps écoulé).',
        { list: [
          'Une activité sert au plus une fois ; les plus longues sont rapprochées en premier.',
          '« Fait » à partir de 60 % de la durée prévue, « partiel » en dessous. Une sortie enregistrée en plusieurs morceaux est additionnée.',
          'En maintien, une séance vélo peut être validée par du trail et inversement.',
          'Une musculation de 20 min ou moins est considérée comme le renfo quotidien : elle ne valide pas un renfo long et n\'est pas comptée.',
          'Une case cochée à la main sans activité compte sa durée prévue.',
          'Réalisé = activités vélo, trail et renfo (prévues ou non). Les autres sports ne sont pas comptés.',
          'Historique : écart = (réalisé − prévu) / prévu, pour les semaines terminées seulement.'
        ] },
        { limits: [
          'Certaines activités peuvent être indisponibles dans intervals.icu (c\'est signalé) : synchronise ta montre ou ton compteur (Coros, iGPSPORT) directement avec intervals.icu. Les courbes peuvent ne pas les inclure.',
          'Deux enregistrements qui se chevauchent de plus de la moitié sont comptés une fois. La forme et la fatigue calculées par intervals.icu peuvent compter les deux : supprime le doublon là-bas.',
          'Seules la date, le sport et la durée comptent : une séance faite à la mauvaise intensité est quand même « faite ».'
        ] }
      ]),

      section('forme', 'Forme, fatigue et charge (onglet Suivi)', [
        'La forme (CTL, moyenne longue de ta charge) et la fatigue (ATL, moyenne courte) viennent d\'intervals.icu : l\'application ne les recalcule pas. La fraîcheur est calculée ici : TSB = CTL − ATL.',
        { table: [
          ['Fraîcheur (TSB)', 'Lecture affichée'],
          ['moins de −30', 'Grosse fatigue'],
          ['−30 à moins de −10', 'Charge productive'],
          ['−10 à 5', 'Équilibre'],
          ['plus de 5 à 20', 'Frais'],
          ['plus de 20', 'Très frais']
        ] },
        'Couleurs de la fraîcheur, avec leur nom écrit : ce sont les zones « Form » de la page Fitness d\'intervals.icu, qui les reprend de Joe Friel (indiqué par l\'auteur d\'intervals.icu sur son forum en 2021).',
        { table: [
          ['Fraîcheur (TSB)', 'Zone'],
          ['plus de 20', 'Transition (orange clair)'],
          ['6 à 20', 'Frais (bleu)'],
          ['−10 à 5', 'Zone grise (gris)'],
          ['−30 à −11', 'Optimal (vert)'],
          ['sous −30', 'Risque élevé (rouge)']
        ] },
        { table: [
          ['Repère', 'Plages'],
          ['Charge d\'une séance', 'facile sous 50, modérée 50 à 79, dure 80 à 149, très dure 150 à 299, extrême à partir de 300'],
          ['Effort relatif d\'une séance', 'facile sous 50, modéré 50 à 99, difficile 100 à 199, très difficile à partir de 200'],
          ['Fatigue (ATL / CTL)', 'sous 0,8 en dessous de ton habitude, 0,8 à 1,3 habituel, 1,3 à 1,5 au-dessus, 1,5 et plus bien au-dessus'],
          ['7 derniers jours (charge, effort…)', 'mêmes rapports, comparés à la moyenne des 3 périodes de 7 jours d\'avant']
        ] },
        { list: [
          'Effort relatif : estimation égale à la charge cardiaque calculée par intervals.icu (environ 100 pour une heure au seuil). La formule de Strava n\'est pas publique. Sans capteur cardio, il est indisponible.',
          'Charge : les paliers jusqu\'à 150 sont propres à l\'application ; au-delà, ils suivent les repères de récupération d\'Andrew Coggan (TrainingPeaks : moins de 150 faible, 150 à 300 moyen, 300 à 450 élevé, plus de 450 très élevé).',
          'Fatigue et semaine : repères inspirés du rapport charge récente / habituelle de Tim Gabbett (0,8 à 1,3 ; alerte à 1,5), une approche discutée.'
        ] },
        { list: [
          'Une remarque s\'ajoute si la CTL a gagné plus de 8 points en 7 jours.',
          'Courbes : 90 derniers jours. Charge hebdomadaire : somme des charges intervals.icu sur 12 semaines.',
          'Répartition par sport : part du temps sur les 6 dernières semaines.',
          'Courbes de puissance (vélo) et d\'allure (course) des 90 derniers jours, fournies par intervals.icu.',
          'Détail d\'une activité : ses courbes ne sont lues qu\'à l\'ouverture ; une même lecture n\'est pas redemandée avant 10 minutes.',
          'Import du profil : FTP et FC seuil des réglages intervals.icu ; allure 10 km tirée de la courbe d\'allure des 90 derniers jours (interpolée entre deux points à 500 m au plus de 10 km), à défaut l\'allure seuil, jamais cochée d\'office.',
          'L\'exemple proposé sans compte utilise des données inventées (moyennes exponentielles sur 42 et 7 jours).'
        ] },
        { limits: [
          'Toutes ces plages sont des repères courants, pas un diagnostic ni des mesures validées pour toi.',
          'intervals.icu peut afficher la forme en pourcentage de la condition : ses zones ne tombent alors pas aux mêmes moments qu\'ici (valeurs absolues).',
          'La charge dépend des zones réglées sur intervals.icu et des capteurs utilisés.',
          'La lecture de la courbe d\'allure repose sur une interprétation supposée du format renvoyé par intervals.icu.'
        ] }
      ]),

      section('records', 'Records (onglet Suivi)', [
        'Avec intervals.icu, les meilleurs efforts sont lus dans ses courbes de puissance (vélo) et d\'allure (course) sur 42 jours, 90 jours et 1 an.',
        { list: [
          'Puissance : premier point de la courbe au moins aussi long que la durée, à 10 % près.',
          'Temps de course : point exact, sinon interpolation entre deux points à 5 % près de la distance.',
          '« Sur 90 jours, par rapport à 1 an » : rapport des puissances à vélo, des vitesses à pied.',
          'Sans compte, tu notes tes records à la main (30 à 2500 W ; allure de 1:50 à 15:00 /km). Le record est la meilleure valeur saisie, datée.'
        ] },
        { limits: [
          'La lecture de la courbe d\'allure repose sur une interprétation supposée (distance en mètres, meilleur temps en secondes), non précisée par intervals.icu.',
          'Une courbe ne reflète que les activités transmises à intervals.icu, et un record saisi à la main n\'est pas vérifié.'
        ] }
      ]),

      section('bilan', 'Bilan de la semaine (onglet Suivi)', [
        'Le prévu est la liste des séances enregistrées pour la semaine. Une séance est faite ou partielle selon le rapprochement décrit dans « Prévu contre réalisé », ou faite si sa case est cochée. Passée sans trace, elle est « non faite » (« non cochée » sans compte).',
        'La charge est celle d\'intervals.icu avec un compte relié ; sinon on compare la durée réalisée. L\'habitude est la moyenne des semaines non vides parmi les 4 précédentes (3 au minimum). La semaine est comparée à cette habitude.',
        'Un seul conseil s\'affiche, le premier de cette liste qui s\'applique (aucun pour une semaine à venir ou vide) :',
        { list: [
          'plus de 130 % de l\'habitude ;',
          'au moins 2 séances non faites ;',
          'semaine en cours ;',
          'moins de 60 % de l\'habitude ;',
          'au moins 80 % des séances faites ;',
          'sinon, un message neutre.'
        ] },
        { limits: [
          'Les seuils de 130 %, 60 % et 80 % sont un choix maison : ils ne sont pas validés scientifiquement et ne sont pas un avis médical.',
          'La fatigue, le sommeil et la douleur ne sont pas pris en compte.'
        ] }
      ]),

      section('widgets', 'Suivi personnalisé (widgets)', [
        'Périodes : 7, 28, 42, 90 jours, 6 mois ou 1 an, aujourd\'hui compris. L\'écart affiché compare avec la période de même durée juste avant.',
        { table: [
          ['Mesure', 'Calcul sur la période'],
          ['Charge, effort relatif, temps, distance, dénivelé', 'somme des activités'],
          ['Puissance moyenne et pondérée (vélo)', 'moyenne des activités, pondérée par leur temps en mouvement (à défaut leur durée)'],
          ['Allure moyenne (course et trail)', 'temps en mouvement total / distance totale'],
          ['CTL, ATL, TSB, poids', 'dernière valeur connue'],
          ['Sommeil, FC de repos, VFC', 'moyenne des jours renseignés'],
          ['Courbe de puissance', 'records de la période fournis par intervals.icu'],
          ['Prévu contre réalisé', 'réalisé / prévu, sur les semaines terminées qui avaient un prévu']
        ] },
        { list: [
          'Affichages selon la mesure : chiffre clé, courbe, barres, jauge, comparaison avec la période précédente, tableau, répartition. « Configurer » change un widget existant : mesure, affichage, sport, période, regroupement (jour, semaine, mois) et largeur.',
          'Sans regroupement choisi : un point par jour jusqu\'à 14 jours, sinon par semaine (du lundi), la semaine en cours étant partielle. Les courbes de santé et de forme restent au jour.',
          'Sur un graphique, survole ou touche un point (ou utilise les flèches du clavier) pour lire ses valeurs.',
          'Le prévu contre réalisé utilise le même rapprochement que la vue Semaine.',
          'Une donnée absente ou nulle est ignorée, elle ne compte pas comme un zéro dans les moyennes.'
        ] },
        { limits: [
          'En hebdomadaire, le graphique couvre des semaines entières (13 pour 90 jours) : il ne recoupe pas exactement la période du chiffre.',
          'La puissance moyenne et l\'allure mélangent des séances d\'intensités et de dénivelés différents : ce n\'est pas un indicateur de progrès à lui seul.',
          'Poids, sommeil, FC de repos et VFC n\'apparaissent que s\'ils sont renseignés sur intervals.icu.',
          'La « puissance pondérée » est la moyenne des puissances pondérées de chaque activité, pas une puissance normalisée de toute la période. L\'allure n\'est pas corrigée du dénivelé.',
          'Sans compte relié, les widgets marqués « exemple » montrent des données inventées.'
        ] }
      ]),

      section('alertes', 'Avertissements', alertRules()),

      section('charge', 'Charge estimée d\'une séance', [
        'La charge résume la dureté d\'une séance, sur le principe du TSS : heures × intensité² × 100, additionnées étape par étape, récupérations comprises (mise en route et fin incluses). L\'intensité est fixée par la zone.',
        { table: [['Zone', 'Intensité'], ['Z1', '0,50'], ['Z2', '0,65'], ['Z3', '0,83'], ['Z4', '0,97'], ['Z5', '1,10']] },
        { table: [['Charge', 'Niveau'], ['moins de 50', 'facile'], ['50 à 79', 'modérée'], ['80 à 149', 'dure'], ['150 et plus', 'très dure']] },
        'La durée d\'un effort en mètres est celle décrite dans « Vitesse ».',
        'La charge affichée sur un jour est la somme de ses séances, sans le renfo.',
        { limits: [
          'C\'est une estimation faite sur le prévu, pas la charge mesurée par tes capteurs ni celle d\'intervals.icu.',
          'Elle ignore le dénivelé, la chaleur, la technique et ta forme du jour, et représente mal les sprints très courts.'
        ] }
      ]),

      section('donnees', 'Tes données', [
        { list: [
          'Réglages, profil, séances, semaines et clé API sont enregistrés dans le stockage local de ce navigateur, en clair.',
          'Les activités lues sur intervals.icu restent en mémoire et ne sont pas enregistrées.',
          'L\'application ne fait que lire intervals.icu : elle ne modifie rien sur ton compte.'
        ] }
      ])
    ];
  }

  // Sous-onglet -> rubriques. Le premier est l'onglet principal.
  var PAGES = [
    { id: 'apropos', label: 'Zones', sections: ['zones', 'etapes'] },
    { id: 'apropos-semaine', label: 'Semaine', sections: ['semaine', 'masemaine', 'preferences', 'blessure', 'alertes'] },
    { id: 'apropos-seances', label: 'Séances', sections: ['charge', 'vitesse', 'renfo', 'export'] },
    { id: 'apropos-suivi', label: 'Suivi', sections: ['realise', 'bilan', 'records', 'forme', 'widgets'] },
    { id: 'apropos-donnees', label: 'Données', sections: ['donnees'] }
  ];

  function render(page, container) {
    container.appendChild(el('p', 'meta', 'Comment l\'application calcule ce qu\'elle affiche, et avec quelles limites.'));
    var all = sections();
    page.sections.forEach(function (id) {
      all.forEach(function (node) { if (node.id === 'about-' + id) container.appendChild(node); });
    });
  }

  PAGES.forEach(function (page, n) {
    var view = { id: page.id, title: page.label, order: 7 + n / 10, render: function (c) { render(page, c); } };
    if (n === 0) { view.title = 'À propos'; view.sub = page.label; }
    else view.parent = 'apropos';
    root.App.registerView(view);
  });
})(typeof window !== 'undefined' ? window : globalThis);
