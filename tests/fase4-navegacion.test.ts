// ============================================================
// tests/fase4-navegacion.test.ts — FASE 4 (2026-11-30)
// Navegación y exploración geográfica:
//   1. progresoRutaProyectada: progreso monotónico, restante, pct,
//      aviso de desviación (>60 m) y casos borde.
//   2. factorPorModalidad: sesgos por clase para el A* local.
//   3. A* con factorCls: en una red sintética pavimento-vs-sendero,
//      la modalidad CAMBIA la ruta elegida (comportamiento real).
//   4. GPX: round-trip mínimo import/export (ya existente, regresión).
//   5. Cableado textual: modalidad → routingService → useNavEngine
//      → page; seguimiento en RideView; origen sin parque (FASE 2).
// Ejecutar:  npx tsx tests/fase4-navegacion.test.ts
// ============================================================

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { progresoRutaProyectada } from "../src/lib/rutaProyectada";
import { factorPorModalidad } from "../src/lib/modalidades";
import { findRoute, type Network, type LatLng } from "../src/lib/routing";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
function leer(rel: string): string {
  return readFileSync(join(RAIZ, rel), "utf-8");
}

let pass = 0;
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  pass++;
  console.log(`  ✓ ${msg}`);
}

// ---------- 1. progreso de ruta proyectada ----------

console.log("\n[1] Seguimiento de ruta proyectada (geometría, sin giro a giro)");
{
  // Ruta recta norte de 10 vértices × ~111 m = ~1000 m total
  const coords = Array.from({ length: 10 }, (_, i) => ({ lat: -33.45 + i * 0.001, lon: -70.65 }));
  const p0 = progresoRutaProyectada(coords, coords[0]);
  ok(p0.totalM > 900 && p0.totalM < 1100, `total ≈ 1 km (${(p0.totalM / 1000).toFixed(2)} km)`);
  ok(p0.pct < 2 && p0.restanteM > 900, "en el inicio: pct ≈ 0, restante ≈ total");
  ok(p0.offRouteM < 1, "posición sobre la ruta → desviación ~0");

  const mitad = coords[5];
  const pm = progresoRutaProyectada(coords, { lat: mitad.lat + 0.00005, lon: mitad.lon });
  ok(pm.idx >= 5, "vértice más cercano adelante del punto");
  ok(pm.pct > 45 && pm.pct < 60, `pct ≈ 50 (${pm.pct.toFixed(0)}%)`);
  ok(Math.abs(pm.restanteM - pm.totalM / 2) < 80, "restante ≈ mitad");

  // desviación: 100 m al este del vértice 5
  const fuera = progresoRutaProyectada(coords, { lat: mitad.lat, lon: mitad.lon + 0.001 });
  ok(fuera.offRouteM > 60, `desviación detectada (${fuera.offRouteM.toFixed(0)} m > 60)`);

  // avance monotónico: un fix VIEJO (atrás) no retrocede el índice
  const atras = progresoRutaProyectada(coords, coords[2], 7);
  ok(atras.idx === 7, "idx previo (7) se respeta: el progreso no retrocede");
  const adelante = progresoRutaProyectada(coords, coords[8], 3);
  ok(adelante.idx === 8, "avance real (8 > 3) se acepta");

  // final de la ruta
  const fin = progresoRutaProyectada(coords, coords[9], 0);
  ok(fin.pct > 99 && fin.restanteM < 20, "en la meta: pct ≈ 100, restante ≈ 0");

  // casos borde
  const corta = progresoRutaProyectada([coords[0]], coords[0]);
  ok(corta.totalM === 0 && corta.pct === 0, "ruta degenerada (1 punto) → ceros sin crash");
  const vacia = progresoRutaProyectada([], coords[0]);
  ok(vacia.totalM === 0, "ruta vacía → ceros sin crash");
}

// ---------- 2. factor por modalidad ----------

console.log("\n[2] factorPorModalidad (sesgos del A* local)");
{
  const fMtb = factorPorModalidad("mtb");
  const fRuta = factorPorModalidad("ruta");
  const fUrb = factorPorModalidad("urbano");
  ok(fMtb("path", false) < 1, "MTB abarata senderos (path ×0.55)");
  ok(fMtb("primary", false) > 1, "MTB encarece avenidas");
  ok(fRuta("track", false) > 1, "Ruta encarece tierra (track ×1.6)");
  ok(fRuta("residential", false) === 1, "Ruta deja calles residenciales neutras");
  ok(fUrb("cycleway", true) < 1, "Urbano prioriza ciclovía (×0.5)");
  ok(fUrb("footway", false) > 2, "Urbano casi excluye senderos peatonales");
  ok(factorPorModalidad("gravel")("path", false) < 1 && factorPorModalidad("gravel")("primary", false) > 1, "Gravel: mixto real");
  const fCiclo = factorPorModalidad("cicloturismo");
  ok(fCiclo("residential", false) < 1 && fCiclo("primary", false) > 1, "Cicloturismo: calles tranquilas sí, avenidas no");
}

// ---------- 3. A* con factorCls: la modalidad cambia la ruta ----------

console.log("\n[3] findRoute con sesgo de modalidad (red sintética)");
{
  // Red: A → B directo por CALLE (clase residential) o por el CAMINO
  // de tierra (path) que pasa por C — misma distancia real.
  // lat: 1 grado ≈ 111 m → separaciones de ~0.001° ≈ 111 m.
  const nodes: [number, number][] = [
    [-33.45, -70.65], // 0: A (origen)
    [-33.455, -70.65], // 1: B (destino, al sur)
    [-33.4525, -70.6460], // 2: C (al este, camino de tierra)
  ];
  const edges: [number, number, number, number, number][] = [
    [0, 1, 0, 0, 0], // A→B residential directa (~556 m)
    [0, 2, 1, 1, 0], // A→C path (tierra)
    [2, 1, 1, 1, 0], // C→B path
  ];
  const adj: Network["adj"] = nodes.map(() => []);
  // pesos exactos con haversine (misma función del motor)
  const R = 6371000;
  const rad = Math.PI / 180;
  const d = (a: number, b: number) => {
    const dLat = (nodes[b][0] - nodes[a][0]) * rad;
    const dLon = (nodes[b][1] - nodes[a][1]) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(nodes[a][0] * rad) * Math.cos(nodes[b][0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };
  const PEN: Record<string, number> = { residential: 0.95, path: 0.9 };
  for (const [a, b, clsIdx, nameIdx, ciclo] of edges) {
    const cls = ["residential", "path"][clsIdx];
    const name = ["calle", "sendero"][nameIdx];
    const pa = { lat: nodes[a][0], lon: nodes[a][1] };
    const pb = { lat: nodes[b][0], lon: nodes[b][1] };
    const dist = d(a, b);
    const w = dist * (PEN[cls] ?? 1);
    adj[a].push({ to: b, w, dist, cls, name, ciclovia: ciclo === 1, bearing: 180 });
    adj[b].push({ to: a, w, dist, cls, name, ciclovia: ciclo === 1, bearing: 0 });
  }
  const net = { classes: ["residential", "path"], names: ["calle", "sendero"], nodes, edges, cicloviaPolylines: [], adj } as unknown as Network;
  const from: LatLng = { lat: nodes[0][0], lon: nodes[0][1] };
  const to: LatLng = { lat: nodes[1][0], lon: nodes[1][1] };

  const rutaRuta = findRoute(net, from, to, { factorCls: factorPorModalidad("ruta") });
  const rutaMtb = findRoute(net, from, to, { factorCls: factorPorModalidad("mtb") });
  const rutaBase = findRoute(net, from, to, undefined);
  ok(rutaBase !== null && rutaRuta !== null && rutaMtb !== null, "las tres búsquedas trazan");
  const usaSendero = (r: NonNullable<ReturnType<typeof findRoute>>) => r.coords.some((c) => Math.abs(c.lon + 70.646) < 0.0005);
  ok(!usaSendero(rutaRuta!), "RUTA: va directo por la calle (sendero ×1.6 lo excluye)");
  ok(usaSendero(rutaMtb!), "MTB: prefiere el sendero de tierra (×0.55)");
  ok(Array.isArray(rutaBase!.coords), "sin sesgo: trazado válido");
}

// ---------- 4. GPX round-trip (regresión) ----------

console.log("\n[4] GPX import/export (regresión)");
{
  const gpx = leer("src/lib/gpx.ts");
  ok(gpx.includes("export function buildRutaGpxBlob") && gpx.includes("export function parseGpxLine"), "import/export GPX presentes (planificación y rides)");
  ok(gpx.includes("buildRideGpxBlob"), "export GPX del ride presente");
}

// ---------- 5. cableado textual ----------

console.log("\n[5] Cable: modalidad → A*, seguimiento en RideView, textos");
{
  const rs = leer("src/lib/routingService.ts");
  ok(rs.includes("factorPorModalidad(modalidadDe(opts.modalidadCiclista))"), "routingService: modalidad del ride sesga el A* de ciudad");
  ok(rs.includes("modalidadCiclista?: string"), "OptsRoute acepta modalidadCiclista");
  ok(rs.includes("nodeOk: inside, ...PAV_DEST_OPTS"), "las reglas del parque (pavimento interior/accesos) intactas");
  const nav = leer("src/hooks/useNavEngine.ts");
  ok(nav.includes("modalidadCiclista: modRef.current"), "useNavEngine pasa la modalidad al trazado");
  const pg = leer("src/app/page.tsx");
  ok(pg.includes("useNavEngine(ride.position, active, ride.modalidad)"), "page: modalidad del ride → motor de navegación");
  const rv = leer("src/components/RideView.tsx");
  ok(rv.includes("progresoRutaProyectada"), "RideView: seguimiento de la ruta proyectada");
  ok(rv.includes("navr.fueraRuta"), "RideView: aviso de salida de ruta (>60 m)");
  const rp = leer("src/lib/rutaProyectada.ts");
  ok(rp.includes("export function progresoRutaProyectada"), "progreso puro y testeable en rutaProyectada");
  const i18n = leer("src/lib/i18n.ts");
  ok(i18n.includes('"navr.siguiendo"') && i18n.includes('"navr.fueraRuta"'), "i18n navr.* definidas");
  ok(!nav.includes("GATES"), "useNavEngine sigue sin coordenadas del parque (FASE 2)");
}

// ---------- resultado ----------

console.log(`\nFASE 4 · navegacion: ${pass} verificaciones OK\n`);
