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
  const hintStage = {};   // reto → nº de pistas mostradas (no se persiste)
  let tipsOpen = false;   // los trucos se quedan abiertos entre repintados

  const body = () => U.$("#panel-body");

  /** Pistas de un reto: `hints` (progresivas) o el `hint` antiguo. */
  function hintsOf(challenge) {
    if (Array.isArray(challenge.hints)) return challenge.hints;
    return challenge.hint ? [challenge.hint] : [];
  }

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

  /** Caja de trucos: consejos de uso + trucos propios de la práctica. */
  function tipsHtml(practice) {
    const generic = [
      "Toca un <strong>botón rápido</strong> y el comando se ejecuta de verdad en la VM.",
      "Las respuestas se eligen <strong>tocando</strong>: no hace falta escribir nada.",
      "Si una respuesta falla, ese campo se pone en rojo: vuelve a la VM y sigue indagando.",
      "El progreso se guarda solo en este dispositivo.",
    ];
    const own = (practice.tips || []).map((t) => U.template(t, { practice }));
    const items = generic.concat(own).map((t) => `<li>${t}</li>`).join("");
    return `<div class="tips${tipsOpen ? " open" : ""}">
      <button type="button" class="tips-toggle" id="tips-toggle" aria-expanded="${tipsOpen}">
        💡 Trucos y consejos <span class="chev">▾</span>
      </button>
      <div class="tips-body" ${tipsOpen ? "" : "hidden"}><ul>${items}</ul></div>
    </div>`;
  }

  /** Actualiza solo la caja de pistas de un reto (sin repintar todo). */
  function paintHint(key) {
    if (!ctx) return;
    const challenge = (ctx.practice.challenges || []).find((c) => c.key === key);
    if (!challenge) return;
    const hints = hintsOf(challenge);
    const stage = Math.min(hintStage[key] || 0, hints.length);
    const tpl = Object.assign({}, ctx.caseData, { practice: ctx.practice });

    const el = U.$("#hint-" + key);
    if (el) {
      el.innerHTML = hints.slice(0, stage).map((h, i) =>
        `<p class="hint-p${i ? " strong" : ""}">${i ? "<strong>Más concreta:</strong> " : ""}${U.template(h, tpl)}</p>`
      ).join("");
      el.hidden = stage === 0;
    }

    const btn = body().querySelector(`[data-hint="${key}"]`);
    if (btn) {
      const more = stage < hints.length;
      btn.textContent = stage === 0 ? "Pista"
        : more ? `Pista ${stage + 1} de ${hints.length}` : "Sin más pistas";
      btn.disabled = !more;
      btn.toggleAttribute("data-more", more && stage > 0);
    }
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
      ${tipsHtml(practice)}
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
          <button type="button" class="btn btn-hint" data-hint="${challenge.key}" ${solved ? "hidden" : ""}>Pista</button>
        </div>
        <div class="feedback info" id="hint-${challenge.key}" hidden></div>
        <div class="feedback ${solved ? "ok" : ""}" id="fb-${challenge.key}" ${solved ? "" : "hidden"}>${solved ? "Correcto. " + U.template(challenge.solution || "", tpl) : ""}</div>
      </section>`;
    });

    html += `<div class="reset-row"><button type="button" class="link-btn" id="reset-btn">Reiniciar progreso</button></div>`;
    body().innerHTML = html;
    wireEvents();
    challenges.forEach((c) => { if (!state.solved[c.key]) paintHint(c.key); });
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

    const tipsToggle = U.$("#tips-toggle");
    if (tipsToggle) {
      tipsToggle.addEventListener("click", () => {
        tipsOpen = !tipsOpen;
        const box = tipsToggle.parentElement;
        box.classList.toggle("open", tipsOpen);
        tipsToggle.setAttribute("aria-expanded", String(tipsOpen));
        box.querySelector(".tips-body").hidden = !tipsOpen;
      });
    }

    body().querySelectorAll("[data-hint]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const key = btn.dataset.hint;
        const challenge = (ctx.practice.challenges || []).find((c) => c.key === key);
        if (!challenge) return;
        hintStage[key] = Math.min((hintStage[key] || 0) + 1, hintsOf(challenge).length);
        paintHint(key);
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
      const hints = hintsOf(challenge);
      state.attempts[key] = (state.attempts[key] || 0) + 1;
      S.save(practiceId, state);

      // Tras dos fallos, se enseña sola la primera pista
      let extra = "";
      if (hints.length && state.attempts[key] >= 2 && !hintStage[key]) {
        hintStage[key] = 1;
        paintHint(key);
        extra = " Te he dejado <strong>una pista</strong> arriba.";
      }
      feedback.className = "feedback bad";
      feedback.hidden = false;
      feedback.innerHTML = `Revisa: <strong>${labels.join("</strong>, <strong>")}</strong>. Vuelve a la VM; los datos no coinciden.${extra}`;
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
