import puppeteer from "puppeteer-core";
import path from "path";

const file = "file://" + path.resolve("ForenseLab.html");
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 200)); });

await page.goto(file, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 90000 });
console.log("boot file:// ok");

await page.evaluate(() => { const b = document.querySelector("#start-btn"); if (b) b.click(); });
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => [...document.querySelectorAll("#quick button")].find((x) => x.textContent === "Buscar NoBorrar").click());
await new Promise((r) => setTimeout(r, 1800));
const out = await page.$eval("#terminal", (el) => el.textContent);
console.log("evidencia en terminal:", out.includes("rm -rf /opt/datos_criticos/NoBorrar") && out.includes("carlos.ruiz"));

await page.click("#open-challenges");
await new Promise((r) => setTimeout(r, 300));
const hash = await page.evaluate(() =>
  window.__FORENSE_EMBEDDED__.practices["forense-01"].case.hashes["auth.log"]);
const set = async (reto, field, value) => page.evaluate((reto, field, value) => {
  const chip = document.querySelector(
    `.opt[data-reto="${reto}"][data-field="${field}"][data-value="${CSS.escape(value)}"]`);
  if (chip) { chip.click(); return; }
  const inp = document.querySelector(`input[data-reto="${reto}"][data-field="${field}"]`);
  inp.value = value; inp.dispatchEvent(new Event("input", { bubbles: true }));
}, reto, field, value);
await set("custodia", "hash", hash);
await page.click('[data-check="custodia"]');
await new Promise((r) => setTimeout(r, 300));
console.log("reto 3 resuelto en file://:", await page.$eval('.reto[data-reto="custodia"]', (el) => el.classList.contains("solved")));
console.log("progreso:", await page.$eval("#progress-chip", (el) => el.textContent.trim()));
await browser.close();
