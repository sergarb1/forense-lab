/* Validación estática de los datos de las prácticas (sin navegador).

   Comprueba lo que un test de navegador no ve: que cada práctica exista,
   que cada regla de corrección apunte a un valor real (si no, el reto sería
   imposible), que las plantillas {{…}} de las soluciones se resuelvan y que
   el service worker tenga en caché todos los ficheros del sitio.

   Uso: node build/test_data.mjs
*/
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "site");
const read = (rel) => fs.readFileSync(path.join(SITE, rel), "utf8");
const readJson = (rel) => JSON.parse(read(rel));

let failures = 0;
const fail = (msg) => { failures++; console.log("  ✗ " + msg); };
const ok = (msg) => console.log("  ✓ " + msg);

/* --- cargamos el motor de corrección REAL de la web -------------------- */
globalThis.window = {};
await import(path.join(SITE, "js/util.js"));
await import(path.join(SITE, "js/checks.js"));
const { checks, util } = window.FL;

const TPL = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;
const templatePaths = (text) => {
  const found = [];
  String(text == null ? "" : text).replace(TPL, (_, p) => { found.push(p); return _; });
  return found;
};

/* --- catálogo ---------------------------------------------------------- */
console.log("\ncatálogo");
const catalog = readJson("data/catalog.json");
if (!Array.isArray(catalog.practices) || !catalog.practices.length) {
  fail("data/catalog.json no lista prácticas");
}
ok(`${catalog.practices.length} prácticas: ${catalog.practices.join(", ")}`);

const seen = new Set();
for (const id of catalog.practices) {
  console.log(`\n${id}`);

  if (seen.has(id)) fail(`id duplicado en el catálogo: ${id}`);
  seen.add(id);

  const files = {
    practice: `data/practices/${id}.json`,
    case: `data/cases/${id}.json`,
    initrd: `assets/initrd-${id}.img`,
  };
  for (const [kind, rel] of Object.entries(files)) {
    if (!fs.existsSync(path.join(SITE, rel))) fail(`falta ${kind}: site/${rel}`);
  }
  if (!fs.existsSync(path.join(SITE, files.practice))) continue;

  const practice = readJson(files.practice);
  const caseData = fs.existsSync(path.join(SITE, files.case))
    ? readJson(files.case) : {};
  const ctx = Object.assign({}, caseData, { practice });

  if (practice.id !== id) fail(`practice.id (${practice.id}) != id del catálogo (${id})`);
  for (const field of ["title", "subtitle", "hostname", "summary", "intro", "category", "level", "icon"]) {
    if (!practice[field]) fail(`falta el campo "${field}"`);
  }
  if (!Array.isArray(practice.tips) || practice.tips.length < 3) {
    fail(`"tips": se esperaban 3+ trucos y hay ${Array.isArray(practice.tips) ? practice.tips.length : 0}`);
  }
  if (!Array.isArray(practice.quick) || !practice.quick.length) fail("sin comandos rápidos");
  practice.quick?.forEach((q, i) => {
    if (!q.label || !q.cmd) fail(`quick[${i}] incompleto (label/cmd)`);
  });

  // Plantillas de nivel de práctica (mensaje final y trucos)
  for (const [where, text] of [["doneMessage", practice.doneMessage],
    ...(practice.tips || []).map((t, i) => [`tips[${i}]`, t])]) {
    for (const p of templatePaths(text)) {
      if (util.getPath(ctx, p) === undefined) {
        fail(`{{${p}}} de "${where}" no resuelve (¿falta en cases/${id}.json?)`);
      }
    }
  }

  const challenges = practice.challenges || [];
  if (!challenges.length) fail("la práctica no tiene retos");

  for (const challenge of challenges) {
    const label = `reto "${challenge.key}"`;
    if (!challenge.key || !challenge.title) { fail(`${label} sin key/título`); continue; }
    if (!Array.isArray(challenge.fields) || !challenge.fields.length) {
      fail(`${label} sin campos`);
      continue;
    }

    // Pistas progresivas: 2+ niveles, textos no vacíos
    if (!Array.isArray(challenge.hints) || challenge.hints.length < 2 ||
        challenge.hints.some((h) => typeof h !== "string" || !h.trim())) {
      fail(`${label}: se esperan 2+ pistas en "hints" (texto no vacío)`);
    }

    // Plantillas de enunciado, pistas y solución
    const texts = [["title", challenge.title], ["desc", challenge.desc],
      ["hint", challenge.hint], ["solution", challenge.solution],
      ...(challenge.hints || []).map((h, i) => [`hints[${i}]`, h])];
    for (const [part, text] of texts) {
      for (const p of templatePaths(text)) {
        if (util.getPath(ctx, p) === undefined) {
          fail(`${label}: {{${p}}} de "${part}" no resuelve (¿falta en cases/${id}.json?)`);
        }
      }
    }

    for (const field of challenge.fields) {
      const where = `${label} · campo "${field.name}"`;
      if (!field.name || !field.label) { fail(`${where} incompleto`); continue; }
      const spec = field.check;
      if (!spec) { fail(`${where} sin regla "check"`); continue; }

      const types = ["eq", "contains", "regex"];
      if (!types.includes(spec.type || "eq")) {
        fail(`${where}: tipo desconocido "${spec.type}"`);
        continue;
      }
      if (spec.type === "eq" && spec.path == null && spec.value == null) {
        fail(`${where}: "eq" sin path ni value`);
        continue;
      }
      if (spec.type === "regex" && !spec.pattern && spec.path == null) {
        fail(`${where}: "regex" sin pattern ni path`);
        continue;
      }
      if (spec.path && util.getPath(ctx, spec.path) === undefined) {
        fail(`${where}: path "${spec.path}" no existe en la verdad del terreno`);
        continue;
      }
      for (const t of spec.transforms || []) {
        if (!checks.TRANSFORMS[t]) fail(`${where}: transform desconocido "${t}"`);
      }

      // Opciones tocables: debe haber una sola que pase la corrección.
      const expValue = spec.path ? util.getPath(ctx, spec.path) : spec.value;
      if (field.options !== undefined) {
        if (!Array.isArray(field.options) || field.options.length < 2) {
          fail(`${where}: "options" debe ser una lista con 2+ opciones`);
        } else {
          const optValues = field.options.map((o) =>
            typeof o === "object" ? String(o.value) : String(o));
          if (new Set(optValues).size !== optValues.length) {
            fail(`${where}: opciones duplicadas`);
          }
          field.options.forEach((o) => {
            if (typeof o === "object" && (!o.value || !o.label)) {
              fail(`${where}: opción de objeto sin value/label`);
            }
          });
          const passing = optValues.filter((v) => checks.checkField(spec, v, ctx));
          if (passing.length !== 1) {
            fail(`${where}: ${passing.length} opciones pasan la corrección (debe ser exactamente 1)`);
          }
          if (expValue != null && !optValues.includes(String(expValue))) {
            fail(`${where}: la respuesta correcta (${expValue}) no está entre las opciones`);
          }
        }
      }

      // El valor correcto debe pasar… y uno absurdo no.
      const expected = spec.path ? util.getPath(ctx, spec.path) : spec.value;
      if (expected != null) {
        if (!checks.checkField(spec, String(expected), ctx)) {
          fail(`${where}: la respuesta correcta (${expected}) NO pasa la corrección`);
        }
      }
      if (checks.checkField(spec, "respuesta-que-no-es", ctx)) {
        fail(`${where}: una respuesta absurda SÍ pasa la corrección`);
      }
    }
  }
  ok(`${challenges.length} retos y ${practice.quick.length} comandos rápidos correctos`);
}

/* --- el service worker debe cubrir todo el sitio ----------------------- */
console.log("\nservice worker");
const sw = read("sw.js");
const cached = new Set([...sw.matchAll(/^\s*"([^"]+)",$/gm)].map((m) => m[1]));

function walk(dir, base = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else if (rel !== "sw.js") out.push(rel);
  }
  return out;
}

const onDisk = walk(SITE);
const missing = onDisk.filter((f) => !cached.has(f));
const ghosts = [...cached].filter((f) => f !== "./" && !onDisk.includes(f));

if (missing.length) fail(`no cacheados en sw.js: ${missing.join(", ")}`);
else ok(`${onDisk.length + 1} entradas en caché, ninguna faltante`);
if (ghosts.length) fail(`sw.js cachea ficheros inexistentes: ${ghosts.join(", ")}`);

console.log(failures ? `\n${failures} fallo(s)` : "\nTODO CORRECTO");
process.exit(failures ? 1 : 0);
