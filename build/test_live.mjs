import puppeteer from "puppeteer-core";

const URL = "https://sergarb1.github.io/forense-lab/";
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 200)); });

console.log("abriendo", URL);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });

// 1. Arranque de la VM real desde GitHub Pages
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 120000 });
console.log("BOOT OK · estado =", await page.$eval("#boot-state", (el) => el.textContent));

// 2. Comando real contra los logs de la VM
await page.evaluate(() => { const b = document.querySelector("#start-btn"); if (b) b.click(); });
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll("#quick button")].find((x) => x.textContent === "Buscar NoBorrar").click());
await new Promise((r) => setTimeout(r, 2500));
const out = await page.$eval("#terminal", (el) => el.textContent);
console.log("comando real ok:", out.includes("rm -rf /opt/datos_criticos/NoBorrar") && out.includes("carlos.ruiz"));

// 3. Corrección de un reto (respuesta por chip, sin escribir)
const hash = await page.evaluate(async () =>
  (await (await fetch("data/cases/forense-01.json")).json()).hashes["auth.log"]);
await page.click("#open-challenges");
await new Promise((r) => setTimeout(r, 400));
await page.evaluate((hash) => {
  const chip = document.querySelector(
    `.opt[data-reto="custodia"][data-field="hash"][data-value="${CSS.escape(hash)}"]`);
  if (!chip) throw new Error("chip del hash no encontrado");
  chip.click();
}, hash);
await page.click('[data-check="custodia"]');
await new Promise((r) => setTimeout(r, 400));
console.log("reto corregido:", await page.$eval('.reto[data-reto="custodia"]', (el) => el.classList.contains("solved")));
console.log("progreso:", await page.$eval("#progress-chip", (el) => el.textContent.trim()));

// 4. Service worker + caché de la PWA
const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  const keys = await caches.keys();
  const cache = await caches.open(keys[0]);
  return { scope: reg.scope, activo: !!reg.active, cache: keys, ficheros: (await cache.keys()).length };
});
console.log("service worker:", JSON.stringify(sw));

// 5. Recarga sin red
await page.setOfflineMode(true);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 120000 });
console.log("recarga offline OK · estado =", await page.$eval("#boot-state", (el) => el.textContent));

await page.screenshot({ path: "/tmp/opencode/forense-live.png" });
await browser.close();
