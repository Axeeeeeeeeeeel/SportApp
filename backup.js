/* Sauvegarde et restauration : fonctions pures, testées par test-backup.js.
   La clé API intervals.icu n'entre jamais dans un fichier exporté ni dans la copie de secours. */
(function (root) {
  'use strict';

  var KEY = 'sportapp.v2';
  var SAFETY = 'sportapp.v2.avant-restauration';
  var APP = 'sportapp';
  var FORMAT = 1;
  var MAX_CHARS = 10 * 1000 * 1000;
  var LISTS = ['customBricks', 'renfoTemplates', 'workouts', 'widgets', 'races', 'strengthLog', 'records'];
  var OBJECTS = ['settings', 'profile', 'week', 'intervals', 'preferences', 'customWeeks', 'history'];
  var BANNED = ['__proto__', 'constructor', 'prototype'];

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  // Copie sans clé API ni noms de propriétés piégés, à toute profondeur.
  function clean(value) {
    if (Array.isArray(value)) return value.map(clean);
    if (!isObject(value)) return value;
    var out = {};
    Object.keys(value).forEach(function (k) {
      if (BANNED.indexOf(k) !== -1) return;
      out[k] = k === 'apiKey' ? '' : clean(value[k]);
    });
    return out;
  }

  function create(state, now) {
    return { app: APP, format: FORMAT, exportedAt: (now || new Date()).toISOString(), data: clean(state) };
  }

  function filename(now) {
    var d = now || new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return 'sportapp-sauvegarde-' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json';
  }

  function check(data) {
    if (!isObject(data.settings) || !isObject(data.week)) return 'Il manque les réglages ou la semaine.';
    var bad = null;
    OBJECTS.forEach(function (k) {
      if (!bad && data[k] !== undefined && !isObject(data[k])) bad = k;
    });
    LISTS.forEach(function (k) {
      if (!bad && data[k] !== undefined && !(Array.isArray(data[k]) && data[k].every(isObject))) bad = k;
    });
    ['daily', 'bricks', 'done', 'sport', 'added'].forEach(function (k) {
      if (!bad && data.week[k] !== undefined && !isObject(data.week[k])) bad = 'week.' + k;
    });
    ['customWeeks', 'history'].forEach(function (k) {
      Object.keys(data[k] || {}).forEach(function (monday) {
        var w = data[k][monday];
        if (bad) return;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(monday) || !isObject(w)) bad = k;
        else if (w.days !== undefined && !(Array.isArray(w.days) && w.days.every(Array.isArray))) bad = k;
        else if (w.sessions !== undefined && !(Array.isArray(w.sessions) && w.sessions.every(isObject))) bad = k;
      });
    });
    if (!bad && data.injury !== undefined && data.injury !== null &&
      !(isObject(data.injury) && Array.isArray(data.injury.blocked))) bad = 'injury';
    var start = data.weekStart;
    if (!bad && start !== undefined && start !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(start)) bad = 'weekStart';
    return bad ? 'Contenu abîmé : « ' + bad + ' » n\'a pas la forme attendue.' : '';
  }

  function summary(data) {
    function count(k) { return (data[k] || []).length; }
    var name = data.profile || {};
    return {
      name: [name.firstName, name.lastName].filter(function (v) { return typeof v === 'string' && v; }).join(' '),
      races: count('races'),
      workouts: count('workouts'),
      strength: count('strengthLog'),
      widgets: count('widgets'),
      weeks: Object.keys(data.history || {}).length
    };
  }

  // -> { ok: true, data, exportedAt, summary } ou { ok: false, error }
  function parse(text) {
    function fail(message) { return { ok: false, error: message }; }
    if (typeof text !== 'string' || !text.trim()) return fail('Le fichier est vide.');
    if (text.length > MAX_CHARS) return fail('Fichier trop gros pour être une sauvegarde.');
    var file;
    try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { return fail('Ce fichier n\'est pas un JSON lisible (il est peut-être incomplet).'); }
    if (!isObject(file) || file.app !== APP) return fail('Ce fichier n\'est pas une sauvegarde de cette application.');
    if (file.format !== FORMAT) {
      return fail(file.format > FORMAT ? 'Sauvegarde d\'une version plus récente : mets d\'abord l\'application à jour.' : 'Format de sauvegarde inconnu.');
    }
    if (!isObject(file.data)) return fail('La sauvegarde ne contient aucune donnée.');
    var data = clean(file.data);
    var error = check(data);
    if (error) return fail(error);
    var date = new Date(file.exportedAt);
    return { ok: true, data: data, exportedAt: isNaN(date.getTime()) ? null : date, summary: summary(data) };
  }

  function read(storage, key) {
    try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; }
  }

  // La clé de cet appareil reste, avec l'identifiant qui va avec.
  function keepKey(data, current) {
    var mine = current && current.intervals;
    if (isObject(mine) && mine.apiKey) data.intervals = { athleteId: mine.athleteId || '', apiKey: mine.apiKey };
    return data;
  }

  // Met d'abord l'état actuel de côté ; sans cette copie, rien n'est écrasé.
  function restore(storage, data, current) {
    try {
      storage.setItem(SAFETY, JSON.stringify(create(current)));
    } catch (e) {
      return { ok: false, error: 'Impossible de faire la copie de secours (stockage plein ou bloqué) : rien n\'a été modifié.' };
    }
    try {
      storage.setItem(KEY, JSON.stringify(keepKey(clean(data), current)));
    } catch (e) {
      return { ok: false, error: 'Écriture impossible (stockage plein ou bloqué) : tes données n\'ont pas changé.' };
    }
    return { ok: true };
  }

  // Écriture sans copie de secours : réservée au remplacement d'une version que l'appareil n'a pas modifiée.
  function apply(storage, data, current) {
    try {
      storage.setItem(KEY, JSON.stringify(keepKey(clean(data), current)));
      return true;
    } catch (e) { return false; }
  }

  // La copie de secours, ou null si aucune n'est exploitable.
  function safety(storage) {
    var file = read(storage, SAFETY);
    if (!file) return null;
    var result = parse(JSON.stringify(file));
    return result.ok ? result : null;
  }

  var api = {
    KEY: KEY, SAFETY: SAFETY,
    create: create, filename: filename, parse: parse, restore: restore, apply: apply, safety: safety
  };
  root.Backup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
