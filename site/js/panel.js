/* Panel de retos: pinta los desafíos de la práctica activa y los corrige.

   No conoce ningún caso concreto: todo (títulos, campos, pistas, soluciones
   y reglas de corrección) llega del JSON de la práctica y de la verdad del
   terreno. Ver FL.checks para el formato de las reglas. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;
  const S = FL.state;
  const C = FL.checks;

  let ctx = null;   // {practice, caseData, state, practiceId}

  const body = () => U.$("#panel-body");

  /* ---------------------------------- panel móvil / escritorio ---------- */

  function open() {
    render();                       // repinta: el estado puede haber cambiado
    U.$(".layout").classList.add("panel-open");
    FL.terminal.scrollToEnd();      // la última salida queda visible arriba
  }
  function close() { U.$(".layout").classList.remove("panel-open"); }

  /* ------------------------------------------------- pintado ------------ */

  /** Un campo: opciones tocables si las trae (así no hace falta escribir
      nada en el móvil), o un input de texto como alternativa. */
  function fieldHtml(challenge, field, value, solved) {
    const opts = field.options;
    if (Array.isArray(opts) && opts.length) {
      const chips = opts.map((opt) => {
        const v = typeof opt === "object" ? String(opt.value) : String(opt);
        const label = typeof opt === "object" && opt.label ? opt.label : v;
        const sel = v === String(value);
        const long = v.length > 20 ? " mono" : "";
        const mark = sel ? (solved ? " sel right" : " sel") : "";
        return `<button type="button" class="opt${long}${mark}"
                  data-opt data-reto="${challenge.key}" data-field="${field.name}"
                  data-value="${U.escapeAttr(v)}" ${solved ? "disabled" : ""}
                  aria-pressed="${sel}">${U.escapeHtml(label)}</button>`;
      }).join("");
      return `<div class="field">
        <span class="flabel">${U.escapeHtml(field.label)}</span>
        <div class="opts" role="group" aria-label="${U.escapeAttr(field.label)}">${chips}</div>
      </div>`;
    }
    return `<div class="field">
      <label for="${challenge.key}-${field.name}">${U.escapeHtml(field.label)}</label>
      <input id="${challenge.key}-${field.name}"
             data-reto="${challenge.key}" data-field="${field.name}"
             value="${U.escapeAttr(value || "")}"
             placeholder="${U.escapeAttr(field.placeholder || "")}"
             autocapitalize="off" autocorrect="off" spellcheck="false"
             ${solved ? "disabled" : ""}>
    </div>`;
  }

  function render() {
    if (!ctx) return;
    const { practice, caseData, state } = ctx;
    const challenges = practice.challenges || [];
    const solvedCount = challenges.filter((c) => state.solved[c.key]).length;
    const all = challenges.length > 0 && solvedCount === challenges.length;
    const tpl = Object.assign({}, caseData, { practice });

    let html = `
      <div class="intro${state.seenIntro ? " compact" : ""}">
        ${practice.intro || ""}
        ${practice.rule ? `<p><strong>Regla:</strong> ${practice.rule}</p>` : ""}
        ${U.isMobile() && !state.seenIntro
          ? '<p><button type="button" class="btn btn-brand" id="start-btn">Empezar en el terminal</button></p>'
          : ""}
      </div>
      ${all ? `<div class="feedback ok"><strong>Práctica completada.</strong> ${U.template(practice.doneMessage || "", tpl)}</div>` : ""}
    `;

    challenges.forEach((challenge, index) => {
      const solved = !!state.solved[challenge.key];
      const values = state.values[challenge.key] || {};
      html += `<section class="reto ${solved ? "solved" : ""}" data-reto="${challenge.key}">
        <div class="reto-head">
          <span class="reto-num">${solved ? "✓" : index + 1}</span>
          <h3>${U.template(challenge.title, tpl)}</h3>
          <span class="reto-tag">${solved ? "Resuelto" : U.escapeAttr(challenge.tag || "")}</span>
        </div>
        <p class="reto-desc">${U.template(challenge.desc, tpl)}</p>
        <div class="reto-fields">
          ${(challenge.fields || []).map((field) =>
            fieldHtml(challenge, field, values[field.name] || "", solved)).join("")}
        </div>
        <div class="reto-actions">
          <button type="button" class="btn btn-check" data-check="${challenge.key}" ${solved ? "hidden" : ""}>Comprobar</button>
          <button type="button" class="btn btn-hint" data-hint="${challenge.key}">Pista</button>
        </div>
        <div class="feedback info" id="hint-${challenge.key}" hidden>${U.template(challenge.hint || "", tpl)}</div>
        <div class="feedback ${solved ? "ok" : ""}" id="fb-${challenge.key}" ${solved ? "" : "hidden"}>${solved ? "Correcto. " + U.template(challenge.solution || "", tpl) : ""}</div>
      </section>`;
    });

    html += `<div class="reset-row"><button type="button" class="link-btn" id="reset-btn">Reiniciar progreso</button></div>`;
    body().innerHTML = html;
    wireEvents();
    updateUi();
  }

  function wireEvents() {
    const { state, practiceId } = ctx;

    const startBtn = U.$("#start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        state.seenIntro = true;
        S.save(practiceId, state);
        render();          // el botón ya no debe aparecer
        close();
      });
    }

    body().querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.reto;
        if (state.solved[key]) return;
        state.values[key] = state.values[key] || {};
        state.values[key][btn.dataset.field] = btn.dataset.value;
        S.save(practiceId, state);

        const group = btn.closest(".opts");
        group.querySelectorAll(".opt").forEach((o) => {
          const on = o === btn;
          o.classList.toggle("sel", on);
          o.classList.remove("wrong", "right");
          o.setAttribute("aria-pressed", String(on));
        });
      });
    });

    body().querySelectorAll("input[data-reto]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.reto;
        state.values[key] = state.values[key] || {};
        state.values[key][input.dataset.field] = input.value;
        S.save(practiceId, state);
        input.classList.remove("wrong", "right");
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          check(input.dataset.reto);
        }
      });
    });

    body().querySelectorAll("[data-check]").forEach((btn) =>
      btn.addEventListener("click", () => check(btn.dataset.check)));

    body().querySelectorAll("[data-hint]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const el = U.$("#hint-" + btn.dataset.hint);
        el.hidden = !el.hidden;
      }));

    U.$("#reset-btn").addEventListener("click", () => {
      if (!confirm("¿Borrar los retos resueltos y las respuestas guardadas?")) return;
      ctx.state = S.reset(practiceId);
      render();
    });
  }

  /* ------------------------------------------------ comprobación -------- */

  function check(key) {
    if (!ctx) return;
    const { practice, caseData, state, practiceId } = ctx;
    const challenge = (practice.challenges || []).find((c) => c.key === key);
    if (!challenge || state.solved[key]) return;

    const section = body().querySelector(`.reto[data-reto="${key}"]`);
    const feedback = U.$("#fb-" + key);
    const saved = state.values[key] || {};
    const values = {};
    challenge.fields.forEach((field) => {
      const input = section.querySelector(`input[data-field="${field.name}"]`);
      values[field.name] = input ? input.value : (saved[field.name] || "");
    });

    const empty = challenge.fields.filter((f) => !String(values[f.name]).trim());
    if (empty.length) {
      feedback.className = "feedback info";
      feedback.hidden = false;
      feedback.textContent = "Completa todos los campos con datos sacados de la VM.";
      return;
    }

    const tpl = Object.assign({}, caseData, { practice });
    const wrong = challenge.fields.filter(
      (field) => !C.checkField(field.check, values[field.name], tpl));

    challenge.fields.forEach((field) => {
      const bad = wrong.some((f) => f.name === field.name);
      const input = section.querySelector(`input[data-field="${field.name}"]`);
      if (input) {
        input.classList.toggle("wrong", bad);
        input.classList.toggle("right", !bad);
      }
      section.querySelectorAll(`.opt[data-field="${field.name}"]`).forEach((o) => {
        o.classList.remove("wrong", "right");
        if (o.classList.contains("sel")) o.classList.add(bad ? "wrong" : "right");
      });
    });

    if (wrong.length === 0) {
      state.solved[key] = true;
      S.save(practiceId, state);
      render();                       // repinta con estado "resuelto"
      const solvedFb = U.$("#fb-" + key);
      if (solvedFb) solvedFb.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else {
      const labels = wrong.map((f) => String(f.label).toLowerCase());
      feedback.className = "feedback bad";
      feedback.hidden = false;
      feedback.innerHTML = `Revisa: <strong>${labels.join("</strong>, <strong>")}</strong>. Vuelve a la VM; los datos no coinciden.`;
    }
  }

  function updateUi() {
    if (!ctx) return;
    const { practice, practiceId } = ctx;
    const { done, total } = S.progress(practiceId, practice);
    const chip = U.$("#progress-chip");
    chip.textContent = `${done} / ${total}`;
    chip.classList.toggle("done", done === total && total > 0);
  }

  function setContext(next) {
    ctx = next;
  }

  FL.panel = { setContext, render, check, updateUi, open, close };

})(window.FL);
