/* Conseils sourcés : contenu de l'onglet « Conseils ». Chaque source a été lue en résumé, parfois avec des
   extraits du texte intégral (champ `read`). Les niveaux de preuve sont un jugement du rédacteur, pas une cotation
   formelle. Ne rien ajouter sans relire la source. */
(function (root) {
  'use strict';

  function it(text, level, why, sources) { return { text: text, level: level, why: why, sources: sources || [] }; }
  var F = 'fort', M = 'modéré', L = 'faible', X = 'avis d\'experts', N = 'non sourcé';

  var sources = {
    S01: { title: 'Comparison of Polarized Versus Other Types of Endurance Training Intensity Distribution on Athletes\' Endurance Performance: A Systematic Review with Meta-analysis', authors: 'Silva Oliveira P, Boppre G, Fonseca H', journal: 'Sports Med', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/', type: 'Revue systématique + méta-analyse (17 études, n=437)', population: 'adultes/jeunes adultes, du récréatif au très entraîné', read: 'résumé + extraits' },
    S02: { title: 'Which Training Intensity Distribution Intervention will Produce the Greatest Improvements in Maximal Oxygen Uptake and Time-Trial Performance in Endurance Athletes? A Systematic Review and Network Meta-analysis of Individual Participant Data', authors: 'Rosenblat MA, Watt JA, Arnold JI et al.', journal: 'Sports Med', year: 2025, url: 'https://pubmed.ncbi.nlm.nih.gov/39888556/', type: 'Revue systématique + méta-analyse en réseau, données individuelles (13 études, n=348)', population: 'athlètes d\'endurance récréatifs et compétiteurs', read: 'résumé' },
    S03: { title: 'Six weeks of a polarized training-intensity distribution leads to greater physiological and performance adaptations than a threshold model in trained cyclists', authors: 'Neal CM, Hunter AM, Brennan L et al.', journal: 'J Appl Physiol (1985)', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23264537/', type: 'Essai randomisé croisé', population: '12 cyclistes bien entraînés', read: 'résumé' },
    S04: { title: 'Does polarized training improve performance in recreational runners?', authors: 'Muñoz I, Seiler S, Bautista J et al.', journal: 'Int J Sports Physiol Perform', year: 2014, url: 'https://pubmed.ncbi.nlm.nih.gov/23752040/', type: 'Essai randomisé', population: '30 coureurs récréatifs', read: 'résumé' },
    S05: { title: 'What is best practice for training intensity and duration distribution in endurance athletes?', authors: 'Seiler S', journal: 'Int J Sports Physiol Perform', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/20861519/', type: 'Revue narrative', population: 'athlètes d\'endurance compétiteurs (10-13 séances/semaine)', read: 'résumé' },
    S06: { title: 'Training Session Models in Endurance Sports: A Norwegian Perspective on Best Practice Recommendations', authors: 'Tønnessen E, Sandbakk Ø, Sandbakk SB et al.', journal: 'Sports Med', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11560996/', type: 'Étude qualitative (entretiens d\'entraîneurs)', population: 'athlètes de niveau mondial', read: 'résumé + extraits' },
    S07: { title: 'Cardiac parasympathetic reactivation following exercise: implications for training prescription', authors: 'Stanley J, Peake JM, Buchheit M', journal: 'Sports Med', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23912805/', type: 'Revue avec analyse quantitative', population: 'athlètes et sujets sains (pas uniquement entraînés)', read: 'résumé' },
    S08: { title: 'Effects of tapering on performance in endurance athletes: A systematic review and meta-analysis', authors: 'Wang Z, Wang YT, Gao W et al.', journal: 'PLoS One', year: 2023, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/', type: 'Revue systématique + méta-analyse (14 études)', population: 'athlètes d\'endurance au moins bien entraînés', read: 'résumé + extraits' },
    S09: { title: 'Fatigue and Recovery after Single-Stage versus Multistage Ultramarathon Running', authors: 'Besson T, Rossi J, LE Roux Mallouf T et al.', journal: 'Med Sci Sports Exerc', year: 2020, url: 'https://pubmed.ncbi.nlm.nih.gov/32079919/', type: 'Étude observationnelle comparative', population: '31 ultra-traileurs', read: 'résumé' },
    S10: { title: 'Recovery of Inflammation, Cardiac, and Muscle Damage Biomarkers After Running a Marathon', authors: 'Bernat-Adell MD, Collado-Boira EJ, Moles-Julio P et al.', journal: 'J Strength Cond Res', year: 2021, url: 'https://pubmed.ncbi.nlm.nih.gov/31045685/', type: 'Étude observationnelle avant/après', population: '86 marathoniens', read: 'résumé' },
    S11: { title: 'Compatibility of Concurrent Aerobic and Strength Training for Skeletal Muscle Size and Function: An Updated Systematic Review and Meta-Analysis', authors: 'Schumann M, Feuerbacher JF, Sünkeler M et al.', journal: 'Sports Med', year: 2022, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8891239/', type: 'Revue systématique + méta-analyse (43 études)', population: 'adultes sains, pas spécifiquement athlètes d\'endurance', read: 'résumé + extraits' },
    S12: { title: 'Development of Maximal Dynamic Strength During Concurrent Resistance and Endurance Training in Untrained, Moderately Trained, and Trained Individuals: A Systematic Review and Meta-analysis', authors: 'Petré H, Hemmingsson E, Rosdahl H et al.', journal: 'Sports Med', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8053170/', type: 'Revue systématique + méta-analyse (27 études)', population: 'non entraînés à entraînés en force', read: 'résumé + extraits' },
    S13: { title: 'The Role of Intra-Session Exercise Sequence in the Interference Effect: A Systematic Review with Meta-Analysis', authors: 'Eddens L, van Someren K, Howatson G', journal: 'Sports Med', year: 2018, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5752732/', type: 'Revue systématique + méta-analyse (10 études)', population: 'adultes sains, pas spécifiquement entraînés', read: 'résumé + extraits' },
    S14: { title: 'Specific Training Effects of Concurrent Aerobic and Strength Exercises Depend on Recovery Duration', authors: 'Robineau J, Babault N, Piscione J et al.', journal: 'J Strength Cond Res', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/25546450/', type: 'Essai randomisé', population: '58 rugbymen amateurs (pas des athlètes d\'endurance)', read: 'résumé' },
    S15: { title: 'Effect of Strength Training Programs in Middle- and Long-Distance Runners\' Economy at Different Running Speeds: A Systematic Review with Meta-analysis', authors: 'Llanos-Lagos C, Ramirez-Campillo R, Moran J et al.', journal: 'Sports Med', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11052887/', type: 'Revue systématique + méta-analyse', population: 'coureurs demi-fond/fond, modérément à très entraînés', read: 'résumé + extraits' },
    S16: { title: 'Heavy strength training effects on physiological determinants of endurance cyclist performance: a systematic review with meta-analysis', authors: 'Llanos-Lagos C, Ramirez-Campillo R, Sáez de Villarreal E', journal: 'Eur J Appl Physiol', year: 2026, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12881108/', type: 'Revue systématique + méta-analyse (17 études, n=262)', population: 'cyclistes d\'endurance', read: 'résumé + extraits' },
    S17: { title: 'Effect of Resistance Training Frequency on Gains in Muscular Strength: A Systematic Review and Meta-Analysis', authors: 'Grgic J, Schoenfeld BJ, Davies TB et al.', journal: 'Sports Med', year: 2018, url: 'https://pubmed.ncbi.nlm.nih.gov/29470825/', type: 'Revue systématique + méta-analyse (22 études)', population: 'surtout des non entraînés', read: 'résumé' },
    S18: { title: 'The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains', authors: 'Pelland JC, Remmert JF, Robinson ZP et al.', journal: 'Sports Med', year: 2026, url: 'https://pubmed.ncbi.nlm.nih.gov/41343037/', type: 'Revue systématique + méta-régressions (67 études)', population: 'adultes d\'environ 25 ans, pas spécifiques à l\'endurance', read: 'résumé' },
    S19: { title: 'Strength training as superior, dose-dependent and safe prevention of acute and overuse sports injuries: a systematic review, qualitative analysis and meta-analysis', authors: 'Lauersen JB, Andersen TE, Andersen LB', journal: 'Br J Sports Med', year: 2018, url: 'https://pubmed.ncbi.nlm.nih.gov/30131332/', type: 'Revue systématique + méta-analyse d\'essais randomisés (6 études)', population: '12-40 ans, pas des coureurs/traileurs en particulier', read: 'résumé' },
    S20: { title: 'Risk factors for medial tibial stress syndrome in physically active individuals such as runners and military personnel: a systematic review and meta-analysis', authors: 'Hamstra-Wright KL, Bliven KC, Bay C', journal: 'Br J Sports Med', year: 2015, url: 'https://pubmed.ncbi.nlm.nih.gov/25185588/', type: 'Revue systématique + méta-analyse des facteurs de risque', population: 'personnes actives, coureurs et militaires', read: 'résumé' },
    S21: { title: 'Load-induced medial leg pain in runners: A systematic review of non-invasive treatment approaches', authors: 'Teles AI, da Silva Carto JP, Parpa K et al.', journal: 'Phys Ther Sport', year: 2026, url: 'https://pubmed.ncbi.nlm.nih.gov/42462658/', type: 'Revue systématique (3 essais, n=130)', population: 'coureurs, majorité de femmes', read: 'résumé' },
    S22: { title: 'The treatment of medial tibial stress syndrome in athletes; a randomized clinical trial', authors: 'Moen MH, Holtslag L, Bakker E et al.', journal: 'Sports Med Arthrosc Rehabil Ther Technol', year: 2012, url: 'https://pubmed.ncbi.nlm.nih.gov/22464032/', type: 'Essai randomisé multicentrique', population: '74 athlètes avec périostite', read: 'résumé' },
    S23: { title: 'Best practice guide for patellofemoral pain based on synthesis of a systematic review, the patient voice and expert clinical reasoning', authors: 'Neal BS, Lack SD, Bartholomew C et al.', journal: 'Br J Sports Med', year: 2024, url: 'https://pubmed.ncbi.nlm.nih.gov/39401870/', type: 'Guide de bonnes pratiques (méta-analyses + patients + experts)', population: 'patients avec douleur fémoro-patellaire, pas spécifiquement athlètes', read: 'résumé' },
    S24: { title: 'Strategies to prevent and manage running-related knee injuries: a systematic review of randomised controlled trials', authors: 'Alexander JLN, Culvenor AG, Johnston RRT et al.', journal: 'Br J Sports Med', year: 2022, url: 'https://pubmed.ncbi.nlm.nih.gov/36150753/', type: 'Revue systématique + méta-analyse (30 essais)', population: 'coureurs débutants et récréatifs', read: 'résumé' },
    S25: { title: 'How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study', authors: 'Schuster Brandt Frandsen J, Hulme A, Parner ET et al.', journal: 'Br J Sports Med', year: 2025, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110/', type: 'Cohorte prospective (18 mois, n=5205)', population: 'coureurs adultes (GPS Garmin), blessures autodéclarées', read: 'résumé + extraits' },
    S26: { title: 'What is the Effect of Changing Running Step Rate on Injury, Performance and Biomechanics? A Systematic Review and Meta-analysis', authors: 'Anderson LM, Martin JF, Barton CJ et al.', journal: 'Sports Med Open', year: 2022, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9441414/', type: 'Revue systématique + méta-analyse (37 études)', population: 'coureurs, surtout effets immédiats', read: 'résumé + extraits' },
    S27: { title: 'The impact of rest duration on work intensity and RPE during interval training', authors: 'Seiler S, Hetlelid KJ', journal: 'Med Sci Sports Exerc', year: 2005, url: 'https://pubmed.ncbi.nlm.nih.gov/16177614/', type: 'Étude expérimentale en mesures répétées', population: '9 coureurs bien entraînés', read: 'résumé' },
    S28: { title: 'The effects of recovery duration on physiological and perceptual responses of trained runners during four self-paced HIIT sessions', authors: 'Schoenmakers PPJM, Reed KE', journal: 'J Sci Med Sport', year: 2019, url: 'https://pubmed.ncbi.nlm.nih.gov/30297216/', type: 'Étude expérimentale en mesures répétées', population: '12 coureurs entraînés, tapis non motorisé', read: 'résumé' },
    S29: { title: 'Effects of different protocols of high intensity interval training for VO2max improvements in adults: A meta-analysis of randomised controlled trials', authors: 'Wen D, Utesch T, Wu J et al.', journal: 'J Sci Med Sport', year: 2019, url: 'https://pubmed.ncbi.nlm.nih.gov/30733142/', type: 'Revue systématique + méta-analyse (53 études)', population: 'population mixte (sains, en surpoids, athlètes)', read: 'résumé' },
    S30: { title: 'Superior performance improvements in elite cyclists following short-interval vs effort-matched long-interval training', authors: 'Rønnestad BR, Hansen J, Nygaard H et al.', journal: 'Scand J Med Sci Sports', year: 2020, url: 'https://pubmed.ncbi.nlm.nih.gov/31977120/', type: 'Essai d\'entraînement contrôlé (3 semaines)', population: '18 cyclistes élite', read: 'résumé' },
    S31: { title: 'Sleep and the athlete: narrative review and 2021 expert consensus recommendations', authors: 'Walsh NP, Halson SL, Sargent C et al.', journal: 'Br J Sports Med', year: 2020, url: 'https://pubmed.ncbi.nlm.nih.gov/33144349/', type: 'Revue narrative + consensus d\'experts', population: 'athlètes élite', read: 'résumé' },
    S32: { title: 'Effects of Acute Sleep Loss on Physical Performance: A Systematic and Meta-Analytical Review', authors: 'Craven J, McCartney D, Desbrow B et al.', journal: 'Sports Med', year: 2022, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9584849/', type: 'Revue systématique + méta-analyse (69 publications)', population: '89 % d\'hommes, niveaux variés', read: 'résumé + extraits' },
    S33: { title: 'The Impact of Sleep Interventions on Athletic Performance: A Systematic Review', authors: 'Cunha LA, Costa JA, Marques EA et al.', journal: 'Sports Med Open', year: 2023, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10354314/', type: 'Revue systématique (25 études)', population: 'athlètes de sports individuels et collectifs', read: 'résumé + extraits' },
    S34: { title: 'International Society of Sports Nutrition Position Stand: nutritional considerations for single-stage ultra-marathon training and racing', authors: 'Tiller NB, Roberts JD, Beasley L et al.', journal: 'J Int Soc Sports Nutr', year: 2019, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6839090/', type: 'Position officielle ISSN', population: 'ultramarathon à étape unique', read: 'résumé + extraits' },
    S35: { title: 'A step towards personalized sports nutrition: carbohydrate intake during exercise', authors: 'Jeukendrup A', journal: 'Sports Med', year: 2014, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4008807/', type: 'Revue narrative (recommandations)', population: 'endurance, tous niveaux', read: 'résumé + extraits' },
    S36: { title: 'International society of sports nutrition position stand: nutrient timing', authors: 'Kerksick CM, Arent S, Schoenfeld BJ et al.', journal: 'J Int Soc Sports Nutr', year: 2017, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5596471/', type: 'Position officielle ISSN', population: 'sportifs', read: 'résumé + extraits' },
    S37: { title: 'International Society of Sports Nutrition Position Stand: protein and exercise', authors: 'Jäger R, Kerksick CM, Campbell BI et al.', journal: 'J Int Soc Sports Nutr', year: 2017, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/', type: 'Position officielle ISSN', population: 'adultes sains pratiquant un sport', read: 'résumé + extraits' },
    S38: { title: 'American College of Sports Medicine position stand. Exercise and fluid replacement', authors: 'American College of Sports Medicine, Sawka MN, Burke LM et al.', journal: 'Med Sci Sports Exerc', year: 2007, url: 'https://pubmed.ncbi.nlm.nih.gov/17277604/', type: 'Position officielle ACSM (2007, ancienne)', population: 'personnes physiquement actives', read: 'résumé' },
    S39: { title: '2023 International Olympic Committee\'s (IOC) consensus statement on Relative Energy Deficiency in Sport (REDs)', authors: 'Mountjoy M, Ackerman KE, Bailey DM et al.', journal: 'Br J Sports Med', year: 2023, url: 'https://pubmed.ncbi.nlm.nih.gov/37752011/', type: 'Consensus officiel du CIO', population: 'athlètes des deux sexes', read: 'résumé' },
    S40: { title: 'Effects of 120 vs. 60 and 90 g/h Carbohydrate Intake during a Trail Marathon on Neuromuscular Function and High Intensity Run Capacity Recovery', authors: 'Urdampilleta A, Arribalzaga S, Viribay A et al.', journal: 'Nutrients', year: 2020, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7400827/', type: 'Petit essai randomisé', population: '26 traileurs élite', read: 'résumé + extraits' },
    S41: { title: 'Skeletal muscle adaptation and performance responses to once a day versus twice every second day endurance training regimens', authors: 'Yeo WK, Paton CD, Garnham AP et al.', journal: 'J Appl Physiol (1985)', year: 2008, url: 'https://pubmed.ncbi.nlm.nih.gov/18772325/', type: 'Essai d\'entraînement contrôlé (3 semaines)', population: '14 cyclistes/triathlètes entraînés', read: 'résumé' },
    S42: { title: 'Performance effects of periodized carbohydrate restriction in endurance trained athletes - a systematic review and meta-analysis', authors: 'Gejl KD, Nybo L', journal: 'J Int Soc Sports Nutr', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8127206/', type: 'Revue systématique + méta-analyse (9 études)', population: 'athlètes d\'endurance très entraînés', read: 'résumé + extraits' },
    S43: { title: 'Effects of Lactate-Guided Double-Threshold Training in Trained Middle-Distance Runners', authors: 'Tuğluk A, Shahidi SH, Nobari H', journal: 'Int J Sports Med', year: 2026, url: 'https://pubmed.ncbi.nlm.nih.gov/43217924/', type: 'Essai randomisé (4 semaines)', population: '20 coureurs 1500-3000 m bien entraînés', read: 'résumé' },
    S44: { title: 'Does Lactate-Guided Threshold Interval Training within a High-Volume Low-Intensity Approach Represent the "Next Step" in the Evolution of Distance Running Training?', authors: 'Casado A, Foster C, Bakken M et al.', journal: 'Int J Environ Res Public Health', year: 2023, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10000870/', type: 'Revue narrative', population: 'coureurs de niveau mondial, 150-180 km/semaine', read: 'résumé + extraits' }
  };

  var topics = [
  { id: 'intensite', title: 'Répartition de l’intensité',
    intro: '« Polarisé » veut dire : beaucoup de facile, une part de très dur, peu ou pas d’intensité moyenne. Aucune étude retenue ne porte sur des athlètes qui combinent trail et vélo : tout ce qui suit est transposé à ton cas.',
    items: [
    it('Fais de la majorité de tes séances des séances faciles : un repère courant est d’environ 80 % faciles et 20 % avec de l’intensité.', X,
      'Ce repère décrit ce que font des athlètes compétiteurs à 10-13 séances par semaine. Il compte des séances, pas des minutes.', ['S05']),
    it('Une grosse part de facile et un peu de vrai dur peut faire mieux qu’un programme chargé en intensité moyenne, type « seuil ».', L,
      'Petits essais courts : 12 cyclistes bien entraînés sur 6 semaines, 30 coureurs récréatifs sur 10 semaines. Chez les coureurs, l’écart principal n’était pas significatif ; seule une sous-analyse l’était. Les méta-analyses citées plus bas ne trouvent pas d’avantage net en contre-la-montre.', ['S03', 'S04']),
    it('Ne t’attends pas à un meilleur contre-la-montre juste parce que tu passes au polarisé : les autres répartitions comparées ont fait à peu près aussi bien.', M,
      'Deux méta-analyses qui vont dans le même sens, sur des études de petite taille.', ['S01', 'S02']),
    it('Pour la VO2max, le polarisé a un léger avantage chez les athlètes très entraînés ou compétiteurs.', L,
      'Effet petit ; dans une analyse, vu seulement sur les programmes de moins de 12 semaines. L’autre suggère que les athlètes récréatifs pourraient au contraire mieux progresser avec une répartition pyramidale (plus d’intensité moyenne que de très dur).', ['S01', 'S02']),
    it('Si tu es déjà très entraîné, ajouter beaucoup d’intensité n’est pas un raccourci : aucun gain durable n’a été démontré de façon convaincante.', X,
      'Conclusion d’une revue narrative sur des études d’intensification chez des athlètes déjà très entraînés.', ['S05'])
  ] },
  { id: 'cles', title: 'Séances clés et récupération',
    intro: 'Aucune source lue ne compare expérimentalement 48 h et 72 h entre deux séances dures, ni n’établit un nombre idéal de séances clés.',
    items: [
    it('En période de préparation, vise deux à trois jours durs par semaine, séparés par des jours faciles.', X,
      'Pratique décrite par des entraîneurs norvégiens d’athlètes de niveau mondial. La transposer à 12 h par semaine est une extrapolation.', ['S06']),
    it('Compte ta très longue sortie comme un jour dur, même à allure tranquille.', X,
      'Ces mêmes entraîneurs classent les sorties très longues avec les séances d’intervalles parmi les jours durs.', ['S06']),
    it('Repère prudent : laisse au moins 48 h après une séance très intense. Un marqueur cardiaque de récupération met au moins 48 h à revenir après du très intense, 24 à 48 h après une séance au seuil et jusqu’à 24 h après du facile.', L,
      'Mesure indirecte (récupération du système nerveux du cœur) après une séance d’endurance, chez des athlètes et des personnes en bonne santé. Elle ne reflète pas forcément la récupération des réserves d’énergie ni des muscles, et ne prouve pas qu’enchaîner plus tôt soit nuisible.', ['S07']),
    it('Sur les intervalles, reste maîtrisé : finis sans t’être vidé, avec une intensité qui monte un peu au fil de la séance.', X,
      'Caractéristique commune des séances décrites par les entraîneurs d’élite interrogés.', ['S06']),
    it('Compte les jours durs du trail et du vélo dans le même total.', N,
      'Choix pratique, non sourcé : aucune source lue ne porte sur la combinaison des deux.')
  ] },
  { id: 'affutage', title: 'Affûtage et après-course',
    intro: 'Aucune source lue ne fournit de calendrier de reprise validé après une course. Une règle du type « un jour de repos par tranche de kilomètres » ne serait pas sourcée.',
    items: [
    it('Avant un objectif, réduis progressivement ton volume de 41 à 60 %, sur 21 jours au maximum.', M,
      'Méta-analyse de 14 études chez des athlètes d’endurance au moins bien entraînés ; le gain porte sur le contre-la-montre et le temps jusqu’à épuisement. Rien de spécifique au trail long.', ['S08']),
    it('Pendant l’affûtage, garde la même intensité et le même nombre de séances : c’est la durée qui diminue.', M,
      'Même méta-analyse.', ['S08']),
    it('Après un marathon, des marqueurs sanguins de dommage musculaire restent élevés au moins 4 jours.', L,
      'Étude d’observation chez 86 marathoniens. La CK restait élevée à 96 h et était revenue à la normale à 144 h ; un marqueur d’inflammation (CRP) l’était encore à 192 h. Un marqueur sanguin ne mesure pas ta capacité à t’entraîner et ne donne pas de calendrier de reprise.', ['S10']),
    it('Après une course par étapes, la fonction musculaire des jambes peut mettre plus longtemps à revenir qu’après une course d’une traite.', L,
      'Comparaison chez 31 ultra-traileurs : environ 170 km en une fois ou en 4 jours, avec des mesures jusqu’à 10 jours après. La fatigue d’origine nerveuse, elle, était plus forte après la course d’une traite.', ['S09'])
  ] },
  { id: 'renfo', title: 'Renfo et concurrence avec l’endurance',
    intro: 'Franchement : aucune source lue ne teste un renfo 6 ou 7 jours par semaine chez des athlètes d’endurance. Ni son intérêt ni sa nocivité ne sont établis. Les études sur la course à pied citées ici vont de 1 à 4 séances par semaine, celles sur le vélo de 1 à 3.',
    items: [
    it('Pour la course, le travail lourd (au moins 80 % de ton maximum), la pliométrie ou leur combinaison peuvent améliorer ton économie de course.', M,
      'Effets petits à modérés chez des coureurs de demi-fond et de fond modérément à très entraînés, sur 6 à 24 semaines. La certitude est jugée faible pour la combinaison de méthodes. La pliométrie n’a montré un effet qu’à allure lente (jusqu’à 12 km/h).', ['S15']),
    it('Pour le vélo, le renfo lourd (au moins 80 % du maximum) peut améliorer la performance et l’efficience, sans changer la VO2max.', L,
      'Les auteurs jugent la certitude faible.', ['S16']),
    it('Si tu le peux, sépare renfo et endurance d’au moins 3 h, idéalement 6 h ou plus, surtout quand tu veux gagner en explosivité ou en force.', L,
      'Dans les méta-analyses, la gêne sur les progrès est surtout nette quand les deux sont dans la même séance. Le repère de 6 h vient d’un seul essai chez des rugbymen amateurs, où 24 h faisait encore mieux sur certaines mesures. Une analyse ne voit pas d’effet sur la force maximale ni sur la masse musculaire ; une autre en trouve un sur la force des jambes chez les personnes entraînées en force, quand tout est dans la même séance.', ['S11', 'S12', 'S14']),
    it('Dans une même séance, commence par le renfo si ta priorité est la force des jambes.', L,
      'Méta-analyse de 10 études chez des adultes en bonne santé, surtout peu entraînés ou actifs. Le gain porte sur la force en mouvement, pas sur la masse musculaire ni la VO2max.', ['S13']),
    it('Pour la force, pense d’abord au volume total de la semaine : le répartir sur plus de jours n’apporte pas forcément plus.', L,
      'Une analyse ne trouve pas d’effet de la fréquence à volume égal ; une plus récente en trouve un, avec des gains de moins en moins grands. Surtout des personnes peu entraînées ou jeunes adultes.', ['S17', 'S18']),
    it('Garde le renfo aussi pour les blessures : dans le sport en général, les programmes de force les ont réduites.', L,
      'Solide pour le sport en général (essais randomisés, 12 à 40 ans), mais transposé au trail. Chez des coureurs, les programmes d’exercices variés n’ont pas montré d’effet sur les blessures au genou (certitude faible à très faible).', ['S19', 'S24'])
  ] },
  { id: 'blessures', title: 'Périostites et genoux',
    intro: 'Aucune source lue ne porte sur les douleurs de genou à vélo (réglages, charge).',
    items: [
    it('Évite qu’une sortie de course dépasse de plus de 10 % ta plus longue sortie des 30 derniers jours.', M,
      'Cohorte de 5205 coureurs adultes avec montre GPS, blessures de surmenage déclarées par eux-mêmes. Distance seulement : ni dénivelé ni descente. Étude d’observation : une association, pas la preuve d’une cause. Dans cette étude, la hausse d’une semaine sur l’autre n’était pas liée aux blessures.', ['S25']),
    it('Périostite : aucun traitement ne s’est montré clairement supérieur. Des étirements, du renfo des mollets ou des bas de compression ajoutés à une reprise progressive n’ont pas raccourci le délai.', L,
      'Très peu d’essais : un chez 74 athlètes, et une revue de 3 essais chez des coureurs (des semelles avec soins associés ont soulagé à court terme, pas durablement).', ['S21', 'S22']),
    it('Facteurs associés à la périostite : un IMC plus élevé, un affaissement de l’arche du pied, et une plus grande amplitude en pointe de pied (cheville) et en rotation externe (hanche).', L,
      'Personnes actives, coureurs et militaires. Une association n’est pas une cause prouvée ; les auteurs réclament de meilleures études prospectives.', ['S20']),
    it('Douleur à l’avant du genou (fémoro-patellaire) : la base recommandée est un travail d’exercices du genou (et éventuellement de la hanche) avec des explications sur ton problème.', M,
      'Guide de bonnes pratiques fondé sur 65 essais, chez des patients, pas spécifiquement des sportifs. Semelles préfabriquées, thérapie manuelle, travail de la foulée ou taping viennent en complément, choisis après un examen. Chez les coureurs seuls, la certitude est plus faible.', ['S23', 'S24']),
    it('Augmenter un peu ta cadence réduit certaines contraintes sur le genou ; l’effet sur la douleur et les blessures reste incertain. Cela peut aussi demander plus d’effort.', L,
      'Surtout des effets immédiats mesurés en laboratoire.', ['S26']),
    it('Apprendre à te réceptionner plus en douceur pourrait réduire le risque de blessure au genou.', L,
      'Un seul essai de 320 coureurs débutants ou récréatifs, certitude faible.', ['S24']),
    it('Une douleur qui persiste, ou une douleur sur l’os à un endroit précis : consulte.', N,
      'Choix pratique, non sourcé, par prudence.')
  ] },
  { id: 'vitesse', title: 'Vitesse : intervalles type 6 x 1000 m',
    intro: 'Aucune étude lue ne teste précisément le 6 x 1000 m. Les repères viennent d’autres formats d’intervalles, surtout de 3 à 5 minutes.',
    items: [
    it('Le format 6 x 1000 m avec 2 min de récupération est utilisé à haut niveau.', X,
      'Exemple de séance relevé chez des entraîneurs de triathlon d’élite (1000 m courus en 2:50 à 3:20). C’est une description, pas une preuve d’efficacité.', ['S06']),
    it('Pour la VO2max, les plus gros effets viennent d’intervalles d’au moins 2 min, avec au moins 15 min de travail par séance, sur au moins 4 semaines.', M,
      'Méta-analyse sur des adultes très variés (sédentaires en surpoids à athlètes). Six fois 1000 m atteint ces 15 min si tu mets au moins 2 min 30 par kilomètre.', ['S29']),
    it('Récupère environ 2 min en bougeant ; 3 min peuvent permettre de courir un peu plus vite.', L,
      'Séances isolées de 6 x 4 min sur tapis chez 9 et 12 coureurs entraînés, pas des 1000 m. Résultats pas tout à fait concordants : un essai a gagné en vitesse avec 3 min ; l’autre a gagné de 1 à 2 min, mais rien de plus avec 4 min.', ['S27', 'S28']),
    it('Cours les répétitions de façon maîtrisée, sans finir à bout.', X,
      'Pratique d’entraîneurs d’élite pour les intervalles en général. Aucune allure adaptée à ton niveau n’est sourcée ici.', ['S06']),
    it('À vélo, essaie aussi les intervalles courts : chez des cyclistes élite, des 30 s / 15 s ont fait mieux que des blocs de 5 min.', L,
      '18 cyclistes de très haut niveau, 3 semaines ; meilleurs gains de puissance, sans différence sur la VO2max. Rien ne dit que le résultat vaut pour toi ou pour la course.', ['S30'])
  ] },
  { id: 'sommeil', title: 'Sommeil',
    items: [
    it('Cherche ta durée de sommeil à toi, selon le besoin que tu ressens : « 7 à 9 h pour tout le monde » n’est probablement pas idéal.', X,
      'Consensus d’experts sur les athlètes élite.', ['S31']),
    it('Après 6 h de sommeil ou moins (nuit blanche comprise), la performance baisse en moyenne d’environ 7,6 %.', M,
      'Méta-analyse avec des résultats très variables d’une étude à l’autre, 89 % d’hommes. L’effet n’était régulier que pour les nuits blanches et les réveils avancés, pas pour les couchers tardifs.', ['S32']),
    it('Si tu sais que ta nuit sera écourtée par un réveil très tôt, place plutôt ta séance le matin.', L,
      'La baisse grandit avec le temps passé éveillé ; les efforts du matin étaient peu touchés, ceux de l’après-midi et du soir davantage. Résultat tiré d’analyses en sous-groupes.', ['S32']),
    it('Si tu dors autour de 7 h, essaie d’ajouter du sommeil la nuit (environ 45 min à 2 h) ou par une sieste de 20 à 90 min.', L,
      'Revue chez des athlètes ; peu d’études de bonne qualité.', ['S33'])
  ] },
  { id: 'nutrition', title: 'Nutrition à l’effort et au quotidien',
    items: [
    it('Glucides pendant l’effort : vers 1 h, de petites quantités ou un simple rinçage de bouche suffisent ; sur 2 à 3 h, jusqu’à environ 60 g/h ; en ultra, les repères divergent, de 30–50 g/h à environ 90 g/h (dans ce cas en mélangeant glucose et fructose).', X,
      'Les paliers et les 90 g/h viennent d’une revue narrative, qui conseille de baisser si l’intensité est faible. La position officielle sur l’ultra-marathon propose 30 à 50 g/h et note que 90 g/h peut être irréaliste au-delà de 6 h et gêner la digestion. Un petit essai a testé 120 g/h chez des traileurs élite à l’intestin déjà entraîné : insuffisant pour le recommander.', ['S35', 'S34', 'S40']),
    it('Entraîne ton intestin à l’entraînement, progressivement, avec ce que tu prendras en course.', L,
      'Position officielle pour l’ultra-marathon : aide contre les troubles digestifs.', ['S34']),
    it('Pèse-toi avant et après l’effort pour estimer ce que tu perds, et évite de perdre plus de 2 % de ton poids par manque d’eau. Ne bois pas pour autant à l’excès. En ultra, repère proposé : 450 à 750 mL/h.', X,
      'Positions officielles (celle de 2007 est ancienne). Sur les efforts longs, un apport de sodium peut être nécessaire ; plus de liquide et de sodium par temps chaud.', ['S38', 'S34']),
    it('Protéines : 1,4 à 2,0 g par kilo et par jour, en prises d’environ 0,25 g/kg, ou 20 à 40 g, toutes les 3 à 4 h.', M,
      'Position officielle d’une société de nutrition sportive, adultes sportifs en bonne santé.', ['S37']),
    it('Moins de 4 h entre deux efforts qui vident les réserves : vise environ 1,2 g de glucides par kilo et par heure pendant la récupération.', M,
      'Position officielle. Autre option proposée : environ 0,8 g/kg/h de glucides avec 0,2 à 0,4 g/kg/h de protéines.', ['S36']),
    it('Mange à la hauteur de ta dépense. Des apports trop bas par rapport à la dépense peuvent entraîner un REDs (déficit énergétique relatif dans le sport), qui nuit à la santé et à la performance, chez les femmes comme chez les hommes. Au moindre doute, parles-en à un médecin du sport ou à un diététicien.', F,
      'Consensus du Comité international olympique, lu en résumé seulement : aucun seuil ni liste de signes n’est donné ici. Le conseil de consulter est un choix de prudence.', ['S39'])
  ] },
  { id: 'biquotidien', title: 'Bi-quotidien (deux séances par jour)',
    intro: 'Aucune source lue n’étudie le risque de blessure ou de surentraînement lié au bi-quotidien chez l’amateur.',
    items: [
    it('Faire la deuxième séance avec des réserves de glucides basses augmente certains marqueurs d’adaptation, mais baisse ta capacité à faire de l’intensité, sans gain de performance en plus.', L,
      'Essai de 3 semaines chez 14 cyclistes et triathlètes, et méta-analyse chez des athlètes très entraînés sur la restriction ciblée de glucides.', ['S41', 'S42']),
    it('Le « double seuil » (deux séances au seuil le même jour) a donné des gains à court terme, mais ne le copie pas tel quel.', L,
      'Un essai de 4 semaines chez 20 coureurs de 1500-3000 m, avec des mesures sur tapis. La version décrite au plus haut niveau s’appuie sur 150 à 180 km par semaine et des mesures de lactate.', ['S43', 'S44']),
    it('Des entraîneurs d’élite placent parfois deux séances d’intervalles le même jour ; en course et en triathlon, à intensité intermédiaire plutôt que maximale.', X,
      'Plus de la moitié des entraîneurs norvégiens interrogés, pour des athlètes de niveau mondial. Ce n’est pas une recommandation pour 12 h par semaine.', ['S06']),
    it('Quand renfo et endurance tombent le même jour, espace-les le plus possible (au moins 3 h).', L,
      'Voir le thème renfo : données sur les gains de force, pas sur les blessures.', ['S11', 'S14'])
  ] }
];

  var data = { checked: '2026-12-28', sources: sources, topics: topics };
  root.SPORT_ADVICE = data;
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
})(typeof window !== 'undefined' ? window : globalThis);
