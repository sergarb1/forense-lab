/* Arranque de ForenseLab: carga la práctica, pinta la interfaz y enciende la VM.

   El flujo es: catálogo → panel de retos → terminal → VM. Cada módulo hace
   una cosa; aquí solo se conectan. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;

  let practiceId = null;
  let state = null;

  /** alumno@srv-prod-01:~$  →  detecta cuándo ha terminado de arrancar. */
  function promptRe(hostname) {
    return new RegExp("alumno@" + U.escRe(hostname) + ":[^\\n]*\\$ $");
  }

  function applyChrome(practice) {
    document.title = "ForenseLab · " + (practice.shortTitle || practice.title || practiceId);
    U.$("#case-host").textContent = "· " + (practice.hostname || practiceId);
    U.$("#case-sub").textContent = practice.subtitle || "";
    U.$("#term-title").textContent =
      "alumno@" + (practice.hostname || "?") + " · consola serie real";
    U.$("#boot-host").textContent = practice.hostname || practiceId;
    U.$("#panel-title").textContent = practice.panelTitle || "Retos";
    U.$("#panel-sub").textContent = practice.panelSub || "";

    // Barra de práctica actual (toca para cambiar de escenario)
    U.$("#pb-icon").textContent = practice.icon || "🧪";
    U.$("#pb-cat").textContent = [practice.category, practice.level]
      .filter(Boolean).join(" · ") || "Práctica";
    U.$("#pb-title").textContent = practice.title || practiceId;
  }

  function renderQuick(practice) {
    const box = U.$("#quick");
    box.innerHTML = "";
    (practice.quick || []).forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = item.label;
      btn.title = item.cmd;
      btn.addEventListener("click", () => FL.terminal.send(item.cmd));
      box.appendChild(btn);
    });
  }

  function onBootReady() {
    FL.vm.setReady(true);
    FL.terminal.enableInput();
    U.$("#boot-overlay").hidden = true;
    const bootState = U.$("#boot-state");
    bootState.textContent = "en línea";
    bootState.classList.add("ok");
    FL.panel.updateUi();

    if (U.isMobile() && !state.seenIntro) FL.panel.open();
    else if (!U.isMobile()) U.$("#cmd-input").focus();
  }

  function wireChrome() {
    U.$("#open-challenges").addEventListener("click", () => {
      const layout = U.$(".layout");
      if (layout.classList.contains("panel-open")) FL.panel.close();
      else FL.panel.open();
    });
    U.$("#close-challenges").addEventListener("click", FL.panel.close);
    U.$("#backdrop").addEventListener("click", FL.panel.close);
    U.$("#practice-bar").addEventListener("click", FL.picker.open);
    U.$("#close-picker").addEventListener("click", FL.picker.close);

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (FL.picker.isOpen()) FL.picker.close();
      else FL.panel.close();
    });

    if (!U.isMobile()) FL.panel.open();
  }

  async function init() {
    try {
      const loaded = await FL.catalog.load();
      practiceId = loaded.id;
      state = FL.state.load(practiceId);

      FL.panel.setContext({
        practice: loaded.practice,
        caseData: loaded.caseData,
        state,
        practiceId,
      });

      applyChrome(loaded.practice);
      wireChrome();
      renderQuick(loaded.practice);
      FL.panel.render();
      FL.panel.updateUi();
      FL.pwa.setup();

      FL.terminal.init({ promptRe: promptRe(loaded.practice.hostname) , onReady: onBootReady });
    } catch (err) {
      console.error(err);
      U.$("#boot-detail").textContent =
        "No se pudo cargar la práctica (data/catalog.json o data/practices/).";
      return;
    }

    // Feedback mientras la VM tarda en arrancar
    setTimeout(() => {
      if (!FL.vm.isReady()) {
        U.$("#boot-detail").textContent =
          "Terminando de arrancar Linux… (la primera vez puede tardar ~10 s)";
      }
    }, 8000);
    setTimeout(() => {
      if (!FL.vm.isReady()) {
        U.$("#boot-detail").textContent =
          "Sigue arrancando. Recarga la página si tarda demasiado.";
      }
    }, 25000);

    FL.vm.start({
      practiceId,
      onStatus: (msg) => { U.$("#boot-detail").textContent = msg; },
    });
  }

  document.addEventListener("DOMContentLoaded", init);

})(window.FL);
