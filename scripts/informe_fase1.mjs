// ============================================================
// informe_fase1.mjs — Informe técnico FASE 1 de Cumbre30 (docx)
// Estructura: portada R1 (DM-1) + prefacio romano (resumen + índice)
// + cuerpo arábigo con los 10 entregables del documento de FASE 1.
// Generar:  node scripts/informe_fase1.mjs
// ============================================================
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, NumberFormat, AlignmentType, HeadingLevel,
  WidthType, BorderStyle, ShadingType, SectionType, TableOfContents,
  PageBreak, TableLayoutType, PageOrientation,
} from "docx";
import fs from "node:fs";

const OUT = "/home/z/my-project/download/Informe_FASE1_Cumbre30.docx";

// ---------- paleta DM-1 (Deep Cyan — tech) ----------
const P = {
  bg: "162235", accent: "37DCF2", primary: "0A1628",
  cover: { titleColor: "FFFFFF", subtitleColor: "B0B8C0", metaColor: "90989F", footerColor: "687078" },
  table: { headerBg: "1B6B7A", headerText: "FFFFFF", accentLine: "1B6B7A", innerLine: "C8DDE2", surface: "EDF3F5" },
};
const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { ...noBorders, insideHorizontal: NB, insideVertical: NB };

const FONT = { ascii: "Times New Roman", eastAsia: "SimSun" };
const FONT_H = { ascii: "Times New Roman", eastAsia: "SimHei" };

// ---------- utilidades de portada (skill docx, ancho latino) ----------
function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([..."，。、；：！？", ..."-_—–·/", ..." \t"]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) {
      const limit = Math.min(remaining.length, Math.ceil(charsPerLine * 1.3));
      for (let i = charsPerLine + 1; i < limit; i++) {
        if (breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
      }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    const last = lines.pop();
    lines[lines.length - 1] += last;
  }
  return lines;
}
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const charWidth = (pt) => pt * 11; // latino ≈ 55 % del ancho CJK
  const charsPerLine = (pt) => Math.floor(maxWidthTwips / charWidth(pt));
  let titlePt = preferredPt;
  let lines;
  while (titlePt >= minPt) {
    const cpl = charsPerLine(titlePt);
    if (cpl < 2) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) {
    lines = splitTitleLines(title, charsPerLine(minPt));
    titlePt = minPt;
  }
  return { titlePt, titleLines: lines };
}
function calcCoverSpacing(params) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false,
    metaLineCount = 0, fixedHeight = 800, pageHeight = 16838, marginTop = 0, marginBottom = 0 } = params;
  const SAFETY = 1200;
  const usableHeight = pageHeight - marginTop - marginBottom - SAFETY;
  const titleHeight = titleLineCount * (titlePt * 23 + 200);
  const subtitleHeight = hasSubtitle ? 12 * 23 + 600 : 0;
  const englishLabelHeight = hasEnglishLabel ? 9 * 23 + 600 : 0;
  const metaHeight = metaLineCount * (10 * 23 + 100);
  const implicitParaHeight = 3 * 300;
  const contentHeight = titleHeight + subtitleHeight + englishLabelHeight + metaHeight + fixedHeight + implicitParaHeight;
  const remainingSpace = usableHeight - contentHeight;
  const safeRemaining = Math.max(remainingSpace, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(safeRemaining * 0.45);
  const rawBottom = Math.floor(safeRemaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  const midSpacing = Math.max(safeRemaining - topSpacing - bottomSpacing, 0);
  return { topSpacing, midSpacing, bottomSpacing };
}

// ---------- portada R1 (Pure Paragraph Left) ----------
function buildCoverR1(config) {
  const C = config.palette;
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length, fixedHeight: 400,
  });
  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: C.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));
  if (config.englishLabel) {
    children.push(new Paragraph({
      indent: { left: padL, right: padR }, spacing: { after: 500 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: C.accent, space: 8 } },
      children: [new TextRun({ text: config.englishLabel.split("").join("  "), size: 18, color: C.accent, font: { ascii: "Calibri", eastAsia: "SimHei" }, characterSpacing: 40 })],
    }));
  }
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: C.cover.titleColor, font: { eastAsia: "SimHei", ascii: "Arial" } })],
    }));
  }
  if (config.subtitle) {
    children.push(new Paragraph({
      indent: { left: padL }, spacing: { after: 800 },
      children: [new TextRun({ text: config.subtitle, size: 24, color: C.cover.subtitleColor, font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  for (const line of config.metaLines || []) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 24, color: C.cover.metaColor, font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: C.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft || "", size: 16, color: C.cover.footerColor, font: { ascii: "Arial" } }),
      new TextRun({ text: "                                        " }),
      new TextRun({ text: config.footerRight || "", size: 16, color: C.cover.footerColor, font: { ascii: "Arial" } }),
    ],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({ shading: { type: ShadingType.CLEAR, fill: C.bg }, borders: noBorders, verticalAlign: "top", children })],
    })],
  })];
}

// ---------- helpers de cuerpo ----------
const r = (text, o = {}) => new TextRun({ text, size: o.size ?? 24, bold: !!o.bold, italics: !!o.i, color: o.color ?? "000000", font: FONT });
const p = (content, o = {}) => new Paragraph({
  alignment: o.align ?? AlignmentType.JUSTIFIED,
  spacing: { line: 312, after: o.after ?? 120, before: o.before ?? 0 },
  children: Array.isArray(content) ? content : [r(content, o)],
});
const h1 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER,
  spacing: { before: 360, after: 160, line: 312 },
  children: [new TextRun({ text, bold: true, size: 32, color: "000000", font: FONT_H })],
});
const h2 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_2,
  spacing: { before: 240, after: 120, line: 312 },
  children: [new TextRun({ text, bold: true, size: 30, color: "000000", font: FONT_H })],
});
const vineta = (content) => new Paragraph({
  bullet: { level: 0 }, alignment: AlignmentType.JUSTIFIED, spacing: { line: 312, after: 60 },
  children: Array.isArray(content) ? content : [r(content)],
});
const tituloTabla = (text) => new Paragraph({
  keepNext: true, spacing: { before: 200, after: 100, line: 312 },
  children: [new TextRun({ text, bold: true, size: 21, color: "000000", font: FONT })],
});
function tabla(headers, rows, widths) {
  const mk = (text, head, w) => new TableCell({
    width: { size: w, type: WidthType.PERCENTAGE },
    shading: head ? { type: ShadingType.CLEAR, fill: P.table.headerBg } : undefined,
    margins: { top: 60, bottom: 60, left: 120, right: 120 },
    children: [new Paragraph({
      spacing: { line: 276 },
      children: [new TextRun({ text, size: 21, bold: head, color: head ? P.table.headerText : "000000", font: FONT })],
    })],
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: P.table.accentLine },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.table.accentLine },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: P.table.innerLine },
      insideVertical: NB,
    },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((t, i) => mk(t, true, widths[i])) }),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: row.map((t, i) => mk(t, false, widths[i])) })),
    ],
  });
}
const piePagina = () => new Footer({
  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080", font: FONT })] })],
});
const cabecera = () => new Header({
  children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [new TextRun({ text: "FASE 1 · Evolución del ciclocomputador Cumbre30", size: 18, color: "808080", font: FONT })] })],
});

// ============================================================
// CONTENIDO
// ============================================================
const pgSize = { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };

// ---------- prefacio: resumen ejecutivo + índice ----------
const prefacio = [
  h1("Resumen ejecutivo"),
  p("Este informe documenta la FASE 1 de la evolución estratégica de Cumbre30: la transformación del producto en un ciclocomputador digital integral, capaz de acompañar a cualquier ciclista independientemente de su ubicación, modalidad o tipo de terreno. El trabajo se concentró en consolidar el núcleo del ciclocomputador y en separar definitivamente las funcionalidades generales de ciclismo de las reglas y servicios específicos del Parque Metropolitano de Santiago (Parquemet), conforme al documento rector de la fase y a sus restricciones de implementación."),
  p([r("La auditoría previa confirmó que el núcleo de captura y métricas ("), r("src/motor/", { bold: true }), r(") ya era agnóstico del parque y contaba con pruebas propias. El acoplamiento real vivía en el hook "), r("useRideEngine", { bold: true }), r(", que ejecutaba las reglas de Parquemet (geocerca, accesos, zonas de riesgo, corredores direccionales, bajadas fiscalizadas, horario, fiscalización de 30 km/h y detección de caída) dentro de su tubería de fixes. La solución fue convertir esas reglas en un consumidor especializado del motor: la clase "), r("ReglasRideParque", { bold: true }), r(" y el adaptador "), r("useReglasParque", { bold: true }), r(", registrados ante el ciclocomputador mediante el nuevo contrato registrarConsumidor.")]),
  p("Como resultado, el ciclo de vida de una actividad, sus métricas, su checkpoint de recuperación y su historial ya no dependen del parque: sin consumidor registrado, el ciclocomputador funciona completo en cualquier lugar del mundo. La experiencia Parquemet se preservó uno a uno, con las mismas alertas, umbrales y contadores, y el esquema de datos local y de servidor permaneció intacto. Además se corrigió la integración del sensor de rueda CSC, cuyo callback onSensorSpeed estaba huérfano: ahora la velocidad del sensor se empareja desde el panel y la pantalla la prefiere mientras la lectura sea fresca."),
  p([r("La fase se verificó con "), r("55 verificaciones nuevas", { bold: true }), r(" (tests/reglas-parque-ride.test.ts), las 34 verificaciones existentes del motor GPS, typecheck sin errores en el código fuente y build de producción exitoso. El conjunto se publicó como commit 99e45d0 (v1.29.17) y se desplegó a producción por la integración Git de Vercel.")]),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED, spacing: { line: 312, after: 120 },
    children: [
      r("Los límites de la fase quedan registrados con honestidad: la velocidad del sensor hoy alimenta la pantalla (no aún las métricas ni las alertas), la detección de caída —que en realidad opera en todo el mundo— sigue viviendo en el consumidor Parquemet pendiente de promoción al núcleo, y la navegación conserva supuestos del parque. Constituyen la agenda recomendada de la FASE 2."),
      new PageBreak(),
    ],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 480, after: 360 },
    children: [new TextRun({ text: "Índice", bold: true, size: 32, font: FONT_H, color: "000000" })],
  }),
  new TableOfContents("Tabla de contenidos", { hyperlink: true, headingStyleRange: "1-3" }),
  new Paragraph({
    spacing: { before: 200 },
    children: [new TextRun({ text: "Nota: este índice se genera mediante códigos de campo. Para asegurar la exactitud de los números de página tras editar el documento, haga clic derecho sobre el índice y seleccione «Actualizar campos».", i: true, size: 18, color: "888888", font: FONT })],
  }),
];

// ---------- cuerpo: los 10 entregables ----------
const cuerpo = [];

// 1
cuerpo.push(h1("1. Arquitectura original y arquitectura resultante"));
cuerpo.push(p([r("La arquitectura original ya separaba la captura del recorrido en un núcleo propio ("), r("src/motor/", {}), r("): MotorGPS integra las etapas FuenteUbicacion → ProcesadorPosicion → MotorActividad → MotorMetricas → checkpoint → EventoMotor, y ese núcleo no importa nada de la aplicación. El problema de acoplamiento estaba un nivel arriba: el hook "), r("useRideEngine", {}), r(" concentraba en un único archivo (917 líneas) el ciclo de vida de la actividad y todas las reglas de Parquemet, que se ejecutaban dentro de su función de reglas por fix (líneas 226 a 485). Entre ellas, la evaluación del polígono del parque y los bucles de accesos y zonas de riesgo corrían en cada fix aceptado, en cualquier lugar del planeta; el horario de Santiago se consultaba al iniciar cualquier ride; y cada ride guardado arrastraba contadores del parque en su esquema.")]));
cuerpo.push(p("Adicionalmente, el módulo park.ts actuaba de facto como núcleo geométrico de la aplicación: definía el tipo LatLng que importaban geo.ts, los hooks y varios overlays, y alertEngine incorporaba el límite de 30 km/h del parque para sus hápticos progresivos. Así, hasta la tubería genérica de GPS terminaba dependiendo de datos de un parque específico."));
cuerpo.push(p([r("La arquitectura resultante mantiene el núcleo del motor intacto y convierte las reglas del parque en un "), r("consumidor especializado", { bold: true }), r(" del motor, en línea con su API de integración: page.tsx crea el ciclocomputador con useRideEngine y registra a Parquemet con useReglasParque, que instancia ReglasRideParque y lo suscribe mediante registrarConsumidor. El hook genérico entrega a cada consumidor el fix validado, el fix previo, la velocidad filtrada, el delta de tiempo, la pendiente y las banderas de pausa; el consumidor aporta sus contadores al checkpoint (extraCheckpoint) y sus campos al resumen del ride (extraResumen). El principio arquitectónico de la fase queda materializado: el ciclocomputador es el producto central y los parques son módulos complementarios.")]));
cuerpo.push(tituloTabla("Tabla 1: comparación de la arquitectura antes y después de la FASE 1"));
cuerpo.push(tabla(
  ["Capa", "Antes", "Después"],
  [
    ["Núcleo GPS (src/motor)", "Limpio y agnóstico; sin cambios", "Idéntico (26 + 8 verificaciones propias siguen en verde)"],
    ["Hook de ride", "Ciclo de vida + reglas Parquemet mezcladas", "Ciclo de vida genérico + contrato de consumidores"],
    ["Reglas del parque", "Dentro de useRideEngine (226-485)", "ReglasRideParque + useReglasParque (registrables)"],
    ["Núcleo geométrico (LatLng)", "Declarado en park.ts", "Declarado en geo.ts; park.ts lo re-exporta"],
    ["Motor de alertas", "Importaba LIMIT_KMH del parque", "Recibe el límite como parámetro del consumidor"],
    ["Persistencia del ride", "Campos del parque escritos por el hook", "Mismos campos aportados por extraResumen; esquema intacto"],
  ],
  [22, 39, 39]
));

// 2
cuerpo.push(h1("2. Archivos modificados"));
cuerpo.push(p("Se modificaron seis archivos existentes, siempre evolutivamente: ninguna funcionalidad fue eliminada ni reemplazada por una implementación simplificada. La tabla 2 resume cada cambio y su motivo. En conjunto, el commit 99e45d0 registró 1127 líneas añadidas y 473 eliminadas, incluidos los archivos nuevos."));
cuerpo.push(tituloTabla("Tabla 2: archivos modificados y propósito del cambio"));
cuerpo.push(tabla(
  ["Archivo", "Cambio", "Preservación"],
  [
    ["src/hooks/useRideEngine.ts", "Se retiraron todas las reglas del parque; se añadieron el contrato ConsumidorRide (registrarConsumidor), el curso derivado y la huella de vehículo como pasos genéricos, y setVelocidadSensor para el sensor CSC", "Ciclo de vida, checkpoint, recuperación, tic de reloj, GPS ambiental y Wake Lock idénticos"],
    ["src/lib/geo.ts", "Pasa a ser el hogar del tipo LatLng", "geo.ts ya no depende de park.ts; todas sus funciones sin cambios"],
    ["src/lib/park.ts", "Re-exporta LatLng desde geo.ts", "Los importadores existentes compilan sin cambios"],
    ["src/lib/alertEngine.ts", "updateHaptics(kmh, limiteKmh): el límite llega por parámetro", "Umbrales hápticos 25/28/30 derivados del límite, sin alteración"],
    ["src/components/RideView.tsx", "Nueva prop opcional onSensorSpeed hacia SensorPanel; import muerto PEDALEA_SEGURO eliminado", "Cero cambios visuales; props de parque intactas"],
    ["src/app/page.tsx", "Instancia useReglasParque y cablea su estado a RideView y FallOverlay; conecta onSensorSpeed", "La composición de la pantalla principal es la misma"],
  ],
  [24, 44, 32]
));

// 3
cuerpo.push(h1("3. Archivos nuevos y justificación"));
cuerpo.push(p([r("Se crearon tres archivos, cada uno porque existía una necesidad arquitectónica real y no bastaba reutilizar lo ya existente. La clase "), r("ReglasRideParque", { bold: true }), r(" es necesaria porque las reglas del parque debían salir del hook sin duplicarlas: se trasladaron tal cual (mismos umbrales, histéresis de 18 metros, radios de 55 metros, cooldowns de 120/150/180/240 segundos) a una clase sin React, con adaptadores inyectables para la bitácora, las alertas y la caída, lo que además la hace verificable fuera de un navegador. El hook "), r("useReglasParque", { bold: true }), r(" es el adaptador mínimo de React: registra el consumidor una vez por montaje y publica el estado del parque (dentro/fuera, estado de fiscalización, segundos sobre el límite, velocidad máxima en parque) y la alerta de caída a la UI. El ensayo "), r("tests/reglas-parque-ride.test.ts", { bold: true }), r(" cubre con 55 verificaciones la conducta fuera y dentro del parque, la compatibilidad del checkpoint, la pausa y la caída, según se detalla en el capítulo 8.")]));
cuerpo.push(tituloTabla("Tabla 3: archivos nuevos"));
cuerpo.push(tabla(
  ["Archivo nuevo", "Rol", "Justificación"],
  [
    ["src/lib/reglasRideParque.ts", "Clase consumidora con todas las reglas Parquemet y sus contadores", "Separar sin duplicar; hacer las reglas testeables sin React"],
    ["src/hooks/useReglasParque.ts", "Adaptador React: registro del consumidor y estado de UI", "Puente mínimo entre la clase y page.tsx"],
    ["tests/reglas-parque-ride.test.ts", "Ensayo FASE 1 (55 verificaciones)", "El documento exige pruebas por escenario; el proyecto no tiene runner formal, sigue su convención de ensayos tsx"],
  ],
  [28, 34, 38]
));

// 4
cuerpo.push(h1("4. Responsabilidades que fueron separadas"));
cuerpo.push(p("La clasificación exigida por el documento rector se materializó así: la categoría A (núcleo general) vive en el motor y en el hook genérico; la categoría B (Parquemet) vive íntegramente en el consumidor registrado; la categoría C (compartidas) se mantiene en servicios existentes sin duplicación. La tabla 4 detalla el reparto resultante."));
cuerpo.push(tituloTabla("Tabla 4: clasificación A/B/C resultante"));
cuerpo.push(tabla(
  ["Categoría", "Responsabilidades", "Ubicación"],
  [
    ["A. Núcleo general", "GPS y validación de fixes, velocidad actual/promedio/máxima, distancia, tiempos (transcurrido y en movimiento), altitud y desnivel, pendiente, track, iniciar/pausar/reanudar/finalizar, autopausa, checkpoint y recuperación, historial y sincronización, GPS ambiental, Wake Lock, ahorro de batería, detección de vehículo motorizado, sensores BLE", "src/motor/* + useRideEngine"],
    ["B. Parquemet", "Geocerca con histéresis, accesos y sectores, restricciones horarias, límite de 30 km/h y fiscalización, bajadas fiscalizadas, zonas de riesgo, corredores direccionales, alertas operativas del parque, detección de caída (hoy operativa globalmente pero residente aquí), km del parque para desafíos", "ReglasRideParque + useReglasParque"],
    ["C. Compartidas", "Motor de alertas (voz/beep/hápticos/Wake Lock), geometría (haversine, polígonos), i18n, persistencia (localStorage + espejo nativo), fuentes de ubicación (nativa/web/sim)", "alertEngine.ts, geo.ts, almacenDuradero.ts, fuentes-motor.ts — sin cambios de contrato"],
  ],
  [16, 54, 30]
));

// 5
cuerpo.push(h1("5. Funcionalidades generales independientes de Parquemet"));
cuerpo.push(p("Tras la fase, estas capacidades del ciclocomputador operan sin ningún vínculo de código o de datos con el parque: el arranque, la pausa manual, la autopausa con histéresis (2.0/3.0 km/h), la reanudación y el cierre de una actividad; la captura GPS con compuertas de precisión, salto y frescura; las métricas en pantalla y almacenadas; el checkpoint cada 15 segundos y en hitos, con recuperación tras crasheo del WebView o muerte del proceso; la huella de vehículo motorizado con confirmación del usuario; el curso o rumbo para el mapa; el GPS ambiental cuando no hay ride; el modo ahorro de batería; la exportación GPX; el historial con sus métricas derivadas y el backfill del perfil ciclista; y, nuevo en esta fase, la velocidad del sensor de rueda CSC como fuente preferente de la pantalla mientras la lectura tenga menos de 3 segundos."));
cuerpo.push(p("La prueba de esta independencia es estructural y está automatizada: el ensayo FASE 1 verifica que useRideEngine no importa ningún módulo del parque ni de horario, bajadas, caída o sectores de emergencia; que alertEngine no conoce el límite del parque; y que el núcleo geométrico (geo.ts) es dueño del tipo LatLng. Un producto derivado podría registrar su propio consumidor de reglas —u otro parque— sin tocar una línea del ciclocomputador."));

// 6
cuerpo.push(h1("6. Funcionalidades específicas del parque que permanecen operativas"));
cuerpo.push(p("La experiencia Parquemet continúa funcionando uno a uno porque su lógica se trasladó, no se reescribió. Permanecen operativas: la geocerca con histéresis de 18 metros sobre el polígono oficial OSM way/168227059, con voz de ingreso y salida; los nueve accesos con aviso a menos de 80 metros y cooldown de 120 segundos, distinguendo parque cerrado, acceso exclusivo de bicicletas o acceso sin bici; las cinco zonas de riesgo con anillo de aproximación de 100 metros y triple pitido; las reglas direccionales del corredor Pío Nono y del puente Tupahue (con su condición de nivel «tupa»); las bajadas fiscalizadas cargadas perezosamente con la pendiente del propio motor; los avisos de horario al iniciar y al límite de cierre; la fiscalización de 30 km/h con máquina de estados ok/caution/over, hápticos progresivos y acumulación de segundos sobre el límite; y la detección de caída GPS con su antifalso positivo de porterías y su cooldown de 3 minutos."));
cuerpo.push(p("Los contadores del parque siguen viajando en el checkpoint con exactamente las mismas claves (overSec, maxInParkKmh, parkDistanceM, limiteEstado, dentro), de modo que los checkpoints previos a la fase se restauran sin migración alguna; y el resumen guardado mantiene maxInParkKmh, inParkKm y overLimitSec, campos que sustentan los desafíos vigentes y el contrato de sincronización con el servidor. La UI especializada (chips de estado, banner de avisos con horario y normativa, tarjeta SOS con los números del parque) no cambió: el documento prohibía cambios visuales en esta fase."));

// 7
cuerpo.push(h1("7. Problemas encontrados y soluciones aplicadas"));
cuerpo.push(p([r("Confirmación del defecto del sensor. ", { bold: true }), r("El punto 5 del documento rector sospechaba que SensorPanel recibía onBpm pero no onSensorSpeed. La auditoría lo confirmó en RideView.tsx:490: la fila de emparejamiento del sensor de rueda solo se muestra cuando alguien consume la velocidad, de modo que toda la función CSC era inalcanzable pese a estar implementada en sensors.ts (servicio 0x1816). Se corrigió pasando el callback desde page.tsx (ride.setVelocidadSensor) y resolviendo la velocidad de pantalla en el hook: lectura fresca ≤ 3 segundos tiene prioridad sobre el GPS, con retorno automático cuando la rueda deja de girar. Queda documentado que las métricas almacenadas y las alertas siguen procedentes del GPS.")]));
cuerpo.push(p([r("El parque como núcleo geométrico. ", { bold: true }), r("park.ts definía LatLng, el tipo que sostiene media aplicación, lo que convertía cualquier módulo genérico en dependiente del parque. Se movió la declaración a geo.ts con re-exportación compatible: cero cambios en los consumidores. La ruta de demostración SIM_ROUTE permanece en park.ts a propósito: es el dato de demo del producto y la fábrica de fuentes vive ya en la capa de la aplicación, no en el motor.")]));
cuerpo.push(p([r("Alertas acopladas al límite. ", { bold: true }), r("alertEngine importaba LIMIT_KMH para sus hápticos progresivos. Se cambió la firma a updateHaptics(kmh, limiteKmh); su único llamador era la regla del parque, que hoy pasa 30. El motor de alertas queda reutilizable para cualquier zona fiscalizada futura.")]));
cuerpo.push(p([r("Hallazgo sobre la caída. ", { bold: true }), r("La auditoría reveló que la detección de caída, aunque su módulo importa los accesos del parque y su comentario dice «solo dentro del parque», en realidad se evalúa en cada fix sin condición de geocerca (la única exclusión es la proximidad de 60 metros a porterías). Para no alterar conducta, el detector se mantiene en el consumidor Parquemet con su comportamiento exacto; su promoción al núcleo con supresión inyectable quedó para la FASE 2, porque moverlo ya implicaría una decisión de producto (caída fuera del parque).")]));
cuerpo.push(p([r("Compatibilidad de datos. ", { bold: true }), r("El checkpoint y el resumen arrastraban contadores del parque dentro del hook. El nuevo contrato separa lo genérico (vehSec, vehStreakMax, escritos por el hook) de lo del consumidor (las cinco claves históricas), y extraResumen aporta los campos del resumen con valores por defecto idénticos a los de un ride fuera del parque (null/0), de modo que el esquema local, el payload del servidor y los desafíos no cambian. Adicionalmente se verificó contra el commit HEAD que los cuatro errores de tipos del typecheck en tests ajenos (comunidad, fase-f, rutas-editor, rutas-ficha) son pre-existentes y quedan fuera del alcance de esta fase.")]));

// 8
cuerpo.push(h1("8. Pruebas ejecutadas y resultados"));
cuerpo.push(p("El proyecto no utiliza un runner de tests formal: su convención son ensayos autónomos con node:assert ejecutados con npx tsx, y así se mantuvo. Se ejecutaron los tres ensayos de ride y motor más los seis ensayos puros del resto de la aplicación; la tabla 5 resume resultados. El mapeo con los escenarios del documento es el siguiente: el escenario A (fuera del parque) y el B (dentro, con geocerca, fiscalización y zonas) están automatizados en el nuevo ensayo; el C (interrupción y recuperación) lo cubren las verificaciones de checkpoint del ensayo motor-gps (26) sumadas a la restauración de contadores del ensayo FASE 1; el D (sensores) se verificó a nivel de código e integración —la conexión BLE exige un dispositivo físico y no puede ejecutarse en este entorno—; y el E (historial) se cubre porque el esquema del resumen no cambió y los ensayos de rutas e historial pasan intactos."));
cuerpo.push(tituloTabla("Tabla 5: resultados de pruebas y verificaciones"));
cuerpo.push(tabla(
  ["Verificación", "Alcance", "Resultado"],
  [
    ["tests/reglas-parque-ride.test.ts (nuevo)", "Arquitectura del desacople + escenarios A, B y E + pausa + caída", "55 verificaciones OK"],
    ["tests/motor-gps.test.ts", "Núcleo: checkpoint, banda muerta, coherencia velocidad/distancia, altitud, autopausa, compuertas", "26 verificaciones OK"],
    ["tests/motor-cierre.test.ts", "Pureza del núcleo (10 módulos sin importar la app), recuperación duradera, identidad de tiempos", "8 verificaciones OK"],
    ["Typecheck (tsc -p tsconfig.tscheck.json)", "Proyecto completo", "0 errores en src/; 4 errores pre-existentes en tests ajenos (verificados en HEAD)"],
    ["Ensayos puros restantes", "route-geo, proteccion-ruta, rutas-store, rutas-editor, rutas-ficha, tarjetas-share", "6 OK"],
    ["Build de producción (next build)", "30 páginas estáticas, Turbopack", "Compilación exitosa"],
    ["Despliegue", "Vercel, integración Git (commit 99e45d0, v1.29.17)", "Publicación disparada por push"],
  ],
  [30, 46, 24]
));
cuerpo.push(p("Conforme a la exigencia del documento, ninguna prueba se declaró exitosa por mera compilación: cada verificación afirma conducta observable (estados de la máquina fiscalizadora, claves del checkpoint, eventos de bitácora y de voz, acumulación o no de kilómetros y segundos)."));

// 9
cuerpo.push(h1("9. Limitaciones que todavía requieren trabajo"));
cuerpo.push(p("Quedan registradas, sin ocultarlas, las siguientes limitaciones. Primera: la velocidad del sensor CSC hoy alimenta la pantalla del velocímetro, pero las métricas almacenadas (máxima, promedio, distancia) y las alertas de fiscalización siguen calculándose con el GPS; integrar el sensor como fuente de métricas exige una decisión de diseño en el motor (doble fuente con prioridad), no un cambio de pantalla. Segunda: la detección de caída opera globalmente pero vive en el consumidor Parquemet; si mañana se registra un ride sin el consumidor, esa seguridad no correría. Tercera: la navegación conserva supuestos del parque —el origen por defecto de useNavEngine es la puerta Pío Nono (GATES[0]) y routingService, reglasAcceso y senderos están tecidos alrededor del cerro—; la fase 1 no tocó la navegación a propósito. Cuarta: RideView sigue siendo una pantalla que muestra información del parque de forma incondicional (horario, normativa, SOS del parque), aceptado en esta fase porque los cambios visuales estaban prohibidos. Quinta: persisten los cuatro errores de tipos en tests ajenos y la ausencia de un runner de tests formal. Sexta: las pruebas de campo —BLE con sensores reales, GPS con pantalla bloqueada y recuperación tras muerte del proceso Android— requieren dispositivo físico y quedan pendientes de la ronda de validación en terreno. Séptima: iOS no tiene capa nativa de ride; la web y iOS usan el respaldo de navigator.geolocation."));

// 10
cuerpo.push(h1("10. Próximas acciones recomendadas para la siguiente fase"));
cuerpo.push(p("La agenda recomendada para la FASE 2, ordenada por valor arquitectónico, es la siguiente. Se propone consolidar el ciclocomputador como plataforma antes de ampliar el perímetro geográfico."));
cuerpo.push(vineta("Promover la detección de caída al núcleo del ciclocomputador (useRideEngine), inyectando la lista de zonas de exclusión: el consumidor Parquemet aportaría sus porterías y la seguridad pasaría a cubrir cualquier recorrido por defecto."));
cuerpo.push(vineta("Diseñar la fuente doble de velocidad en el motor (GPS + CSC): el sensor de rueda como fuente preferente de métricas y fiscalización cuando esté conectado, con el GPS como respaldo, y la velocidad del sensor registrada en el resumen del ride."));
cuerpo.push(vineta("Desacoplar la navegación del parque: origen por ubicación actual del ciclista en lugar de GATES[0], y evaluación de routingService/reglasAcceso para generalizar sus reglas de calzada."));
cuerpo.push(vineta("Generalizar ReglasRideParque hacia una fábrica de consumidores parametrizable (geocerca, límite de velocidad, horario, zonas) para habilitar otros parques o ciclovías urbanas sin duplicar código."));
cuerpo.push(vineta("Añadir en Configuración la opción de ejecutar el ciclocomputador sin el consumidor del parque (modo libre), hoy ya posible técnicamente mediante registrarConsumidor pero sin exposición en la UI."));
cuerpo.push(vineta("Adoptar un runner de tests ligero (vitest) y corregir los cuatro errores de tipos pre-existentes en tests ajenos, para que el typecheck del proyecto quede en cero errores."));
cuerpo.push(vineta("Ronda de validación en terreno con dispositivo Android: escenarios A-E del documento con GPS real, pantalla bloqueada, sensores BLE CSC y pulso, y recuperación tras muerte del proceso."));
cuerpo.push(p("Con esta fase, Cumbre30 dispone por primera vez de un ciclocomputador cuyo motor, gestión de actividad y métricas generales operan de manera independiente del Parque Metropolitano, mientras Parquemet continúa funcionando como experiencia especializada sobre ese núcleo común. La base está preparada para crecer hacia otros territorios, otros sensores y otros perfiles de ciclista sin reescribir el producto.", { after: 0 }));

// ---------- documento ----------
const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 24, color: "000000" },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: { run: { font: FONT_H, size: 32, bold: true, color: "000000" }, paragraph: { spacing: { before: 360, after: 160, line: 312 }, outlineLevel: 0 } },
      heading2: { run: { font: FONT_H, size: 30, bold: true, color: "000000" }, paragraph: { spacing: { before: 240, after: 120, line: 312 }, outlineLevel: 1 } },
      heading3: { run: { font: FONT_H, size: 28, bold: true, color: "000000" }, paragraph: { spacing: { before: 200, after: 100, line: 312 }, outlineLevel: 2 } },
    },
  },
  sections: [
    { // Sección 1: portada — sin numeración ni pie
      properties: { page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1({
        title: "Evolución estratégica de Cumbre30",
        subtitle: "FASE 1: núcleo del ciclocomputador y desacople de Parquemet",
        englishLabel: "INFORME TECNICO",
        metaLines: [
          "Proyecto: Cumbre30 · ciclocomputador integral (cumbregeo.cl · APK Android)",
          "Repositorio: CumbreGEO/cumbre30 · commit 99e45d0 (v1.29.17)",
          "Alcance: núcleo del motor, hook de ride, reglas Parquemet, sensor CSC",
          "Fecha: 30 de noviembre de 2026",
        ],
        footerLeft: "CumbreGEO",
        footerRight: "Noviembre de 2026",
        palette: P,
      }),
    },
    { // Sección 2: prefacio — números romanos
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.UPPER_ROMAN } },
      },
      headers: { default: cabecera() },
      footers: { default: piePagina() },
      children: prefacio,
    },
    { // Sección 3: cuerpo — arábigos desde 1
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: cabecera() },
      footers: { default: piePagina() },
      children: cuerpo,
    },
  ],
});

const buf = await Packer.toBuffer(doc);
fs.writeFileSync(OUT, buf);
console.log("Escrito:", OUT, buf.length, "bytes");
