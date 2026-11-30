// ============================================================
// Recorrido UX completo (2026-11-30): 7 áreas de la revisión,
// viewport teléfono 412×915 (formato real del ciclocomputador),
// sesión real por cookie, rides locales inyectados y prueba offline.
//   node scripts/revision-ux-drive.mjs
// Capturas: download/revision-ux/NN-area.png
// ============================================================
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/zcode/rt/runtime/node_modules/playwright-core");
const EXE = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const BASE = process.env.VIVO_BASE ?? "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/download/revision-ux";
const EMAIL = "revision-ux@test.local";
const PASS = "pedalea-ux-30";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 14 rides locales de los últimos 70 días (para stats/récords/desafíos)
function ridesDemo() {
  const rs = [];
  const base = Date.now();
  const dias = [2, 5, 9, 12, 16, 19, 23, 26, 30, 37, 44, 51, 58, 66];
  const datos = [
    [24.3, 31.2, 38.1, 11.2, 5200, 340, 90], [12.1, 24.5, 26.0, 0, 2600, 120, 0],
    [31.8, 33.0, 41.5, 31.5, 6900, 610, 45], [9.6, 21.8, 24.3, null, 2400, 95, 0],
    [18.4, 27.6, 32.2, 18.4, 4300, 280, 60], [42.5, 30.4, 47.9, 0, 8100, 720, 0],
    [15.2, 25.1, 28.4, 15.2, 3600, 210, 30], [11.7, 23.9, 26.8, null, 2900, 150, 0],
    [28.9, 29.8, 38.6, 28.9, 6100, 480, 75], [22.6, 28.3, 35.0, 0, 5000, 390, 0],
    [35.1, 31.6, 40.2, 35.1, 7200, 560, 110], [14.8, 26.2, 30.1, null, 3300, 170, 0],
    [19.9, 27.0, 31.7, 19.9, 4500, 300, 50], [8.4, 20.7, 23.5, null, 2200, 80, 0],
  ];
  dias.forEach((d, i) => {
    const [dist, avg, max, inPark, elapsed, gain, over] = datos[i];
    rs.push({
      id: `ux-ride-${i + 1}`, dateISO: new Date(base - d * 86400000).toISOString(),
      source: "gps", distanceKm: dist, maxKmh: max,
      maxInParkKmh: inPark ? Math.min(max, 38) : null, inParkKm: inPark,
      avgKmh: avg, elapsedSec: elapsed, gainM: gain, overLimitSec: over,
    });
  });
  return rs;
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 }, locale: "es-CL",
    permissions: ["geolocation"], geolocation: { latitude: -33.418, longitude: -70.63 },
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`PAGEERROR: ${e.message.slice(0, 140)}`));
  const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log(`captura: ${n}`); };
  const abrirMenu = async () => { await page.click('button[aria-label="Abrir menú"]', { timeout: 6000 }).catch(() => {}); await sleep(800); };

  // login + rides inyectados antes de que la app hidrate
  await page.addInitScript(({ rides }) => {
    try { localStorage.setItem("cumbre30-history-v1", JSON.stringify(rides)); } catch {}
  }, { rides: ridesDemo() });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(3500);
  const login = await page.evaluate(async ({ email, password }) => {
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }), credentials: "include" });
    return r.status;
  }, { email: EMAIL, password: PASS });
  console.log(`login: ${login}`);
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(5000);
  await shot("01-inicio");

  // dump de navegación para diagnóstico
  const nav = await page.evaluate(() => {
    const textos = [...document.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.innerText || "").trim()).filter(Boolean);
    return textos.slice(0, 60);
  });
  console.log("BOTONES:", JSON.stringify(nav));

  const irMenu = async (texto, nombre) => {
    await abrirMenu();
    const item = page.locator("aside button, aside a", { hasText: texto }).first();
    if ((await item.count()) === 0) { console.log(`NO_ENCONTRADO menú: ${texto}`); await page.keyboard.press("Escape").catch(() => {}); return false; }
    await item.click(); await sleep(2200); await shot(nombre);
    await page.keyboard.press("Escape").catch(() => {}); await sleep(400);
    return true;
  };

  // ---- área 2: mapa/exploración ----
  await shot("02-mapa");
  await irMenu("Explorar", "03-explorar");
  // ficha de la primera ruta del catálogo
  const primera = page.locator('button:has-text("Vuelta Cerro San Cristóbal")').first();
  if ((await primera.count()) > 0) { await primera.click(); await sleep(2500); await shot("04-ruta-ficha"); await page.keyboard.press("Escape").catch(() => {}); }
  else console.log("NO_ENCONTRADO: ruta en explorar");

  // ---- muro de experiencias ----
  await irMenu("Muro", "05-muro").catch(async () => {
    await abrirMenu();
    const muro = page.locator("aside button", { hasText: "Novedades" }).first();
    if ((await muro.count()) > 0) { await muro.click(); await sleep(2000); await shot("05-muro"); }
  });
  await abrirMenu();
  const publicar = page.locator("aside button", { hasText: "Publicar" }).first();
  if ((await publicar.count()) > 0) { await publicar.click(); await sleep(2000); await shot("06-muro-publicar"); }
  await page.keyboard.press("Escape").catch(() => {});

  // ---- estadísticas ----
  await irMenu("Estadísticas", "07-estadisticas");

  // ---- desafíos ----
  await irMenu("Desafíos", "08-desafios");

  // ---- historial ----
  await irMenu("Mis viajes", "09-historial");

  // ---- credencial / perfil ----
  await irMenu("Cuenta", "10-cuenta");
  const qr = page.locator('button:has-text("Credencial"), button:has-text("QR"), [data-testid*="credencial"]').first();
  if ((await qr.count()) > 0) { await qr.click(); await sleep(1800); await shot("11-credencial"); }

  // ---- planes (FREE/PRO) ----
  await irMenu("Planes", "12-planes");

  // ---- configuración ----
  await irMenu("Configuración", "13-config");

  // ---- bloqueo PRO desde el mapa (buscador estructural en FREE) ----
  const buscar = page.locator('button:has-text("Buscar"), [aria-label*="Buscar" i]').first();
  if ((await buscar.count()) > 0) { await buscar.click(); await sleep(1500); await shot("14-pro-bloqueo"); await page.keyboard.press("Escape").catch(() => {}); }
  else console.log("NO_ENCONTRADO: buscador (revisar vista)");

  // ---- credencial offline (sin conexión) ----
  await irMenu("Cuenta", "15-cuenta2");
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await sleep(3500);
  await shot("16-offline");
  await ctx.setOffline(false);

  await browser.close();
  console.log("recorrido completo");
})().catch((e) => { console.error("fallo:", String(e).slice(0, 300)); process.exit(1); });
