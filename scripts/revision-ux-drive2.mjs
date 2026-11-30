// Pasada 2 del recorrido UX: zonas que faltaron (ride en vivo,
// explorar/muro/ficha, desafíos, personalización, credencial offline,
// métricas del inicio y modal Pro del buscador).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/zcode/rt/runtime/node_modules/playwright-core");
const EXE = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const BASE = process.env.VIVO_BASE ?? "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/download/revision-ux";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 }, locale: "es-CL",
    permissions: ["geolocation"], geolocation: { latitude: -33.418, longitude: -70.63 },
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`PAGEERROR: ${e.message.slice(0, 140)}`));
  const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log(`captura: ${n}`); };
  const dump = async (label) => {
    const t = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.innerText || "").trim()).filter(Boolean).slice(0, 70));
    console.log(`BOTONES[${label}]:`, JSON.stringify(t));
  };

  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(3500);
  await page.evaluate(async ({ email, password }) => {
    await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }), credentials: "include" });
  }, { email: "revision-ux@test.local", password: "pedalea-ux-30" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(5000);

  // 1) cerrar banner Parquemet para liberar pantalla (comportamiento del X)
  await page.click('button[aria-label="Cerrar aviso"]').catch(() => {});
  await sleep(600);
  await shot("17-inicio-sin-banner");

  // 2) scroll al fondo de la vista Ride (franja de métricas completa)
  await page.evaluate(() => { const el = document.querySelector("main") ?? document.scrollingElement; el.scrollTo(0, el.scrollHeight); });
  await sleep(800);
  await shot("18-metricas-fondo");
  await page.evaluate(() => { const el = document.querySelector("main") ?? document.scrollingElement; el.scrollTo(0, 0); });

  // 3) modal Pro del buscador FREE ("Ir a...")
  const ira = page.locator('button:has-text("Ir a...")').first();
  if ((await ira.count()) > 0) { await ira.click(); await sleep(1500); await shot("19-pro-ir-a"); await page.keyboard.press("Escape").catch(() => {}); await sleep(400); }

  // 4) ride en vivo
  await page.locator('button:has-text("Iniciar ride")').first().click({ timeout: 6000 }).catch(() => console.log("iniciar ride no encontrado"));
  await sleep(3000);
  await shot("20-ride-vivo");
  const terminar = page.locator('button:has-text("Terminar"), button:has-text("Detener"), button:has-text("Finalizar")').first();
  if ((await terminar.count()) > 0) { await terminar.click(); await sleep(1500); }
  const confirmar = page.locator('button:has-text("Confirmar"), button:has-text("Sí"), button:has-text("Guardar")').first();
  if ((await confirmar.count()) > 0) { await confirmar.click().catch(() => {}); await sleep(1200); }

  // 5) explorar (catálogo + muro)
  await page.locator('nav button:has-text("Explorar"), button:has-text("Explorar")').last().click().catch(() => console.log("tab explorar no encontrada"));
  await sleep(2500);
  await shot("21-explorar");
  await dump("explorar");

  // 6) ficha de ruta
  const ruta = page.locator('button:has-text("Vuelta Cerro San Cristóbal"), :text("Vuelta Cerro San Cristóbal")').first();
  if ((await ruta.count()) > 0) { await ruta.click(); await sleep(2500); await shot("22-ruta-ficha"); await dump("ficha"); }
  await page.keyboard.press("Escape").catch(() => {}); await sleep(500);

  // 7) muro / novedades dentro de explorar
  const muro = page.locator('button:has-text("Novedades"), button:has-text("Muro"), button:has-text("Experiencias")').first();
  if ((await muro.count()) > 0) { await muro.click(); await sleep(2200); await shot("23-muro"); await dump("muro"); }

  // 8) desafíos (drawer)
  await page.click('button[aria-label="Abrir menú"]', { timeout: 6000 }).catch(() => {});
  await sleep(900);
  const premios = page.locator("aside button", { hasText: "recompensas" }).first();
  if ((await premios.count()) > 0) { await premios.click(); await sleep(2200); await shot("24-desafios"); }
  else console.log("NO_ENCONTRADO: desafíos en drawer");
  await page.keyboard.press("Escape").catch(() => {}); await sleep(400);

  // 9) configuración → personalización
  await page.click('button[aria-label="Abrir menú"]', { timeout: 6000 }).catch(() => {});
  await sleep(900);
  await page.locator("aside button", { hasText: "Configuración" }).first().click();
  await sleep(1800);
  const pers = page.locator('button:has-text("Personalización")').first();
  if ((await pers.count()) > 0) { await pers.click(); await sleep(1800); await shot("25-config-personal"); }

  // 10) credencial offline
  await ctx.setOffline(true);
  await page.locator('nav button:has-text("Credencial"), button:has-text("Credencial")').last().click().catch(() => {});
  await sleep(2500);
  await shot("26-credencial-offline");
  await ctx.setOffline(false);

  await browser.close();
  console.log("pasada 2 completa");
})().catch((e) => { console.error("fallo:", String(e).slice(0, 300)); process.exit(1); });
