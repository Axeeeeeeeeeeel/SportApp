/* Export d'une séance : fichier FIT de type « workout » et fiche texte.
   Script classique (global WorkoutExport) et module Node. Seul `download` touche au navigateur.
   Numéros de messages et de champs FIT : profil du SDK officiel Garmin (fit-javascript-sdk, profile.js). */
(function (root) {
  'use strict';

  var SportZones = root.SportZones ||
    (typeof module !== 'undefined' && module.exports ? require('./zones.js') : null);
  var Workouts = root.Workouts ||
    (typeof module !== 'undefined' && module.exports ? require('./workouts.js') : null);
  var PACE_MARGIN = 3; // secondes par km de part et d'autre de l'allure d'un effort en mètres

  var SPORTS = { velo: { label: 'Vélo', fit: 2 }, trail: { label: 'Trail', fit: 1 } };
  var PHASES = { echauffement: 'Échauffement', corps: 'Corps de séance', retour: 'Retour au calme' };
  var FIT_EPOCH = 631065600; // 31 décembre 1989 UTC, en secondes Unix

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function positive(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  // Blocs exploitables ; erreur en français si la séance ne peut pas être exportée.
  function blocks(session) {
    if (!isObject(session) || !SPORTS[session.sport]) throw new Error('Seules les séances vélo et trail s’exportent.');
    var out = (Array.isArray(session.steps) ? session.steps : []).filter(function (s) {
      return isObject(s) && (positive(s.meters) || positive(s.minutes));
    }).map(function (s) {
      return {
        phase: PHASES[s.phase] ? s.phase : '',
        repeat: Math.min(Math.max(Math.round(s.repeat) || 1, 1), 100),
        meters: positive(s.meters),
        minutes: positive(s.minutes),
        zone: /^Z[1-5]$/.test(s.zone) ? s.zone : 'Z1',
        label: typeof s.label === 'string' ? s.label : '',
        restMinutes: positive(s.restMinutes),
        restZone: /^Z[1-5]$/.test(s.restZone) ? s.restZone : 'Z1'
      };
    });
    if (!out.length) throw new Error('Cette séance n’a pas d’étapes à exporter.');
    return out;
  }

  /* ---------- Cibles ---------- */

  // Zones calculées avec une seule valeur du profil ; null si elle manque ou est invalide.
  function zonesFrom(profile, key) {
    if (!isObject(profile) || !profile[key]) return null;
    var p = {};
    p[key] = key === 'allure10k' && typeof profile[key] === 'string' ? SportZones.parsePace(profile[key]) : profile[key];
    try {
      return p[key] ? SportZones.compute(p) : null;
    } catch (e) {
      return null;
    }
  }

  // Vélo : watts, sinon FC. Trail : allure, sinon FC.
  function targets(profile, sport) {
    var mainKey = sport === 'velo' ? 'ftp' : 'allure10k';
    var main = zonesFrom(profile, mainKey);
    var heart = zonesFrom(profile, 'fcSeuil');
    return {
      main: !!main,
      heart: !!heart,
      of: function (zoneId) {
        var i = Number(zoneId.slice(1)) - 1;
        if (main) {
          return sport === 'velo' ? { kind: 'power', range: main[i].power } : { kind: 'pace', range: main[i].pace };
        }
        return heart ? { kind: 'heart', range: heart[i].fc } : null;
      }
    };
  }

  // Effort en mètres avec une allure 10 km connue : {fast, slow} en s/km autour de l'allure prévue
  // par Workouts.paceFor. Sinon null. Utilisée aussi par l'écran, pour afficher la même cible.
  function paceRange(step, profile) {
    if (!isObject(step) || !positive(step.meters) || !isObject(profile)) return null;
    var base = Workouts.pace10k(profile);
    if (!base) return null;
    var pace = Math.round(Workouts.paceFor(step.meters, step.zone, base));
    return { fast: pace - PACE_MARGIN, slow: pace + PACE_MARGIN };
  }

  // Cible d'un effort : l'allure de la distance en trail, sinon celle de la zone.
  function effortTarget(t, sport, step, profile) {
    var range = sport === 'trail' ? paceRange(step, profile) : null;
    return range ? { kind: 'pace', range: range } : t.of(step.zone);
  }

  function targetText(target) {
    if (!target) return '';
    if (target.kind === 'pace') return SportZones.formatPaceRange(target.range);
    return SportZones.formatRange(target.range, target.kind === 'power' ? 'W' : 'bpm');
  }

  // Ce qui manque au profil pour des cibles complètes, en une phrase ('' si rien).
  function warning(sport, profile) {
    var t = targets(profile, sport);
    if (t.main) return '';
    var what = sport === 'velo' ? 'FTP' : 'allure 10 km';
    return 'Sans ' + what + ' dans ton profil, ' +
      (t.heart ? 'les cibles sont en fréquence cardiaque.' : 'la séance part sans cible chiffrée.');
  }

  /* ---------- FIT ---------- */

  var CRC_TABLE = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
    0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];

  function crc(bytes) {
    var c = 0;
    for (var i = 0; i < bytes.length; i++) {
      var t = CRC_TABLE[c & 0xF];
      c = ((c >> 4) & 0x0FFF) ^ t ^ CRC_TABLE[bytes[i] & 0xF];
      t = CRC_TABLE[c & 0xF];
      c = ((c >> 4) & 0x0FFF) ^ t ^ CRC_TABLE[(bytes[i] >> 4) & 0xF];
    }
    return c;
  }

  function little(out, value, size) {
    for (var i = 0; i < size; i++) out.push(Math.floor(value / Math.pow(256, i)) % 256);
  }

  // Octets UTF-8 d'au plus `max`, sans couper un caractère.
  function utf8(value, max) {
    var encoder = new root.TextEncoder();
    var bytes = [];
    Array.from(String(value)).some(function (ch) {
      var b = Array.from(encoder.encode(ch));
      if (bytes.length + b.length > max) return true;
      bytes = bytes.concat(b);
      return false;
    });
    return bytes;
  }

  function truncate(value, max) {
    return new root.TextDecoder().decode(new Uint8Array(utf8(value, max))).trim();
  }

  // Chaîne de taille fixe, terminée par zéro.
  function text(out, value, size) {
    var bytes = utf8(value, size - 1);
    while (bytes.length < size) bytes.push(0);
    Array.prototype.push.apply(out, bytes);
  }

  // Types de base FIT : [code, taille].
  var ENUM = [0x00, 1], U16 = [0x84, 2], U32 = [0x86, 4];
  function str(size) { return [0x07, size]; }

  var FILE_ID = [[0, ENUM], [1, U16], [2, U16], [4, U32]];
  var WORKOUT = [[4, ENUM], [6, U16], [8, str(48)]];
  var STEP_NAME = 40;
  var STEP = [[254, U16], [0, str(STEP_NAME)], [1, ENUM], [2, U32], [3, ENUM], [4, U32], [5, U32], [6, U32], [7, ENUM]];

  function definition(out, local, global, fields) {
    out.push(0x40 | local, 0, 0); // définition, réservé, petit-boutiste
    little(out, global, 2);
    out.push(fields.length);
    fields.forEach(function (f) { out.push(f[0], f[1][1], f[1][0]); });
  }

  function message(out, local, fields, values) {
    out.push(local);
    fields.forEach(function (f, i) {
      if (f[1][0] === 0x07) text(out, values[i], f[1][1]);
      else little(out, values[i], f[1][1]);
    });
  }

  // Cible FIT : [targetType, targetValue, bas, haut]. 0 vitesse, 1 FC, 2 libre, 4 puissance.
  // Puissance en watts + 1000, FC en bpm + 100, vitesse en mm/s (décalages du profil FIT).
  function fitTarget(target) {
    if (!target) return [2, 0, 0, 0];
    var r = target.range;
    if (target.kind === 'power') return [4, 0, 1000 + (r.min || 1), 1000 + r.max];
    if (target.kind === 'heart') return [1, 0, 100 + (r.min || 1), 100 + r.max];
    var speed = function (secsPerKm) { return Math.round(1000000 / secsPerKm); };
    // La zone la plus lente n'a pas de borne basse.
    return [0, 0, speed(r.slow), r.fast === null ? speed(r.slow) : speed(r.fast)];
  }

  // Étapes à plat, répétitions comprises : une étape « répéter » renvoie au début du bloc.
  function fitSteps(list, sport, profile) {
    var t = targets(profile, sport);
    var steps = [];
    function effort(name, meters, minutes, goal, intensity) {
      var target = fitTarget(goal);
      // Allure « plus lent que » : de l'arrêt jusqu'à la borne.
      if (target[0] === 0 && target[2] === target[3]) target[2] = 0;
      steps.push({
        name: name,
        durationType: meters ? 1 : 0, // distance en cm, temps en ms
        durationValue: Math.round(meters ? meters * 100 : minutes * 60000),
        target: target,
        intensity: intensity
      });
    }
    list.forEach(function (b) {
      var first = steps.length;
      var intensity = b.phase === 'echauffement' ? 2 : b.phase === 'retour' ? 3 : 0;
      // L'intitulé est raccourci au besoin pour que la zone reste lisible.
      var label = truncate(b.label || PHASES[b.phase] || 'Effort', STEP_NAME - 1 - (b.zone.length + 1));
      effort(label + ' ' + b.zone, b.meters, b.minutes, effortTarget(t, sport, b, profile), intensity);
      if (b.restMinutes) effort('Récup ' + b.restZone, 0, b.restMinutes, t.of(b.restZone), 1);
      if (b.repeat > 1) {
        steps.push({ name: '', durationType: 6, durationValue: first, target: [2, b.repeat, 0, 0], intensity: 0 });
      }
    });
    return steps;
  }

  // Octets d'un fichier FIT « workout ». `createdAt` : objet Date.
  function buildFit(session, profile, createdAt) {
    var list = blocks(session);
    var steps = fitSteps(list, session.sport, profile);
    var data = [];
    var seconds = Math.max(Math.floor((createdAt || new Date()).getTime() / 1000) - FIT_EPOCH, 0);
    definition(data, 0, 0, FILE_ID);
    message(data, 0, FILE_ID, [5, 255, 0, seconds]); // type 5 = workout, fabricant 255 = développement
    definition(data, 1, 26, WORKOUT);
    message(data, 1, WORKOUT, [SPORTS[session.sport].fit, steps.length, name(session)]);
    definition(data, 2, 27, STEP);
    steps.forEach(function (s, i) {
      message(data, 2, STEP, [i, s.name, s.durationType, s.durationValue,
        s.target[0], s.target[1], s.target[2], s.target[3], s.intensity]);
    });

    var file = [14, 0x10];
    little(file, 2100, 2);
    little(file, data.length, 4);
    file.push(0x2E, 0x46, 0x49, 0x54); // « .FIT »
    little(file, crc(file), 2);
    file = file.concat(data);
    little(file, crc(file), 2);
    return new Uint8Array(file);
  }

  /* ---------- Fiche texte ---------- */

  function name(session) {
    return typeof session.name === 'string' && session.name.trim() ? session.name.trim() : 'Séance';
  }

  function durationText(minutes) {
    var seconds = Math.round(minutes * 60);
    var m = Math.floor(seconds / 60), s = seconds % 60;
    if (!m) return s + ' s';
    return m + ' min' + (s ? ' ' + (s < 10 ? '0' : '') + s : '');
  }

  function buildText(session, profile) {
    var list = blocks(session);
    var t = targets(profile, session.sport);
    function part(meters, minutes, zone, goal) {
      var target = targetText(goal || t.of(zone));
      return (meters ? meters + ' m' : durationText(minutes)) + ' en ' + zone + (target ? ' (' + target + ')' : '');
    }
    var lines = [name(session), SPORTS[session.sport].label + (/^\d{4}-\d{2}-\d{2}$/.test(session.date) ? ', ' + session.date : ''), ''];
    var missing = warning(session.sport, profile);
    if (missing) lines.push(missing, '');
    list.forEach(function (b, i) {
      var line = (i + 1) + '. ' + (b.label ? b.label + ' : ' : '') +
        (b.repeat > 1 ? b.repeat + ' x ' : '') +
        part(b.meters, b.minutes, b.zone, effortTarget(t, session.sport, b, profile));
      if (b.restMinutes) line += ', récupération ' + part(0, b.restMinutes, b.restZone);
      lines.push(line);
    });
    return lines.join('\r\n') + '\r\n';
  }

  /* ---------- Interface ---------- */

  function filename(session, extension) {
    var base = name(session).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'seance';
    var date = /^\d{4}-\d{2}-\d{2}$/.test(session.date) ? session.date + '-' : '';
    return date + base + '.' + extension;
  }

  function storedProfile() {
    return root.Store ? root.Store.get().profile : null;
  }

  // Liste vide si la séance n'est pas exportable (renfo, aucune étape).
  function options(session, profile) {
    try { blocks(session); } catch (e) { return []; }
    var missing = warning(session.sport, profile || storedProfile());
    var suffix = missing ? ' ' + missing : '';
    var fit = session.sport === 'velo'
      ? 'Importe-le dans ton calendrier intervals.icu ; pour le BiNavi Air, l’envoi de ce fichier par l’app iGPSPORT n’est pas garanti (sinon recopie la fiche dans l’app).'
      : 'Importe-le dans ton calendrier intervals.icu avec l’envoi des séances prévues vers Coros activé : la montre le reçoit par ce chemin.';
    var sheet = session.sport === 'velo'
      ? 'Recopie ces étapes dans l’éditeur de séances de l’app iGPSPORT, puis envoie la séance au BiNavi Air.'
      : 'Recopie ces étapes dans l’éditeur de séances de l’app Coros, puis synchronise ta montre.';
    return [
      { id: 'fit', label: 'Fichier FIT (séance)', hint: fit + suffix },
      { id: 'fiche', label: 'Fiche à recopier (texte)', hint: sheet + suffix }
    ];
  }

  // Déclenche le téléchargement ; renvoie le nom du fichier.
  function download(id, session, profile) {
    var p = profile || storedProfile();
    var file, content, type;
    if (id === 'fit') {
      content = buildFit(session, p, new Date());
      file = filename(session, 'fit');
      type = 'application/octet-stream';
    } else if (id === 'fiche') {
      content = '\ufeff' + buildText(session, p);
      file = filename(session, 'txt');
      type = 'text/plain;charset=utf-8';
    } else {
      throw new Error('Format d’export inconnu.');
    }
    var url = root.URL.createObjectURL(new root.Blob([content], { type: type }));
    var link = root.document.createElement('a');
    link.href = url;
    link.download = file;
    root.document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
    return file;
  }

  var api = {
    options: options, download: download, buildFit: buildFit, buildText: buildText,
    filename: filename, warning: warning, paceRange: paceRange, crc: crc
  };
  root.WorkoutExport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
