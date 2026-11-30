// ============================================================
// Tabla FREE vs PRO - rediseño de planes (reevaluación v1.8.0,
// auditoría integral 2026-11-30: cada fila validada contra el
// código real de la app; ninguna regla vive aquí y en otro lado).
// ⚠️ Si cambia el gating, actualizar aquí también.
//   GRATIS, verificado sin gates:
//   · Ciclocomputador, GPS, mapa/destinos, ruta proyectada y
//     navegación (page.tsx, MapView, rutaProyectada — sin refs
//     comerciales), QR credencial (Wallet).
//   · Sensores Bluetooth, detección de caídas y seguridad general
//     (fase 2: SensorPanel, useSeguridadRide, fallDetect — gratis).
//   · Modalidades y terreno (fase 3: modalidades.ts — gratis).
//   · Desafíos con fecha (diarios/semanales/mensuales): gratis y
//     sin recompensas (pins.ts TIME_SERIES + ChallengesTab).
//   · Récords, comparativas, evolución por ruta y frecuencia
//     semanal (fase 5: records.ts, comparativas.ts — gratis).
//   · Segmentos creados por el usuario: sin gate Pro, "son tuyos"
//     (v1.13.15: StatsTab userSegStats + HistoryTab effortsByRide
//     usa userDefs en FREE; solo los 7 oficiales son Pro).
//   · Publicar experiencias en el muro: gratis (POST /api/experiences
//     sin entitlement); lo Pro son filtros, novedades y fotos extra.
//   Gates PRO (una sola fuente de verdad por regla):
//   · Desafíos del cerro y pines: solo el PRIMER desafío de cada
//     serie es gratis; el resto (y sus pines) requiere Pro
//     (pins.ts Tier.pro + evaluateAchievements {pro}).
//   · Constancias PDF: 3 al mes en FREE (proLicenseCore
//     FREE_CONSTANCIA_LIMIT + HistoryTab.exportPdf).
//   · Historial: últimos 20 en el ALMACÉN local (history.ts
//     FREE_RIDE_LIMIT + applyFreeCap; el registro en vivo nunca se
//     corta y el espejo server conserva todo: al activar Pro se
//     recupera el historial completo desde cloudSync).
//   · Estadísticas avanzadas: resumen mes a mes (statsMonthly) —
//     sub-pestaña Pro de StatsTab.
//   · Segmentos OFICIALES del cerro (StatsTab computeSegmentStats
//     sobre SEGMENTS; decisión del cliente 2026-11-22).
//   · Buscador universal + marcadores personales (MapView,
//     PRO_LOCK_COPY buscador/marcador).
//   · Muro: filtros y novedades en rutas favoritas (ExplorarView
//     onProLocked("muro") + novedadesMuro con isProActive; las
//     NOVEDADES además deciden en el SERVIDOR: /api/experiences/nuevas
//     responde permitido:false con esProServer sin revelar datos).
//   · Fotos por experiencia: FREE 1 · PRO 6 — decidido EN EL
//     SERVIDOR con esProServer (tabla ProDelivery), no en cliente.
//   · Export GPX: solo Pro (HistoryTab, lib/gpx).
//   · Temas de color, velocímetro, tamaño y minimapa (ConfigTab
//     proOnly).
//   Fuerza de cada gate (auditoría 2026-11-30, fila a fila):
//   SÓLIDOS server-side (no dependen del cliente): fotos (17) y
//   novedades del muro (16b) con esProServer; activación de códigos
//   con /api/licencia/validar (rate limit 10/min, secretos fuera del
//   APK). GATES DE CLIENTE (UX sobre datos locales: buscador,
//   GPX, stats mensual, segmentos oficiales, temas, desafíos/pines,
//   constancias e historial): un usuario técnico puede evadirlos
//   editando localStorage o forjando un código del secreto LEGADO
//   (público por diseño de grandfathering); la exposición queda
//   acotada a datos locales del propio usuario — DECISIÓN del dueño
//   (2026-11-30, cierre fases 1-7): el trade-off se MANTIENE así,
//   documentado y sin corregir; la fase 7 queda congelada y la
//   cadena de pagos intacta (acta completa:
//   download/acta-cierre-fases-1-7.md).
//   Nota de datos (CERRADA por decisión del dueño, 2026-11-30):
//   el backfill de compradores anteriores a ProDelivery se ejecutó
//   y verificó en producción: las únicas 2 ventas de la historia
//   (jhernansm93 y bharti.cartes, 6 y 7 nov, via=sync) YA tenían
//   fila con esProServer=true (query idéntica de proLicenseServer);
//   el dueño confirmó que NO hubo más ventas → cero objetivos.
//   Herramienta residual para el escenario hipotético (venta MP que
//   jamás llegue a ProDelivery): scripts/backfill_pro_delivery.mjs
//   (dry-run por defecto, entrega vía /api/pro/send-code).
//   Excepción multi-canal (fase 7): la compra por Play Billing
//   activa Pro en el cliente (playProOwned) pero NO crea fila en
//   ProDelivery, así que los beneficios resueltos server-side
//   (fotos, distintivo del muro) no la ven. DECISIÓN del dueño
//   (2026-11-30, cierre fases 1-7): la excepción queda ACEPTADA y
//   documentada; la verificación server de Play NO se implementa
//   en el alcance congelado (si se reabre, será una fase nueva).
// i18n: los textos son CLAVES del diccionario (src/lib/i18n.ts,
// grupos plan.* y p.*); PlanesTab y ProContextModal las pintan
// con t(). Las claves NO se comparan en lógica.
// ============================================================

export type PlanRow = {
  feature: string;
  free: string | boolean; // true = Sí · false = No · string = clave i18n
  pro: string | boolean;
};

export const PLAN_ROWS: PlanRow[] = [
  { feature: "plan.f.cc", free: true, pro: true },
  { feature: "plan.f.gps", free: true, pro: true },
  { feature: "plan.f.mapa", free: true, pro: true },
  { feature: "plan.f.qr", free: true, pro: true },
  { feature: "plan.f.sensores", free: true, pro: true },
  { feature: "plan.f.modalidades", free: true, pro: true },
  { feature: "plan.f.desafiosTiempo", free: true, pro: true },
  { feature: "plan.f.desafiosCerro", free: "plan.c.primero", pro: "plan.c.todos" },
  { feature: "plan.f.pines", free: "plan.c.retosGratis", pro: "plan.c.todos" },
  { feature: "plan.f.comparativas", free: true, pro: true },
  { feature: "plan.f.constancias", free: "plan.c.tresMes", pro: "plan.c.ilimitadas" },
  { feature: "plan.f.historial", free: "plan.c.ultimos20", pro: "plan.c.ilimitado" },
  { feature: "plan.f.stats", free: false, pro: true },
  { feature: "plan.f.buscador", free: false, pro: true },
  { feature: "plan.f.segmentos", free: "plan.c.tuyos", pro: "plan.c.todos" },
  { feature: "plan.f.muro", free: "plan.c.muroBasico", pro: "plan.c.muroCompleto" },
  { feature: "plan.f.fotos", free: "plan.c.unaFoto", pro: "plan.c.seisFotos" },
  { feature: "plan.f.gpx", free: false, pro: true },
  { feature: "plan.f.temas", free: false, pro: true },
];

/** Texto del beneficio Pro que abre el modal contextual del mapa.
 *  Valores = claves i18n (grupo p.*): ProContextModal las renderiza
 *  con t(copy.title) / t(copy.body) / t(copy.free). */
export const PRO_LOCK_COPY = {
  buscador: {
    title: "p.buscadorTitle",
    body: "p.buscadorBody",
    free: "p.buscadorFree",
  },
  marcador: {
    title: "p.marcadorTitle",
    body: "p.marcadorBody",
    free: "p.marcadorFree",
  },
  muro: {
    title: "p.muroTitle",
    body: "p.muroBody",
    free: "p.muroFree",
  },
} as const;

export type ProLockFeature = keyof typeof PRO_LOCK_COPY;
