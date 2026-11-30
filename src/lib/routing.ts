// ============================================================
// Navegación tipo Waze sobre el grafo OSM del sector
// (public/red-ciclista.json): A* con penalización por clase de
// vía → prefiere ciclovías y calles tranquilas.
// ============================================================

import { aplicarPuentes } from "@/lib/puentesGrafo";
import { t } from "@/lib/i18n";

export type NetNode = [number, number]; // [lat, lon]
export type NetEdge = [number, number, number, number, 0 | 1]; // [a,b,classIdx,nameIdx,ciclovia]

export type Network = {
  classes: string[];
  names: string[];
  nodes: NetNode[];
  edges: NetEdge[];
  cicloviaPolylines: number[][];
  // estructuras derivadas
  adj: Array<Array<{ to: number; w: number; dist: number; cls: string; name: string; ciclovia: boolean; bearing: number }>>;
};

export type RouteStep = { icon: "start" | "left" | "right" | "uturn" | "straight" | "end"; text: string; distM: number; point: LatLng; idx: number };
export type NavRoute = {
  coords: LatLng[];
  distanceM: number;
  steps: RouteStep[];
  cicloviaPct: number;
  etaMin: number;
  /** Por tramo i (coords[i]→coords[i+1]): ¿es ciclovía? */
  flags: boolean[];
  /** Nombre de la vía de cada tramo (para la píldora de calle actual). */
  segNames: string[];
};

export type LatLng = { lat: number; lon: number };

/** Restricciones de la búsqueda (reglas del cliente para las rutas):
 *  · allowedCls/nameAllow/nameBlock → clases y nombres de vía permitidos
 *    (ej. rutas de pavimento sin senderos MTB).
 *  · nodeOk → nodos permitidos (ej. solo dentro del parque).
 *  · edgeOk → rescate geométrico por ARISTA: punto medio (lat, lon) +
 *    clase/nombre. Permite tramos que las clases/nombres no capturan
 *    (ej. los caminos de ascenso pavimentados SIN nombre del grafo OSM
 *    dentro del corredor del Paseo Metropolitano). */
export type FindRouteOpts = {
  allowedCls?: Set<string>;
  /** nombres con clase normalmente excluida que SÍ se permiten (caminos del parque) */
  nameAllow?: RegExp[];
  /** nombres excluidos aunque su clase esté permitida (ej. senderos MTB) */
  nameBlock?: RegExp[];
  /** nodos permitidos (p. ej. dentro del polígono del parque) */
  nodeOk?: (lat: number, lon: number) => boolean;
  /** rescate por arista: ¿se permite este tramo según su punto medio? */
  edgeOk?: (midLat: number, midLon: number, cls: string, name: string) => boolean;
  /** dirección permitida por ARISTA (sentido de marcha): índices u→v del
   *  grafo + coordenadas de ambos extremos. false bloquea el paso. Se usa
   *  para Pío Nono sólo subida y para el corte horario Tupahue → Cumbre
   *  (reglas del cliente, ver src/lib/reglasParque.ts). Las aristas del
   *  anclaje virtual del origen NO se filtran: el ciclista ya está ahí. */
  edgeDirOk?: (u: number, v: number, uLat: number, uLon: number, vLat: number, vLon: number, cls: string, name: string) => boolean;
  /** FASE 4: sesgo de costo por MODALIDAD ciclista (ver
   *  lib/modalidades.factorPorModalidad). Multiplica el peso final de
   *  la arista: MTB abarata senderos, ruta los encarece, urbano exige
   *  ciclovía. La red base (PENALTY + CICLO_FACTOR) no cambia. */
  factorCls?: (cls: string, ciclovia: boolean) => number;
  /** Índice EXACTO del nodo destino (anclaje preciso). El snap por defecto
   *  (snapInfo) corta en el primer nodo a <12 m por orden de índice, que en
   *  rejillas densas puede quedar a 11 m del punto pedido (via curva
   *  Anáhuac: n3343 a 11,3 m en vez de n3346 a 0 m) y los tramos del
   *  generador de trazados se empalman con doble paso. El precompute pasa
   *  el nodo exacto de cada punto de paso; el runtime no lo usa. */
  targetNode?: number;
};

/** ¿Pasa la arista los filtros de vía (clase + nombre + corredor geométrico)? */
export function edgePasses(
  e: { cls: string; name: string },
  o?: FindRouteOpts,
  midLat?: number,
  midLon?: number
): boolean {
  if (!o) return true;
  if (o.nameBlock?.some((re) => re.test(e.name))) return false;
  if (o.allowedCls && !o.allowedCls.has(e.cls) && !o.nameAllow?.some((re) => re.test(e.name))) {
    // rescate: aristas que el corredor geométrico habilita (con nameBlock ya descartadas)
    if (o.edgeOk && midLat !== undefined && midLon !== undefined && o.edgeOk(midLat, midLon, e.cls, e.name)) return true;
    return false;
  }
  return true;
}

// Factor de descuento para aristas que SON ciclovía (flag del grafo):
// su peso cuesta la mitad - el A* toma una ciclovía hasta ~2x más larga
// antes de elegir la calzada. Motivo (cliente 2026-11-18): transitar por
// la calzada habiendo ciclovía es infracción (Ley de Convivencia Vial),
// así que la ruta debe priorizar ciclovía y usar la calle sólo cuando no
// hay trazado protegido. Aplica a TODAS las clases: una ciclovía
// mapeada sobre avenida (class primary) quedaba penalizada 2.4 y el A*
// la evitaba aunque fuera el trazado correcto.
const CICLO_FACTOR = 0.5;

const PENALTY: Record<string, number> = {
  cycleway: 0.65,
  path: 0.9,
  footway: 1.35,
  pedestrian: 1.1,
  track: 1.0,
  living_street: 0.95,
  residential: 0.95,
  service: 1.05,
  unclassified: 1.0,
  tertiary: 1.15,
  tertiary_link: 1.2,
  secondary: 1.5,
  secondary_link: 1.5,
  primary: 2.4,
  primary_link: 2.4,
};

// Etiquetas de clase de vía: valores = claves i18n (se traducen al usarlas).
const CLASS_LABEL: Record<string, string> = {
  cycleway: "ruta.clsCycleway",
  path: "ruta.clsPath",
  footway: "ruta.clsFootway",
  pedestrian: "ruta.clsPedestrian",
  track: "ruta.clsTrack",
  living_street: "ruta.clsLivingStreet",
  residential: "ruta.clsResidential",
  service: "ruta.clsService",
  unclassified: "ruta.clsUnclassified",
  tertiary: "ruta.clsTertiary",
  tertiary_link: "ruta.clsTertiaryLink",
  secondary: "ruta.clsSecondary",
  secondary_link: "ruta.clsSecondaryLink",
  primary: "ruta.clsPrimary",
  primary_link: "ruta.clsPrimaryLink",
};

export function haversineM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR;
  const dLon = (b.lon - a.lon) * toR;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function bearing(a: LatLng, b: LatLng): number {
  const toR = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * toR) * Math.cos(b.lat * toR);
  const x = Math.cos(a.lat * toR) * Math.sin(b.lat * toR) - Math.sin(a.lat * toR) * Math.cos(b.lat * toR) * Math.cos((b.lon - a.lon) * toR);
  return (Math.atan2(y, x) / toR + 360) % 360;
}

let netPromise: Promise<Network | null> | null = null;

/** Respaldo del fetch del grafo (v1.14.3): si el asset del bundle no
 *  responde, se pide al despliegue web - la misma fuente de datos que
 *  consume la web, así ambos lados trazan con el mismo grafo. */
const ORIGEN_GRAFO = "https://cumbregeo.cl";

/** Carga (una vez) y prepara el grafo de navegación.
 *  Aplica los puentes del grafo (islas OSM desconectadas, ver
 *  src/lib/puentesGrafo.ts) ANTES de memorizar la red: así el A*
 *  puede salir/entrar del acceso Pedro de Valdivia Norte por el
 *  camino real del parque. */
export function loadNetwork(): Promise<Network | null> {
  if (!netPromise) {
    // v1.14.3 - el grafo es la MISMA fuente en web y APK (viaja en el
    // bundle). Unificación de % ciclovía/compartida: si el fetch relativo
    // falla (bundle viejo, WebView sin el asset), reintenta contra la URL
    // absoluta del despliegue antes de rendirse; y si todo falla NO se
    // cachea el fracaso para siempre (antes quedaba null toda la sesión:
    // las rutas caían a OSRM/Overpass con % de ciclovía distintos, sin
    // aviso) - el próximo trazado reintenta la carga.
    netPromise = fetch("/red-ciclista.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
      .catch(async (e1) => {
        const r = await fetch(ORIGEN_GRAFO + "/red-ciclista.json");
        if (!r.ok) throw new Error("HTTP " + r.status + " (respaldo tras " + (e1?.message ?? "error") + ")");
        return r.json();
      })
      .then((raw: { classes: string[]; names: string[]; nodes: NetNode[]; edges: NetEdge[]; cicloviaPolylines: number[][] }) => {
        const adj: Network["adj"] = raw.nodes.map(() => []);
        for (const [a, b, clsIdx, nameIdx, ciclo] of raw.edges) {
          const cls = raw.classes[clsIdx] ?? "residential";
          const name = raw.names[nameIdx] ?? "";
          const p = (PENALTY[cls] ?? 1) * (ciclo === 1 ? CICLO_FACTOR : 1);
          const pa = { lat: raw.nodes[a][0], lon: raw.nodes[a][1] };
          const pb = { lat: raw.nodes[b][0], lon: raw.nodes[b][1] };
          const dist = haversineM(pa, pb);
          const w = dist * p;
          const br = bearing(pa, pb);
          adj[a].push({ to: b, w, dist, cls, name, ciclovia: ciclo === 1, bearing: br });
          adj[b].push({ to: a, w, dist, cls, name, ciclovia: ciclo === 1, bearing: (br + 180) % 360 });
        }
        const net = { ...raw, adj } as Network;
        aplicarPuentes(net);
        return net;
      })
      .catch((e) => {
        console.warn("[rutas] grafo local no disponible, el trazado usa OSRM/Overpass:", e?.message ?? e);
        netPromise = null; // el próximo trazado reintenta la carga
        return null;
      });
  }
  return netPromise;
}

/**
 * Nodo más cercano del grafo y su distancia. Sirve para decidir si el
 * grafo local cubre un punto o hay que pedir ruta al servicio OSRM.
 */
export function snapInfo(net: Network, p: LatLng): { idx: number; distM: number } {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < net.nodes.length; i++) {
    const d = haversineM(p, { lat: net.nodes[i][0], lon: net.nodes[i][1] });
    if (d < bestD) {
      bestD = d;
      best = i;
      if (d < 12) break;
    }
  }
  return { idx: best, distM: bestD };
}

/**
 * Nodo más cercano del grafo. `maxM` generoso (800 m) para que fijar
 * destino a mitad de un sendero del parque encuentre conexión igual.
 */
function nearestNode(net: Network, p: LatLng, maxM = 800): number | null {
  const s = snapInfo(net, p);
  return s.distM <= maxM ? s.idx : null;
}

// --- min-heap simple ---
type HeapItem = { f: number; i: number };
class MinHeap {
  private a: HeapItem[] = [];
  push(x: HeapItem) {
    this.a.push(x);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.a[p].f <= this.a[i].f) break;
      [this.a[p], this.a[i]] = [this.a[i], this.a[p]];
      i = p;
    }
  }
  pop(): HeapItem | undefined {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length && last) {
      this.a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.a.length && this.a[l].f < this.a[m].f) m = l;
        if (r < this.a.length && this.a[r].f < this.a[m].f) m = r;
        if (m === i) break;
        [this.a[m], this.a[i]] = [this.a[i], this.a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

/**
 * Arista (calle) más cercana a `p`: proyección equirectangular sobre cada
 * segmento del grafo (~58k aristas, se ejecuta UNA vez por cálculo de ruta -
 * coste trivial frente al A*). Devuelve también la clase/nombre de la vía.
 * Con `opts` solo considera aristas que pasan los filtros (así el anclaje
 * del origen queda en una vía PERMITIDA y el A* no parte atrapado).
 */
function nearestEdge(
  net: Network,
  p: LatLng,
  maxM: number,
  opts?: FindRouteOpts
): { u: number; v: number; cls: string; name: string; ciclovia: boolean; point: LatLng; distM: number } | null {
  const kx = Math.cos((p.lat * Math.PI) / 180);
  let best: { u: number; v: number; cls: string; name: string; ciclovia: boolean; point: LatLng; distM: number } | null = null;
  let bestD = Infinity;
  // Mejor arista que pasa por CLASE/NOMBRE puros (sin rescate corredorOk):
  // si existe a distancia comparable, se prefiere sobre una arista rescatada
  // por el corredor geométrico - el rescate puede caer en una vereda sin
  // nombre que deja al A* aislado (Anáhuac 2026-11-13: con los senderos
  // peatonales bloqueados, el anclaje rescatado a 28 m moría en el ramal
  // mientras Av. Pedro Bannen quedaba a 29 m).
  let bestEstricta: { u: number; v: number; cls: string; name: string; ciclovia: boolean; point: LatLng; distM: number } | null = null;
  let bestDEstricta = Infinity;
  const optsSinRescate: FindRouteOpts | undefined = opts && opts.edgeOk ? { ...opts, edgeOk: undefined } : opts;
  for (let i = 0; i < net.edges.length; i++) {
    const [a, b, clsIdx, nameIdx, ciclo] = net.edges[i];
    const na = net.nodes[a];
    const nb = net.nodes[b];
    const info = { cls: net.classes[clsIdx] ?? "residential", name: net.names[nameIdx] ?? "" };
    const midLat = (na[0] + nb[0]) / 2, midLon = (na[1] + nb[1]) / 2;
    if (!edgePasses(info, opts, midLat, midLon)) continue;
    if (opts?.nodeOk && (!opts.nodeOk(na[0], na[1]) || !opts.nodeOk(nb[0], nb[1]))) continue;
    const ax = na[1] * kx, ay = na[0];
    const bx = nb[1] * kx, by = nb[0];
    const px = p.lon * kx, py = p.lat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + dx * t, qy = ay + dy * t;
    const dM = Math.hypot(px - qx, py - qy) * 111_320;
    if (dM < bestD) {
      bestD = dM;
      best = {
        u: a,
        v: b,
        cls: info.cls,
        name: info.name,
        ciclovia: ciclo === 1,
        point: { lat: na[0] + (nb[0] - na[0]) * t, lon: na[1] + (nb[1] - na[1]) * t },
        distM: dM,
      };
    }
    if (edgePasses(info, optsSinRescate, midLat, midLon) && dM < bestDEstricta) {
      bestDEstricta = dM;
      bestEstricta = { u: a, v: b, cls: info.cls, name: info.name, ciclovia: ciclo === 1, point: { lat: na[0] + (nb[0] - na[0]) * t, lon: na[1] + (nb[1] - na[1]) * t }, distM: dM };
    }
  }
  const lim = (r: { u: number; v: number; cls: string; name: string; ciclovia: boolean; point: LatLng; distM: number }) => (r.distM <= maxM ? r : null);
  // Anclaje estricto preferido si está a ≤25 m del rescatado (o mejor).
  if (bestEstricta && best && bestEstricta.distM <= best.distM + 25) return lim(bestEstricta);
  return best ? lim(best) : null;
}

/** Distancia de un punto a la ARISTA más cercana del grafo (sin filtros).
 *  Mide la cobertura fina del extracto: si el destino queda a >250 m de
 *  cualquier arista, el A* local terminaría en el nodo más cercano (ruta
 *  dibujada corta) y corresponde caer a OSRM, que sí cubre toda la
 *  ciudad (cliente 2026-11-16: Fray Camilo Henríquez 255, Barrio
 *  Franklin - nodo y arista más cercanos a 368 m). */
export function nearestEdgeDistM(net: Network, p: LatLng): number {
  const kx = Math.cos((p.lat * Math.PI) / 180);
  let bestD = Infinity;
  for (let i = 0; i < net.edges.length; i++) {
    const na = net.nodes[net.edges[i][0]];
    const nb = net.nodes[net.edges[i][1]];
    const ax = na[1] * kx, ay = na[0], bx = nb[1] * kx, by = nb[0];
    const px = p.lon * kx, py = p.lat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const dM = Math.hypot(px - (ax + dx * t), py - (ay + dy * t)) * 111_320;
    if (dM < bestD) bestD = dM;
  }
  return bestD;
}

/** Ruta óptima (A*) con preferencia por ciclovías.
 *  El origen se ancla a la ARISTA (calle) más cercana al ciclista mediante
 *  un nodo virtual en la proyección: la ruta nace en la calle donde estás,
 *  no salta al nodo más próximo (que puede quedar arriba, en la ciclovía).
 *  attachOrigin() agrega después el chaflán final hasta el pin GPS.
 *
 *  ORIGIN_ANCHOR_MAX_M: si el ciclista está más lejos que esto del grafo
 *  (típico: en la ciudad, fuera del sector cubierto), NO se ancla a una
 *  arista lejana (antes 800 m: la ruta nacía sobre la ciclovía de una
 *  avenida a 700 m y el conector al pin cruzaba las cuadras en línea
 *  recta) - se devuelve null y computeRoute cae a OSRM, que sí parte
 *  desde la posición real siguiendo calles. */
export const ORIGIN_ANCHOR_MAX_M = 250;

/** El destino se ancla a la ARISTA más cercana (nodo virtual en la
 *  proyección) cuando el NODO del grafo queda a más de DEST_NODE_SNAP_M
 *  del punto pedido y hay una arista a ≤ DEST_ANCHOR_MAX_M. Sin esto,
 *  una dirección buscada en una zona con calles poco cubiertas por el
 *  grafo terminaba en el nodo más cercano (hasta 800 m antes del pin:
 *  cliente 2026-11-16, Fray Camilo Henríquez 255 → la ruta quedaba a
 *  368 m del destino). Espejo exacto del anclaje del origen. */
export const DEST_NODE_SNAP_M = 60;
export const DEST_ANCHOR_MAX_M = 250;

export function findRoute(net: Network, from: LatLng, to: LatLng, opts?: FindRouteOpts): NavRoute | null {
  const tObj = opts?.targetNode ?? nearestNode(net, to);
  if (tObj === null || tObj < 0 || tObj >= net.nodes.length) return null;

  // --- origen: la ruta nace en la CALLE más cercana al ciclista ---
  // Antes se arrancaba en el NODO más próximo del grafo, que puede quedar
  // lejos del punto real (típico: el nodo está arriba, en la ciclovía, y el
  // ciclista abajo en la entrada del parque). Se crea un nodo virtual en la
  // proyección sobre la arista más cercana, heredando su clase/nombre.
  // Con opts, la arista de anclaje ya respeta los filtros (vía permitida y,
  // si hay regla de nodos, ambos extremos dentro de la zona permitida).
  const edge = nearestEdge(net, from, ORIGIN_ANCHOR_MAX_M, opts);
  let runNet: Network = net;
  let s: number;
  let virt = -1; // índice del nodo virtual de anclaje (-1: sin anclaje virtual)
  if (edge) {
    const iv = net.nodes.length;
    const nodes2 = net.nodes.slice();
    nodes2.push([edge.point.lat, edge.point.lon]);
    const pu = { lat: net.nodes[edge.u][0], lon: net.nodes[edge.u][1] };
    const pv = { lat: net.nodes[edge.v][0], lon: net.nodes[edge.v][1] };
    const dU = Math.max(0.1, haversineM(edge.point, pu));
    const dV = Math.max(0.1, haversineM(edge.point, pv));
    // FASE 4: el anclaje también respeta el sesgo de modalidad (sin
    // esto, la arista virtual del origen esquivaba el factor)
    const pen = (PENALTY[edge.cls] ?? 1) * (edge.ciclovia ? CICLO_FACTOR : 1) * (opts?.factorCls ? opts.factorCls(edge.cls, edge.ciclovia) : 1);
    const brU = bearing(edge.point, pu);
    const brV = bearing(edge.point, pv);
    const adj2 = net.adj.slice();
    adj2[iv] = [
      { to: edge.u, w: dU * pen, dist: dU, cls: edge.cls, name: edge.name, ciclovia: edge.ciclovia, bearing: brU },
      { to: edge.v, w: dV * pen, dist: dV, cls: edge.cls, name: edge.name, ciclovia: edge.ciclovia, bearing: brV },
    ];
    // aristas de vuelta u→virt / v→virt sin mutar la red compartida
    adj2[edge.u] = [...net.adj[edge.u], { to: iv, w: dU * pen, dist: dU, cls: edge.cls, name: edge.name, ciclovia: edge.ciclovia, bearing: (brU + 180) % 360 }];
    adj2[edge.v] = [...net.adj[edge.v], { to: iv, w: dV * pen, dist: dV, cls: edge.cls, name: edge.name, ciclovia: edge.ciclovia, bearing: (brV + 180) % 360 }];
    runNet = { ...net, nodes: nodes2, adj: adj2 };
    s = iv;
    virt = iv;
  } else {
    const s0 = nearestNode(net, from, ORIGIN_ANCHOR_MAX_M);
    if (s0 === null) return null;
    s = s0;
  }

  // --- destino: la ruta TERMINA en la calle de la dirección pedida ---
  // Espejo del anclaje del origen: si el NODO del grafo más cercano al
  // punto queda lejos (dirección en una zona poco cubierta), el A*
  // terminaría en ese nodo y la ruta se dibujaría corta (cliente
  // 2026-11-16: Fray Camilo Henríquez 255 → final a 368 m del pin).
  // Se agrega un nodo virtual en la proyección sobre la ARISTA más
  // cercana (respetando los filtros de vía y de nodo) y ese nodo pasa a
  // ser el destino del A*. Con aristas a >250 m (zona realmente sin
  // cobertura) se mantiene el comportamiento anterior.
  let tEff = tObj;
  if (!opts?.targetNode) {
    const nodeT = runNet.nodes[tObj];
    if (haversineM(to, { lat: nodeT[0], lon: nodeT[1] }) > DEST_NODE_SNAP_M) {
      const edgeT = nearestEdge(runNet, to, DEST_ANCHOR_MAX_M, opts);
      if (edgeT) {
        const iv2 = runNet.nodes.length;
        const nodes3 = runNet.nodes.slice();
        nodes3.push([edgeT.point.lat, edgeT.point.lon]);
        const pu2 = { lat: runNet.nodes[edgeT.u][0], lon: runNet.nodes[edgeT.u][1] };
        const pv2 = { lat: runNet.nodes[edgeT.v][0], lon: runNet.nodes[edgeT.v][1] };
        const dU2 = Math.max(0.1, haversineM(edgeT.point, pu2));
        const dV2 = Math.max(0.1, haversineM(edgeT.point, pv2));
        // FASE 4: anclaje del destino con el mismo sesgo
        const pen2 = (PENALTY[edgeT.cls] ?? 1) * (edgeT.ciclovia ? CICLO_FACTOR : 1) * (opts?.factorCls ? opts.factorCls(edgeT.cls, edgeT.ciclovia) : 1);
        const brU2 = bearing(edgeT.point, pu2);
        const brV2 = bearing(edgeT.point, pv2);
        const adj3 = runNet.adj.slice();
        adj3[iv2] = [
          { to: edgeT.u, w: dU2 * pen2, dist: dU2, cls: edgeT.cls, name: edgeT.name, ciclovia: edgeT.ciclovia, bearing: brU2 },
          { to: edgeT.v, w: dV2 * pen2, dist: dV2, cls: edgeT.cls, name: edgeT.name, ciclovia: edgeT.ciclovia, bearing: brV2 },
        ];
        adj3[edgeT.u] = [...runNet.adj[edgeT.u], { to: iv2, w: dU2 * pen2, dist: dU2, cls: edgeT.cls, name: edgeT.name, ciclovia: edgeT.ciclovia, bearing: (brU2 + 180) % 360 }];
        adj3[edgeT.v] = [...runNet.adj[edgeT.v], { to: iv2, w: dV2 * pen2, dist: dV2, cls: edgeT.cls, name: edgeT.name, ciclovia: edgeT.ciclovia, bearing: (brV2 + 180) % 360 }];
        runNet = { ...runNet, nodes: nodes3, adj: adj3 };
        tEff = iv2;
      }
    }
  }

  const n = runNet.nodes.length;
  // FASE 4: con factorCls el costo por metro puede bajar hasta
  // PEN·factor ≈ 0.325 (ciclovía ×0.65 con factor ×0.5); la heurística
  // debe quedar POR DEBAJO del costo real (admisibilidad) o el A* corta
  // por atajos subóptimos antes de explorar la alternativa sesgada.
  const hW = opts?.factorCls ? 0.325 : 0.65;
  const g = new Float64Array(n).fill(Infinity);
  const prevEdgeRef: Array<Network["adj"][number][number] | null> = new Array(n).fill(null);
  const prevNode = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const target = { lat: runNet.nodes[tEff][0], lon: runNet.nodes[tEff][1] };
  const heap = new MinHeap();
  g[s] = 0;
  heap.push({ f: haversineM({ lat: runNet.nodes[s][0], lon: runNet.nodes[s][1] }, target) * 0.325, i: s });

  // Nodo asentado más cercano al destino pedido: si el destino cae en
  // una componente aislada del grafo (ej. senderos de la Piscina
  // Antilén), terminamos en el punto alcanzable más cercano.
  let bestNode = -1;
  let bestDist = Infinity;
  // Nodos asentados: si al terminar es un puñado, el origen quedó en
  // una isla del grafo (resguardo de ruta falsa más abajo).
  let explored = 0;

  while (heap.size > 0) {
    const cur = heap.pop()!;
    const u = cur.i;
    if (done[u]) continue;
    done[u] = 1;
    explored++;
    const du = haversineM({ lat: runNet.nodes[u][0], lon: runNet.nodes[u][1] }, to);
    if (du < bestDist) {
      bestDist = du;
      bestNode = u;
    }
    if (u === tEff) break;
    for (const e of runNet.adj[u]) {
      if (done[e.to]) continue;
      const [nlat, nlon] = runNet.nodes[e.to];
      // filtros del cliente: vía permitida (clase/nombre/corredor) y nodo permitido
      if (!edgePasses(e, opts, (nlat + runNet.nodes[u][0]) / 2, (nlon + runNet.nodes[u][1]) / 2)) continue;
      if (opts?.nodeOk) {
        if (!opts.nodeOk(nlat, nlon)) continue;
      }
      // dirección de marcha (Pío Nono sólo subida / corte horario cumbre);
      // el arranque desde el anclaje virtual no se filtra: el ciclista ya está ahí
      if (opts?.edgeDirOk && u !== virt) {
        if (!opts.edgeDirOk(u, e.to, runNet.nodes[u][0], runNet.nodes[u][1], nlat, nlon, e.cls, e.name)) continue;
      }
      // FASE 4: peso con sesgo de modalidad (factorCls) sobre la red base
      const wMod = e.w * (opts?.factorCls ? opts.factorCls(e.cls, e.ciclovia) : 1);
      const ng = g[u] + wMod;
      if (ng < g[e.to]) {
        g[e.to] = ng;
        prevEdgeRef[e.to] = e;
        prevNode[e.to] = u;
        const h = haversineM({ lat: runNet.nodes[e.to][0], lon: runNet.nodes[e.to][1] }, target) * hW;
        heap.push({ f: ng + h, i: e.to });
      }
    }
  }
  const end = done[tEff] ? tEff : bestNode;
  if (end < 0) return null;

  // reconstruir secuencia de aristas
  const seq: Array<{ edge: Network["adj"][number][number]; from: number }> = [];
  let cur = end;
  while (cur !== s && prevNode[cur] >= 0) {
    const u = prevNode[cur];
    const e = prevEdgeRef[cur]!;
    seq.unshift({ edge: e, from: u });
    cur = u;
  }
  if (!seq.length) return null;

  const coords: LatLng[] = [{ lat: runNet.nodes[s][0], lon: runNet.nodes[s][1] }];
  const flags: boolean[] = [];
  const segNames: string[] = [];
  let distanceM = 0;
  let cicloM = 0;
  for (const { edge, from: u } of seq) {
    const v = edge.to;
    distanceM += edge.dist;
    if (edge.ciclovia) cicloM += edge.dist;
    flags.push(edge.ciclovia);
    segNames.push(edge.name || (CLASS_LABEL[edge.cls] ? t(CLASS_LABEL[edge.cls]) : ""));
    coords.push({ lat: runNet.nodes[v][0], lon: runNet.nodes[v][1] });
    void u;
  }

  // --- resguardo: origen anclado a una ISLA del grafo ---
  // Si el pin del ciclista cayó sobre un fragmento aislado (p. ej. el
  // mirador de la Virgen, un sendero sin conexión), la búsqueda no puede
  // avanzar y la "ruta" terminaría a metros del inicio sin acercarse al
  // destino. En ese caso devolvemos null para caer al respaldo (OSRM en
  // web; aviso de sin cobertura en el APK), como con orígenes lejanos.
  const endToM = haversineM(coords[coords.length - 1], to);
  const startToM = haversineM(coords[0], to);
  // Resguardo 2: si la búsqueda solo alcanzó un puñado de nodos, el
  // origen quedó anclado a un FRAGMENTO aislado (isla) aunque "avance"
  // unos metros hacia el destino (pasa el umbral de progreso pero la
  // ruta es falsa: termina a 2+ km del destino pedido).
  if (!done[tEff] && explored < 500) return null;
  if (!done[tEff] && endToM > startToM - 50) return null;

  // --- instrucciones paso a paso ---
  const steps: RouteStep[] = [];
  const fmt = (m: number) => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
  let acc = 0;
  let lastName = "\u0000";
  let lastCls = "";
  let inCiclo = false;
  let prevBearing: number | null = null;

  const push = (icon: RouteStep["icon"], text: string, point: LatLng, idx: number) => {
    steps.push({ icon, text, distM: Math.round(acc), point, idx });
    acc = 0;
  };

  push("start", t("ruta.partePor", seq[0].edge.name || t(CLASS_LABEL[seq[0].edge.cls] ?? "ruta.via")), coords[0], 0);

  for (let i = 0; i < seq.length; i++) {
    const e = seq[i].edge;
    const turnOfThis = prevBearing !== null ? ((e.bearing - prevBearing + 540) % 360) - 180 : 0;
    const label = e.name || t(CLASS_LABEL[e.cls] ?? "ruta.via");
    const isCiclo = e.ciclovia;

    if (i > 0 && (Math.abs(turnOfThis) > 40 || label !== lastName || (isCiclo !== inCiclo && isCiclo))) {
      // retorno (v1.12.8): giro ≥ 140° invierte el sentido; 90°-120° sigue
      // siendo esquina izq/der, no retorno
      const dir = Math.abs(turnOfThis) >= 140 ? "uturn" : turnOfThis < -40 ? "left" : turnOfThis > 40 ? "right" : "straight";
      let text: string;
      if (dir === "uturn") text = t("ruta.retorna", label);
      else if (dir === "left") text = t("ruta.giraIzq", label);
      else if (dir === "right") text = t("ruta.giraDer", label);
      else if (isCiclo) text = t("ruta.continuaCiclo", label);
      else if (lastCls === "cycleway" && !isCiclo) text = t("ruta.sigue", label);
      else text = t("ruta.continua", label);
      push(dir, text, coords[i], i);
      prevBearing = e.bearing;
    } else if (i === 0) {
      prevBearing = e.bearing;
    }
    acc += e.dist;
    lastName = label;
    lastCls = e.cls;
    inCiclo = isCiclo;
  }
  const lastIdx = coords.length - 1;
  push("end", t("ruta.destino"), coords[lastIdx], lastIdx);

  return {
    coords,
    distanceM: Math.round(distanceM),
    steps,
    cicloviaPct: distanceM > 0 ? Math.round((cicloM / distanceM) * 100) : 0,
    etaMin: Math.max(1, Math.round(distanceM / 1000 / 15 * 60)), // ~15 km/h
    flags,
    segNames,
  };
}

/**
 * Proyección de `p` sobre la polilínea: devuelve el punto más cercano
 * (SOBRE una calle de la ruta), el índice del tramo y la distancia en m.
 * Escala equirectangular local - error < 0,2 % en tramos urbanos.
 */
export function projectOnPolyline(
  coords: LatLng[],
  p: LatLng
): { segIdx: number; point: LatLng; distM: number } {
  if (coords.length === 0) return { segIdx: 0, point: p, distM: 0 };
  if (coords.length === 1) return { segIdx: 0, point: coords[0], distM: haversineM(p, coords[0]) };
  const kx = Math.cos((p.lat * Math.PI) / 180); // grados lon → proporción métrica
  let bestSeg = 0;
  let bestT = 0;
  let bestD = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const ax = a.lon * kx, ay = a.lat;
    const bx = b.lon * kx, by = b.lat;
    const px = p.lon * kx, py = p.lat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + dx * t, qy = ay + dy * t;
    const dM = Math.hypot(px - qx, py - qy) * 111_320;
    if (dM < bestD) {
      bestD = dM;
      bestSeg = i;
      bestT = t;
    }
  }
  const a = coords[bestSeg];
  const b = coords[bestSeg + 1];
  return {
    segIdx: bestSeg,
    point: { lat: a.lat + (b.lat - a.lat) * bestT, lon: a.lon + (b.lon - a.lon) * bestT },
    distM: bestD,
  };
}

/** Largo máx. del chaflán posición→ruta (lo usa el canvas de nav para
 *  dibujar el tramo de aproximación como tal). El anclaje del inicio
 *  ya no depende de esta cifra: el pin SIEMPRE encabeza la ruta. */
export const CONNECTOR_MAX_M = 40;

/**
 * Ventana de recorte del inicio: solo se recorta la ruta si la
 * proyección de tu posición cae dentro de los primeros TRIM_WINDOW_M
 * metros de la polilínea. Antes el recorte podía caer en CUALQUIER
 * tramo (p. ej. la ciclovía que la ruta tomaba unos metros más
 * adelante, más cerca del fix GPS ruidoso que el propio arranque):
 * se borraba el comienzo real y el mapa mostraba la ruta iniciando
 * en la ciclovía en vez de en tu ubicación.
 */
const TRIM_WINDOW_M = 150;

/**
 * Ancla el inicio de la ruta a la posición del ciclista. Regla dura:
 * coords[0] ES SIEMPRE el pin GPS del ciclista ("la ruta parte de TU
 * ubicación"), y la preferencia por ciclovías se aplica a partir de
 * ahí, nunca moviendo el arranque. Se proyecta la posición sobre la
 * polilínea (que sigue calles) y:
 * · Proyección cercana (dentro de TRIM_WINDOW_M) → se recorta el
 *   arranque hasta el punto proyectado y se antepone el pin con un
 *   chaflán corto posición→calle.
 * · Proyección lejana (más allá de TRIM_WINDOW_M) → NO se recorta
 *   nada: la ruta completa se conserva y el pin se antepone con un
 *   conector recto al inicio de la ruta.
 * Los pasos (steps) se re-mapean a los nuevos índices.
 */
export function attachOrigin(route: NavRoute, from: LatLng): NavRoute {
  if (route.coords.length < 2) return route;
  const pr = projectOnPolyline(route.coords, from);
  const i = pr.segIdx;

  // metros recorridos por la ruta hasta el inicio del tramo proyectado
  let prefixM = 0;
  for (let k = 0; k < i; k++) prefixM += haversineM(route.coords[k], route.coords[k + 1]);
  const canTrim = prefixM <= TRIM_WINDOW_M;

  // ¿Sin cambios útiles? proyección ≈ el inicio actual y la posición cae ahí
  if (canTrim && i === 0 && pr.distM <= 3) return route;

  if (canTrim) {
    const tail = route.coords.slice(i + 1);
    // P reemplaza coords[i]; si la proyección cae prácticamente sobre
    // coords[i+1] (dup), el punto coincide con ese vértice y el "resto
    // del tramo i" desaparece: arrancamos desde el tramo i+1.
    const dup = tail.length > 0 && haversineM(pr.point, tail[0]) < 0.5;
    const tailClean = dup ? tail.slice(1) : tail;
    // tu pin SIEMPRE primero; chaflán pin→calle proyectada
    const coords: LatLng[] = [from, pr.point, ...tailClean];
    if (coords.length < 2) return route;

    const restIdx = dup ? i + 1 : i;
    // banderas/nombres: el chaflán se dibuja como vía compartida; el
    // resto conserva la clasificación original desde restIdx
    const flags: boolean[] = [false, ...route.flags.slice(restIdx)];
    const segNames: string[] = ["", ...route.segNames.slice(restIdx)];

    let distanceM = 0;
    for (let k = 0; k < coords.length - 1; k++) distanceM += haversineM(coords[k], coords[k + 1]);
    distanceM = Math.round(distanceM);

    // re-mapeo de pasos: los que quedaron detrás del punto proyectado se
    // descartan; el primero hereda el recorte del tramo (headM)
    const headM = haversineM(route.coords[i], pr.point);
    const steps: RouteStep[] = [];
    let firstKept = true;
    for (const st of route.steps) {
      if (st.idx <= i) continue;
      const newIdx = st.idx - restIdx + 1;
      steps.push({
        ...st,
        idx: newIdx,
        point: coords[Math.min(newIdx, coords.length - 1)],
        distM: firstKept ? Math.max(1, st.distM - Math.round(headM)) : st.distM,
      });
      firstKept = false;
    }
    const startName = segNames[1]?.trim() || t("ruta.via");
    steps.unshift({
      icon: "start",
      text: t("ruta.partePor", startName),
      distM: Math.max(1, Math.round(pr.distM)),
      point: coords[0],
      idx: 0,
    });

    return {
      ...route,
      coords,
      flags,
      segNames,
      steps,
      distanceM,
      etaMin: Math.max(1, Math.round(distanceM / 1000 / 15 * 60)),
    };
  }

  // Proyección lejana: el arranque real de la ruta es el correcto (el
  // recorte borraría el comienzo para saltar a un tramo posterior -
  // típicamente la ciclovía-). Se conserva la ruta íntegra y el pin
  // queda como vértice 0 con un conector recto hasta la ruta.
  const coords: LatLng[] = [from, ...route.coords];
  const flags: boolean[] = [false, ...route.flags];
  const segNames: string[] = ["", ...route.segNames];

  let distanceM = 0;
  for (let k = 0; k < coords.length - 1; k++) distanceM += haversineM(coords[k], coords[k + 1]);
  distanceM = Math.round(distanceM);

  const startName = route.segNames[0]?.trim() || t("ruta.via");
  const steps: RouteStep[] = [];
  for (const st of route.steps) {
    if (st.icon === "start") continue; // lo reemplaza el start anclado al pin
    const newIdx = st.idx + 1;
    steps.push({ ...st, idx: newIdx, point: coords[Math.min(newIdx, coords.length - 1)] });
  }
  steps.unshift({
    icon: "start",
    text: t("ruta.parteDesde", startName),
    distM: Math.max(1, Math.round(haversineM(from, route.coords[0]))),
    point: coords[0],
    idx: 0,
  });

  return {
    ...route,
    coords,
    flags,
    segNames,
    steps,
    distanceM,
    etaMin: Math.max(1, Math.round(distanceM / 1000 / 15 * 60)),
  };
}

export type RouteSegGroup = { ciclovia: boolean; coords: LatLng[] };

/**
 * Agrupa tramos consecutivos con la misma condición (ciclovía / vía
 * compartida) en polilíneas continuas. Los grupos comparten el vértice
 * frontera, así la ruta se ve COMPLETA y sin cortes de inicio a fin.
 */
export function groupSegments(coords: LatLng[], flags: boolean[], fromSeg: number, toSeg: number): RouteSegGroup[] {
  const out: RouteSegGroup[] = [];
  const last = Math.min(toSeg, coords.length - 2);
  for (let i = Math.max(0, fromSeg); i <= last; i++) {
    const c = !!flags[i];
    const g = out[out.length - 1];
    if (g && g.ciclovia === c) g.coords.push(coords[i + 1]);
    else out.push({ ciclovia: c, coords: [coords[i], coords[i + 1]] });
  }
  return out;
}

/** Nombre de la vía del tramo donde cae el vértice `idx` ("" si no hay dato). */
export function streetAt(route: NavRoute, idx: number): string {
  if (!route.segNames.length) return "";
  return route.segNames[Math.min(Math.max(idx, 0), route.segNames.length - 1)] ?? "";
}

/** Extrae la calle de un texto de paso ("Gira a la derecha hacia X" → "X",
 *  "Continúa por la ciclovía Y" → "Y"). También entiende los pasos en
 *  inglés ("Turn left onto X", "Continue on X") y portugués
 *  ("Vire à esquerda para X", "Continue pela ciclovia Y"). */
export function streetOfStep(text: string): string {
  const m =
    text.match(/hacia\s+(.+)$/) ??
    text.match(/por\s+(?:la\s+)?(?:ciclov[ií]a\s+|sendero\s+|vereda\s+)?(.+)$/) ??
    text.match(/(?:onto|on)\s+(?:the\s+)?(?:bike\s+path\s+|cycle\s+path\s+)?(.+)$/) ??
    text.match(/(?:para|pela)\s+(?:a\s+)?(?:ciclovia\s+)?(.+)$/);
  return m ? m[1] : text;
}

export function formatStepRemaining(step: RouteStep): string {
  return step.distM >= 950 ? `${(step.distM / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(step.distM / 10) * 10)} m`;
}

/** Glifo de maniobra para banners y chips de navegación. */
export function stepGlyph(icon: RouteStep["icon"]): string {
  return icon === "left" ? "↰" : icon === "right" ? "↱" : icon === "end" ? "🏁" : icon === "start" ? "🚩" : "↑";
}

/**
 * Punto sobre la ruta a `aheadM` metros del vértice `fromIdx` (hacia adelante).
 * Se usa para la cámara de navegación: centrar un punto más adelante deja el
 * pin del ciclista en el tercio inferior, estilo Waze.
 */
export function pointAhead(coords: LatLng[], fromIdx: number, aheadM: number): LatLng {
  const last = coords.length - 1;
  if (fromIdx >= last) return coords[last];
  let acc = 0;
  for (let i = Math.max(0, fromIdx); i < last; i++) {
    const seg = haversineM(coords[i], coords[i + 1]);
    if (seg > 0 && acc + seg >= aheadM) {
      const f = Math.min(1, (aheadM - acc) / seg);
      return {
        lat: coords[i].lat + (coords[i + 1].lat - coords[i].lat) * f,
        lon: coords[i].lon + (coords[i + 1].lon - coords[i].lon) * f,
      };
    }
    acc += seg;
  }
  return coords[last];
}

export type RouteProgress = {
  nearestIdx: number;
  /** Paso próximo (el que aún no se alcanza). */
  nextStep: RouteStep;
  /** Pasos ya superados (incluye el "start" cuando corresponde). */
  passedCount: number;
  /** Metros desde la posición hasta el punto del próximo paso. */
  distToNextStepM: number;
  /** Metros restantes hasta el destino. */
  remainingM: number;
  /** Distancia de la posición a la polilínea (m): > 0 ⇒ fuera de ruta. */
  offRouteM: number;
};

/** Distancia viva sobre la ruta: próximo paso, metros y desvío. */
export function routeProgress(route: NavRoute, pos: LatLng): RouteProgress {
  const { coords, steps } = route;
  // vértice más cercano
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineM(pos, coords[i]);
    if (d < bestD) {
      bestD = d;
      best = i;
      if (d < 8) break;
    }
  }
  // distancias acumuladas desde best hacia cada vértice
  const cum: number[] = new Array(coords.length).fill(0);
  for (let i = best + 1; i < coords.length; i++) cum[i] = cum[i - 1] + haversineM(coords[i - 1], coords[i]);
  for (let i = best - 1; i >= 0; i--) cum[i] = cum[i + 1] + haversineM(coords[i], coords[i + 1]);

  const remainingM = cum[coords.length - 1] + bestD;
  // primer paso cuyo índice de vértice está por delante (o el final)
  let passed = 0;
  while (passed < steps.length - 1 && steps[passed].idx <= best) passed++;
  const nextStep = steps[Math.min(passed, steps.length - 1)];
  const distToNextStepM = Math.max(0, cum[Math.min(nextStep.idx, coords.length - 1)] - 0) + (nextStep.idx >= best ? bestD : 0);

  return { nearestIdx: best, nextStep, passedCount: passed, distToNextStepM, remainingM, offRouteM: bestD };
}
