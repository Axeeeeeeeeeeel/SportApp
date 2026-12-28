(function (root) {
  'use strict';

  var NAMES = ['Récupération', 'Endurance', 'Tempo', 'Seuil', 'VO2max'];

  // Bornes des zones, null = pas de borne.
  var HR_PCT = [[null, 81], [81, 89], [89, 94], [94, 100], [100, 106]];        // % FC seuil
  var POWER_PCT = [[null, 55], [55, 75], [75, 90], [90, 105], [105, 120]];     // % FTP (Coggan)
  var PACE_PCT = [[129, null], [114, 129], [106, 114], [99, 106], [90, 99]];   // % du temps au km sur 10 km [rapide, lent]

  var LIMITS = {
    fcSeuil: { label: 'FC seuil', min: 100, max: 220, range: '100 à 220 bpm' },
    ftp: { label: 'FTP', min: 50, max: 600, range: '50 à 600 W' },
    allure10k: { label: 'Allure 10 km', min: 150, max: 600, range: '2:30 à 10:00 /km' }
  };

  function read(profile, key) {
    var value = profile[key];
    if (value === undefined || value === null || value === '') return null;
    var limit = LIMITS[key];
    var number = Number(value);
    if (!(number >= limit.min && number <= limit.max)) {
      throw new Error(limit.label + ' : valeur invalide (attendu : ' + limit.range + ').');
    }
    return number;
  }

  function scale(base, pct) {
    return pct === null ? null : Math.round(base * pct / 100);
  }

  function compute(profile) {
    var p = profile || {};
    var fcSeuil = read(p, 'fcSeuil');
    var ftp = read(p, 'ftp');
    var pace = read(p, 'allure10k');

    return NAMES.map(function (name, i) {
      var zone = { id: 'Z' + (i + 1), name: name };
      if (fcSeuil !== null) {
        zone.fc = { min: scale(fcSeuil, HR_PCT[i][0]), max: scale(fcSeuil, HR_PCT[i][1]) };
      }
      if (ftp !== null) {
        zone.power = { min: scale(ftp, POWER_PCT[i][0]), max: scale(ftp, POWER_PCT[i][1]) };
      }
      if (pace !== null) {
        zone.pace = { fast: scale(pace, PACE_PCT[i][0]), slow: scale(pace, PACE_PCT[i][1]) };
        if (i === 0) zone.pace = { fast: null, slow: scale(pace, PACE_PCT[0][0]) };
      }
      return zone;
    });
  }

  // « 4:30 » -> 270 ; chaîne vide -> null ; format illisible -> NaN.
  function parsePace(text) {
    var value = String(text === undefined || text === null ? '' : text).trim();
    if (!value) return null;
    var match = /^(\d{1,2})\s*[:'’hm]\s*([0-5]\d)$/.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  }

  function formatPace(seconds) {
    var s = seconds % 60;
    return Math.floor(seconds / 60) + ':' + (s < 10 ? '0' : '') + s;
  }

  function formatRange(range, unit) {
    if (range.min === null) return '< ' + range.max + ' ' + unit;
    return range.min + '-' + range.max + ' ' + unit;
  }

  function formatPaceRange(range) {
    if (range.fast === null) return 'plus lent que ' + formatPace(range.slow) + ' /km';
    return formatPace(range.fast) + '-' + formatPace(range.slow) + ' /km';
  }

  function describe(zones, sport, zoneId) {
    var zone = (zones || []).filter(function (z) { return z.id === zoneId; })[0];
    if (!zone) return '';
    var parts = [];
    if (sport === 'velo' && zone.power) parts.push(formatRange(zone.power, 'W'));
    if (sport === 'trail' && zone.pace) parts.push(formatPaceRange(zone.pace));
    if (zone.fc) parts.push(formatRange(zone.fc, 'bpm'));
    return parts.join(' · ');
  }

  var SportZones = {
    compute: compute,
    describe: describe,
    parsePace: parsePace,
    formatPace: formatPace,
    formatRange: formatRange,
    formatPaceRange: formatPaceRange
  };
  root.SportZones = SportZones;
  if (typeof module !== 'undefined' && module.exports) module.exports = SportZones;
})(typeof window !== 'undefined' ? window : globalThis);
