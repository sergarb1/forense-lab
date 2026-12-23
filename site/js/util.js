/* Utilidades compartidas: selectores, escape, normalización y rutas. */
"use strict";
window.FL = window.FL || {};
(function (FL) {

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.prototype.slice.call(document.querySelectorAll(sel));

  function escapeAttr(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/"/g, "&quot;")
      .replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /** Minúsculas + espacios colapsados: el comparador por defecto. */
  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim();
  }

  /** Extrae HH:MM:SS aunque el alumno escriba "a las 10:14:37 del jueves". */
  function extractTime(s) {
    const m = String(s == null ? "" : s).match(/\b(\d{1,2}:\d{2}:\d{2})\b/);
    if (!m) return "";
    return m[1].padStart(8, "0");
  }

  /** Extrae la primera huella SHA-256 (64 hex) del texto. */
  function extractHash(s) {
    const m = String(s == null ? "" : s).toLowerCase().match(/\b[a-f0-9]{64}\b/);
    return m ? m[0] : "";
  }

  function b64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function isMobile() {
    return window.matchMedia("(max-width: 980px)").matches;
  }

  /** Lee una ruta puntuada dentro de un objeto: getPath(ctx, "answers.a.b").

      Algunas claves llevan puntos de verdad ({"auth.log": …}), así que si la
      clave simple no existe se prueba a unir el resto de la ruta. */
  function getPath(obj, path) {
    if (!path) return undefined;
    const parts = String(path).split(".");
    let cur = obj;
    for (let i = 0; i < parts.length && cur != null;) {
      if (typeof cur !== "object") return undefined;
      if (Object.prototype.hasOwnProperty.call(cur, parts[i])) {
        cur = cur[parts[i]];
        i += 1;
        continue;
      }
      let consumed = 0;
      for (let n = parts.length - i; n >= 2; n--) {
        const candidate = parts.slice(i, i + n).join(".");
        if (Object.prototype.hasOwnProperty.call(cur, candidate)) {
          cur = cur[candidate];
          i += n;
          consumed = n;
          break;
        }
      }
      if (!consumed) return undefined;
    }
    return cur;
  }

  /** Sustituye {{answers.reto.campo}} por su valor. */
  function template(str, ctx) {
    return String(str == null ? "" : str).replace(
      /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g,
      (_, p) => {
        const v = getPath(ctx, p);
        return v == null ? "" : String(v);
      });
  }

  /** Escapa una cadena para usarla dentro de una RegExp. */
  function escRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  FL.util = {
    $, $$, escapeAttr, escapeHtml, norm, extractTime, extractHash,
    b64ToArrayBuffer, isMobile, getPath, template, escRe,
  };

})(window.FL);
