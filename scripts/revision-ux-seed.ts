// ============================================================
// Semilla de contenido para la revisión UX (2026-11-30):
// usuario de prueba + 6 rutas públicas reales de Santiago (con POIs)
// + 3 experiencias de muro. Rutas creadas vía la API real
// (POST /api/routes) para respetar validaciones y versionado.
// Ejecutar: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/cumbre30 \
//   bun scripts/revision-ux-seed.ts
// ============================================================
import { PrismaClient } from "@prisma/client";
import { POST as CREAR_RUTA } from "../src/app/api/routes/route";
import { hashPassword } from "../src/lib/auth";
import { type Punto } from "../src/lib/routeGeo";

const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL! } } });

function req(method: string, path: string, token: string | null, body?: unknown): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

// Anillo alrededor de un centro (loop) o ida (línea) — coords plausibles.
function loop(clat: number, clon: number, rLat: number, rLon: number, n = 24, elipse = 1): Punto[] {
  const cs: Punto[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    cs.push({ lat: clat + rLat * Math.sin(a), lon: clon + rLon * Math.cos(a) * elipse });
  }
  return cs;
}
function linea(lat1: number, lon1: number, lat2: number, lon2: number, n = 20, curva = 0): Punto[] {
  const cs: Punto[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    cs.push({ lat: lat1 + (lat2 - lat1) * t + curva * Math.sin(t * Math.PI), lon: lon1 + (lon2 - lon1) * t });
  }
  return cs;
}

const RUTAS: { nombre: string; descripcion: string; modalidad: string; coords: Punto[]; distKm: number; gainM: number; difF: number; difT: number; attrs: string[]; pois?: { lat: number; lon: number; tipo: string; nombre: string; nota?: string }[] }[] = [
  { nombre: "Vuelta Cerro San Cristóbal", descripcion: "Clásico loop por el parque con miradores sobre Santiago. Camino de tierra compacta, sombra parcial y fuente a mitad de subida.", modalidad: "montana", coords: loop(-33.418, -70.63, 0.04, 0.05, 28), distKm: 11.2, gainM: 320, difF: 3, difT: 3, attrs: ["escenica", "miradores", "descanso"],
    pois: [
      { lat: -33.398, lon: -70.632, tipo: "mirador", nombre: "Mirador Terraza Bellavista", nota: "Mejor luz al atardecer" },
      { lat: -33.408, lon: -70.641, tipo: "agua", nombre: "Fuente Góndola", nota: "Solo verano" },
      { lat: -33.425, lon: -70.618, tipo: "descanso", nombre: "Bancas del parrón" },
    ] },
  { nombre: "Ciclovía Andrés Bello", descripcion: "Ciclovía urbana plana junto al Mapocho, ideal para principiantes y paseo familiar. Asfalto liso, muy transitada los fines de semana.", modalidad: "urbana", coords: linea(-33.435, -70.61, -33.455, -70.63, 18), distKm: 6.8, gainM: 40, difF: 1, difT: 1, attrs: ["familiar", "principiantes"] },
  { nombre: "Subida El Salto → Antenas", descripcion: "Empinada por El Salto hasta las antenas: 4 km de grampa constante con pendientes de dos dígitos. Premio: la vista de 360°.", modalidad: "montana", coords: linea(-33.398, -70.638, -33.378, -70.632, 16, 0.01), distKm: 5.4, gainM: 380, difF: 4, difT: 3, attrs: ["desafiante", "miradores"] },
  { nombre: "Parque Bicentenario loop", descripcion: "Anillo plano por el Parque Bicentenario y el puente sobre el Mapocho. Perfecta para pasear con niños o sacar el rodillo al aire libre.", modalidad: "urbana", coords: loop(-33.422, -70.607, 0.018, 0.022, 20), distKm: 4.9, gainM: 15, difF: 1, difT: 1, attrs: ["recreativa", "descanso", "familiar"] },
  { nombre: "Santiago → Manquehue", descripcion: "Mixta: se pedalea por Av. El Golf y luego sube el sendero del Manquehue. Exige buen estado físico; la bajada es técnica y con tránsito de peatones.", modalidad: "mixta", coords: linea(-33.415, -70.585, -33.365, -70.57, 22, 0.015), distKm: 13.6, gainM: 640, difF: 4, difT: 4, attrs: ["desafiante", "escenica"],
    pois: [{ lat: -33.375, lon: -70.572, tipo: "agua", nombre: "Grifo del estacionamiento" }] },
  { nombre: "Quebrada de Macul suave", descripcion: "Entrada suave a la Quebrada de Macul por el camino de servicio: ripio firme, cruce de estero y sombra de eucaliptos casi todo el trayecto.", modalidad: "mixta", coords: loop(-33.478, -70.555, 0.025, 0.03, 22), distKm: 8.7, gainM: 180, difF: 3, difT: 2, attrs: ["escenica", "descanso"] },
];

const EXPS: { ruta: string; diasAtras: number; comentario: string; condiciones: string[]; observacion?: string }[] = [
  { ruta: "Vuelta Cerro San Cristóbal", diasAtras: 3, comentario: "La subida por el lado norte está impecable después de la lluvia de la semana. Bajamos por el túnel del ferrocarril y la vista estaba espectacular con la cordillera nevada completa.", condiciones: ["camino_ok", "sombra", "agua"], observacion: "Fuente funcionando" },
  { ruta: "Ciclovía Andrés Bello", diasAtras: 9, comentario: "Ojo: entre Puente Pío Nono y la feria hay un tramo con bacheo mal terminado que sacude fuerte. El resto impecable, con sombra buena casi toda la mañana.", condiciones: ["mucho_trafico", "otro"], observacion: "Tramo irregular ~200 m" },
  { ruta: "Subida El Salto → Antenas", diasAtras: 15, comentario: "Grampa de verdad: la hice en 38 minutos sin parar y me dejó frito. La recompensa al llegar arriba vale cada pedalazo, el cielo estaba clarísimo.", condiciones: ["camino_ok", "sombra"] },
];

(async () => {
  // limpiar corridas anteriores
  const viejos = await db.user.findMany({ where: { email: { startsWith: "revision-ux" } } });
  for (const u of viejos) await db.user.delete({ where: { id: u.id } }); // cascade borra rutas/experiencias

  const user = await db.user.create({ data: { email: "revision-ux@test.local", username: "revisionux", passwordHash: await hashPassword("pedalea-ux-30") } });
  const token = "tok-ux-" + Date.now();
  await db.session.create({ data: { userId: user.id, token, expiresAt: new Date(Date.now() + 86_400_000) } });

  const ids: Record<string, string> = {};
  for (const r of RUTAS) {
    const res = await CREAR_RUTA(req("POST", "/api/routes", token, {
      nombre: r.nombre, descripcion: r.descripcion, modalidad: r.modalidad,
      coords: r.coords, distKm: r.distKm, gainM: r.gainM,
      dificultadFisica: r.difF, dificultadTecnica: r.difT, attrs: r.attrs,
      pois: r.pois ?? [],
    }));
    const data = (await res.json()) as { route?: { id?: string }; id?: string; error?: string };
    const id = data.route?.id ?? data.id;
    if (!id) throw new Error(`ruta ${r.nombre} → ${res.status} ${JSON.stringify(data).slice(0, 160)}`);
    ids[r.nombre] = id;
    console.log(`ruta: ${r.nombre} ✓`);
  }

  for (const e of EXPS) {
    const v = await db.routeVersion.findFirst({ where: { routeId: ids[e.ruta] }, orderBy: { id: "desc" } });
    if (!v) throw new Error(`sin versión para ${e.ruta}`);
    await db.routeExperience.create({
      data: {
        routeId: ids[e.ruta], routeVersionId: v.id, userId: user.id,
        fechaRealizacion: new Date(Date.now() - e.diasAtras * 86400000).toISOString(),
        comentario: e.comentario, condiciones: e.condiciones, observacion: e.observacion ?? null,
      },
    });
    console.log(`experiencia: ${e.ruta} ✓`);
  }
  console.log(`listo: usuario revision-ux@test.local (sesión ${token}) · ${RUTAS.length} rutas · ${EXPS.length} experiencias`);
  await db.$disconnect();
})().catch(async (e) => {
  console.error("fallo:", String(e).slice(0, 300));
  await db.$disconnect();
  process.exit(1);
});
