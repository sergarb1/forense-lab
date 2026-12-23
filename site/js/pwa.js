/* PWA: guardar la app y la VM en caché para usarla sin conexión.

   El service worker solo se registra cuando se sirve por HTTP(S); el HTML
   único (ForenseLab.html) ya lleva todo dentro y no lo necesita. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;

  function setup() {
    const servedOverHttp = /^https?:$/.test(location.protocol);
    if (!servedOverHttp || FL.vm.isEmbedded()) return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    let deferred = null;
    const btn = U.$("#install-btn");

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferred = e;
      btn.hidden = false;
    });

    btn.addEventListener("click", async () => {
      if (!deferred) return;
      deferred.prompt();
      try { await deferred.userChoice; } catch (_) { /* cancelado */ }
      deferred = null;
      btn.hidden = true;
    });

    window.addEventListener("appinstalled", () => { btn.hidden = true; });
  }

  FL.pwa = { setup };

})(window.FL);
