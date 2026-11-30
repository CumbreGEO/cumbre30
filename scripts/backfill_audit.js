// Auditoría de solo lectura sobre producción (Neon): ProDelivery,
// usuarios registrados y análisis de ventana para el backfill.
// Solo ejecuta SELECT. La URL se arma aquí y no se imprime.
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "fs";

const pw = readFileSync("/tmp/audit_pw", "utf8").trim();
const url = `postgresql://c30_audit_temp:${encodeURIComponent(pw)}@ep-proud-tree-b6pnoofr.c-2.sa-east-1.aws.neon.tech/neondb?sslmode=require`;
const db = new PrismaClient({ datasources: { db: { url } } });

// Query idéntica a esProServer (proLicenseServer.ts): findFirst por email normalizado.
function esProServerQuery(email) {
  return db.$queryRawUnsafe(
    `SELECT id, email, "paymentId", amount, via, "createdAt" FROM "ProDelivery" WHERE email = $1 LIMIT 1`,
    email.trim().toLowerCase(),
  );
}

(async () => {
  // 1) Todas las entregas registradas (tabla pequeña).
  const rows = await db.$queryRawUnsafe(
    `SELECT email, "paymentId", amount, via, "createdAt" FROM "ProDelivery" ORDER BY "createdAt" ASC`,
  );
  console.log("=== ProDelivery (producción) ===");
  console.log("total_filas:", rows.length);
  for (const r of rows) {
    console.log(
      `${new Date(r.createdAt).toISOString().slice(0, 16)} | via=${r.via} | $${r.amount} | ${r.email} | pago=${String(r.paymentId).slice(0, 24)}`,
    );
  }
  const primera = rows[0] ? new Date(rows[0].createdAt).toISOString() : "—";
  console.log("primera_fila:", primera);

  // 2) Pool de usuarios registrados.
  const users = await db.$queryRawUnsafe(
    `SELECT email, username, "createdAt" FROM "User" ORDER BY "createdAt" ASC`,
  );
  console.log("\n=== User (producción) ===");
  console.log("total_usuarios:", users.length);
  for (const u of users) {
    console.log(
      `${new Date(u.createdAt).toISOString().slice(0, 10)} | ${u.email} | ${u.username}`,
    );
  }

  // 3) Cruce: ¿algún usuario registrado ya tiene fila ProDelivery?
  const conFila = new Set(rows.map((r) => String(r.email).toLowerCase()));
  console.log("\n=== Cruce usuarios vs entitlement server ===");
  for (const u of users) {
    const email = String(u.email).toLowerCase();
    console.log(`${email} -> esProServer(equivalente): ${conFila.has(email) ? "true" : "false"}`);
  }

  // 4) Verificación literal de esProServer para cada email con fila.
  console.log("\n=== esProServer (query idéntica) para emails con fila ===");
  for (const email of [...conFila]) {
    const found = await esProServerQuery(email);
    console.log(`${email} -> ${found.length > 0 ? "true" : "false"} (via=${found[0]?.via ?? "?"})`);
  }

  await db.$disconnect();
})().catch(async (e) => {
  console.error("fallo:", String(e.message).slice(0, 300));
  try { await db.$disconnect(); } catch {}
  process.exit(1);
});
