// QA UX-2 (dock opaco, caja scrolleable) + UX-3 (¿el select "Ir a..."
// del minimapa abre paywall en FREE o es funcional?).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/zcode/rt/runtime/node_modules/playwright-core");
const EXE = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "/home/z/my-project/download/revision-ux";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 }, locale: "es-CL",
    permissions: ["geolocation"], geolocation: { latitude: -33.418, longitude: -70.63 },
  });
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:3100/", { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(3000);
  await page.evaluate(async () => {
    await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "revision-ux@test.local", password: "pedalea-ux-30" }), credentials: "include" });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(4500);
  await page.click('button[aria-label="Cerrar aviso"]').catch(() => {});
  await sleep(500);

  // UX-2a: pantalla pre-ride sin banner (dock debe ser opaco, sin fantasmas)
  await page.screenshot({ path: `${OUT}/qa2-preride.png` });
  console.log("captura: qa2-preride");

  // UX-2b: scroll al fondo — la caja de stats debe verse completa
  await page.evaluate(() => { const el = document.querySelector("main") ?? document.scrollingElement; el.scrollTo(0, el.scrollHeight); });
  await sleep(800);
  await page.screenshot({ path: `${OUT}/qa2-caja-fondo.png` });
  console.log("captura: qa2-caja-fondo");
  await page.evaluate(() => { const el = document.querySelector("main") ?? document.scrollingElement; el.scrollTo(0, 0); });

  // UX-3: ¿el select del minimapa abre paywall?
  const haySelect = await page.locator('select[aria-label*="Ir a" i], select').count();
  console.log("selects en ride:", haySelect);
  if (haySelect > 0) {
    const opciones = await page.locator("select").first().locator("option").allTextContents();
    console.log("opciones:", JSON.stringify(opciones));
    await page.locator("select").first().selectOption({ index: 1 }).catch((e) => console.log("selectOption fallo:", String(e).slice(0, 80)));
    await sleep(2000);
    const modalPro = await page.evaluate(() => document.body.innerText.includes("PRO") && (document.body.innerText.includes("Buscador universal") || document.body.innerText.includes("p.buscador")));
    const chipRuta = await page.evaluate(() => document.body.innerText.includes("Restante") || document.body.innerText.includes("Llegada"));
    console.log("modal Pro abierto:", modalPro, "| ruta trazada (barra navegación):", chipRuta);
    await page.screenshot({ path: `${OUT}/qa3-ir-a.png` });
    console.log("captura: qa3-ir-a");
  }
  await browser.close();
  console.log("qa2/qa3 completo");
})().catch((e) => { console.error("fallo:", String(e).slice(0, 250)); process.exit(1); });
