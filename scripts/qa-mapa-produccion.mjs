// QA visual producción v1.29.36: minimapa MapLibre (OFM) + mapa grande
// Leaflet (CARTO) en tema claro y oscuro; capturas + métricas.
import { chromium } from "playwright";

const outDir = "/tmp/render";
const browser = await chromium.launch();
const resumen = [];

for (const tema of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript((t) => {
    try { localStorage.setItem("cumbre30-theme", t); } catch {}
  }, tema);
  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));

  // 1) Ride: minimapa MapLibre con base OpenFreeMap
  await page.goto("http://localhost:3000/?app=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(13000);
  const mini = await page.evaluate((tema) => {
    const r = performance.getEntriesByType("resource").map((x) => x.name);
    const nav = window.__c30nav;
    return {
      ofm: r.some((n) => n.includes("tiles.openfreemap.org/styles/" + (tema === "dark" ? "dark" : "positron"))),
      cartoEnRide: r.some((n) => n.includes("basemaps.cartocdn.com")),
      capas: nav ? ["park-fill", "park-line", "risk-fill", "gates-fill", "track-line", "route-casing", "route-ciclo", "route-via", "route-arrows"].filter((l) => !!nav.getLayer(l)).length : -1,
      noBaseRaster: nav ? !nav.getLayer("base") : false, // el ráster viejo NO debe seguir en el estilo remoto
    };
  }, tema);
  await page.screenshot({ path: `${outDir}/qa2-${tema}-ride.png` });

  // 2) Mapa grande (Leaflet/CARTO): atajo «Ir a → listado completo»
  //    (de invitado, la lista de rutas tiene muro de sesión; el
  //    velocímetro entra directo al sub «mapa»).
  await page.locator('select[aria-label="Ir a"]').selectOption("listado");
  await page.waitForTimeout(9000);
  const carto = await page.evaluate((tema) => {
    const r = performance.getEntriesByType("resource").map((x) => x.name);
    const variante = tema === "dark" ? "dark_all" : "light_all";
    return {
      cartoOK: r.some((n) => n.includes("basemaps.cartocdn.com") && n.includes(variante)),
      tilesLeaflet: document.querySelectorAll(".leaflet-tile-loaded").length,
    };
  }, tema);
  await page.screenshot({ path: `${outDir}/qa2-${tema}-mapa.png` });
  resumen.push({ tema, errores: errs.length, detalle: errs.slice(0, 2), mini, carto });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(resumen, null, 1));
console.log("QA2_OK");
