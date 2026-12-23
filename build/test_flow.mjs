import puppeteer from "puppeteer-core";
import fs from "fs";

const caseData = JSON.parse(fs.readFileSync(new URL("../site/data/cases/forense-01.json", import.meta.url)));
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));

await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 60000 });
console.log("boot ok");

// Panel abierto automáticamente en móvil la primera vez
console.log("panel abierto:", await page.$eval(".layout", (el) => el.classList.contains("panel-open")));
await page.evaluate(() => document.querySelector("#start-btn").click());
await new Promise((r) => setTimeout(r, 300));
console.log("panel tras empezar:", await page.$eval(".layout", (el) => el.classList.contains("panel-open")));

// Botón rápido real
const sendQuick = async (label) => {
  const clicked = await page.evaluate((label) => {
    const b = [...document.querySelectorAll("#quick button")].find((x) => x.textContent === label);
    if (!b) return false;
    b.click();
    return true;
  }, label);
  if (!clicked) throw new Error("botón no encontrado: " + label);
  await new Promise((r) => setTimeout(r, 1600));
};

await sendQuick("Buscar NoBorrar");
let out = await page.$eval("#terminal", (el) => el.textContent);
console.log("ret1 evidencia en terminal:", out.includes("rm -rf /opt/datos_criticos/NoBorrar") && out.includes("carlos.ruiz"));

await sendQuick("Hash auth.log");
out = await page.$eval("#terminal", (el) => el.textContent);
console.log("ret3 hash en terminal:", out.includes(caseData.hashes["auth.log"]));

// Intento de escritura en log: debe fallar (root es dueño)
await page.type("#cmd-input", "echo hack >> /var/log/auth.log");
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 1200));
out = await page.$eval("#terminal", (el) => el.textContent);
const tail = out.slice(-300);
console.log("escritura bloqueada:", /denied|read-only/i.test(tail));

// Abrir panel y comprobar retos
await page.click("#open-challenges");
await new Promise((r) => setTimeout(r, 400));

const setField = async (reto, field, value) => {
  await page.evaluate((reto, field, value) => {
    // Campo con opciones tocables: se pulsa el chip
    const chip = document.querySelector(
      `.opt[data-reto="${reto}"][data-field="${field}"][data-value="${CSS.escape(value)}"]`);
    if (chip) { chip.click(); return; }
    // Campo de texto libre
    const inp = document.querySelector(`input[data-reto="${reto}"][data-field="${field}"]`);
    inp.value = value;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  }, reto, field, value);
};
const checkBtn = async (reto) => {
  await page.click(`[data-check="${reto}"]`);
  await new Promise((r) => setTimeout(r, 300));
};

// Reto 1: primero mal
await setField("borrado", "usuario", "ana.gomez");
await setField("borrado", "hora", "10:14:37");
await setField("borrado", "ip", "192.168.56.101");
await setField("borrado", "comando", "rm -rf /opt/datos_criticos/NoBorrar");
await checkBtn("borrado");
console.log("ret1 incorrecto:", await page.$eval("#fb-borrado", (el) => el.textContent.includes("Revisa")));
await setField("borrado", "usuario", "carlos.ruiz");
await checkBtn("borrado");
console.log("ret1 resuelto:", await page.$eval('.reto[data-reto="borrado"]', (el) => el.classList.contains("solved")));

// Reto 2
await setField("apagados", "corte1_usuario", "david.lopez");
await setField("apagados", "ordenado_usuario", "ana.gomez");
await setField("apagados", "ordenado_hora", "12:38:22");
await setField("apagados", "corte2_usuario", "elena.martinez");
await checkBtn("apagados");
console.log("ret2 resuelto:", await page.$eval('.reto[data-reto="apagados"]', (el) => el.classList.contains("solved")));

// Reto 3
await setField("custodia", "hash", caseData.hashes["auth.log"]);
await checkBtn("custodia");
console.log("ret3 resuelto:", await page.$eval('.reto[data-reto="custodia"]', (el) => el.classList.contains("solved")));
console.log("progreso:", await page.$eval("#progress-chip", (el) => el.textContent.trim()));

await page.screenshot({ path: "/tmp/forense-mobile-retos.png" });
await page.setViewport({ width: 1280, height: 800 });
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "/tmp/forense-desktop.png" });
await browser.close();
