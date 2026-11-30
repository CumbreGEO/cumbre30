# Acta de cierre — Fases 1–7 de Cumbre30

**Fecha:** 2026-11-30
**Decisión del dueño:** Fase 7 se congela sin más modificaciones. El trade-off de los gates locales se mantiene documentado. La cadena de pagos se conserva intacta. Las fases 1–7 quedan cerradas según las verificaciones reportadas.
**Alcance de este acta:** registrar el estado final verificado de la fase 7 (comercialización), la cadena de pagos y licencias, el backfill de compradores, y las decisiones que quedan grabadas en el código.

---

## 1. Decisión de cierre

El dueño del proyecto resolvió, con fecha de este acta:

1. **No modificar más la fase 7.** La matriz FREE/PRO de 19 filas queda como está: ni nuevas reglas comerciales ni cambios de gating.
2. **Mantener documentado el trade-off de los gates locales.** La diferencia de fuerza entre gates server-side y gates de cliente es un trade-off aceptado, no un defecto pendiente: se conserva documentado en el header de `src/lib/planData.ts` (acta canónica) y en esta acta.
3. **Conservar intacta la cadena de pagos.** No se toca `proDeliver.ts` ni las rutas `/api/mp/*`, `/api/pro/*`, `/api/licencia*`.
4. **Cerrar formalmente las fases 1–7** según las verificaciones reportadas durante esta sesión de auditoría.

Consecuencia directa: la excepción multi-canal de Play Billing queda **aceptada sin verificación server** (ver §5) y no se implementará dentro del alcance congelado.

## 2. Matriz FREE/PRO: auditoría fila a fila (19/19)

Auditoría ejecutada y verificada contra el código real (v1.29.27, commit `e79631d`), sin asumir que un gate protege solo porque aparece en la tabla. Resultado: **cero discrepancias de gating** — cada gate implementa exactamente lo que la matriz declara.

Verificaciones mecánicas por grupo de filas:

| Filas | Verificación | Resultado |
|---|---|---|
| 1–7, 10 (núcleo gratis) | Búsqueda de referencias comerciales en motor, Wallet, rutaProyectada, sensores, modalidades, récords/comparativas | Sin gates — correcto |
| 8–9 (desafíos cerro y pines) | `evaluateAchievements` en `src/lib/pins.ts`: `break` corta la cadena Pro en series, `continue` salta retos Pro sin cortar los gratis | Primero de cada serie sin flag `pro` (km_10, gain_300, park_clean_1, met_109 = gratis); 24 tiers Pro |
| 11 (constancias 3/mes) | `exportPdf` chequea el plan **antes** de generar el PDF; contador incrementa solo tras entrega exitosa | Correcto |
| 12 (historial 20) | `applyFreeCap` solo en `saveRide`/`writeAllRides` (almacén); registro en vivo nunca se corta; espejo server permite recuperar todo al activar Pro | Correcto |
| 13 (mes a mes) | Cálculo ocurre, render gated tras `pro.active` (datos locales: gate de UX por diseño) | Correcto |
| 14 (buscador + marcadores) | En FREE no se renderiza el input: solo el botón que abre el modal Pro | Bloqueo estructural |
| 15 (segmentos) | Oficiales gated (`computeSegmentStats` sobre `SEGMENTS`); propios sin gate (`userSegStats`/`userDefs`) | Correcto |
| 16 (muro) | `gateFiltros()` no toca estado en FREE; novedades deciden **además en el servidor** (`/api/experiences/nuevas` → `esProServer` → `permitido:false` sin revelar datos) | Hallazgo positivo: más fuerte de lo documentado |
| 17 (fotos 1/6) | Decidido server-side con `esProServer`; único verbo POST (sin bypass por PATCH/DELETE); `experiences` POST no acepta fotos inline | Sólido |
| 18 (export GPX) | Chequeo del plan antes de leer pista/generar blob | Correcto |
| 19 (temas/velocímetro/minimapa) | `proOnly && !pro` bloquea el pick en ConfigTab; voz e intervalos correctamente gratis | Correcto |

## 3. Fuerza de los gates (trade-off registrado, no corregido)

- **Sólidos server-side** (no dependen del cliente): fotos por experiencia (fila 17), novedades del muro (16b) vía `esProServer` sobre ProDelivery; activación de códigos con `/api/licencia/validar` (rate limit 10/min, secretos fuera del APK).
- **Gates de cliente** (UX sobre datos locales): buscador, GPX, stats mensual, segmentos oficiales, temas, desafíos/pines, constancias, historial. Un usuario técnico puede evadirlos editando localStorage o forjando un código del secreto **legado** (público por diseño del grandfathering). La exposición queda acotada a datos locales del propio usuario.
- **Decisión:** este trade-off **se mantiene como está**. No se corrige. Su documentación vive en el header de `planData.ts` y en esta acta.

## 4. Cadena de pagos y licencias: verificada intacta

Cadena completa verificada en el código (sin modificaciones):

- **Webhook MP** (`/api/mp/webhook`): nunca confía en el body; verifica cada pago contra la API de Mercado Pago antes de entregar.
- **Criterio de venta Pro** (`isProPayment` en `src/lib/proDeliver.ts`): aprobado + CLP + monto exacto ($6.500, configurable por `MP_PRO_AMOUNT`) + título sin "aporte".
- **Sync por polling** (`/api/mp/sync`): red de seguridad del webhook; protegido por `MP_SYNC_TOKEN` con comparación timing-safe (C-04).
- **Entrega idempotente** (`deliverCodeForPayment`): una sola entrega por `paymentId`; la fila en ProDelivery se escribe **solo tras envío exitoso** del correo; reintentos seguros.
- **Respaldo manual** (`/api/pro/send-code`): mismo mecanismo, protegido por `MP_SYNC_TOKEN`; auditoría vía GET.
- **Licencias**: `/api/licencia` solo con `ADMIN_KEY`; `/api/licencia/validar` con rate limit 10/min; activación **server-first** con fallback offline únicamente al secreto legado (grandfathering de licencias ya emitidas).
- **Sin middleware**: cada ruta API se defiende sola — patrón consistente del proyecto.

## 5. Excepción multi-canal de Play Billing: aceptada

Estado (ya documentado en fase 7): la compra por Play Billing activa Pro en el cliente (`playProOwned`) pero **no crea fila en ProDelivery**, por lo que los beneficios resueltos server-side (fotos 6, novedades del muro) no son visibles para ese comprador hasta que exista verificación server de Play.

**Decisión de cierre:** la excepción queda **aceptada y documentada**; la verificación server de Play no se implementará dentro del alcance congelado. Si en el futuro se reabre, el lugar natural es una fase nueva, no una modificación de la fase 7.

## 6. Backfill de compradores históricos: cerrado

Ejecutado y verificado en producción (v1.29.28/29, commits `5cc14bd` y `80d79b8`):

- El universo de compradores es **cerrado**: las únicas 2 ventas de la historia (jhernansm93 y bharti.cartes, 6 y 7 de noviembre, `via=sync`) son todas las que existieron — confirmado por el dueño.
- Ambas filas existen en ProDelivery con `paymentId` real de MP y **`esProServer=true`**, verificado con la query idéntica de `proLicenseServer.ts` (findFirst por email normalizado). No hubo nada que corregir: el mecanismo automático nunca falló.
- Los demás registros de `User` son cuentas QA de tests, sin compra — sin tocar.
- Auditoría sobre producción realizada en **solo lectura** con rol temporal `c30_audit_temp`, creado y borrado por API — cero residuos.
- Herramienta residual persistida para el único escenario futuro posible (venta MP que jamás llegue a ProDelivery: pagos >48 h antes del sync, o SMTP caído en el único intento de webhook): `scripts/backfill_pro_delivery.mjs` — escaneo total de MP con réplica de `isProPayment`, cruce idempotente, entrega vía el mecanismo existente `POST /api/pro/send-code`, **dry-run por defecto**. Requiere `MP_ACCESS_TOKEN`/`MP_SYNC_TOKEN` (viven en Vercel, nunca en el repo).

## 7. QA final y estado del despliegue

- `typecheck`: 0 errores en `src/` y `tests/` (alcance canónico de QA del proyecto).
- `tests/fase7-comercial.test.ts`: **23 verificaciones OK**.
- `npm run build`: OK.
- Commits de cierre: `e79631d` (auditoría 19/19 + acta de gates), `5cc14bd` (backfill: herramientas + verificación), `80d79b8` (nota de datos cerrada), y el commit de esta acta.
- Despliegue Vercel: READY para cada push verificado.

## 8. Qué queda fuera del alcance congelado

Estos ítems **no son deudas de la fase 7**; quedan como posibles fases futuras, sin compromiso:

1. Verificación server de Play Billing (elimina la excepción de §5).
2. Ejecución del escaneo completo de MP si algún día se sospecha una venta no entregada (`scripts/backfill_pro_delivery.mjs --escanear`).
3. Modernización de los scripts de debug de `scripts/*.ts` de la era routing (44 errores de typecheck pre-existentes, fuera del alcance canónico de QA en `src/` y `tests/`).

---

**Estado final: fases 1–7 cerradas.** El producto queda con su matriz comercial de 19 filas en producción, cadena de pagos intacta y verificada, entitlement server coherente (2 compradores, ambos reconocidos por `esProServer`) y el trade-off de gates locales registrado como decisión, no como pendiente.
