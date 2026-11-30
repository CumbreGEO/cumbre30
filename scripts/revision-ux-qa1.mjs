// QA UX-1 (v1.29.33): navegación offline a las 4 pestañas del tab bar.
// Escenario que crasheaba (informe UX-1): primera visita online → SW
// cachea → cortar conexión → navegar a Credencial/Explorar/Perfil.
// Éxito: 4 pestañas renderizan contenido, cero "Failed to load chunk".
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
  const fallos = [];
  page.on("pageerror", (e) => { const m = e.message; if (m.includes("chunk") || m.includes("Application error") || m.includes("dynamically imported")) fallos.push(`pageerror: ${m.slice(0, 120)}`); });

  // 1) online: login + una pasada por las 4 pestañas (el SW v3 cachea)
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 30000 });
  await sleep(3500);
  await page.evaluate(async () => {
    await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "revision-ux@test.local", password: "pedalea-ux-30" }), credentials: "include" });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(4500);
  for (const tab of ["Explorar", "Credencial", "Perfil", "Ride"]) {
    await page.locator(`nav button:has-text("${tab}")`).last().click().catch(() => console.log(`tab online ${tab} no encontrada`));
    await sleep(2200);
  }
  const sw = await page.evaluate(async () => ({ cache: await caches.keys(), reg: !!(await navigator.serviceWorker.getRegistration()) }));
  console.log("sw:", JSON.stringify(sw));

  // 2) offline: recorrer las 4 pestañas de nuevo
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await sleep(4000);
  for (const [tab, nombre] of [["Credencial", "qa1-off-credencial"], ["Explorar", "qa1-off-explorar"], ["Perfil", "qa1-off-perfil"], ["Ride", "qa1-off-ride"]]) {
    await page.locator(`nav button:has-text("${tab}")`).last().click().catch(() => console.log(`tab offline ${tab} no encontrada`));
    await sleep(2400);
    await page.screenshot({ path: `${OUT}/${nombre}.png` });
    console.log(`captura: ${nombre}`);
    const crash = await page.evaluate(() => document.body.innerText.includes("Application error"));
    if (crash) fallos.push(`CRASH offline en ${tab}`);
  }
  await ctx.setOffline(false);
  await browser.close();
  console.log(fallos.length ? `FALLOS:\n${fallos.join("\n")}` : "UX-1 QA OK: 4 pestañas offline sin crash");
})().catch((e) => { console.error("fallo:", String(e).slice(0, 300)); process.exit(1); });
