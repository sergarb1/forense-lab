/* Progreso del alumno en localStorage, una entrada por práctica.

   Así cambiar de escenario no borra lo hecho en el anterior, y cada
   práctica puede reiniciarse por separado. */
"use strict";
window.FL = window.FL || {};
(function (FL) {

  const PREFIX = "forenselab-";
  const SUFFIX = "-v1";

  function key(practiceId) {
    return PREFIX + practiceId + SUFFIX;
  }

  function load(practiceId) {
    try {
      const raw = JSON.parse(localStorage.getItem(key(practiceId)) || "{}");
      return {
        solved: raw.solved || {},
        values: raw.values || {},
        attempts: raw.attempts || {},
        seenIntro: !!raw.seenIntro,
      };
    } catch (_) {
      return { solved: {}, values: {}, attempts: {}, seenIntro: false };
    }
  }

  function save(practiceId, state) {
    try {
      localStorage.setItem(key(practiceId), JSON.stringify(state));
    } catch (_) {
      /* modo privado o cuota llena: el progreso no se guardará */
    }
  }

  function reset(practiceId) {
    const fresh = { solved: {}, values: {}, attempts: {}, seenIntro: false };
    save(practiceId, fresh);
    return fresh;
  }

  /** {done, total} para el chip del encabezado y para el selector. */
  function progress(practiceId, practice) {
    const state = load(practiceId);
    const list = (practice && practice.challenges) || [];
    const done = list.filter((c) => state.solved[c.key]).length;
    return { done, total: list.length };
  }

  FL.state = { key, load, save, reset, progress };

})(window.FL);
