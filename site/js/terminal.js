/* Consola serie: convierte los bytes de la VM en texto visible.

   Filtra las secuencias ANSI (colores, cursor) para que en el móvil se lea
   limpio, mantiene el búfer recortado y gestiona el historial de comandos
   con las flechas. No sabe nada del caso: solo pinta y envía. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;

  let termEl = null;
  let text = "";
  let escState = 0;          // 0 normal · 1 tras ESC · 2 dentro de CSI
  let history = [];
  let histIdx = -1;
  let promptRe = null;
  let ready = false;
  let onReady = null;
  let raf = 0;

  const MAX_CHARS = 120000;
  const KEEP_CHARS = 100000;

  function scroll(force) {
    if (!termEl) return;
    const nearBottom =
      termEl.scrollHeight - termEl.scrollTop - termEl.clientHeight < 120;
    if (force || nearBottom) termEl.scrollTop = termEl.scrollHeight;
  }

  function render() {
    termEl.textContent = text;
    scroll(false);
  }

  function feedChar(ch) {
    if (escState === 1) {                 // tras \x1b
      if (ch === "[") { escState = 2; return; }
      escState = 0;
      return;
    }
    if (escState === 2) {                 // dentro de una secuencia CSI
      const code = ch.charCodeAt(0);
      if (code >= 0x40 && code <= 0x7e) escState = 0;
      return;
    }
    if (ch === "\x1b") { escState = 1; return; }
    if (ch === "\r") return;
    if (ch === "\b") { text = text.slice(0, -1); return; }
    if (ch === "\u0000" || ch === "\u0007") return;
    text += ch;
    if (text.length > MAX_CHARS) text = text.slice(-KEEP_CHARS);
  }

  /** Un byte de la consola serie. Se renderiza agrupado por frame. */
  function feed(byte) {
    feedChar(String.fromCharCode(byte));
    if (!raf) {
      raf = requestAnimationFrame(() => {
        raf = 0;
        render();
      });
    }
    if (!ready && promptRe && promptRe.test(text.slice(-160))) {
      ready = true;
      if (onReady) onReady();
    }
  }

  /** Envía un comando a la VM (nunca multilínea: la consola es una sola). */
  function send(cmd) {
    if (!ready || !FL.vm.isReady()) return;
    const clean = String(cmd == null ? "" : cmd).replace(/[\r\n]+/g, " ").trim();
    if (!clean) return;
    scroll(true);
    FL.vm.send(clean);
    history.push(clean);
    histIdx = history.length;
  }

  function bindForm(form, input) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = input.value;
      if (!value.trim()) return;
      send(value);
      input.value = "";
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (histIdx > 0) {
          histIdx--;
          input.value = history[histIdx];
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (histIdx < history.length - 1) {
          histIdx++;
          input.value = history[histIdx];
        } else {
          histIdx = history.length;
          input.value = "";
        }
      }
    });
  }

  function enableInput() {
    U.$("#cmd-input").disabled = false;
    U.$("#send-btn").disabled = false;
  }

  function init(opts) {
    termEl = U.$(opts.el || "#terminal");
    promptRe = opts.promptRe;
    onReady = opts.onReady;
    bindForm(U.$("#cmd-form"), U.$("#cmd-input"));
  }

  FL.terminal = {
    init, feed, send, enableInput,
    scrollToEnd: () => scroll(true),
    isReady: () => ready,
  };

})(window.FL);
