// Medición de CT-G8 en producción (decisión de calibración del objetivo p95).
//
//   A) Componente DB: la MISMA findMany del endpoint /api/routes/catalog
//      (bbox + cells hasSome + status publicado, take 20) contra la base
//      de PRODUCCIÓN (Neon), 25 iteraciones → p50/p95 del componente base.
//   B) Extremo a extremo serverless: GET real a /api/routes/catalog en
//      cumbregeo.cl con sesión temporal de un usuario QA existente →
//      p50/p95 red+función+DB. Baseline sin DB: POST /api/licencia/validar
//      (verificación HMAC pura, sin tocar la base).
//   Limpieza: la sesión temporal se BORRA al final. El rol de lectura
//      (c30_audit_temp) lo borra el orquestador por API.
//   Ejecutar: bun scripts/ctg8-produccion.mjs
import { PrismaClient } from "@prisma/client";
import { cellsForViewport } from "../src/lib/routeGeo";
import { readFileSync } from "node:fs";

const pw = readFileSync("/tmp/audit_pw", "utf8").trim();
const DB_URL = `postgresql://c30_audit_temp:${encodeURIComponent(pw)}@ep-proud-tree-b6pnoofr.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require`;
const BASE = "https://cumbregeo.cl";
const N = 25;
// Mismo viewport del CT-G8 original (Santiago centro).
const V = { n: -33.4, s: -33.5, e: -70.5, o: -70.6 };

const db = new PrismaClient({ datasources: { db: { url: DB_URL } } });
function p(qs: number[]): number {
  const t = [...qs].sort((a, b) => a - b);
  return t[Math.floor(t.length * 0.95) - 1] ?? t[t.length - 1];
}
function resumen(nombre: string, tiempos: number[]): void {
  const t = [...tiempos].sort((a, b) => a - b);
  console.log(
    `${nombre}: p50 ${t[Math.floor(t.length / 2)].toFixed(1)} ms · p95 ${p(tiempos).toFixed(1)} ms · min ${t[0].toFixed(1)} · max ${t[t.length - 1].toFixed(1)}`,
  );
}

(async () => {
  // ---- A) componente DB en producción ----
  const total = await db.route.count();
  const publicados = await db.route.count({ where: { status: "publicado", removedAt: null } });
  console.log(`producción: ${total} rutas (${publicados} publicadas)`);
  const cells = cellsForViewport(V.n, V.s, V.e, V.o);
  const where = {
    status: "publicado",
    removedAt: null,
    minLat: { lte: V.n },
    maxLat: { gte: V.s },
    minLon: { lte: V.e },
    maxLon: { gte: V.o },
    cells: { hasSome: cells },
  } as const;
  const tiemposDb: number[] = [];
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    const r = await db.route.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, select: { id: true } });
    tiemposDb.push(performance.now() - t0);
    if (i === 0) console.log(`  (primera consulta devolvió ${r.length} rutas)`);
  }
  resumen("A·DB puro (findMany producción)", tiemposDb);

  // ---- B) extremo a extremo ----
  const qa = await db.user.findFirst({ where: { email: "qa.sync.gpefjf@test.cl" } });
  if (!qa) throw new Error("usuario QA no encontrado");
  const tok = "tok-ctg8-" + Date.now();
  await db.session.create({ data: { userId: qa.id, token: tok, expiresAt: new Date(Date.now() + 3_600_000) } });
  try {
    const url = `${BASE}/api/routes/catalog?n=${V.n}&s=${V.s}&e=${V.e}&o=${V.o}&take=20`;
    const tiemposE2E: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = performance.now();
      const res = await fetch(url, { headers: { Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(20000) });
      await res.json();
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      tiemposE2E.push(performance.now() - t0);
    }
    resumen("B·E2E serverless (endpoint real)", tiemposE2E);

    const tiemposRtt: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = performance.now();
      await fetch(`${BASE}/api/licencia/validar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nadie@test.cl", code: "XXXX-XXXX-XXXX-XXXX" }),
        signal: AbortSignal.timeout(20000),
      }).then((r) => r.json());
      tiemposRtt.push(performance.now() - t0);
    }
    resumen("B·baseline sin DB (validar HMAC)", tiemposRtt);
    console.log(`\nlectura: componente red+función ≈ baseline; componente DB remoto ≈ A−baseline_local;\nobjetivo calibrado sugerido = p95(E2E medido) + margen para catálogo 10k (≈10 ms de query local).`);
  } finally {
    await db.session.deleteMany({ where: { token: tok } });
    console.log("sesión temporal borrada");
  }
  await db.$disconnect();
})().catch(async (e) => {
  console.error("fallo:", String(e).slice(0, 300));
  try { await db.$disconnect(); } catch {}
  process.exit(1);
});
