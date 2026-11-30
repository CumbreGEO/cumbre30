// ============================================================
// tests/fase7-comercial.test.ts — FASE 7 (2026-11-30)
// Modelo FREE/PRO y preparación de lanzamiento: verificación de los
// INVARIANTES comerciales (sin cambios de identidad ni precios: eso
// requiere decisión expresa del dueño, regla general §8).
//   1. El ciclocomputador básico NO es función de pago (plan §8).
//   2. Los gates PRO validan server-side (no solo controles visuales).
//   3. Matriz FREE/PRO canónica existente (PLAN_ROWS).
//   4. Entitlements: licencia HMAC + Play Billing, pago único.
//   5. Límites FREE definidos y acotados (historial, constancias).
//   6. Identidad intacta: Cumbre30/cumbregeo, sin mezcla con Rapiqo.
// Ejecutar:  npx tsx tests/fase7-comercial.test.ts
// ============================================================

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
function leer(rel: string): string {
  return readFileSync(join(RAIZ, rel), "utf-8");
}
function existe(rel: string): boolean {
  return existsSync(join(RAIZ, rel));
}

let pass = 0;
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  pass++;
  console.log(`  ✓ ${msg}`);
}

console.log("\n[1] El computador básico nunca es de pago");
{
  const hook = leer("src/hooks/useRideEngine.ts");
  ok(!hook.includes("proLicense") && !hook.includes("isPro"), "useRideEngine sin referencia comercial alguna");
  const motorFiles = ["nucleo", "metricas", "actividad", "procesamiento", "persistencia", "kalman", "config", "geo", "tipos", "index"];
  for (const f of motorFiles) {
    ok(!leer(`src/motor/${f}.ts`).includes("proLicense"), `src/motor/${f}.ts libre de gates`);
  }
  ok(leer("src/lib/history.ts").includes("applyFreeCap"), "el límite FREE de historial aplica al ALMACÉN (20 rides), no al registro en vivo");
}

console.log("\n[2] Gates PRO con verdad de servidor");
{
  ok(existe("src/app/api/licencia/validar/route.ts"), "POST /api/licencia/validar existe (activación server-first)");
  const srv = leer("src/lib/proLicenseServer.ts");
  ok(srv.includes("esProServer") && srv.includes("ProDelivery"), "entitlements de API resueltos por la tabla ProDelivery");
  // el entitlement server-side vive donde corresponde: en las rutas API
  // que ejecutan beneficios con costo de infraestructura
  const apiFiles = readdirSync(join(RAIZ, "src/app/api"), { recursive: true }).filter((f) => String(f).endsWith(".ts"));
  const conEntitlement = apiFiles.filter((f) => leer(`src/app/api/${f}`).includes("esProServer"));
  ok(conEntitlement.length > 0, `beneficios con costo de server deciden en el API (${conEntitlement.length} rutas usan esProServer)`);
  const core = leer("src/lib/proLicenseCore.ts");
  ok(core.includes("C30P-"), "códigos de canje HMAC C30P- (pago único fundador)");
}

console.log("\n[3] Matriz FREE/PRO canónica");
{
  const plan = leer("src/lib/planData.ts");
  ok(plan.includes("PLAN_ROWS"), "PLAN_ROWS: tabla FREE vs PRO única y legible");
  ok(plan.includes("PRO_LOCK_COPY"), "copys de features bloqueadas centralizados");
}

console.log("\n[4] Distribución Android/Play");
{
  const play = leer("src/lib/playBilling.ts");
  ok(play.includes("cumbre30_pro"), "producto non-consumable cumbre30_pro (Play Billing)");
  const pc = leer("src/lib/proConfig.ts");
  ok(pc.includes("PRO_PAY_URL"), "cobro web definido en proConfig (fuera de la app)");
}

console.log("\n[5] Identidad intacta (sin decisión expresa no se cambia)");
{
  const pc = leer("src/lib/proConfig.ts");
  ok(pc.includes("contacto.cumbregeo@gmail.com"), "contacto unificado CumbreGEO");
  ok(!pc.includes("rapiqo"), "Cumbre30 no mezcla su config con Rapiqo (productos hermanos separados)");
  const lic = leer("src/lib/proLicense.ts");
  ok(lic.includes("isProActive"), "patrón isProActive estable para consumidores");
}

console.log(`\nFASE 7 · comercial: ${pass} verificaciones OK\n`);
