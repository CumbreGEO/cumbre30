// ============================================================
// Datos calibrados del Parque Metropolitano de Santiago
// (Cerro San Cristóbal). Límite real simplificado desde
// OpenStreetMap way/168227059 (147 vértices, tolerancia ~13 m)
// y POIs geocodificados con Nominatim.
// El límite vigente al interior del parque es 30 km/h (Parquemet).
// 2026-11-05: la CUMBRE deja de ser destino (el Santuario de la
// Virgen es solo peatonal, no se puede subir en bici); Plaza México
// la reemplaza como meta de esa ruta. Se agrega el ACCESO LA
// PIRÁMIDE (Parquemet, Vitacura) como acceso oficial (ver GATES).
// 2026-11-11: actualización normativa Parquemet - horario de
// ciclistas 06:00-20:30 todos los días, solo 4 accesos habilitan
// ingreso en bici (ACCESOS_CICLISTAS / Gate.ciclistas), restricción
// cumbre-Tupahue solo FDS y festivos, y plan "Pedalea Seguro"
// (PEDALEA_SEGURO) vigente desde diciembre de 2026.
// 2026-11-12: auditoría de la GEOCERCA contra el límite oficial OSM
// (way/168227059, 536 nodos): cero desviaciones > 20 m en el resto
// del contorno y sin autointersecciones; única corrección = portería
// + rotonda del Acceso La Pirámide ahora dentro del polígono (ver
// comentario en PARK_POLYGON). El motor de ride agrega histéresis de
// 18 m para que la frontera pegada a caminos reales no alterne
// «Ingresando/Saliendo» con el ruido del GPS.
// 2026-11-13: segunda corrección puntual (cliente): la esquina del
// ACCESO PÍO NONO también queda dentro - el acceso se traslada al
// punto de inicio del trazado de Av. Alberto Mackenna y la geocerca
// se extiende hasta esa misma esquina (ver comentario en PARK_POLYGON).
// ============================================================

import { TRAZABILIDAD_GEOCERCAS, type TrazabilidadGeocerca } from "@/lib/geocercas";
import type { LatLng } from "./geo";

// FASE 1: el tipo LatLng vive en el núcleo geométrico (geo.ts).
// Re-exportado por compatibilidad: los importadores de "@/lib/park"
// siguen compilando sin cambios.
export type { LatLng };

export const LIMIT_KMH = 30;
export const CAUTION_KMH = LIMIT_KMH - 3; // aviso previo a los 27 km/h

/** Polígono real del Parque Metropolitano (OSM way/168227059). */
export const PARK_POLYGON: LatLng[] = [
  { lat: -33.390803, lon: -70.6013 }, { lat: -33.392585, lon: -70.602554 }, { lat: -33.395955, lon: -70.604509 },
  { lat: -33.395883, lon: -70.604793 }, { lat: -33.396613, lon: -70.605139 }, { lat: -33.396705, lon: -70.60467 },
  { lat: -33.401369, lon: -70.604737 }, { lat: -33.401554, lon: -70.604879 }, { lat: -33.401637, lon: -70.604508 },
  { lat: -33.403625, lon: -70.604284 }, { lat: -33.406972, lon: -70.605349 }, { lat: -33.409147, lon: -70.606524 },
  { lat: -33.410081, lon: -70.607637 }, { lat: -33.411348, lon: -70.607744 }, { lat: -33.411769, lon: -70.607988 },
  { lat: -33.41234, lon: -70.609007 }, { lat: -33.412468, lon: -70.61019 }, { lat: -33.413012, lon: -70.611494 },
  { lat: -33.414259, lon: -70.612363 }, { lat: -33.414518, lon: -70.61293 }, { lat: -33.414102, lon: -70.613556 },
  { lat: -33.414305, lon: -70.613959 }, { lat: -33.414636, lon: -70.614224 }, { lat: -33.415452, lon: -70.612862 },
  // Tramo Av. El Cerro (borde sur del parque, lado desde el parque):
  // antes era un segmento recto a latitud constante (-33.415567,-70.612932
  // → -33.415514,-70.617574) que cortaba la avenida en diagonal. Ahora
  // sigue los nodos reales de Av. El Cerro (grafo OSM propio) desde la
  // explanada oeste hasta el cruce con Av. Pedro de Valdivia Norte
  // (-33.415461,-70.617414, portería PdV) y la curva de la avenida hacia
  // el nororiente (2026-11-12, ajuste del cliente).
  { lat: -33.415593, lon: -70.612909 }, { lat: -33.415557, lon: -70.613162 }, { lat: -33.415528, lon: -70.613417 },
  { lat: -33.415512, lon: -70.613611 }, { lat: -33.4155, lon: -70.613805 }, { lat: -33.415458, lon: -70.614688 },
  { lat: -33.415453, lon: -70.614976 }, { lat: -33.41543, lon: -70.616299 }, { lat: -33.41543, lon: -70.61716 },
  { lat: -33.415431, lon: -70.617256 }, { lat: -33.415433, lon: -70.617293 }, { lat: -33.415438, lon: -70.617329 },
  { lat: -33.415445, lon: -70.617363 }, { lat: -33.415461, lon: -70.617414 }, { lat: -33.415478, lon: -70.617447 },
  { lat: -33.415504, lon: -70.617497 }, { lat: -33.415544, lon: -70.617562 }, { lat: -33.415591, lon: -70.617622 },
  { lat: -33.415647, lon: -70.61769 },
  { lat: -33.418192, lon: -70.620649 },
  { lat: -33.418975, lon: -70.621253 }, { lat: -33.420967, lon: -70.621945 }, { lat: -33.422642, lon: -70.622936 },
  { lat: -33.425647, lon: -70.623565 }, { lat: -33.425812, lon: -70.62411 }, { lat: -33.425531, lon: -70.625486 },
  { lat: -33.425671, lon: -70.625494 }, { lat: -33.426151, lon: -70.626706 }, { lat: -33.427712, lon: -70.628796 },
  { lat: -33.427932, lon: -70.628671 }, { lat: -33.428078, lon: -70.629012 }, { lat: -33.428713, lon: -70.629487 },
  { lat: -33.430118, lon: -70.631512 }, { lat: -33.43108, lon: -70.634079 }, { lat: -33.430931, lon: -70.634628 },
  { lat: -33.430461, lon: -70.635186 }, { lat: -33.430696, lon: -70.635513 }, { lat: -33.430691, lon: -70.63592 },
  // Esquina del Acceso Pío Nono DENTRO de la geocerca (2026-11-13, ajuste
  // del cliente): el límite OSM cortaba 19 m antes de la esquina y el
  // acceso quedaba FUERA (en «modo libre»). Se envuelve la esquina
  // Pío Nono × Av. Alberto Mackenna y el ARRANQUE del trazado de ascenso
  // (nodos del grafo 5334 → 2921 → 2922) con ~10-15 m de margen - mismo
  // estándar que la portería La Pirámide - dejando la calle Pío Nono
  // (ciudad) fuera al sur. La frontera llega así al PUNTO DE INICIO del
  // trazado de Av. Alberto Mackenna, donde está el acceso.
  { lat: -33.4306086, lon: -70.6360939 },
  { lat: -33.4308247, lon: -70.6362515 },
  { lat: -33.43069, lon: -70.6364237 },
  { lat: -33.429931, lon: -70.636597 },
  { lat: -33.429602, lon: -70.636421 }, { lat: -33.428652, lon: -70.637765 }, { lat: -33.428072, lon: -70.639018 },
  { lat: -33.427872, lon: -70.639123 }, { lat: -33.426419, lon: -70.638644 }, { lat: -33.423604, lon: -70.638472 },
  { lat: -33.423856, lon: -70.637343 }, { lat: -33.423369, lon: -70.637173 }, { lat: -33.423259, lon: -70.637717 },
  { lat: -33.423005, lon: -70.637654 }, { lat: -33.422907, lon: -70.637858 }, { lat: -33.422948, lon: -70.638062 },
  { lat: -33.423203, lon: -70.638096 }, { lat: -33.423136, lon: -70.638382 }, { lat: -33.422072, lon: -70.638728 },
  { lat: -33.42201, lon: -70.639297 }, { lat: -33.420965, lon: -70.640078 }, { lat: -33.421038, lon: -70.640426 },
  { lat: -33.42004, lon: -70.640624 }, { lat: -33.418476, lon: -70.639641 }, { lat: -33.418707, lon: -70.639091 },
  { lat: -33.418987, lon: -70.63928 }, { lat: -33.419585, lon: -70.638333 }, { lat: -33.417431, lon: -70.6364 },
  { lat: -33.416971, lon: -70.635304 }, { lat: -33.416703, lon: -70.633235 }, { lat: -33.415417, lon: -70.632339 },
  { lat: -33.414456, lon: -70.630664 }, { lat: -33.414412, lon: -70.62979 }, { lat: -33.414727, lon: -70.629475 },
  { lat: -33.414793, lon: -70.628967 }, { lat: -33.415282, lon: -70.628655 }, { lat: -33.415443, lon: -70.628248 },
  { lat: -33.415241, lon: -70.627787 }, { lat: -33.414733, lon: -70.627362 }, { lat: -33.415069, lon: -70.626621 },
  { lat: -33.415109, lon: -70.6256 }, { lat: -33.412404, lon: -70.623025 }, { lat: -33.411417, lon: -70.623197 },
  { lat: -33.41098, lon: -70.624752 }, { lat: -33.408218, lon: -70.624302 }, { lat: -33.408274, lon: -70.624003 },
  { lat: -33.407643, lon: -70.623701 }, { lat: -33.406058, lon: -70.622193 }, { lat: -33.406085, lon: -70.621599 },
  { lat: -33.406712, lon: -70.620386 }, { lat: -33.406695, lon: -70.619514 }, { lat: -33.40761, lon: -70.619947 },
  { lat: -33.407674, lon: -70.61928 }, { lat: -33.407258, lon: -70.618221 }, { lat: -33.40599, lon: -70.617431 },
  { lat: -33.405562, lon: -70.61728 }, { lat: -33.405195, lon: -70.617415 }, { lat: -33.405186, lon: -70.618482 },
  { lat: -33.40471, lon: -70.61895 }, { lat: -33.403927, lon: -70.618828 }, { lat: -33.403554, lon: -70.617901 },
  { lat: -33.402851, lon: -70.617901 }, { lat: -33.402273, lon: -70.617544 }, { lat: -33.401393, lon: -70.617574 },
  { lat: -33.400361, lon: -70.61876 }, { lat: -33.400025, lon: -70.61962 }, { lat: -33.400087, lon: -70.619877 },
  { lat: -33.399876, lon: -70.619663 }, { lat: -33.399813, lon: -70.620196 }, { lat: -33.398873, lon: -70.620854 },
  { lat: -33.397009, lon: -70.622663 }, { lat: -33.396541, lon: -70.622406 }, { lat: -33.396111, lon: -70.622706 },
  { lat: -33.395716, lon: -70.622166 }, { lat: -33.400099, lon: -70.615372 }, { lat: -33.400066, lon: -70.61513 },
  { lat: -33.398249, lon: -70.613245 }, { lat: -33.397761, lon: -70.612009 }, { lat: -33.396864, lon: -70.611826 },
  { lat: -33.3949, lon: -70.609292 }, { lat: -33.393591, lon: -70.608553 }, { lat: -33.392975, lon: -70.60724 },
  { lat: -33.391781, lon: -70.606836 }, { lat: -33.391331, lon: -70.60645 }, { lat: -33.390771, lon: -70.604281 },
  { lat: -33.389666, lon: -70.602816 }, { lat: -33.389419, lon: -70.602108 }, { lat: -33.389191, lon: -70.602144 },
  { lat: -33.38939, lon: -70.602947 }, { lat: -33.388881, lon: -70.60267 }, { lat: -33.388581, lon: -70.602289 },
  { lat: -33.388594, lon: -70.601966 }, { lat: -33.3868, lon: -70.601671 },
  // Portería + rotonda del Acceso La Pirámide DENTRO de la geocerca
  // (2026-11-12, auditoría de la geocerca): el límite OSM cortaba
  // 43-62 m antes de la portería y el ciclista llegaba al acceso en
  // «modo libre». Se envuelve el óvalo de la rotonda (bbox
  // lat -33.38613..-33.38662 · lon -70.60180..-70.60121) con ~10-20 m
  // de margen: portería al poniente, norte de la rotonda y salida
  // oriente dejando la Av. Santa Cruz (ciudad) fuera. El resto del
  // contorno sigue el límite OSM tal cual.
  { lat: -33.38642, lon: -70.60193 },
  { lat: -33.38613, lon: -70.6018 },
  { lat: -33.38602, lon: -70.6015 },
  { lat: -33.3861, lon: -70.60115 },
  { lat: -33.38666, lon: -70.601289 },
  { lat: -33.387751, lon: -70.600866 }, { lat: -33.388312, lon: -70.600223 }, { lat: -33.388902, lon: -70.600245 },
  { lat: -33.389173, lon: -70.600704 }, { lat: -33.389102, lon: -70.601128 }, { lat: -33.388475, lon: -70.601801 },
  { lat: -33.389486, lon: -70.601908 }, { lat: -33.389943, lon: -70.601395 }, { lat: -33.390803, lon: -70.6013 },
];

export type Gate = {
  id: string;
  name: string;
  position: LatLng;
  /** true: acceso autorizado para el INGRESO EN BICICLETA (normativa
   *  Parquemet: solo Zapadores, Pedro de Valdivia Norte, Pío Nono y
   *  La Pirámide). El resto son accesos peatonales/vehiculares. */
  ciclistas?: boolean;
};

/** Accesos del parque. `ciclistas: true` marca los ÚNICOS 4 con
 *  ingreso en bicicleta (normativa Parquemet nov 2026: Zapadores,
 *  Pedro de Valdivia Norte, Pío Nono y La Pirámide). Desde esa
 *  actualización NO se pide credencial/enrolamiento en los accesos:
 *  el registro QR rige solo para los senderos de enduro desde
 *  diciembre de 2026 (ver PEDALEA_SEGURO). Posiciones derivadas del
 *  grafo OSM propio: nodo de la calle del acceso más cercano al
 *  borde del polígono (2026-11-11). Los 3 primeros conservan sus
 *  coordenadas calibradas originales. */
export const GATES: Gate[] = [
  // Punto marcado por el cliente (2026-11-13, captura de navegación): la
  // ESQUINA DE ENTRADA Pío Nono × Av. Alberto Mackenna (-33.4306903,
  // -70.6362729), donde la ruta de navegación termina junto al 450 de
  // Pío Nono (dirección oficial del acceso, parquemet.cl) y nace el
  // camino de entrada al parque (way 919288128, barrera levadiza
  // 573719300 a 25 m; Parada Buses Panorámicos 8441915693 a 25 m).
  // Nodo del grafo n5334 a 0 m. Antes: -33.430462,-70.636212.
  // 2026-11-13 (ajuste posterior): coincide con el PUNTO DE INICIO del
  // trazado de Av. Alberto Mackenna y la geocerca se extendió hasta esta
  // esquina para que el acceso quede DENTRO (antes quedaba 19 m fuera).
  { id: "pio-nono", name: "Acceso Pío Nono", position: { lat: -33.4306903, lon: -70.6362729 }, ciclistas: true },
  // Acceso Pedro de Valdivia Norte: la portería queda EN EL CRUCE de
  // Av. El Cerro con Av. Pedro de Valdivia Norte, donde comienza el
  // Paseo Metropolitano - Sendero Pedro de Valdivia Norte (ladera).
  // Coordenada exacta enviada por el cliente (2026-11-12):
  // -33.415479, -70.617402; el nodo del grafo más cercano es la junta
  // Av. El Cerro × Av. PdV Norte (-33.415461, -70.617414, a 2 m), así
  // que el ruteo ancla directo en el cruce.
  { id: "pv-norte", name: "Acceso Pedro de Valdivia Norte", position: { lat: -33.415479, lon: -70.617402 }, ciclistas: true },
  // Acceso La Pirámide (Vitacura): punto marcado por el cliente (2026-11-13,
  // captura de navegación) = POI OSM «Acceso La Pirámide ParqueMet» (node
  // 12223582943) en Av. Manuel Zañartu: -33.3882651, -70.6015948. El nodo
  // del grafo más cercano es n50353 (a 5 m, sobre la vía «Acceso Parque
  // Metropolitano sector La Pirámide», n46906 a 14 m). Antes:
  // -33.3881236831842, -70.60168398128492 (n49273 Zañartu a 9 m).
  { id: "la-piramide", name: "Acceso La Pirámide", position: { lat: -33.3882651, lon: -70.6015948 }, ciclistas: true },
  // Los 6 accesos restantes del mapa oficial de Parquemet. Posición
  // = nodo OSM de la calle del acceso a menor distancia del borde
  // del polígono (extracción 2026-11-11, scripts/extract-parque.py).
  { id: "santos-dumont", name: "Acceso Santos Dumont", position: { lat: -33.423385, lon: -70.637442 } },
  { id: "carlos-reed", name: "Acceso Carlos Reed", position: { lat: -33.430102, lon: -70.635426 } },
  { id: "aurora-de-chile", name: "Acceso Aurora de Chile", position: { lat: -33.415205, lon: -70.627807 } },
  { id: "zapadores", name: "Acceso Zapadores", position: { lat: -33.399921, lon: -70.620406 }, ciclistas: true },
  { id: "paseo-metropolitano", name: "Acceso Paseo Metropolitano", position: { lat: -33.412407, lon: -70.623052 } },
  // "Acceso Pasarela Pirámide" queda pendiente: sin fuente
  // verificable aún (no confundir con la portería La Pirámide).
];

// ============================================================
// Las 6 cumbres del parque (mapa oficial "Nuestras seis cumbres").
// Son puntos geográficos para contexto y desafíos, NO destinos de
// navegación: el Santuario es solo peatonal y las cumbres de
// Bosque Santiago están fuera del grafo de ruteo principal.
// Coordenadas verificadas en OpenStreetMap/Nominatim (2026-11-11).
// ============================================================

export type Cumbre = {
  id: string;
  name: string;
  /** Altitud oficial según el mapa Parquemet (m s.n.m.). */
  altM: number;
  position: LatLng;
  /** true si la posición cae dentro del polígono del parque. */
  dentroDelParque: boolean;
};

export const CUMBRES: Cumbre[] = [
  // 1. Santuario de la Inmaculada Concepción: nodo OSM verificado
  // (Nominatim, "Santuario de la Inmaculada Concepción del Cerro
  // San Cristóbal", 2026-11-11). Solo peatonal: no se sube en bici.
  { id: "san-cristobal", name: "Cerro San Cristóbal (Santuario)", altM: 880, position: { lat: -33.42574, lon: -70.63319 }, dentroDelParque: true },
  // 2. Cerro Chacarillas: el mapa oficial lo marca en Piscina Antilén.
  { id: "chacarillas", name: "Cerro Chacarillas (Piscina Antilén)", altM: 800, position: { lat: -33.409051, lon: -70.61374 }, dentroDelParque: true },
  // 3. Nodo natural=peak de OSM.
  { id: "piramide", name: "Cerro La Pirámide", altM: 733, position: { lat: -33.39259, lon: -70.60491 }, dentroDelParque: true },
  // 4. El mapa oficial lo referencia al Anfiteatro Pablo Neruda.
  { id: "los-gemelos", name: "Cerro Los Gemelos (Anfiteatro Pablo Neruda)", altM: 798, position: { lat: -33.40401, lon: -70.60956 }, dentroDelParque: true },
  // 5 y 6. Sector Bosque Santiago (fuera del grafo de ruteo).
  { id: "polanco", name: "Cerro Polanco", altM: 730, position: { lat: -33.38127, lon: -70.60796 }, dentroDelParque: false },
  { id: "el-carbon", name: "Cerro El Carbón", altM: 1365, position: { lat: -33.36264, lon: -70.6006 }, dentroDelParque: false },
];

// ============================================================
// Lugares de interés del parque (mapa oficial Parquemet).
// Coordenadas verificadas en OSM/Nominatim (2026-11-11).
// ============================================================

export type ParkPlace = {
  id: string;
  name: string;
  /** Categoría para el ícono en la UI. */
  cat: "piscina" | "mirador" | "plaza" | "cultura" | "deporte";
  position: LatLng;
};

export const PARK_PLACES: ParkPlace[] = [
  // Nodos OSM verificados vía Nominatim (2026-11-11):
  { id: "piscina-tupahue", name: "🏊 Piscina Tupahue", cat: "piscina", position: { lat: -33.41581, lon: -70.62355 } },
  { id: "torreon-victoria", name: "🗿 Torreón Victoria", cat: "mirador", position: { lat: -33.41537, lon: -70.62225 } },
  { id: "plaza-antilen", name: "🌳 Plaza Antilén", cat: "plaza", position: { lat: -33.40758, lon: -70.61121 } },
  { id: "anfiteatro-neruda", name: "🎭 Anfiteatro Pablo Neruda", cat: "cultura", position: { lat: -33.40401, lon: -70.60956 } },
];

// ============================================================
// Horario de acceso para ciclistas (actualización oficial
// Parquemet, nov 2026). El ingreso en bici es de 06:00 a 20:30
// TODOS los días (igual de lunes a viernes que sábados, domingos
// y festivos). Restricción de cumbre: solo fines de semana y
// festivos, el acceso a la cumbre desde el sector Tupahue está
// restringido a partir de las 13:30. El límite de 30 km/h rige
// en las vías interiores del parque.
// ============================================================

export const PARK_HOURS = {
  abreMin: 6 * 60, // 06:00
  cierraMin: 20 * 60 + 30, // 20:30, lunes a domingo y festivos
  /** Restricción cumbre desde Tupahue: no se permite el acceso a la
   *  cumbre a partir de esta hora (minutos del día). SOLO aplica
   *  fines de semana y festivos (ver estadoParque en horario.ts). */
  cumbreTupahueBloqueaMin: 13 * 60 + 30, // 13:30
  /** Mensajes para la UI. */
  msgCierre: "El ingreso de ciclistas al parque es de 06:00 a 20:30, todos los días.",
  msgCumbreTupahue:
    "Fines de semana y festivos: el acceso a la cumbre desde el sector Tupahue está restringido a partir de las 13:30.",
};

// ============================================================
// Accesos EXCLUSIVOS autorizados para el ingreso en bicicleta
// (normativa oficial Parquemet): son los ÚNICOS cuatro accesos
// habilitados para subir en bici. La descripción es la del
// comunicado oficial; la posición de cada uno vive en GATES
// (mismo id). El resto de los accesos del parque NO habilita
// ingreso de ciclistas.
// ============================================================

export const ACCESOS_CICLISTAS: { id: string; nombre: string; detalle: string }[] = [
  {
    id: "zapadores",
    nombre: "Acceso Zapadores",
    detalle: "Sector norte del cerro, comuna de Recoleta. Subida con pendiente pronunciada por camino pavimentado.",
  },
  {
    id: "pv-norte",
    nombre: "Acceso Pedro de Valdivia Norte",
    detalle: "Comuna de Providencia. La entrada más directa desde el sector oriente hacia las rutas principales.",
  },
  {
    id: "pio-nono",
    nombre: "Acceso Pío Nono",
    detalle: "Límite entre Providencia y Recoleta. Conecta con la subida tradicional hacia el sector Tupahue y la cumbre.",
  },
  {
    id: "la-piramide",
    nombre: "Acceso La Pirámide",
    detalle: "Comuna de Vitacura. Ingreso por el costado nororiente del parque para conectar con el Paseo Metropolitano.",
  },
];

// ============================================================
// Plan "Pedalea Seguro": nuevas normas desde diciembre de 2026
// (presentadas por las autoridades, enfocadas en seguridad vial).
// ============================================================

export const PEDALEA_SEGURO = {
  /** Límite en las vías interiores, fiscalizado por Carabineros. */
  limiteKmh: LIMIT_KMH,
  /** Marcha blanca del registro digital: 1 de diciembre de 2026. */
  marchaBlancaISO: "2026-12-01",
  /** Registro digital con código QR en la bici, OBLIGATORIO para
   *  quienes usen los senderos de enduro habilitados: 15 dic 2026. */
  qrObligatorioISO: "2026-12-15",
  /** Ciclistas de ruta y recreativos: eximidos del registro QR;
   *  deben mantener casco, luces y respetar el límite de velocidad. */
  msgRutaRecreativo:
    "Ciclistas de ruta y recreativos: sin registro QR obligatorio, con casco y luces. El chaleco reflectante propuesto quedó descartado.",
  /** Resumen corto para el banner de avisos. */
  msgNormas:
    "Pedalea Seguro (desde dic 2026): límite 30 km/h en vías interiores, fiscalizado por Carabineros. Senderos de enduro: QR obligatorio en la bici desde el 15/12 (marcha blanca desde el 01/12). Ruta y recreativo: sin QR, con casco y luces.",
};

export type RiskZone = {
  id: string;
  name: string;
  position: LatLng;
  radiusM: number;
  /** Mensaje de voz al aproximarse. */
  voice: string;
  /** Trazabilidad y clasificación (requerimiento de cumplimiento, geocercas.ts). */
  trazabilidad?: TrazabilidadGeocerca;
};

/** Zonas de riesgo: puntos sensibles de control y accidentes.
 *  Radio ÚNICO de 55 m para todas (cliente 2026-11-13): el círculo de la
 *  Salida Pedro de Valdivia con radio 130 m se salía de la geocerca (el
 *  centro queda a 61 m del borde del parque) y el cliente pidió ajustarlo
 *  y dejar «las demás zonas de advertencias del mismo tamaño».
 *  Posiciones de anahuac/antiluen/zoologico = coordenadas del cliente
 *  (2026-11-13); jardín japonés y salida PV conservan las suyas. */
export const RISK_ZONES: RiskZone[] = [
  {
    id: "anahuac",
    name: "Curva Casa de la Cultura Anáhuac",
    // Coordenada exacta del cliente (2026-11-13): curva de Av. Pedro
    // Bannen junto al ramal interno de la Casa de la Cultura.
    position: { lat: -33.416704, lon: -70.623639 },
    radiusM: 55,
    voice: "Atención, curva cerrada de la Casa Anáhuac. Reduce velocidad.",
    trazabilidad: TRAZABILIDAD_GEOCERCAS["anahuac"],
  },
  {
    id: "antiluen",
    name: "Cruce Piscina Antilén",
    // Coordenada exacta del cliente (2026-11-13): La Rotonda / Plaza Antilén.
    position: { lat: -33.407601, lon: -70.611192 },
    radiusM: 55,
    voice: "Proximidad a la piscina Antilén. Cruza con precaución, área peatonal.",
    trazabilidad: TRAZABILIDAD_GEOCERCAS["antiluen"],
  },
  {
    id: "jardin-japones",
    name: "Jardín Japonés",
    // Coordenada exacta del cliente (2026-11-13): queda a ~19 m del nodo
    // n30354 de Av. Abate Molina (vía de r3), dentro de la zona 55 m.
    position: { lat: -33.413703, lon: -70.614831 },
    radiusM: 55,
    voice: "Jardín Japonés a la vista. Peatones cruzando.",
    trazabilidad: TRAZABILIDAD_GEOCERCAS["jardin-japones"],
  },
  {
    id: "salida-pv",
    name: "Salida Pedro de Valdivia",
    // Coordenada exacta del cliente (2026-11-12): salida del parque por
    // Av. Pedro de Valdivia Norte, sobre el Tramo PdV del Paseo
    // Metropolitano, a ~3 m del nodo del grafo. Radio 55 m (cliente
    // 2026-11-13): con 130 m el círculo se salía de la geocerca (el
    // centro está a 61 m del borde del parque).
    position: { lat: -33.416209, lon: -70.619256 },
    radiusM: 55,
    voice: "Tramo previo a la salida Pedro de Valdivia. Confluencia de ciclistas y vehículos.",
    trazabilidad: TRAZABILIDAD_GEOCERCAS["salida-pv"],
  },
  {
    id: "zoologico",
    name: "Zoológico Nacional",
    // Coordenada exacta del cliente (2026-11-13).
    position: { lat: -33.429544, lon: -70.636007 },
    radiusM: 55,
    voice: "Zona de Zoológico. Niños y peatones en el camino.",
    trazabilidad: TRAZABILIDAD_GEOCERCAS["zoologico"],
  },
];

// ============================================================
// Ruta de simulación: Pío Nono → Plaza México → bajada por
// Antilén → Jardín Japonés → salida Pedro de Valdivia Norte.
// La cima (Santuario de la Virgen) es solo peatonal: en bici la
// meta más alta de la ruta es Plaza México.
// kmh = velocidad objetivo en el tramo; alt = altitud (m s.n.m.)
// ============================================================

export type SimWaypoint = LatLng & { kmh: number; alt: number };

// Geografía real del parque: por el camino del lado del Funicular se
// sube hasta Plaza México (848 m), la meta en bici más alta del sector
// cumbre - el tramo final al Santuario de la Virgen (863 m) es solo
// peatonal. De Plaza México Av. Pedro Bannen continúa al sector Tupahue
// (Casa Anáhuac / Piscina Tupahue), Jardín Japonés y, por Av. Carlos
// Martner, sube a la Piscina Antilén (cumbre del cerro Chacarillas,
// 800 m). El retorno se baja por la cara oriente hacia Pedro de
// Valdivia Norte.
export const SIM_ROUTE: SimWaypoint[] = [
  { lat: -33.4343, lon: -70.636, kmh: 10, alt: 700 }, // Bellavista (fuera del parque)
  { lat: -33.43, lon: -70.635, kmh: 12, alt: 706 }, // ingreso por Pío Nono
  { lat: -33.4296, lon: -70.634, kmh: 11, alt: 722 }, // Zoológico Nacional
  { lat: -33.4277, lon: -70.6337, kmh: 12, alt: 758 }, // subida lado Funicular (camino a Plaza México)
  { lat: -33.4234, lon: -70.6327, kmh: 8, alt: 848 }, // Plaza México - meta más alta en bici (fuente, buses panorámicos)
  { lat: -33.4195, lon: -70.628, kmh: 16, alt: 822 }, // Av. Pedro Bannen hacia Tupahue
  { lat: -33.4171, lon: -70.6235, kmh: 12, alt: 785 }, // Casa de la Cultura Anáhuac (curva)
  { lat: -33.4148, lon: -70.619, kmh: 18, alt: 790 }, // tramo Tupahue → Jardín Japonés
  { lat: -33.4133, lon: -70.6147, kmh: 20, alt: 792 }, // Jardín Japonés
  { lat: -33.4112, lon: -70.6138, kmh: 18, alt: 798 }, // Av. Carlos Martner hacia Antilén
  { lat: -33.409051, lon: -70.61374, kmh: 16, alt: 802 }, // cruce Piscina Antilén (cumbre Chacarillas)
  { lat: -33.4112, lon: -70.6135, kmh: 24, alt: 794 }, // vuelta por Carlos Martner
  { lat: -33.4118, lon: -70.6105, kmh: 35, alt: 762 }, // bajada a PdV Norte - pico sobre el límite
  { lat: -33.4121, lon: -70.6076, kmh: 20, alt: 730 }, // explanada del acceso PdV Norte (base de la ladera)
  { lat: -33.4142, lon: -70.6082, kmh: 22, alt: 715 }, // ParqueMet PdV Norte - CicloRecreoVía
  { lat: -33.415539, lon: -70.613809, kmh: 20, alt: 706 }, // CicloRecreoVía hacia el oriente del parque plano
  { lat: -33.415479, lon: -70.617402, kmh: 14, alt: 705 }, // salida Acceso Pedro de Valdivia Norte (cruce Av. El Cerro × Av. PdV Norte)
  { lat: -33.4163, lon: -70.617, kmh: 12, alt: 698 }, // Av. Pedro de Valdivia Norte (fuera)
];

/** Destinos frecuentes para la navegación tipo Waze.
 *  La CUMBRE (Santuario de la Virgen, 863 m) NO es destino: el
 *  Parquemet la tiene reservada a peatones, no se puede subir en bici.
 *  PLAZA MÉXICO la reemplaza (misma ruta, meta más alta alcanzable). */
export const NAV_DESTINATIONS: { id: string; name: string; position: LatLng }[] = [
  // Plaza México: la plaza con la gran fuente del sector Cumbre (parada
  // final de los buses panorámicos), en Av. Pedro Bannen, ~210 m al
  // NORTE del Santuario de la Virgen (Mapcarta/OSM way 496989814), a
  // pasos de la estación Manuel Foster del Teleférico Pío Nono
  // (-33.42277, -70.63103, Wikipedia) y del Observatorio Manuel Foster
  // (-33.42206, -70.63237, Wikipedia). El grafo OSM propio tiene un
  // nodo de camino a 11 m de esta posición (2026-11-05). Es la meta
  // en bici más alta de la ruta de la cumbre.
  { id: "plaza-mexico", name: "⛲ Plaza México", position: { lat: -33.4234, lon: -70.6327 } },
  // Acceso La Pirámide (Vitacura): misma posición que GATES - ver
  // la nota con fuentes en GATES (POI OSM «Acceso La Pirámide
  // ParqueMet», punto marcado por el cliente 2026-11-13).
  { id: "la-piramide", name: "🚴 Acceso La Pirámide", position: { lat: -33.3882651, lon: -70.6015948 } },
  { id: "pio-nono", name: "🚴 Acceso Pío Nono", position: { lat: -33.4306903, lon: -70.6362729 } },
  { id: "pv-norte", name: "🚴 Acceso Pedro de Valdivia Norte", position: { lat: -33.415479, lon: -70.617402 } },
  { id: "antiluen", name: "🏊 Piscina Antilén", position: { lat: -33.409051, lon: -70.61374 } },
  { id: "jardin-japones", name: "🏯 Jardín Japonés", position: { lat: -33.413345, lon: -70.614692 } },
  { id: "zoologico", name: "🦁 Zoológico Nacional", position: { lat: -33.429636, lon: -70.633963 } },
  { id: "anahuac", name: "🎭 Casa de la Cultura Anáhuac", position: { lat: -33.417135, lon: -70.623511 } },
  // Opciones de ruta del cliente (2026-11-12): alternativas según dónde
  // se mueva el ciclista en el sector Tupahue / cumbre. Av. Gabriela
  // Mistral baja conectando con Pedro de Valdivia Norte (extremos del
  // grafo: -33.417173,-70.62282 al norte y -33.414045,-70.618112 al
  // sur, a 144 m del acceso PdV); Av. Carlos Martner une Tupahue con
  // la Piscina Antilén (posiciones verificadas en el grafo OSM propio).
  {
    id: "av-gabriela-mistral",
    name: "🛣️ Av. Gabriela Mistral (conecta con PdV Norte)",
    position: { lat: -33.4156, lon: -70.6204 },
  },
  { id: "av-carlos-martner", name: "🛣️ Av. Carlos Martner", position: { lat: -33.41272, lon: -70.61862 } },
  // Accesos agregados el 2026-11-11 (mismas posiciones que GATES;
  // son nodos del grafo propio, así que el ruteo llega directo).
  // 🚴 = acceso autorizado para ingreso en bici (ACCESOS_CICLISTAS);
  // 🚪 = acceso sin ingreso de ciclistas.
  { id: "santos-dumont", name: "🚪 Acceso Santos Dumont", position: { lat: -33.423385, lon: -70.637442 } },
  { id: "carlos-reed", name: "🚪 Acceso Carlos Reed", position: { lat: -33.430102, lon: -70.635426 } },
  { id: "aurora-de-chile", name: "🚪 Acceso Aurora de Chile", position: { lat: -33.415205, lon: -70.627807 } },
  { id: "zapadores", name: "🚴 Acceso Zapadores", position: { lat: -33.399921, lon: -70.620406 } },
  { id: "paseo-metropolitano", name: "🚪 Acceso Paseo Metropolitano", position: { lat: -33.412407, lon: -70.623052 } },
];
