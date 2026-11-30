// ============================================================
// tests/fase6-modulos.test.ts — FASE 6 (2026-11-30)
// Ecosistema de módulos especializados: consolidación.
// El plan pide NO reconstruir módulos sino verificar que cada uno
// consuma los servicios comunes sin duplicar el núcleo:
//   1. Un solo motor GPS: la UI consume useRideEngine, nunca src/motor.
//   2. Un solo historial: HistoryTab/StatsTab/ChallengesTab consumen
//      lib/history (historyStore); la clave localStorage es única.
//   3. Un solo perfil: PerfilTab consulta /api/profile; profileServer
//      es el único escritor de CyclistProfile.
//   4. Parquemet = datos+reglas CONSUMIDORAS: reglasRideParque
//      importa park.ts; el motor jamás.
//   5. Desafíos sobre el historial del núcleo (todas las modalidades).
//   6. Navegación principal: Ride → Explorar → Credencial → Perfil.
// Inventario de módulos y propuesta de bitácora: en el informe de fase
// (resumen de chat) — este ensayo asegura los invariantes de siempre.
// Ejecutar:  npx tsx tests/fase6-modulos.test.ts
// ============================================================

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
function leer(rel: string): string {
  return readFileSync(join(RAIZ, rel), "utf-8");
}
function archivosTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(join(RAIZ, dir))) {
    const rel = `${dir}/${e}`;
    if (statSync(join(RAIZ, rel)).isDirectory()) out.push(...archivosTs(rel));
    else if (/\.(ts|tsx)$/.test(e)) out.push(rel);
  }
  return out;
}

let pass = 0;
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  pass++;
  console.log(`  ✓ ${msg}`);
}

console.log("\n[1] Un solo motor GPS (núcleo protegido)");
{
  const ui = [...archivosTs("src/components"), ...archivosTs("src/app")].filter((f) => !f.includes("node_modules"));
  const violaciones = ui.filter((f) => leer(f).includes("@/motor/") || leer(f).includes('from "../motor/'));
  ok(violaciones.length === 0, `ningún componente/página importa src/motor directo (${violaciones.length} violaciones)`);
  const hook = leer("src/hooks/useRideEngine.ts");
  ok(hook.includes("@/motor/nucleo"), "useRideEngine es el único consumidor del motor (hook del núcleo)");
}

console.log("\n[2] Un solo historial (sin historiales paralelos)");
{
  for (const f of ["src/components/HistoryTab.tsx", "src/components/StatsTab.tsx", "src/components/ChallengesTab.tsx"]) {
    ok(leer(f).includes("@/lib/history"), `${f} consume lib/history del núcleo`);
  }
  const clave = "cumbre30-history-v1";
  const escritores = [...archivosTs("src/lib"), ...archivosTs("src/components"), ...archivosTs("src/hooks")].filter(
    (f) => leer(f).includes(clave)
  );
  ok(escritores.every((f) => f.startsWith("src/lib/history")), "la clave del historial solo vive en history.ts (sin stores paralelos)");
}

console.log("\n[3] Un solo perfil ciclista");
{
  const pt = leer("src/components/PerfilTab.tsx");
  ok(pt.includes("/api/profile"), "PerfilTab consulta el servidor de perfil único (/api/profile)");
  const escritores = archivosTs("src").filter((f) => leer(f).includes("cyclistProfile.upsert"));
  ok(escritores.every((f) => f.startsWith("src/lib/profileServer")), "solo profileServer materializa CyclistProfile");
}

console.log("\n[4] Parquemet: consumidor de datos y reglas territoriales");
{
  const reglas = leer("src/lib/reglasRideParque.ts");
  ok(reglas.includes("@/lib/park"), "reglasRideParque importa park.ts (datos del territorio)");
  const motor = readdirSync(join(RAIZ, "src/motor")).map((f) => leer(`src/motor/${f}`));
  ok(motor.every((c) => !c.includes("@/lib/park") && !c.includes('from "../lib/park"')), "src/motor sigue sin conocer el parque");
}

console.log("\n[5] Desafíos sobre el núcleo (todas las modalidades)");
{
  const pins = leer("src/lib/pins.ts");
  ok(pins.includes("statsFromRides") && pins.includes("evaluateAchievements"), "logros/desafíos calculan sobre el historial del núcleo");
  const sync = leer("src/lib/sync.ts");
  ok(sync.includes("statsFromRides"), "la sync evalúa logros tras cada ride (motor común)");
  ok(!pins.includes("@/motor/"), "los desafíos no tocan el motor GPS");
}

console.log("\n[6] Navegación principal organizada");
{
  const i18n = leer("src/lib/i18n.ts");
  for (const k of ["nav.ride", "nav.explorar", "nav.credencial", "nav.perfil"]) ok(i18n.includes(`"${k}"`), `destino principal ${k}`);
  const page = leer("src/app/page.tsx");
  ok(page.includes('useState<Screen>("ride")'), "la pantalla del ciclocomputador conserva el protagonismo (arranque en Ride)");
}

console.log(`\nFASE 6 · modulos: ${pass} verificaciones OK\n`);
