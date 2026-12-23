/* Motor de corrección declarativo.

   Los retos viven en JSON (site/data/practices/<id>.json); aquí no hay
   reglas concretas de ningún caso, solo el intérprete. Un campo define:

     "check": { "type": "eq", "path": "answers.borrado.usuario",
                "transforms": ["lower"] }

   `path` apunta a la verdad del terreno (site/data/cases/<id>.json) y
   `transforms` normaliza lo que escribe el alumno antes de comparar.
   Para añadir una práctica nueva no hace falta tocar este fichero. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;

  /** drwxrwxrwx → 777 (ignora el tipo de fichero del principio).
      Si ya viene en octal (777, 0755) se devuelve tal cual, para poder
      comparar un valor escrito por el alumno con la respuesta. */
  function rwxToOctal(s) {
    const text = String(s).trim();
    if (/^0?[0-7]{3,4}$/.test(text)) return text.replace(/^0/, "");
    const m = text.match(/([rwxSts-]{9})\s*$/);
    if (!m) return "";
    const bits = m[1];
    let out = "";
    for (let i = 0; i < 9; i += 3) {
      let n = 0;
      if (bits[i] !== "-") n |= 4;
      if (bits[i + 1] !== "-") n |= 2;
      if (bits[i + 2] !== "-") n |= 1;
      out += String(n);
    }
    return out;
  }

  const TRANSFORMS = {
    lower: (v) => v.toLowerCase(),
    upper: (v) => v.toUpperCase(),
    collapse: (v) => v.replace(/\s+/g, " ").trim(),
    /** Primera hora con formato HH:MM:SS. */
    time: (v) => U.extractTime(v),
    /** Primera huella SHA-256. */
    hash: (v) => U.extractHash(v),
    /** Primer número entero del texto ("quedan 5" → "5"). */
    num: (v) => {
      const m = v.match(/\d+/);
      return m ? m[0] : "";
    },
    /** Quita el prefijo `sudo ` si el alumno lo escribe. */
    "strip-sudo": (v) => v.replace(/^\s*sudo\s+/i, ""),
    /** Quita /usr/bin/ o /bin/ inicial: `sudo /usr/bin/rm` → `rm`. */
    "strip-bin": (v) => v.replace(/^\/(?:usr\/)?(?:s?bin)\//, ""),
    /** /srv/x/ y // → /srv/x */
    path: (v) => v.replace(/\/{2,}/g, "/").replace(/\/+$/, "").trim(),
    /** drwxr-xr-x → 755, para responder permisos en formato texto. */
    perms: (v) => rwxToOctal(v),
  };

  function apply(value, transforms) {
    let out = String(value == null ? "" : value);
    (transforms || []).forEach((name) => {
      const fn = TRANSFORMS[name];
      if (fn) out = fn(out);
      else console.warn("[checks] transform desconocido:", name);
    });
    return out;
  }

  /**
   * @param {object} spec   el `check` del campo
   * @param {string} value  lo que ha escrito el alumno
   * @param {object} ctx    {answers, hashes, …} — la verdad del terreno
   * @returns {boolean}     true si la respuesta es correcta
   */
  function checkField(spec, value, ctx) {
    spec = spec || { type: "eq" };
    const got = apply(value, spec.transforms);
    const expected = spec.path ? U.getPath(ctx, spec.path) : spec.value;

    if (spec.type === "regex") {
      const pattern = spec.pattern != null ? spec.pattern
        : (expected != null ? String(expected) : "");
      if (!pattern) return false;
      try {
        return new RegExp(pattern).test(got);
      } catch (err) {
        console.error("[checks] regex inválida:", pattern, err);
        return false;
      }
    }
    if (expected == null) return false;
    const want = apply(expected, spec.transforms);
    if (spec.type === "contains") return got.indexOf(want) !== -1;
    return got === want;
  }

  FL.checks = { apply, checkField, TRANSFORMS, rwxToOctal };

})(window.FL);
