/* Catálogo de prácticas: qué hay, cuál está activa y con qué datos.

   Cada práctica se define en dos ficheros generados/escritos a mano:
     data/practices/<id>.json  → enunciado, retos y comandos rápidos
     data/cases/<id>.json      → verdad del terreno (hashes y respuestas)

   El orden y los ids están en data/catalog.json. Añadir una práctica es
   añadir esos ficheros: no hay que tocar código. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;
  const S = FL.state;
  const EMBED = window.__FORENSE_EMBEDDED__ || null;

  let catalog = { version: 1, practices: [] };
  let practices = {};      // id → definición de la práctica
  let currentId = null;
  let currentCase = null;

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + " → HTTP " + res.status);
    return res.json();
  }

  /** Práctica activa: la del #hash si existe, si no la primera. */
  function pickId(ids) {
    const fromHash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    if (fromHash && ids.indexOf(fromHash) !== -1) return fromHash;
    return ids[0];
  }

  async function load() {
    if (EMBED) {
      catalog = EMBED.catalog;
      catalog.practices.forEach((id) => {
        practices[id] = EMBED.practices[id].practice;
      });
      currentId = pickId(catalog.practices);
      currentCase = EMBED.practices[currentId].case;
      return current();
    }

    catalog = await fetchJson("data/catalog.json");
    const ids = catalog.practices;
    const files = await Promise.all(
      ids.map((id) => fetchJson(`data/practices/${id}.json`)));
    files.forEach((practice, i) => { practices[ids[i]] = practice; });

    currentId = pickId(ids);
    currentCase = await fetchJson(`data/cases/${currentId}.json`);
    return current();
  }

  function current() {
    return { id: currentId, practice: practices[currentId], caseData: currentCase };
  }

  /** Resumen de todas las prácticas para el selector. */
  function list() {
    return catalog.practices.map((id) => {
      const practice = practices[id];
      const { done, total } = S.progress(id, practice);
      return { id, practice, done, total, active: id === currentId };
    });
  }

  /** Cambiar de escenario: cada práctica tiene su propia VM, así que
      recargamos con el nuevo #hash y arranca el initramfs correspondiente. */
  function switchTo(id) {
    if (id === currentId) return false;
    location.hash = id;
    location.reload();
    return true;
  }

  FL.catalog = { load, current, list, switchTo };

})(window.FL);
