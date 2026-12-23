/* ForenseLab: terminal real (v86) + retos forenses.
   La VM es un Linux de verdad; los comandos se envían a la consola serie.
   Los retos se corrigen comparando la evidencia del alumno con el caso. */
"use strict";

const $ = (sel) => document.querySelector(sel);
const termEl = $("#terminal");
const inputEl = $("#cmd-input");
const sendBtn = $("#send-btn");
const bootOverlay = $("#boot-overlay");
const bootDetail = $("#boot-detail");
const bootState = $("#boot-state");
const layout = document.querySelector(".layout");
const panel = $("#challenges");
const panelBody = $("#panel-body");
const progressChip = $("#progress-chip");

const STORAGE_KEY = "forenselab-srv-prod-01-v1";
const PROMPT_RE = /alumno@srv-prod-01:[^\n]*\$ $/;
const EMBED = window.__FORENSE_EMBEDDED__ || null;

function b64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

let emulator = null;
let booted = false;
let termText = "";
let escState = 0; // 0 normal, 1 tras ESC, 2 dentro de CSI
let caseData = null;
let history = [];
let histIdx = -1;

const state = loadState();

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return { solved: s.solved || {}, values: s.values || {}, seenIntro: !!s.seenIntro };
  } catch (_) {
    return { solved: {}, values: {}, seenIntro: false };
  }
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
}

/* ---------------- Terminal ---------------- */

function scrollTerm(force) {
  const nearBottom = termEl.scrollHeight - termEl.scrollTop - termEl.clientHeight < 120;
  if (force || nearBottom) termEl.scrollTop = termEl.scrollHeight;
}

function renderTerm() {
  termEl.textContent = termText;
  scrollTerm(false);
}

function feedChar(ch) {
  // Descartar secuencias ANSI (colores, cursor) para mostrar texto limpio.
  if (escState === 1) {
    if (ch === "[") { escState = 2; return; }
    escState = 0;
    return;
  }
  if (escState === 2) {
    const c = ch.charCodeAt(0);
    if (c >= 0x40 && c <= 0x7e) escState = 0;
    return;
  }
  if (ch === "\x1b") { escState = 1; return; }
  if (ch === "\r") return;
  if (ch === "\b") { termText = termText.slice(0, -1); return; }
  if (ch === "\u0000" || ch === "\u0007") return;
  termText += ch;
  if (termText.length > 120000) termText = termText.slice(-100000);
}

function onSerialByte(byte) {
  feedChar(String.fromCharCode(byte));
  // Render ligero: agrupar con requestAnimationFrame
  if (!onSerialByte.raf) {
    onSerialByte.raf = requestAnimationFrame(() => {
      onSerialByte.raf = 0;
      renderTerm();
    });
  }
  if (!booted && PROMPT_RE.test(termText.slice(-160))) onBootReady();
}

function onBootReady() {
  booted = true;
  bootOverlay.hidden = true;
  bootState.textContent = "en línea";
  bootState.classList.add("ok");
  inputEl.disabled = false;
  sendBtn.disabled = false;
  updateUi();
  if (!state.seenIntro && isMobile()) openPanel();
  else if (!isMobile()) inputEl.focus();
}

function sendCommand(cmd) {
  if (!emulator || !booted) return;
  const clean = cmd.replace(/[\r\n]+/g, " ").trim();
  if (!clean) return;
  scrollTerm(true);
  emulator.serial0_send(clean + "\n");
  history.push(clean);
  histIdx = history.length;
}

async function startVm() {
  if (typeof V86 === "undefined") {
    bootDetail.textContent = "No se pudo cargar el emulador (libv86.js).";
    return;
  }
  try {
    let opts;
    if (EMBED) {
      const a = EMBED.assets;
      const wasmBytes = new Uint8Array(b64ToArrayBuffer(a.wasm));
      opts = {
        wasm_fn: (imports) => WebAssembly.instantiate(wasmBytes, imports).then((r) => r.instance.exports),
        bios: { buffer: b64ToArrayBuffer(a.bios) },
        vga_bios: { buffer: b64ToArrayBuffer(a.vga_bios) },
        bzimage: { buffer: b64ToArrayBuffer(a.bzimage) },
        initrd: { buffer: b64ToArrayBuffer(a.initrd) },
      };
    } else {
      opts = {
        wasm_path: "assets/v86.wasm",
        bios: { url: "assets/seabios.bin" },
        vga_bios: { url: "assets/vgabios.bin" },
        bzimage: { url: "assets/vmlinuz-virt" },
        initrd: { url: "assets/initrd.img" },
      };
    }
    emulator = new V86(Object.assign(opts, {
      memory_size: 128 * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      cmdline: "console=ttyS0 quiet loglevel=3 mitigations=off noapic nolapic",
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      disable_speaker: true,
    }));
    emulator.add_listener("serial0-output-byte", onSerialByte);
    bootDetail.textContent = "Cargando kernel e initramfs (~15 MB)…";
  } catch (e) {
    console.error(e && e.stack || e);
    bootDetail.textContent = "Error al arrancar la VM: " + (e && e.message ? e.message : e);
  }
}

/* ---------------- Retos ---------------- */

const RETOS = [
  {
    key: "borrado",
    title: "1 · ¿Quién borró NoBorrar?",
    tag: "Pérdida de datos",
    desc: "La carpeta <code>/opt/datos_criticos/NoBorrar</code> desapareció. Saca del log real el usuario, la hora, la IP de origen y el comando exacto.",
    fields: [
      { name: "usuario", label: "Usuario que ejecutó el borrado", placeholder: "nombre.apellido" },
      { name: "hora", label: "Hora del borrado (HH:MM:SS)", placeholder: "00:00:00" },
      { name: "ip", label: "IP de origen de la conexión SSH", placeholder: "192.168.…" },
      { name: "comando", label: "Comando ejecutado con sudo", placeholder: "sudo …" },
    ],
    hint: "Busca una línea de <code>sudo</code> con <code>COMMAND=/usr/bin/rm -rf</code> en <code>/var/log/auth.log</code>. La IP está en la línea <code>Accepted … for carlos.ruiz</code> de <code>sshd</code>.",
    check(v) {
      const errors = [];
      if (norm(v.usuario) !== "carlos.ruiz") errors.push("usuario");
      if (extractTime(v.hora) !== "10:14:37") errors.push("hora");
      if (norm(v.ip) !== "192.168.56.101") errors.push("ip");
      const cmd = norm(v.comando).replace(/^sudo\s+/, "").replace(/\/usr\/bin\//g, "");
      if (!/^rm\s+-rf\s+\/opt\/datos_criticos\/noborrar$/.test(cmd)) errors.push("comando");
      return errors;
    },
    solution: `<strong>carlos.ruiz</strong> borró <code>/opt/datos_criticos/NoBorrar</code> a las <strong>10:14:37</strong> desde <strong>192.168.56.101</strong> con <code>sudo rm -rf /opt/datos_criticos/NoBorrar</code>. Prueba: la línea <code>sudo: carlos.ruiz : TTY=pts/0 … COMMAND=/usr/bin/rm -rf …</code> en <code>auth.log</code>, la conexión SSH previa desde esa IP y su <code>.bash_history</code>.`,
  },
  {
    key: "apagados",
    title: "2 · Caídas y apagado ordenado",
    tag: "Alta disponibilidad",
    desc: "Hubo dos cortes abruptos y un reinicio limpio. Indica quién tenía sesión SSH abierta en cada corte y quién hizo el apagado ordenado (autor y hora).",
    fields: [
      { name: "corte1_usuario", label: "Sesión abierta en el corte abrupto 1", placeholder: "usuario" },
      { name: "ordenado_usuario", label: "Usuario que hizo el apagado ordenado", placeholder: "usuario" },
      { name: "ordenado_hora", label: "Hora del comando de reinicio (HH:MM:SS)", placeholder: "00:00:00" },
      { name: "corte2_usuario", label: "Sesión abierta en el corte abrupto 2", placeholder: "usuario" },
    ],
    hint: "Un apagado limpio deja <code>Shutting down</code> en <code>syslog</code> y <code>session closed</code> en <code>auth.log</code>. Tras un corte abrupto no hay esas líneas y la sesión SSH queda abierta. Compara los bloques <code>Startup finished</code> con lo anterior.",
    check(v) {
      const errors = [];
      if (norm(v.corte1_usuario) !== "david.lopez") errors.push("corte1_usuario");
      if (norm(v.ordenado_usuario) !== "ana.gomez") errors.push("ordenado_usuario");
      if (extractTime(v.ordenado_hora) !== "12:38:22") errors.push("ordenado_hora");
      if (norm(v.corte2_usuario) !== "elena.martinez") errors.push("corte2_usuario");
      return errors;
    },
    solution: `<strong>david.lopez</strong> tenía sesión abierta en el corte abrupto 1 (12:26:45) y <strong>elena.martinez</strong> en el corte 2 (12:47:19): sus sesiones no tienen <code>session closed</code> y no hay líneas de apagado previas al siguiente arranque. <strong>ana.gomez</strong> reinició de forma ordenada a las <strong>12:38:22</strong> con <code>sudo systemctl reboot</code> (después aparecen <code>Shutting down</code> y <code>Rebooting</code> en <code>syslog</code>).`,
  },
  {
    key: "custodia",
    title: "3 · Cadena de custodia",
    tag: "Integridad",
    desc: "Calcula la huella SHA-256 del log original <code>/var/log/auth.log</code> y pégala para demostrar que la evidencia no se ha alterado.",
    fields: [
      { name: "hash", label: "SHA-256 de /var/log/auth.log", placeholder: "64 caracteres hex" },
    ],
    hint: "Ejecuta <code>sha256sum /var/log/auth.log</code>. Copia el hash (o la línea completa).",
    check(v) {
      return extractHash(v.hash) === caseData.hashes["auth.log"] ? [] : ["hash"];
    },
    solution: "",
  },
];

function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
function extractTime(s) {
  const m = String(s || "").match(/\b(\d{1,2}:\d{2}:\d{2})\b/);
  if (!m) return "";
  return m[1].padStart(8, "0");
}
function extractHash(s) {
  const m = String(s || "").toLowerCase().match(/\b[a-f0-9]{64}\b/);
  return m ? m[0] : "";
}

function renderPanel() {
  if (!caseData) return;
  RETOS[2].solution = `El hash real de <code>/var/log/auth.log</code> es <code>${caseData.hashes["auth.log"]}</code>. Se obtiene con <code>sha256sum /var/log/auth.log</code>; si cambia un solo byte, el hash cambia por completo.`;

  const solvedCount = RETOS.filter((r) => state.solved[r.key]).length;
  const all = solvedCount === RETOS.length;
  let html = `
    <div class="intro">
      <p><strong>Caso:</strong> servidor <code>srv-prod-01</code>, 15/12/2026. Investiga con comandos reales en el terminal y escribe la evidencia que encuentres. No es un test: las respuestas salen de los archivos del Linux de la VM.</p>
      <p><strong>Regla forense:</strong> no edites ni borres los logs. Solo lectura.</p>
      ${isMobile() && !state.seenIntro ? '<p><button type="button" class="btn btn-brand" id="start-btn">Empezar en el terminal</button></p>' : ""}
    </div>
    ${all ? '<div class="feedback ok"><strong>Caso resuelto.</strong> Has identificado al autor del borrado, las caídas y la huella de la evidencia.</div>' : ""}
  `;
  for (let i = 0; i < RETOS.length; i++) {
    const r = RETOS[i];
    const solved = !!state.solved[r.key];
    const vals = state.values[r.key] || {};
    html += `<section class="reto ${solved ? "solved" : ""}" data-reto="${r.key}">
      <div class="reto-head">
        <span class="reto-num">${solved ? "✓" : i + 1}</span>
        <h3>${r.title}</h3>
        <span class="reto-tag">${solved ? "Resuelto" : r.tag}</span>
      </div>
      <p class="reto-desc">${r.desc}</p>
      <div class="reto-fields">
        ${r.fields.map((f) => `<div class="field">
          <label for="${r.key}-${f.name}">${f.label}</label>
          <input id="${r.key}-${f.name}" data-reto="${r.key}" data-field="${f.name}" value="${escapeAttr(vals[f.name] || "")}" placeholder="${escapeAttr(f.placeholder)}" autocapitalize="off" autocorrect="off" spellcheck="false" ${solved ? "disabled" : ""}>
        </div>`).join("")}
      </div>
      <div class="reto-actions">
        <button type="button" class="btn btn-check" data-check="${r.key}" ${solved ? "hidden" : ""}>Comprobar</button>
        <button type="button" class="btn btn-hint" data-hint="${r.key}">Pista</button>
      </div>
      <div class="feedback info" id="hint-${r.key}" hidden>${r.hint}</div>
      <div class="feedback ${solved ? "ok" : ""}" id="fb-${r.key}" ${solved ? "" : "hidden"}>${solved ? "Correcto. " + r.solution : ""}</div>
    </section>`;
  }
  html += `<div class="reset-row"><button type="button" class="link-btn" id="reset-btn">Reiniciar progreso</button></div>`;
  panelBody.innerHTML = html;

  const startBtn = $("#start-btn");
  if (startBtn) startBtn.addEventListener("click", () => {
    state.seenIntro = true; saveState(); closePanel();
  });
  panelBody.querySelectorAll("input[data-reto]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const k = inp.dataset.reto, f = inp.dataset.field;
      state.values[k] = state.values[k] || {};
      state.values[k][f] = inp.value;
      saveState();
      inp.classList.remove("wrong", "right");
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); checkReto(inp.dataset.reto); }
    });
  });
  panelBody.querySelectorAll("[data-check]").forEach((b) => b.addEventListener("click", () => checkReto(b.dataset.check)));
  panelBody.querySelectorAll("[data-hint]").forEach((b) => b.addEventListener("click", () => {
    const el = $("#hint-" + b.dataset.hint);
    el.hidden = !el.hidden;
  }));
  $("#reset-btn").addEventListener("click", () => {
    if (!confirm("¿Borrar los retos resueltos y las respuestas guardadas?")) return;
    state.solved = {}; state.values = {};
    saveState(); renderPanel(); updateUi();
  });
}

function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function checkReto(key) {
  if (!caseData || state.solved[key]) return;
  const reto = RETOS.find((r) => r.key === key);
  const section = panelBody.querySelector(`.reto[data-reto="${key}"]`);
  const values = {};
  reto.fields.forEach((f) => {
    const inp = section.querySelector(`input[data-field="${f.name}"]`);
    values[f.name] = inp.value;
  });
  if (reto.fields.some((f) => !values[f.name].trim())) {
    const fb = $("#fb-" + key);
    fb.className = "feedback info";
    fb.hidden = false;
    fb.textContent = "Completa todos los campos con datos sacados del log.";
    return;
  }
  const errors = reto.check(values);
  const fb = $("#fb-" + key);
  reto.fields.forEach((f) => {
    const inp = section.querySelector(`input[data-field="${f.name}"]`);
    inp.classList.toggle("wrong", errors.includes(f.name));
    inp.classList.toggle("right", !errors.includes(f.name));
  });
  if (errors.length === 0) {
    state.solved[key] = true;
    saveState();
    // Re-render completo para mostrar estado resuelto y solución
    renderPanel();
    updateUi();
    const newFb = $("#fb-" + key);
    if (newFb) newFb.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else {
    const labels = reto.fields.filter((f) => errors.includes(f.name)).map((f) => f.label.toLowerCase());
    fb.className = "feedback bad";
    fb.hidden = false;
    fb.innerHTML = `Revisa: <strong>${labels.join("</strong>, <strong>")}</strong>. Vuelve al log; los datos no coinciden.`;
  }
}

function updateUi() {
  if (!caseData) return;
  const n = RETOS.filter((r) => state.solved[r.key]).length;
  progressChip.textContent = `${n} / ${RETOS.length}`;
  progressChip.classList.toggle("done", n === RETOS.length);
  bootState.classList.toggle("ok", booted);
}

/* ---------------- Panel móvil / escritorio ---------------- */

function isMobile() { return window.matchMedia("(max-width: 980px)").matches; }
function openPanel() { layout.classList.add("panel-open"); }
function closePanel() { layout.classList.remove("panel-open"); }

/* ---------------- Arranque ---------------- */

const QUICK_CMDS = [
  ["ls /var/log", "ls -la /var/log"],
  ["Buscar NoBorrar", 'grep -i "noborrar" /var/log/auth.log'],
  ["Apagados y arranques", 'grep -iE "shutdown|reboot|Startup finished" /var/log/syslog'],
  ["Sesiones SSH", 'grep -i "sshd\\[" /var/log/auth.log | tail -30'],
  ["Historial carlos", "cat /home/carlos.ruiz/.bash_history"],
  ["Hash auth.log", "sha256sum /var/log/auth.log"],
  ["Ayuda", "cat /etc/motd"],
];

function initQuick() {
  const q = $("#quick");
  QUICK_CMDS.forEach(([label, cmd]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.title = cmd;
    b.addEventListener("click", () => sendCommand(cmd));
    q.appendChild(b);
  });
}

async function init() {
  initQuick();
  $("#cmd-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = inputEl.value;
    if (!v.trim()) return;
    sendCommand(v);
    inputEl.value = "";
  });
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (histIdx > 0) { histIdx--; inputEl.value = history[histIdx]; }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx < history.length - 1) { histIdx++; inputEl.value = history[histIdx]; }
      else { histIdx = history.length; inputEl.value = ""; }
    }
  });

  $("#open-challenges").addEventListener("click", openPanel);
  $("#close-challenges").addEventListener("click", closePanel);
  $("#backdrop").addEventListener("click", closePanel);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });

  if (!isMobile()) { layout.classList.add("panel-open"); }

  try {
    if (EMBED && EMBED.case) {
      caseData = EMBED.case;
    } else {
      const res = await fetch("data/case.json");
      caseData = await res.json();
    }
    renderPanel();
    updateUi();
  } catch (e) {
    console.error(e);
    bootDetail.textContent = "No se pudo cargar el caso (data/case.json).";
  }

  // PWA: instalar y guardar en caché (solo cuando se sirve por HTTP/S)
  setupPwa();

  // Si la VM tarda, dar feedback textual
  setTimeout(() => {
    if (!booted) bootDetail.textContent = "Terminando de arrancar Linux… (la primera vez puede tardar ~10 s)";
  }, 8000);
  setTimeout(() => {
    if (!booted) bootDetail.textContent = "Sigue arrancando. Recarga la página si tarda demasiado.";
  }, 25000);

  startVm();
}

function setupPwa() {
  const httpish = /^https?:$/.test(location.protocol);
  if (!httpish || EMBED) return;
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  let deferred = null;
  const btn = $("#install-btn");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener("click", async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (_) {}
    deferred = null;
    btn.hidden = true;
  });
  window.addEventListener("appinstalled", () => { btn.hidden = true; });
}

document.addEventListener("DOMContentLoaded", init);
