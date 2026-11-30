# Informe de revisión de módulos y experiencia de usuario — Cumbre30

**Fecha:** 2026-11-30 · **Build:** v1.29.31 (standalone local, base QA sembrada) · **Correcciones:** v1.29.33 (ver §8)
**Método:** recorrido real en navegador Chromium con viewport de teléfono **412×915** (formato real del ciclocomputador), sesión autenticada por cookie, contenido sembrado (6 rutas públicas con POIs, 3 experiencias de muro, 14 viajes GPS con métricas coherentes) y prueba de falta de conexión con emulación offline. Capturas en [`download/revision-ux/`](revision-ux/). Se revisó el código de soporte donde la pantalla no alcanzaba a demostrar el comportamiento.
**Fuera de alcance de esta pasada:** APK nativo (sensores Bluetooth reales, voz en segundo plano), iOS, tablet y escritorio — de eso responden las suites automatizadas (fase2/fase3, 23 suites en verde).

---

## Resumen ejecutivo

| # | Severidad | Hallazgo | Área |
|---|---|---|---|
| UX-1 | 🔴 Alta | Sin conexión, navegar a **Credencial crashea la app** (chunk no precacheado y sin error boundary en todo `src/`) → pantalla blanca | Credencial |
| UX-2 | 🔴 Alta | En la vista Ride **pre-ride**, los chips de tipo/terreno **tapan la fila de métricas** (Pendiente / Precisión / En parque): texto fantasma visible | Inicio |
| UX-3 | ⚪ Falso positivo | ~~El buscador "Ir a..." imita un select pero abre el paywall~~ — verificado en vivo: el select del minimapa es REAL y funcional (accesos en bici + listado); la puerta Pro del texto libre (SearchCard) ya tiene el diseño correcto con badge PRO | Inicio |
| UX-4 | 🟡 Media | **"Mis rutas" cuenta solo lo del dispositivo** (00) aunque el usuario tenga rutas publicadas en el servidor; el empty state le pide crear rutas | Exploración |
| UX-5 | 🟡 Media | La vista **Credencial es un muro de texto** (2 párrafos largos ~14px) para algo que se consulta rápido en terreno | Credencial |
| UX-6 | 🟡 Media | **Desafíos y recompensas** viven como sub-pestaña dentro de Perfil → profundidad de navegación inconsistente con su peso comercial (2 filas de la matriz) | Estadísticas |
| UX-7 | 🟡 Media (parcial) | ~~"Recolecta · 17:28"~~ — es **"Recoleta"**, la comuna real geocodificada (BigDataCloud): dato correcto, no microcopy. Queda la leyenda **"Fuente: Demo (...)"**, que sí era confusa | Inicio |
| UX-8..12 | 🟢 Baja | Truncamientos de chips/cards, guion final en "C30P-XXXX-", sin badge Pro en el menú de Personalización, botón de detener más pequeño que Pausar, banner Parquemet alto en primera pantalla | Varias |

**Lo que está muy bien (verificado en pantalla, no en el papel):** jerarquía del ride en vivo impecable (velocímetro gigante, distancia/tiempo claras, filtros desaparecen al pedalear, "Demo activo" honesto); el motor de estadísticas es **exactamente consistente** (verificación numérica abajo); caps FREE comunicados con honestidad; plan Pro con propuesta de valor clarísima ($7.650 pago único) y activación en 3 pasos; locks centralizados con i18n completo; la app shell **resiste offline** (tiles cacheados, todo el resto navegable); el servidor **recalcula y valida** los datos declarados (distancia de una ruta sembrada se corrigió sola).

---

## 1. Inicio y ciclocomputador

**Capturas:** [`01-inicio.png`](revision-ux/01-inicio.png) · [`17-inicio-sin-banner.png`](revision-ux/17-inicio-sin-banner.png) · [`18-metricas-fondo.png`](revision-ux/18-metricas-fondo.png) · [`20-ride-vivo.png`](revision-ux/20-ride-vivo.png)

Funciona muy bien: la vista Ride es la home y su jerarquía durante el pedaleo es la correcta — velocidad en tipografía enorme (>60px, legible a distancia), DISTANCIA y TIEMPO en tarjetas dedicadas, PAUSAR ancho y accesible con el pulgar, SOS siempre visible, y los filtros de terreno desaparecen al iniciar ride (la pantalla se simplifica sola). El CTA "Iniciar ride" ocupa ancho completo. El estado "Demo activo" durante el ride web es honesto (no finge GPS real).

- **UX-2 (Alta) — solape pre-ride:** con la vista en reposo, la fila de mini-métricas (Pendiente ⌄ / Precisión ⌄ / En parque ⌄) queda **parcialmente cubierta por las dos filas de chips** (Ruta/MTB/Gravel… y Sin terreno/Asfalto…): se ve texto fantasma entre los chips y los indicadores recortados al borde. Evidencia clara en [`18-metricas-fondo.png`](revision-ux/18-metricas-fondo.png). *Recomendación:* dejar los filtros en una sola fila scrolleable o moverlos debajo de la banda completa de métricas; es estado pre-ride, no afecta el ride activo.
- **UX-3 (Media) — "Ir a..."** tiene chevron de `<select>` nativo; en FREE es la puerta del modal Pro (bloqueo estructural correcto, pero la affordance hace creer que es un selector funcional). *Recomendación:* estilizarlo como botón de bloqueo (candado + acento dorado) para que la expectativa coincida con el resultado.
- **UX-7 (Media) — microcopy:** "Recolecta · 17:28" junto al clima no dice qué recolecta (¿datos? ¿predicción?); y "Fuente: Demo (GPS en la app · demo en la web) · Ruta" se lee enredado de primera pasada. *Recomendación:* "Clima actualizado 17:28" y "GPS de demostración en la web — GPS real en la app".
- 🟢 Banner Parquemet: prominente y con X funcional (verificado: al cerrarlo la pantalla recupera ~15% de altura). Correcto para un aviso regulatorio.

## 2. Mapa y exploración

**Capturas:** [`21-explorar.png`](revision-ux/21-explorar.png) · [`23-muro.png`](revision-ux/23-muro.png)

El mapa (tiles OSM, botones de localizar/orientar/reportar en el borde derecho, targets grandes) es claro. La vista Explorar separa bien "Rutas y segmentos" (biblioteca) de "Comunidad" (muro), con hero, tarjetas "Cerca de ti"/"Inspiración", chips de navegación y rutas con autor, distancia, dificultad, badges de superficie y accesos directos "Ver en el mapa" / "Cómo llegar". Los empty states dan salida concreta ("créalas en el mapa o importa un GPX").

- **UX-4 (Media) — biblioteca local vs catálogo servidor:** los contadores "Rutas creadas / Publicadas / Borradores" leen el store **local del dispositivo** (`rutasStore` en localStorage, confirmado en `BibliotecaRutas.tsx:204-218`): con 6 rutas publicadas de este mismo usuario en la base, la vista muestra "00" y un empty state que le pide crearlas. Las rutas sí aparecen en Comunidad ("Rutas que podrían gustarte"). El endpoint para reconciliar **ya existe** (`GET /api/routes` filtra `ownerId: me.id` — `route.ts:49`) y no se usa en esa vista. *Recomendación:* añadir la sección "Publicadas" en Mis rutas vía esa API, o al menos re-texto del empty state ("Tus publicadas están en Comunidad") con enlace.
- 🟢 Validación servidor verificada de paso: la distancia declarada de una ruta sembrada (4.9 km) fue **recalculada por la API** desde la geometría real y el muro la muestra corregida (12.7 km del loop sintético) — el servidor no confía en el cliente, exactamente como debe ser.
- 🟢 Los chips/tarjetas se truncian con elipsis ("Rutas y seg...") — affordance de truncado correcta, sin texto clave perdido (el i18n fuente es "Tu biblioteca y tus recorridos", sin typos).

## 3. Estadísticas

**Capturas:** [`07-estadisticas.png`](revision-ux/07-estadisticas.png)

Excelente pantalla: 6 tarjetas con número grande y unidad explícita, filtros por modalidad, pestaña General/Pro, nota honesta del cap ("se guardan en este teléfono · gratis: últimos 20"), y tendencia "Últimos 30 días vs anteriores" con % de cambio. **Consistencia verificada con código**, no a ojo: los 14 viajes sembrados suman exactamente lo mostrado.

| Métrica | UI | Calculado de los datos |
|---|---|---|
| Distancia total | 295.3 km | **295.3 km** ✓ |
| Últimos 30 días | 165.6 km (+37%) | **165.6 km** ✓ (ventana estricta <30 días) |
| Desnivel | +4505 m | **4505 m** ✓ |
| Viajes | 14 | **14** ✓ |

- **UX-6 (Media) — ubicación de Desafíos:** no está en Estadísticas ni en el drawer; vive en **Perfil → "Desafíos y recompensas"** (`PerfilTab.tsx:278`). Para el contenido con más peso comercial de la matriz (2 filas), la profundidad sorprende. *Recomendación:* promocionarlo a sección de Estadísticas o entrada de drawer (el componente `ChallengesTab` ya es independiente).
- 🟢 Los chips de modalidad se cortan en el borde ("Ciclo...") — scrollable, aceptable.

## 4. Muro de experiencias

**Capturas:** [`23-muro.png`](revision-ux/23-muro.png)

Estructura correcta: pestañas Descubrir / Rutas compartidas / Experiencias / Siguiendo / Mi aporte; las experiencias muestran autor, condiciones y accesos al mapa. La publicación y las fotos están decididas server-side (auditoría de gates 19/19: único verbo POST, fotos 1/6 con `esProServer`, sin bypass) y el filtro de novedades responde `permitido:false` sin revelar datos en FREE — más sólido que el estándar. El flujo completo de publicación requiere ride/ruta activa; su UI (`ExperienciaPostRide`) está cubierta por la suite `muro-experiencias` (en verde). Sin hallazgos nuevos en esta pasada.

## 5. Credencial QR

**Capturas:** [`11-credencial.png`](revision-ux/11-credencial.png) · [`26-credencial-offline.png`](revision-ux/26-credencial-offline.png)

La vista explica bien el modelo (la app **porta** el QR de Parquemet, no lo genera; "La imagen se guarda solo en tu teléfono" es una nota de privacidad excelente) y las fechas del programa están claras. La tarjeta de emergencia (ficha médica) es accesible desde la vista Ride con botón dedicado.

- **UX-1 (Alta, crítica) — crash offline:** con la conexión cortada, cambiar a la pestaña Credencial produce **"Application error: a client-side exception has occurred"** (pantalla blanca, la app muere). Causa raíz verificada: el chunk lazy de la vista no está precacheado por el service worker (`public/sw.js` solo cachea en runtime) y **no existe ningún `error.tsx`/`global-error.tsx`/ErrorBoundary en todo `src/`** — un fallo de carga de chunk no tiene red de seguridad. *Recomendación (barata y de alto impacto):* (a) añadir `app/error.tsx` con botón de reintentar, (b) precachear los chunks de las 4 pestañas del tab bar en el install del SW, (c) en el `RegisterSW` existente, escuchar `controllerchange` para recargar. El resto de la app resistió offline sin problemas (shell, mapa, historial local), así que este es el único punto de quiebre encontrado.
- **UX-5 (Media) — densidad:** dos párrafos de 5+ líneas a ~14px para una consulta de terreno. *Recomendación:* 3 bullets (Quién debe registrarse · Dónde se registra · Qué guarda la app) + acordeón para fechas.

## 6. FREE/PRO

**Capturas:** [`12-planes.png`](revision-ux/12-planes.png) · [`01-inicio.png`](revision-ux/01-inicio.png) (badge FREE y buscador bloqueado)

La pantalla Planes es la mejor pieza comercial de la app: "$7.650 — pago único · sin suscripción · para siempre" sin letra pequeña comercial, activación en 3 pasos numerados (incluye el detalle clave "funciona 100% sin internet"), y la matriz FREE/PRO con checks. Los bloqueos de la revisión anterior están verificados: buscador estructural, copy contextual de los 3 locks (`PRO_LOCK_COPY` → claves i18n `p.*` renderizadas por `ProContextModal`), y expiración no aplica por diseño (pago único, sin suscripción que expire).

- **UX-3** (compartida con área 1): el lock del buscador debe verse como puerta, no como select roto.
- 🟢 El paso 2 muestra "código C30P-XXXX-…" con guion final de truncamiento que puede leerse como parte del formato → usar "C30P-••••-••••".
- 🟢 En Personalización los ítems Pro no llevan badge en el menú (la nota al pie lo aclara); un candadito en la fila evitaría el segundo toque frustrado.

## 7. Configuración

**Capturas:** [`13-config.png`](revision-ux/13-config.png) · [`25-config-personal.png`](revision-ux/25-config-personal.png)

Estructura limpia (General/Acerca + 3 tarjetas con descripción). **Personalización contiene exactamente el checklist esperado** — Temas, Velocímetro (estilo/tamaño/vista previa), Minimapa (tamaño), Accesibilidad ("Recomendado: oscuro, legible bajo el sol del cerro" — excelente microcopy local) e Idioma (que incluye "avisos de voz de la app"). La nota al pie delimita con precisión qué es Pro. Los intervalos de voz están bajo la pestaña de Seguridad/Monitoreo según la suite fase7 (fila 19, verificada 19/19). Sin hallazgos nuevos: es el área más madura de las siete.

---

## Verificación de reproducibilidad

Todo el recorrido queda automatizado en el repo:

```bash
# 1. Base QA + contenido
node scripts/qa-db-5433.mjs &        # postgres embebido 5433
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/cumbre30 bun run db:push
DATABASE_URL=… bun scripts/revision-ux-seed.ts        # usuario + 6 rutas + 3 experiencias
# 2. Servidor
DATABASE_URL=… PORT=3100 HOSTNAME=127.0.0.1 bun .next/standalone/server.js &
# 3. Recorrido (capturas a download/revision-ux/)
node scripts/revision-ux-drive.mjs && node scripts/revision-ux-drive2.mjs
```

**Prioridad sugerida de correcciones (sin tocar fase 7 congelada):** UX-1 (error boundary + precache, ~1h, elimina el único crash conocido) → UX-2 (reordenar banda pre-ride) → UX-4 (sección Publicadas vía API existente) → el resto son ajustes de copy/estilo incrementales.

---

## 8. Correcciones aplicadas (v1.29.33) — Implementar → QA → OK

Todas las correcciones se implementaron, se verificaron in-vivo (capturas `fix-*.png` en [`download/revision-ux/`](revision-ux/)) y pasaron el QA integral: **build OK, typecheck 0 en src/ y tests/, 23/23 suites verdes** por su runner previsto (`npx tsx tests/<suite>` — la única falla inicial, `api-routes`, era una precondición ambiental: usuarios de test de la sesión anterior persistidos en la base QA, resuelta limpiándolos, mismo caso que v1.29.31).

| Fix | Corrección aplicada | QA |
|---|---|---|
| UX-1 | `app/error.tsx` + `app/global-error.tsx` (red de seguridad con Reintentar, i18n ×3) · tab bar 100% eager (Wallet/ExplorarView/PerfilTab al bundle principal) · SW v3: precache del shell en install + `/_next/static` cache-first · **bug latente corregido de paso**: `RegisterSW` dependía del evento `load`, que con bundle grande puede dispararse antes de la hidratación → el SW nunca se registraba; ahora registra directo al montar | [`qa1-off-credencial.png`](revision-ux/qa1-off-credencial.png) · [`qa1-off-explorar.png`](revision-ux/qa1-off-explorar.png): 4 pestañas navegan offline sin crash, SW registrado con caché `cumbre30-v3` |
| UX-2 | Dock fijo de chips+Iniciar **opaco** con borde superior redondeado (antes degradado translúcido → texto fantasma) · caja «Estadísticas y bitácora» **cerrada por defecto en reposo** (se abría sola y el dock le caía encima; era el origen del texto fantasma) · espaciador condicional para scrollearla sobre el dock | [`fix-preride.png`](revision-ux/fix-preride.png): chips limpios, cero ghosting, sin fila recortada |
| UX-3 | Sin corrección: **falso positivo** — el select del minimapa es funcional (no abre paywall); la puerta Pro del texto libre ya tenía badge PRO+corona | select ejecutado en vivo: sin modal Pro, opciones reales |
| UX-4 | «Publicadas» ahora cuenta el **servidor** (`GET /api/routes`, ownerId=me, ya existente sin usarse) con respaldo al store local si no hay red; sin borradores locales pero con publicaciones, lista las publicadas con nombre y km en vez del vacío que pedía «créalas» | contadores en vivo `00/06/00` + lista «Publicadas en Cumbre30 (6)» ([`fix-misrutas.png`](revision-ux/fix-misrutas.png)) |
| UX-5 | Muro de texto → **3 bullets** (quién se registra / dónde / qué guarda la app) + fechas en **acordeón** cerrado; sin texto justificado | [`fix-credencial.png`](revision-ux/fix-credencial.png): 3 bullets, acordeón cerrado por defecto |
| UX-6 | Entrada propia **«Desafíos y recompensas» en el drawer** (zona Mi actividad) → abre Perfil Ciclista con la sección preseleccionada (`seccionInicial`) | [`fix-desafios.png`](revision-ux/fix-desafios.png): aterriza directo con la pestaña activa |
| UX-7 | Leyenda por fuente sin el paréntesis ambiguo: «Recorrido de demostración de la web; la app Android graba con GPS real». (La parte de «Recolecta» era la comuna Recoleta geocodificada: dato correcto) | [`fix-preride.png`](revision-ux/fix-preride.png), leyenda nueva visible |
| Baja truncamientos | Conmutador de Explorar envuelve a 2 líneas en vez de truncar | en vivo: «Rutas y segmentos / Tu biblioteca y tus recorridos» completos |
| Baja C30P | «C30P-XXXX-…» → «C30P-••••-••••» (el guion final se leía como formato) | en vivo: formato nuevo presente |
| Baja badge Pro | Filas Pro del menú Personalización (Temas, Velocímetro, Minimapa) con «👑 Pro» cuando el plan es FREE | en vivo: 3 badges visibles ([`fix-config.png`](revision-ux/fix-config.png)) |
| Baja botón detener | Botón de fin con etiqueta **FIN** y ancho mayor, frente a PAUSAR | [`fix-ride-fin.png`](revision-ux/fix-ride-fin.png): PAUSAR + FIN en el dock |
| Baja banner | **Se mantiene** con su X de cierre: es un aviso regulatorio vigente (Plan Pedalea Seguro) y es descartable — decidido no tocar el contenido normativo | X verificada en v1.29.32 |

**Sin cambios en fase 7 (cadena de pagos congelada):** ningún gate, webhook, licencia ni flujo de activación fue tocado; las suites fase7-comercial (23 OK) y pro-muro (14 OK) lo confirman en verde.
