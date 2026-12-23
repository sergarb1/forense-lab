import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-features=SharedArrayBuffer"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 300)));
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 500)));

await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "networkidle2", timeout: 60000 });
console.log("titulo:", await page.title());
try {
  await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 45000 });
  console.log("BOOT OK");
} catch (e) {
  console.log("BOOT TIMEOUT");
  console.log("detail:", await page.$eval("#boot-detail", (el) => el.textContent));
  console.log("term:", (await page.$eval("#terminal", (el) => el.textContent)).slice(-1500));
  await page.screenshot({ path: "/tmp/forense-boot-fail.png" });
  await browser.close();
  process.exit(1);
}
await new Promise((r) => setTimeout(r, 500));
console.log("--- terminal tras boot ---");
console.log((await page.$eval("#terminal", (el) => el.textContent)).slice(-700));
await page.screenshot({ path: "/tmp/forense-mobile.png" });

// Cerrar panel si está abierto
const isOpen = await page.$eval(".layout", (el) => el.classList.contains("panel-open"));
if (isOpen) await page.click("#close-challenges");

// Enviar comando real
await page.type("#cmd-input", "ls -la /var/log");
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 1500));
const out = await page.$eval("#terminal", (el) => el.textContent);
console.log("--- tras comando ---");
console.log(out.slice(-900));
console.log("contiene auth.log:", out.includes("auth.log"));
await page.screenshot({ path: "/tmp/forense-mobile-command.png" });

await browser.close();
