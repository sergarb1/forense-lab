/* Selector de prácticas: la lista de escenarios disponibles y su progreso. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;

  const overlay = () => U.$("#picker");
  const listEl = () => U.$("#picker-list");

  function render() {
    const items = FL.catalog.list();
    listEl().innerHTML = items.map((item) => {
      const p = item.practice;
      const complete = item.total > 0 && item.done === item.total;
      return `<button type="button" class="practice-card${item.active ? " active" : ""}" data-id="${U.escapeAttr(item.id)}">
        <span class="pc-head">
          <span class="pc-cat">${U.escapeAttr(p.category || "Práctica")}</span>
          <span class="pc-prog${complete ? " done" : ""}">${item.done} / ${item.total}</span>
        </span>
        <span class="pc-title">${U.escapeAttr(p.title || item.id)}</span>
        <span class="pc-meta">${U.escapeAttr([p.level, p.duration].filter(Boolean).join(" · "))}</span>
        <span class="pc-desc">${U.escapeHtml(p.summary || "")}</span>
      </button>`;
    }).join("");

    listEl().querySelectorAll("[data-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (FL.catalog.switchTo(id)) return;   // recarga con el nuevo escenario
        close();
      });
    });
  }

  function open() {
    render();
    overlay().hidden = false;
    const first = listEl().querySelector(".practice-card");
    if (first) first.focus();
  }

  function close() {
    overlay().hidden = true;
  }

  function isOpen() {
    return !overlay().hidden;
  }

  FL.picker = { open, close, isOpen, render };

})(window.FL);
