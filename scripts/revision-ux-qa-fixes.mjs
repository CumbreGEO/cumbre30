// QA in-vivo final de todas las correcciones (v1.29.33):
// UX-2 (dock opaco + caja), UX-4 (publicadas servidor), UX-5 (bullets +
// acordeón), UX-6 (desafíos en drawer), UX-7 (leyenda), bajas (C30P-••••,
// badge Pro, Fin, conmutador sin truncar).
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
  const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log(`captura: ${n}`); };

  await page.goto("http://127.0.0.1:3100/", { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(3000);
  await page.evaluate(async () => {
    await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "revision-ux@test.local", password: "pedalea-ux-30" }), credentials: "include" });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(4500);
  await page.click('button[aria-label="Cerrar aviso"]').catch(() => {});
  await sleep(500);

  // UX-2 + UX-7: pantalla pre-ride limpia con la nueva leyenda
  await shot("fix-preride");

  // UX-4: explorar → mis rutas con publicadas del servidor
  await page.locator('nav button:has-text("Explorar")').last().click();
  await sleep(2500);
  const contadorPub = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("strong")].map((e) => e.textContent);
    return cards.slice(0, 3).join("/");
  });
  const listaServ = await page.evaluate(() => document.querySelector('[data-testid="ex-publicadas-servidor"]')?.textContent?.slice(0, 120) ?? "NO_LISTA");
  console.log("contadores:", contadorPub, "| lista servidor:", listaServ);
  await shot("fix-misrutas");

  // Baja truncamientos: conmutador completo
  console.log("conmutador:", await page.evaluate(() => [...document.querySelectorAll("button span.block")].slice(0, 4).map((e) => e.textContent).join(" | ")));

  // UX-5: credencial con bullets + acordeón
  await page.locator('nav button:has-text("Credencial")').last().click();
  await sleep(2200);
  const bullets = await page.evaluate(() => document.querySelectorAll("ul li").length);
  const acordeonCerrado = await page.evaluate(() => {
    const d = document.querySelector("details");
    return d ? !d.open : false;
  });
  console.log("bullets:", bullets, "| acordeón cerrado por defecto:", acordeonCerrado);
  await shot("fix-credencial");

  // UX-6: drawer → Desafíos y recompensas
  await page.click('button[aria-label="Abrir menú"]');
  await sleep(900);
  const itemDesafios = page.locator("aside button", { hasText: "recompensas" });
  console.log("ítem desafíos en drawer:", await itemDesafios.count());
  await itemDesafios.first().click();
  await sleep(2500);
  const desafioActivo = await page.evaluate(() => {
    const activo = [...document.querySelectorAll('[role="tab"]')].find((t) => t.getAttribute("aria-selected") === "true");
    return activo?.textContent ?? "SIN_TAB";
  });
  console.log("sección activa en Perfil:", desafioActivo);
  await shot("fix-desafios");

  // Bajas: planes C30P-•••• y config badge Pro
  await page.click('button[aria-label="Abrir menú"]');
  await sleep(800);
  await page.locator("aside button", { hasText: "Planes" }).first().click();
  await sleep(1800);
  console.log("formato código:", await page.evaluate(() => document.body.innerText.includes("C30P-••••-••••") ? "C30P-••••-•••• OK" : "SIN_NUEVO_FORMATO"));
  await shot("fix-planes");

  await page.click('button[aria-label="Abrir menú"]');
  await sleep(800);
  await page.locator("aside button", { hasText: "Configuración" }).first().click();
  await sleep(1600);
  await page.locator('button:has-text("Personalización")').first().click();
  await sleep(1600);
  console.log("badges Pro:", await page.evaluate(() => (document.body.innerText.match(/👑 Pro/g) ?? []).length));
  await shot("fix-config");

  // Baja botón Fin: iniciar ride rápido y capturar el dock
  await page.locator('nav button:has-text("Ride")').last().click();
  await sleep(1500);
  await page.locator('button:has-text("Iniciar ride")').first().click().catch(() => console.log("iniciar no disponible"));
  await sleep(3000);
  console.log("botón Fin:", await page.evaluate(() => document.body.innerText.includes("Fin") ? "con etiqueta OK" : "sin etiqueta"));
  await shot("fix-ride-fin");

  await browser.close();
  console.log("qa fixes completo");
})().catch((e) => { console.error("fallo:", String(e).slice(0, 250)); process.exit(1); });
