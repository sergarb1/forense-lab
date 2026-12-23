import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));

await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "domcontentloaded" });
const manifest = await page.evaluate(async () => {
  const href = document.querySelector('link[rel="manifest"]').href;
  const r = await fetch(href);
  const j = await r.json();
  const icons = await Promise.all(j.icons.map(async (i) => {
    const res = await fetch(i.src);
    return [i.src, res.status, res.headers.get("content-type")];
  }));
  return { name: j.name, display: j.display, icons };
});
console.log("manifest:", JSON.stringify(manifest));

const sw = await page.evaluate(async () => {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, rej) => setTimeout(() => rej(new Error("SW timeout")), 30000)),
  ]);
  const keys = await caches.keys();
  const cache = await caches.open(keys[0]);
  const reqs = await cache.keys();
  return { scope: reg.scope, active: !!reg.active, keys, cached: reqs.length };
});
console.log("service worker:", JSON.stringify(sw));

await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 90000 });
console.log("primer arranque online ok");

// Recarga sin red: debe salir de la caché del service worker
await page.setOfflineMode(true);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 90000 });
const out = await page.$eval("#terminal", (el) => el.textContent);
console.log("recarga offline: terminal lista =", out.length > 0, "| estado =", await page.$eval("#boot-state", (el) => el.textContent));
await browser.close();
