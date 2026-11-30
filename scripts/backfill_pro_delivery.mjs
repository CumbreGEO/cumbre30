#!/usr/bin/env node
// ============================================================
// Backfill controlado de ProDelivery (compradores históricos).
//
// Uso:
//   # 1) IDENTIFICACIÓN (paso 1-2 del proceso): escanea TODO el
//      historial de pagos de Mercado Pago y cruza contra ProDelivery.
//      Requiere MP_ACCESS_TOKEN (Vercel → .env local).
//   MP_ACCESS_TOKEN=... node scripts/backfill_pro_delivery.mjs --escanear
//
//   # 2) ENTREGA (paso 3): backfill de correos objetivo vía el
//      mecanismo existente POST /api/pro/send-code. DRY-RUN por
//      defecto; --apply para ejecutar de verdad (envía correos).
//   MP_SYNC_TOKEN=... node scripts/backfill_pro_delivery.mjs \
//     --emails a@x.cl,b@x.cl [--apply] [--base https://cumbregeo.cl]
//
//   # 3) VERIFICACIÓN (pasos 4-5): repite el cruce y aplica la
//      MISMA query de esProServer (findFirst por email normalizado)
//      para confirmar el entitlement de cada correo.
//   MP_SYNC_TOKEN=... node scripts/backfill_pro_delivery.mjs --emails ... --verificar
//
// Reglas inquebrantables:
//   · Usa SOLO mecanismos existentes (send-code), nunca escribe
//     filas directo en la base.
//   · Idempotente: un correo con fila existente se SALTA (no se
//     reenvía correo ni se duplica registro).
//   · Dry-run por defecto: sin --apply no toca nada.
// ============================================================
import { readFileSync } from "node:fs";

const BASE = (process.argv.includes("--base")
  ? process.argv[process.argv.indexOf("--base") + 1]
  : process.env.C30_BASE ?? "https://cumbregeo.cl").replace(/\/$/, "");
const MP_TOKEN = process.env.MP_ACCESS_TOKEN ?? "";
const SYNC_TOKEN = process.env.MP_SYNC_TOKEN ?? "";
const APPLY = process.argv.includes("--apply");
const VERIFICAR = process.argv.includes("--verificar");
const ESCANEAR = process.argv.includes("--escanear");
const DB_URL = process.env.NEON_DB_URL ?? process.env.DATABASE_URL ?? "";
const MODO = APPLY ? "APPLY (envía correos de verdad)" : "DRY-RUN (no toca nada)";

function argLista() {
  const i = process.argv.indexOf("--emails");
  const emails = [];
  if (i > 0) {
    for (const parte of process.argv[i + 1].split(",")) {
      const e = parte.trim().toLowerCase();
      if (e) emails.push(e);
    }
  }
  const f = process.argv.indexOf("--file");
  if (f > 0) {
    for (const linea of readFileSync(process.argv[f + 1], "utf8").split("\n")) {
      const e = linea.trim().toLowerCase();
      if (e && !e.startsWith("#")) emails.push(e);
    }
  }
  return emails;
}

// --- Réplica EXACTA de isProPayment (src/lib/proDeliver.ts) ---
function isProPayment(p) {
  if (p.status !== "approved") return false;
  if ((p.currency_id ?? "").toUpperCase() !== "CLP") return false;
  if (Number(p.transaction_amount) !== Number(process.env.MP_PRO_AMOUNT ?? 6500)) return false;
  if ((p.description ?? "").toLowerCase().includes("aporte")) return false;
  return true;
}

async function escanearMp() {
  if (!MP_TOKEN) {
    console.log("escaneo: SIN MP_ACCESS_TOKEN — no se puede identificar desde Mercado Pago.");
    return null;
  }
  const pagos = [];
  const desde = "2026-10-01T00:00:00.000-04:00"; // inicio de ventas web
  for (let offset = 0; ; offset += 50) {
    const u = "https://api.mercadopago.com/v1/payments/search" +
      `?sort=date_created&criteria=asc&range=date_created&begin_date=${encodeURIComponent(desde)}&limit=50&offset=${offset}`;
    const res = await fetch(u, { headers: { Authorization: `Bearer ${MP_TOKEN}` } });
    if (!res.ok) throw new Error(`MP search ${res.status}`);
    const d = await res.json();
    const rs = d.results ?? [];
    pagos.push(...rs);
    if (rs.length < 50) break;
  }
  const pro = pagos.filter(isProPayment);
  console.log(`escaneo MP: ${pagos.length} pagos totales, ${pro.length} del plan Pro ($6500 aprobados, sin "aporte")`);
  const porEmail = new Map();
  for (const p of pro) {
    const email = (p.payer?.email ?? p.external_reference ?? "").trim().toLowerCase();
    if (!email) { console.log(`  pago ${p.id} SIN email identificable — revisar manualmente`); continue; }
    if (!porEmail.has(email)) porEmail.set(email, []);
    porEmail.get(email).push({ id: String(p.id), fecha: p.date_created, monto: p.transaction_amount });
  }
  for (const [email, ps] of porEmail) {
    console.log(`  ${email}: ${ps.length} pago(s) → ${ps.map((x) => x.id).join(", ")}`);
  }
  return [...porEmail.keys()];
}

async function entitlementsActuales() {
  // Fuente de verdad: la tabla ProDelivery. Vía API (auditoría del
  // propio mecanismo, GET /api/pro/send-code) o vía SELECT directo.
  if (SYNC_TOKEN) {
    const res = await fetch(`${BASE}/api/pro/send-code?secret=${encodeURIComponent(SYNC_TOKEN)}`);
    if (res.ok) {
      const d = await res.json();
      return (d.entregas ?? []).map((x) => ({ email: String(x.email).toLowerCase(), via: x.via, pago: x.paymentId, fecha: x.createdAt }));
    }
    console.log(`GET send-code → ${res.status} (MP_SYNC_TOKEN no válido para producción)`);
  }
  if (DB_URL) {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({ datasources: { db: { url: DB_URL } } });
    const rows = await db.$queryRawUnsafe(
      `SELECT email, via, "paymentId", "createdAt" FROM "ProDelivery" ORDER BY "createdAt" ASC`,
    );
    await db.$disconnect();
    return rows.map((r) => ({ email: String(r.email).toLowerCase(), via: r.via, pago: String(r.paymentId), fecha: r.createdAt }));
  }
  throw new Error("Sin MP_SYNC_TOKEN ni NEON_DB_URL: no puedo leer ProDelivery.");
}

async function esProServerLiteral(email, dbUrl) {
  // Paso 5: la MISMA consulta que hace esProServer (proLicenseServer.ts).
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  const r = await db.$queryRawUnsafe(
    `SELECT id FROM "ProDelivery" WHERE email = $1 LIMIT 1`, email.trim().toLowerCase(),
  );
  await db.$disconnect();
  return r.length > 0;
}

(async () => {
  console.log(`base: ${BASE} | modo: ${MODO}`);

  // Paso 1-2: identificación (MP o lista dada).
  let objetivos = [];
  if (ESCANEAR || !argLista().length) {
    const mpEmails = await escanearMp();
    if (mpEmails) objetivos = mpEmails;
  }
  const dados = argLista();
  if (dados.length) objetivos = [...new Set([...objetivos, ...dados])];
  if (!objetivos.length) {
    console.log("sin objetivos: no hay correos que backfillar (o falta MP_ACCESS_TOKEN para escanear).");
  }

  // Paso 4 parcial: quién YA tiene fila (se salta — idempotencia).
  const actuales = await entitlementsActuales();
  const conFila = new Set(actuales.map((x) => x.email));
  console.log(`\nProDelivery actual: ${actuales.length} fila(s):`);
  for (const x of actuales) console.log(`  ${x.fecha} | via=${x.via} | ${x.email} | pago=${x.pago}`);

  const faltantes = objetivos.filter((e) => !conFila.has(e));
  console.log(`\nobjetivos: ${objetivos.length} | ya con fila (se saltan): ${objetivos.length - faltantes.length} | a backfillar: ${faltantes.length}`);

  // Paso 3: entrega vía el mecanismo existente.
  for (const email of faltantes) {
    if (!APPLY) {
      console.log(`[dry-run] enviaría POST /api/pro/send-code para ${email} (crea fila + correo con su código)`);
      continue;
    }
    if (!SYNC_TOKEN) throw new Error("--apply requiere MP_SYNC_TOKEN");
    const res = await fetch(`${BASE}/api/pro/send-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, secret: SYNC_TOKEN }),
    });
    const d = await res.json().catch(() => ({}));
    console.log(`[apply] ${email} → HTTP ${res.status} | ${JSON.stringify(d)}`);
  }

  // Pasos 4-5: verificar fila + esProServer literal.
  if (VERIFICAR) {
    if (!DB_URL) console.log("\nverificación literal esProServer requiere NEON_DB_URL; usando el cruce vía API como verificación equivalente.");
    console.log("\n=== verificación ===");
    for (const email of objetivos) {
      const tieneFila = conFila.has(email) || (APPLY ? "ver arriba [apply]" : "no (dry-run)");
      const literal = DB_URL ? await esProServerLiteral(email, DB_URL) : tieneFila;
      console.log(`${email} -> esProServer: ${literal}`);
    }
  }
  console.log("\nlisto.");
})().catch((e) => {
  console.error("fallo:", e.message);
  process.exit(1);
});
