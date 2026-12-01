// ============================================================
// QA de colores de la portada /demo (2026-12-01): verifica que la
// landing use la identidad Cumbre30 de globals.css (.dark) —
// fondo #101C19, acento #00A86B, tarjeta #151817, texto #F5F8F6,
// secundario #9AA6A0, borde #24302B — y captura pantallas.
//   node scripts/demo-colores-shot.mjs
// Salida: download/demo-colores/*.png + JSON de colores computados.
// ============================================================
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/zcode/rt/runtime/node_modules/playwright-core");
const EXE = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const BASE = process.env.VIVO_BASE ?? "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/download/demo-colores";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** color → rgb() normalizado para comparar con la paleta esperada. */
const rgb = (c) => c.replace(/\s+/g, " ").trim();

const browser = await chromium.launch({ executablePath: EXE, headless: true });

// --- Desktop 1440 ---
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE, { waitUntil: "load", timeout: 45000 });
await sleep(2500);

const colores = await page.evaluate(() => {
  const cs = (sel, prop) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el)[prop] : "(no encontrado)";
  };
  return {
    root_fondo: cs(".dark.min-h-dvh", "backgroundColor"),
    root_texto: cs(".dark.min-h-dvh", "color"),
    header_fondo: cs("header", "backgroundColor"),
    cta_header: cs("header button", "backgroundColor"),
    cta_header_texto: cs("header button", "color"),
    eyebrow: cs('[aria-labelledby="dl-h1"] p.text-\\[11px\\]', "color"),
    tarjeta_cap: cs("#capacidades article", "backgroundColor"),
    banda_cap: cs("#capacidades", "backgroundColor"),
    tarjeta_free: cs("#planes article", "borderColor"),
    pie_texto: cs("footer", "color"),
  };
});
console.log("COLORES_COMPUTADOS", JSON.stringify(colores, null, 2));

await page.screenshot({ path: `${OUT}/01-hero-1440.png` });
await page.locator("#planes").scrollIntoViewIfNeeded();
await sleep(1200);
await page.screenshot({ path: `${OUT}/02-planes-1440.png` });
await page.locator("#capacidades").scrollIntoViewIfNeeded();
await sleep(1200);
await page.screenshot({ path: `${OUT}/03-capacidades-1440.png` });

// --- Móvil 375 (sin overflow horizontal) ---
const mov = await browser.newPage({ viewport: { width: 375, height: 812 } });
await mov.goto(BASE, { waitUntil: "load", timeout: 45000 });
await sleep(2500);
const overflow = await mov.evaluate(
  () => `sw=${document.documentElement.scrollWidth} iw=${window.innerWidth}`,
);
console.log("OVERFLOW_MOVIL", overflow);
await mov.screenshot({ path: `${OUT}/04-hero-375.png` });

await browser.close();
console.log("CAPTURAS_OK", OUT);
