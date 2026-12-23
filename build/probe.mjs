import puppeteer from "puppeteer-core";

// Sonda: arranca la VM y ejecuta comandos para ver qué hay de verdad dentro.
const cmds = process.argv.slice(2);
if (!cmds.length) cmds.push("busybox --list");

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));

await page.goto("http://127.0.0.1:8765/index.html", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.querySelector("#cmd-input").disabled, { timeout: 90000 });

for (const cmd of cmds) {
  const before = await page.$eval("#terminal", (el) => el.textContent.length);
  await page.type("#cmd-input", cmd);
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 2500));
  const after = await page.$eval("#terminal", (el) => el.textContent);
  console.log("\n$ " + cmd);
  console.log(after.slice(before).trim());
}

await browser.close();
