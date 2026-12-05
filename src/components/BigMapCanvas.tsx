"use client";

// ============================================================
// Lienzo MapLibre GL del MAPA GRANDE (v1.29.40 - cartografía
// unificada). Reemplaza el MapContainer de react-leaflet + el
// plugin gl-leaflet + el wrapper CSS de rotación: un solo motor
// GL (el mismo del minimapa web validado) para web y APK, y la
// cámara NATIVA de MapLibre girando el rumbo (bearing), sin
// wrappers de 150% ni invalidateSize.
// · Base vectorial OpenFreeMap (Positron/Dark) con failover a
//   ráster OSM France y de ahí a OSM.org («peor es quedarse sin
//   mapa», v1.3.2).
// · Toda la cartografía de la app vive como fuentes/capas GeoJSON
//   o markers DOM (billboard: la cámara GL no los inclina).
// · Cámara: rumbo = LA RUTA manda (route-first, v1.13.10), curso
//   GPS de respaldo; modo NORTE fija 0. Seguimiento del pin en
//   navegación con paneo continuo; drag del usuario pausa el
//   seguimiento (se reactiva con «Centrar»).
// ============================================================

import { useEffect, useMemo, useRef, useState, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap, Marker as MlMarker } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";

import "@/lib/maplibreWorker";
import { ofmStyleUrl } from "@/lib/baseMap";
import { circlePolygon, navStyle, OSM_ORG_FALLBACK_TILES } from "@/lib/navStyle";
import { buildFullRouteFeatures, pointFeat, polyFeat, toFc, lineFeat } from "@/lib/navCanvasLogic";
import { userPinEl, poiEl, incidentEl, flagEl, banderaInicioEl, markEl } from "@/lib/glIcons";
import { pointInPolygon } from "@/lib/geo";
import { PARK_POLYGON, RISK_ZONES, type LatLng } from "@/lib/park";
import {
  CAPA_ACCESOS,
  CAPA_RUTAS,
  CAPA_POIS,
  CAPA_NORMATIVA,
  CAPA_URBANA,
  BAJADAS_30,
  CAPA_SENDEROS_PEATONALES,
  CAPA_PASEO_METROPOLITANO,
  rutaTrazado,
  type CapaPunto,
  type CapaPuntoBase,
  type CapaRuta,
} from "@/lib/mapLayers";
import { SECTORES_EMERGENCIA } from "@/lib/sectoresEmergencia";
import { polylineDecode } from "@/lib/routeGeo";
import { incidentVoteOf, type IncidentItem, type IncidentVote } from "@/hooks/useIncidentFeed";
import { INCIDENT_BY_ID } from "@/lib/incidents";
import { PINS, DEFAULT_PIN, type PinId } from "@/lib/pins";
import type { Network, NavRoute } from "@/lib/routing";
import type { NavDest } from "@/hooks/useNavEngine";
import type { TrazaGuardada } from "@/lib/trazasUsuario";
import type { RutaProyectada } from "@/lib/rutaProyectada";
import type { RutaPublica } from "@/lib/rutasApi";
import type { Mark } from "@/lib/marks";
import { t } from "@/lib/i18n";
import { Check, Flag as FlagIcon, RefreshCw, Share2, Trash2 } from "lucide-react";

type Bbox = { n: number; s: number; e: number; o: number };

/** Enfoque pedido desde el panel: centrar un punto o encuadrar una ruta. */
export type Focus =
  | { kind: "punto"; p: LatLng }
  | { kind: "ruta"; coords: LatLng[] }
  | { kind: "control30"; coords: LatLng[] }
  | null;

type PreviewTraza = { coords: LatLng[]; kind: "ruta" | "segmento" } | null;

type PopupSel =
  | { kind: "incidente"; inc: IncidentItem }
  | { kind: "punto"; emoji: string; nombre: string; detalle: string; position: LatLng }
  | { kind: "mark"; m: Mark }
  | null;

const PARK_CENTER: [number, number] = [-70.636, -33.408];
const EXPLORE_ZOOM = 14;
const FOLLOW_ZOOM = 17;

const COLOR_CICLO = "#a855f7";
const COLOR_VIA = "#f4f4f5";
const COLOR_CASING = "#05070a";

const COLOR_SUB_POI: Record<CapaPunto["sub"], string> = {
  conexion: "#0891b2",
  servicio: "#16a34a",
  mirador: "#8b5cf6",
  precaucion: "#dc2626",
};
const COLOR_NORMATIVA = "#be123c";
const COLOR_URBANA = "#7c3aed";

/** Fuentes propias de la app: sus errores de datos no cuentan para
 *  el failover de la BASE (esas son de red/tiles, no de datos). */
const APP_SOURCES = new Set([
  "park", "sectores", "risk", "accesos", "capa-rutas", "bajadas30", "senderos", "paseo-met",
  "ciclovias", "ruta-activa", "ruta-ini", "trazar-preview", "trazar-picks", "editor-line",
  "editor-waypoints", "trazas", "track", "ruta-publica", "ruta-publica-puntos", "ruta-proyectada",
]);

/** Contenido estático de las fichas de las capas de línea/punto
 *  (tooltips de la era Leaflet, ahora popup GL por toque). */
function fichaCapa(layerId: string, props: Record<string, unknown>): string | null {
  const id = String(props.id ?? "");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  switch (layerId) {
    case "capa-rutas-mtb":
    case "capa-rutas-main": {
      const r = CAPA_RUTAS.find((x) => x.id === id);
      if (!r) return null;
      const tr = rutaTrazado(r);
      return `<div class="min-w-[150px] text-[12px] font-medium">${r.emoji} ${esc(r.nombre)} · ${tr.distKm.toFixed(1)} km</div>`;
    }
    case "bajadas30": {
      const b = BAJADAS_30.find((x) => x.id === id);
      if (!b) return null;
      return `<div class="min-w-[150px] text-[12px] font-medium">${t("mapa.bajada30Tooltip", b.nombre, b.distKm.toFixed(1))}</div>`;
    }
    case "senderos": {
      const s2 = CAPA_SENDEROS_PEATONALES.find((x) => x.id === id);
      if (!s2) return null;
      return `<div class="min-w-[150px] text-[12px] font-medium">${t("mapa.peatonal", s2.nombre)}</div>`;
    }
    case "paseo-met": {
      const pm = CAPA_PASEO_METROPOLITANO.find((x) => x.id === id);
      if (!pm) return null;
      return `<div class="min-w-[150px] text-[12px] font-medium">${t("mapa.paseoTooltip", pm.nombre, pm.largoKm.toLocaleString("es-CL"))}</div>`;
    }
    case "accesos": {
      const a = CAPA_ACCESOS.find((x) => x.id === id);
      if (!a) return null;
      return `<div class="min-w-[150px] text-[12px] font-medium">🚴 ${esc(a.nombre)} · ${t("mapa.accesoCiclistas")}</div>`;
    }
    case "sectores": {
      const sec = SECTORES_EMERGENCIA.find((x) => x.id === id);
      if (!sec) return null;
      return `<div class="min-w-[170px] text-[12px] font-medium">${sec.emoji} ${esc(sec.nombre)} · ${t(sec.sectorKey)} · ${sec.telefono}</div>`;
    }
    case "risk": {
      const z = RISK_ZONES.find((x) => x.id === id);
      if (!z) return null;
      return `<div class="min-w-[150px] text-[12px] font-medium">⚠ ${esc(z.name)}</div>`;
    }
    default:
      return null;
  }
}

// ============================================================
// Popup con contenido React (incidencias, puntos, marcadores):
// un único maplibregl.Popup + un createRoot en un contenedor
// suelto. El estado `sel` (y votesVer/lang) re-renderiza el
// contenido sin re-crear el popup.
// ============================================================
function IncidentePopupBody({
  inc,
  onVote,
  onDelete,
  onShare,
  onReport,
}: {
  inc: IncidentItem;
  onVote: (id: string, v: IncidentVote) => void;
  onDelete: (inc: IncidentItem) => void;
  onShare: (inc: IncidentItem) => void;
  onReport: (inc: IncidentItem) => void;
}) {
  const tipo = INCIDENT_BY_ID[inc.type] ?? INCIDENT_BY_ID.otro;
  const fecha = new Date(inc.createdAt).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const voto = incidentVoteOf(inc.id);
  const confirmaciones = inc.confirmCount;
  const resueltos = inc.resolvedCount;
  const pinEmoji = (pinId: string) => PINS[pinId as PinId]?.emoji ?? "📍";
  return (
    <div className="min-w-[190px] text-[13px]">
      <div className="font-semibold mb-0.5">
        {tipo.emoji} {tipo.label}
      </div>
      <div className="text-zinc-600">
        {t("mapa.registrada")} <b>{fecha}</b>
      </div>
      <div className="text-zinc-600">
        {t("mapa.reporto")} {pinEmoji(inc.authorPin)} {inc.username}
        {inc.localOnly ? ` ${t("mapa.soloLocal")}` : ""}
      </div>
      {inc.note && <div className="mt-1 italic">“{inc.note}”</div>}
      {!inc.mine && (confirmaciones > 0 || resueltos > 0) && (
        <div className="mt-1 text-[11.5px] text-zinc-600">
          {confirmaciones > 0 && <span>✔ {t("mapa.confirman", confirmaciones)} · </span>}
          {resueltos > 0 && <span>✓ {t("mapa.loResolvieron", resueltos)}</span>}
        </div>
      )}
      {!inc.mine && (
        <div className="mt-2 flex items-center gap-3">
          {voto === "confirm" ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" /> {t("mapa.confirmada")}
            </span>
          ) : (
            <button
              onClick={() => onVote(inc.id, "confirm")}
              className="inline-flex items-center gap-1 font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <RefreshCw className="h-3.5 w-3.5" /> {t("mapa.sigueAhi")}
            </button>
          )}
          {voto === "resolved" ? (
            <span className="inline-flex items-center gap-1 font-medium text-zinc-500">
              <Check className="h-3.5 w-3.5" /> {t("mapa.resuelta")}
            </span>
          ) : (
            <button
              onClick={() => onVote(inc.id, "resolved")}
              className="inline-flex items-center gap-1 text-zinc-600 font-medium hover:underline dark:text-zinc-400"
            >
              <Check className="h-3.5 w-3.5" /> {t("mapa.yaResuelto")}
            </button>
          )}
          {voto !== "resolved" && (
            <button
              onClick={() => onReport(inc)}
              className="inline-flex items-center gap-1 text-zinc-500 font-medium hover:underline dark:text-zinc-400"
              title={t("mapa.reportarTitulo")}
            >
              <FlagIcon className="h-3.5 w-3.5" /> {t("mapa.reportar")}
            </button>
          )}
        </div>
      )}
      {inc.mine && (
        <div className="mt-2 flex items-center gap-3">
          <button
            onClick={() => onShare(inc)}
            className="inline-flex items-center gap-1 font-medium text-emerald-600 hover:underline dark:text-emerald-400"
          >
            <Share2 className="h-3.5 w-3.5" /> {t("rep.enviarParquemet")}
          </button>
          <button onClick={() => onDelete(inc)} className="inline-flex items-center gap-1 text-red-600 font-medium hover:underline">
            <Trash2 className="h-3.5 w-3.5" /> {t("mapa.eliminar")}
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Componente principal: el lienzo GL del mapa grande.
// ============================================================
export type BigMapCanvasProps = {
  position: LatLng | null;
  accuracyM: number | null;
  userPin?: string;
  route: NavRoute | null;
  dest: NavDest | null;
  track: LatLng[];
  incidents: IncidentItem[];
  marks: Mark[];
  net: Network | null;
  capasVis: Record<string, boolean>;
  trazas: TrazaGuardada[];
  verTrazas: boolean;
  trazaSel: string | null;
  // cámara
  navOn: boolean;
  mapBearing: number;
  rumboPin: number | null;
  onBearingReport: (b: number) => void;
  // comandos puntuales
  locateTarget: LatLng | null;
  focus: Focus;
  rutaPublicaSel: RutaPublica | null;
  proyectada: RutaProyectada | null;
  /** Contador que sube en 1 cuando llega la ruta pedida desde el
   *  buscador: cada incremento encuadra la ruta UNA vez. */
  routeFitN: number;
  // trazados / editor
  trazarPreview: PreviewTraza;
  trazarPicks: LatLng[];
  editorActivo: boolean;
  editorCoords: LatLng[];
  editorWaypoints: LatLng[];
  editorPois: { id: string; lat: number; lon: number }[];
  // interacción
  pickEnabled: boolean;
  onPick: (p: LatLng) => void;
  onBbox: (b: Bbox) => void;
  // acciones
  onSetDest?: (d: NavDest | null) => void;
  onRemoveMark: (id: string) => void;
  onVoteIncidente: (id: string, v: IncidentVote) => void;
  onDeleteIncidente: (inc: IncidentItem) => void;
  onShareIncidente: (inc: IncidentItem) => void;
  onReportIncidente: (inc: IncidentItem) => void;
  // versión de votos + idioma para re-render del popup activo
  votesVer: number;
  lang: string;
  dark: boolean;
};

export default function BigMapCanvas(props: BigMapCanvasProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [styleEpoch, setStyleEpoch] = useState(0);
  // markers DOM agrupados por familia (todas las listas viven dentro
  // del componente: nada de refs a nivel de módulo)
  const groupMarkersRef = useRef<MlMarker[]>([]);
  const incMarkersRef = useRef<MlMarker[]>([]);
  const markMarkersRef = useRef<MlMarker[]>([]);
  const destMarkerRef = useRef<MlMarker | null>(null);
  const puckMarkerRef = useRef<MlMarker | null>(null);
  const aplicaEstiloRef = useRef<((estilo: string | maplibregl.StyleSpecification) => void) | null>(null);
  const basePhaseRef = useRef<"remote" | "raster">("raster");
  const baseErrRef = useRef(0);
  const lastDarkRef = useRef(props.dark);
  const skipFollowRef = useRef(false);
  const followedRef = useRef(false);
  const onBboxRef = useRef(props.onBbox);
  useEffect(() => {
    onBboxRef.current = props.onBbox;
  }, [props.onBbox]);
  const onBearingReportRef = useRef(props.onBearingReport);
  useEffect(() => {
    onBearingReportRef.current = props.onBearingReport;
  }, [props.onBearingReport]);
  const onPickRef = useRef(props.onPick);
  useEffect(() => {
    onPickRef.current = props.onPick;
  }, [props.onPick]);
  const pickEnabledRef = useRef(props.pickEnabled);
  useEffect(() => {
    pickEnabledRef.current = props.pickEnabled;
  }, [props.pickEnabled]);

  // ---- popup React (incidencias / puntos / marcadores) ----
  const [popupSel, setPopupSel] = useState<PopupSel>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const popupHostRef = useRef<HTMLDivElement | null>(null);
  const popupRootRef = useRef<Root | null>(null);
  const popupAddedRef = useRef(false);

  // popup de fichas de capa (contenido estático HTML)
  const tipRef = useRef<maplibregl.Popup | null>(null);

  // ---- init ----
  useEffect(() => {
    if (!boxRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: boxRef.current,
      // Respaldo ráster OSM France primero (instantáneo): la base
      // vectorial Positron/Dark llega por setStyle un instante después.
      style: navStyle(),
      center: PARK_CENTER,
      zoom: EXPLORE_ZOOM,
      attributionControl: false,
      // Cámara GL: rotación nativa (la rumbo la lleva el bearing),
      // gestos estándar de mapa. Pitch libre hasta 70 como el minimapa.
      maxPitch: 70,
    });
    mapRef.current = map;

    const aplicaEstilo = (estilo: string | maplibregl.StyleSpecification) => {
      map.setStyle(estilo, { diff: false });
    };
    aplicaEstiloRef.current = aplicaEstilo;

    // Instalación idempotente de fuentes/capas tras cada recambio de
    // estilo (setStyle las borra). Una sola función re-entrante.
    const installAppLayers = (m: MlMap) => {
      const addSource1 = (id: string, spec: maplibregl.GeoJSONSourceSpecification) => {
        if (!m.getSource(id)) m.addSource(id, spec);
      };
      const addLayer1 = (layer: maplibregl.AddLayerObject, before?: string) => {
        if (!m.getLayer(layer.id)) m.addLayer(layer, before);
      };

      // --- fuentes ---
      addSource1("park", { type: "geojson", data: toFc([polyFeat(PARK_POLYGON.map((p) => [p.lon, p.lat] as [number, number]))]) });
      addSource1("sectores", { type: "geojson", data: toFc([]) });
      addSource1("risk", { type: "geojson", data: toFc([]) });
      addSource1("accesos", { type: "geojson", data: toFc([]) });
      addSource1("capa-rutas", { type: "geojson", data: toFc([]) });
      addSource1("bajadas30", { type: "geojson", data: toFc([]) });
      addSource1("senderos", { type: "geojson", data: toFc([]) });
      addSource1("paseo-met", { type: "geojson", data: toFc([]) });
      addSource1("ciclovias", { type: "geojson", data: toFc([]) });
      addSource1("ruta-activa", { type: "geojson", data: toFc([]) });
      addSource1("ruta-ini", { type: "geojson", data: toFc([]) });
      addSource1("trazar-preview", { type: "geojson", data: toFc([]) });
      addSource1("trazar-picks", { type: "geojson", data: toFc([]) });
      addSource1("editor-line", { type: "geojson", data: toFc([]) });
      addSource1("editor-waypoints", { type: "geojson", data: toFc([]) });
      addSource1("trazas", { type: "geojson", data: toFc([]) });
      addSource1("track", { type: "geojson", data: toFc([]) });
      addSource1("ruta-publica", { type: "geojson", data: toFc([]) });
      addSource1("ruta-publica-puntos", { type: "geojson", data: toFc([]) });
      addSource1("ruta-proyectada", { type: "geojson", data: toFc([]) });

      // --- capas (de abajo hacia arriba) ---
      addLayer1({ id: "park-fill", type: "fill", source: "park", paint: { "fill-color": "#10b981", "fill-opacity": 0.08 } });
      addLayer1({ id: "park-line", type: "line", source: "park", paint: { "line-color": "#34d399", "line-width": 2, "line-opacity": 0.9 } });
      addLayer1({ id: "sectores-fill", type: "fill", source: "sectores", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.14 } });
      addLayer1({ id: "sectores-line", type: "line", source: "sectores", paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [1.4, 1], "line-opacity": 0.9 } });
      addLayer1({ id: "risk-fill", type: "fill", source: "risk", paint: { "fill-color": "#f59e0b", "fill-opacity": 0.15 } });
      addLayer1({ id: "risk-line", type: "line", source: "risk", paint: { "line-color": "#f59e0b", "line-width": 1.5, "line-opacity": 0.8 } });
      addLayer1({
        id: "trazas-casing", type: "line", source: "trazas",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#05070a", "line-width": ["case", ["==", ["get", "sel"], true], 6.5, 5.5], "line-opacity": ["case", ["==", ["get", "sel"], true], 0.9, 0.5] },
      });
      addLayer1({
        id: "trazas-main", type: "line", source: "trazas",
        filter: ["==", ["get", "kind"], "ruta"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#fb923c", "line-width": ["case", ["==", ["get", "sel"], true], 5, 4], "line-opacity": 0.95 },
      });
      addLayer1({
        id: "trazas-seg", type: "line", source: "trazas",
        filter: ["==", ["get", "kind"], "segmento"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#22d3ee", "line-width": ["case", ["==", ["get", "sel"], true], 5, 4], "line-opacity": 0.95, "line-dasharray": [1.8, 1.3] },
      });
      addLayer1({
        id: "ciclovias", type: "line", source: "ciclovias",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#10b981", "line-width": 3.5, "line-opacity": 0.85 },
      });
      addLayer1({
        id: "senderos", type: "line", source: "senderos",
        layout: { "line-cap": "round" },
        paint: { "line-color": "#92400e", "line-width": 3, "line-opacity": 0.85, "line-dasharray": [0.4, 2.4] },
      });
      addLayer1({
        id: "paseo-met", type: "line", source: "paseo-met",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#0d9488", "line-width": 4, "line-opacity": 0.9, "line-dasharray": [3, 1.6, 0.6, 1.6] },
      });
      addLayer1({
        id: "capa-rutas-casing", type: "line", source: "capa-rutas",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#05070a", "line-width": 9, "line-opacity": 0.75 },
      });
      addLayer1({
        id: "capa-rutas-main", type: "line", source: "capa-rutas",
        filter: ["!=", ["get", "tipo"], "mtb"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5, "line-opacity": 0.95 },
      });
      addLayer1({
        id: "capa-rutas-mtb", type: "line", source: "capa-rutas",
        filter: ["==", ["get", "tipo"], "mtb"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5, "line-opacity": 0.95, "line-dasharray": [1.6, 1.3] },
      });
      addLayer1({
        id: "bajadas30-casing", type: "line", source: "bajadas30",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#450a0a", "line-width": 8.5, "line-opacity": 0.7 },
      });
      addLayer1({
        id: "bajadas30", type: "line", source: "bajadas30",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#dc2626", "line-width": 4.5, "line-opacity": 0.95 },
      });
      addLayer1({
        id: "accesos", type: "circle", source: "accesos",
        paint: { "circle-radius": 7, "circle-color": "#065f46", "circle-stroke-color": "#34d399", "circle-stroke-width": 2.5 },
      });
      addLayer1({
        id: "track", type: "line", source: "track",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#a3e635", "line-width": 4, "line-opacity": 0.9 },
      });
      addLayer1({
        id: "ruta-activa-casing", type: "line", source: "ruta-activa",
        filter: ["==", ["get", "kind"], "casing"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR_CASING, "line-width": 10, "line-opacity": 0.8 },
      });
      addLayer1({
        id: "ruta-activa-ciclo", type: "line", source: "ruta-activa",
        filter: ["all", ["==", ["get", "kind"], "seg"], ["==", ["get", "ciclo"], true]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR_CICLO, "line-width": 6.5, "line-opacity": 0.98 },
      });
      addLayer1({
        id: "ruta-activa-via", type: "line", source: "ruta-activa",
        filter: ["all", ["==", ["get", "kind"], "seg"], ["==", ["get", "ciclo"], false]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLOR_VIA, "line-width": 5.5, "line-opacity": 0.98 },
      });
      addLayer1({
        id: "ruta-ini", type: "circle", source: "ruta-ini",
        paint: { "circle-radius": 6, "circle-color": "#22c55e", "circle-stroke-color": "#fafafa", "circle-stroke-width": 2.5 },
      });
      addLayer1({
        id: "trazar-preview-casing", type: "line", source: "trazar-preview",
        filter: ["==", ["get", "kind"], "casing"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#05070a", "line-width": 9, "line-opacity": 0.8 },
      });
      addLayer1({
        id: "trazar-preview-main", type: "line", source: "trazar-preview",
        filter: ["==", ["get", "kind"], "seg"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5.5, "line-opacity": 0.98 },
      });
      addLayer1({
        id: "trazar-picks", type: "circle", source: "trazar-picks",
        paint: { "circle-radius": 7, "circle-color": ["get", "color"], "circle-stroke-color": "#fafafa", "circle-stroke-width": 2.5 },
      });
      addLayer1({
        id: "editor-line-casing", type: "line", source: "editor-line",
        filter: ["==", ["get", "kind"], "casing"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#05070a", "line-width": 9, "line-opacity": 0.8 },
      });
      addLayer1({
        id: "editor-line-main", type: "line", source: "editor-line",
        filter: ["==", ["get", "kind"], "seg"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#8b5cf6", "line-width": 5.5, "line-opacity": 0.98 },
      });
      addLayer1({
        id: "editor-waypoints", type: "circle", source: "editor-waypoints",
        paint: { "circle-radius": 6, "circle-color": ["get", "color"], "circle-stroke-color": "#fafafa", "circle-stroke-width": 2 },
      });
      addLayer1({
        id: "ruta-publica", type: "line", source: "ruta-publica",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#059669", "line-width": 5, "line-opacity": 0.95 },
      });
      addLayer1({
        id: "ruta-publica-puntos", type: "fill", source: "ruta-publica-puntos",
        paint: { "fill-color": "#059669", "fill-opacity": 0.15, "fill-outline-color": "#059669" },
      });
      addLayer1({
        id: "ruta-proyectada-casing", type: "line", source: "ruta-proyectada",
        filter: ["==", ["get", "kind"], "casing"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#05070a", "line-width": 9, "line-opacity": 0.75 },
      });
      addLayer1({
        id: "ruta-proyectada-main", type: "line", source: "ruta-proyectada",
        filter: ["==", ["get", "kind"], "seg"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#6366f1", "line-width": 5.5, "line-opacity": 0.95, "line-dasharray": [2.2, 1.5] },
      });
      addLayer1({
        id: "ruta-proyectada-puntos", type: "circle", source: "ruta-proyectada",
        filter: ["==", ["get", "kind"], "punto"],
        paint: { "circle-radius": 7, "circle-color": ["get", "color"], "circle-stroke-color": "#fafafa", "circle-stroke-width": 2 },
      });
      setReady(true);
    };

    // Reinstalación tras cada recambio de estilo (listener PERSISTENTE:
    // el estilo del constructor también dispara styledata).
    let cambioPendiente = false;
    map.on("styledata", () => {
      if (!cambioPendiente || !map.isStyleLoaded()) return;
      cambioPendiente = false;
      installAppLayers(map);
      setStyleEpoch((e) => e + 1);
    });

    // Base vectorial (Positron/Dark) con failover: OpenFreeMap →
    // ráster OSM France → OSM.org (mismo esquema validado del minimapa).
    map.on("error", (e) => {
      if (baseErrRef.current < 0) return; // raster final: no insistir
      const ev = e as unknown as { sourceId?: string; error?: { message?: string } };
      if (ev.sourceId && APP_SOURCES.has(ev.sourceId)) return;
      const msg = ev.error?.message ?? "";
      if (!ev.sourceId && !/tile|base|fetch|status|ajax|glyph/i.test(msg)) return;
      baseErrRef.current += 1;
      if (baseErrRef.current >= 5) {
        if (basePhaseRef.current === "remote") {
          basePhaseRef.current = "raster";
          baseErrRef.current = 0;
          cambioPendiente = true;
          aplicaEstilo(navStyle());
        } else {
          const src = map.getSource("base") as maplibregl.RasterTileSource | undefined;
          if (src && typeof src.setTiles === "function") {
            src.setTiles(OSM_ORG_FALLBACK_TILES);
            baseErrRef.current = -1;
          } else {
            baseErrRef.current = 0;
          }
        }
      }
    });

    map.on("load", () => installAppLayers(map));
    // El estilo base ya instalado por el constructor es el ráster:
    // fase inicial "raster" y la vectorial llega por setStyle.
    basePhaseRef.current = "remote";
    baseErrRef.current = 0;
    cambioPendiente = true;
    aplicaEstilo(ofmStyleUrl(props.dark));
    lastDarkRef.current = props.dark;

    // --- interacción: click = pick (reporte/trazados) o ficha de capa ---
    map.on("click", (e) => {
      if (pickEnabledRef.current) {
        onPickRef.current({ lat: e.lngLat.lat, lon: e.lngLat.lng });
        return;
      }
      const interactivas = ["capa-rutas-main", "capa-rutas-mtb", "bajadas30", "senderos", "paseo-met", "accesos", "sectores-fill", "risk-fill"].filter(
        (l) => !!map.getLayer(l)
      );
      const feats = interactivas.length ? map.queryRenderedFeatures(e.point, { layers: interactivas }) : [];
      if (feats.length > 0) {
        const f = feats[0];
        const html = fichaCapa(f.layer.id, (f.properties ?? {}) as Record<string, unknown>);
        if (html) {
          if (!tipRef.current) {
            tipRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: true, maxWidth: "260px", offset: 12 });
          }
          tipRef.current.setLngLat(e.lngLat).setHTML(html).addTo(map);
          return;
        }
      }
      tipRef.current?.remove();
    });

    // cursor de mano sobre las capas interactivas (web)
    for (const l of ["capa-rutas-main", "capa-rutas-mtb", "bajadas30", "senderos", "paseo-met", "accesos", "sectores-fill", "risk-fill"]) {
      map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
    }

    // seguimiento: el arrastre del usuario pausa el paneo automático
    map.on("dragstart", () => { skipFollowRef.current = true; });

    // bbox para las consultas del catálogo (servidor)
    const leerBbox = () => {
      const b = map.getBounds();
      onBboxRef.current({ n: b.getNorth(), s: b.getSouth(), e: b.getEast(), o: b.getWest() });
    };
    map.on("moveend", leerBbox);
    if (map.isStyleLoaded()) leerBbox(); else map.once("load", leerBbox);

    // reporte del bearing de cámara para la brújula externa
    let lastB = -1;
    map.on("move", () => {
      const b = Math.round(map.getBearing());
      if (b !== lastB) {
        lastB = b;
        onBearingReportRef.current(b);
      }
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(boxRef.current);

    return () => {
      ro.disconnect();
      tipRef.current?.remove();
      tipRef.current = null;
      popupAddedRef.current = false;
      popupRef.current?.remove();
      popupRef.current = null;
      popupRootRef.current?.unmount();
      popupRootRef.current = null;
      popupHostRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ---- tema: Positron de día, Dark de noche ----
  useEffect(() => {
    if (lastDarkRef.current === props.dark) return;
    lastDarkRef.current = props.dark;
    const aplica = aplicaEstiloRef.current;
    if (!mapRef.current || !aplica) return;
    baseErrRef.current = 0;
    if (basePhaseRef.current !== "remote") return;
    aplica(ofmStyleUrl(props.dark));
  }, [props.dark]);

  // ============================================================
  // DATOS GeoJSON (tras cada estilo/data epoch)
  // ============================================================
  const sectoresFc = useMemo(
    () => toFc(SECTORES_EMERGENCIA.map((sec) => polyFeat(sec.polygon.map((p) => [p.lon, p.lat] as [number, number]), { id: sec.id, color: sec.color }))),
    []
  );
  const riskFc = useMemo(
    () => toFc(RISK_ZONES.map((z) => polyFeat(circlePolygon(z.position.lat, z.position.lon, z.radiusM), { id: z.id }))),
    []
  );
  const accesosFc = useMemo(
    () => toFc(CAPA_ACCESOS.map((a) => pointFeat(a.position, { id: a.id }))),
    []
  );
  const rutasCapaFc = useMemo(() => {
    const feats: Feature[] = [];
    for (const r of CAPA_RUTAS) {
      if (!props.capasVis[r.id]) continue;
      const tr = rutaTrazado(r);
      if (tr.coords.length < 2) continue;
      feats.push(lineFeat(tr.coords, { id: r.id, tipo: r.tipo, color: r.color }));
    }
    return toFc(feats);
  }, [props.capasVis]);
  const bajadasFc = useMemo(
    () => toFc(BAJADAS_30.filter((b) => b.coords.length >= 2).map((b) => lineFeat(b.coords, { id: b.id }))),
    []
  );
  const senderosFc = useMemo(
    () => toFc(CAPA_SENDEROS_PEATONALES.filter((s) => s.coords.length >= 2).map((s) => lineFeat(s.coords, { id: s.id }))),
    []
  );
  const paseoFc = useMemo(
    () => toFc(CAPA_PASEO_METROPOLITANO.filter((pm) => pm.coords.length >= 2).map((pm) => lineFeat(pm.coords, { id: pm.id }))),
    []
  );
  const cicloviasFc = useMemo(() => {
    if (!props.net) return toFc([]);
    const feats: Feature[] = [];
    for (const ids of props.net.cicloviaPolylines) {
      if (ids.length < 2) continue;
      let inside = 0;
      for (const id of ids) {
        if (pointInPolygon({ lat: props.net!.nodes[id][0], lon: props.net!.nodes[id][1] }, PARK_POLYGON)) inside++;
      }
      if (inside / ids.length < 0.5) continue;
      feats.push(lineFeat(ids.map((id) => ({ lat: props.net!.nodes[id][0], lon: props.net!.nodes[id][1] }))));
    }
    return toFc(feats);
  }, [props.net]);
  const trazasFc = useMemo(() => {
    if (!props.verTrazas) return toFc([]);
    const feats = props.trazas
      .filter((tz) => tz.coords.length >= 2)
      .map((tz) => lineFeat(tz.coords, { id: tz.id, kind: tz.kind, sel: props.trazaSel === tz.id }));
    return toFc(feats);
  }, [props.trazas, props.verTrazas, props.trazaSel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const set = (id: string, fc: FeatureCollection) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      src?.setData(fc);
    };
    set("sectores", sectoresFc);
    set("risk", riskFc);
    set("accesos", accesosFc);
    set("capa-rutas", rutasCapaFc);
    set("bajadas30", bajadasFc);
    set("senderos", senderosFc);
    set("paseo-met", paseoFc);
    set("ciclovias", cicloviasFc);
    set("trazas", trazasFc);
    set("track", props.track.length > 1 ? toFc([lineFeat(props.track)]) : toFc([]));
    set("ruta-activa", props.route && props.route.coords.length > 1 ? buildFullRouteFeatures(props.route) : toFc([]));
    set("ruta-ini", props.route && props.route.coords.length > 1 ? toFc([pointFeat(props.route.coords[0])]) : toFc([]));
  }, [ready, styleEpoch, sectoresFc, riskFc, accesosFc, rutasCapaFc, bajadasFc, senderosFc, paseoFc, cicloviasFc, trazasFc, props.track, props.route]);

  // ---- preview de trazados + editor ----
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const set = (id: string, fc: FeatureCollection) => {
      (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(fc);
    };
    const pv = props.trazarPreview;
    set(
      "trazar-preview",
      pv && pv.coords.length > 1
        ? toFc([
            lineFeat(pv.coords, { kind: "casing" }),
            lineFeat(pv.coords, { kind: "seg", color: pv.kind === "ruta" ? "#f97316" : "#06b6d4" }),
          ])
        : toFc([])
    );
    set(
      "trazar-picks",
      props.trazarPicks.length > 0
        ? toFc(props.trazarPicks.map((p, i) => pointFeat(p, { color: i === 0 ? "#22c55e" : "#ef4444" })))
        : toFc([])
    );
    set(
      "editor-line",
      props.editorActivo && props.editorCoords.length > 1
        ? toFc([lineFeat(props.editorCoords, { kind: "casing" }), lineFeat(props.editorCoords, { kind: "seg" })])
        : toFc([])
    );
    set(
      "editor-waypoints",
      props.editorActivo && props.editorWaypoints.length > 0
        ? toFc(props.editorWaypoints.map((p, i) => pointFeat(p, { color: i === 0 ? "#22c55e" : "#8b5cf6" })))
        : toFc([])
    );
  }, [ready, styleEpoch, props.trazarPreview, props.trazarPicks, props.editorActivo, props.editorCoords, props.editorWaypoints]);

  // ---- ruta pública (geometría protegida) + proyectada ----
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const set = (id: string, fc: FeatureCollection) => {
      (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(fc);
    };
    let encuadre: [number, number][] | null = null;
    const sel = props.rutaPublicaSel;
    if (sel) {
      const pts = polylineDecode(sel.polyline);
      if (pts.length > 1) {
        set("ruta-publica", toFc([lineFeat(pts)]));
        const puntas: ReturnType<typeof polyFeat>[] = [];
        if (sel.inicioAproxLat != null && sel.inicioAproxLon != null) {
          puntas.push(polyFeat(circlePolygon(sel.inicioAproxLat, sel.inicioAproxLon, 150), { id: "ini" }));
        }
        if (sel.finAproxLat != null && sel.finAproxLon != null) {
          puntas.push(polyFeat(circlePolygon(sel.finAproxLat, sel.finAproxLon, 150), { id: "fin" }));
        }
        set("ruta-publica-puntos", toFc(puntas));
        encuadre = pts.map((p) => [p.lon, p.lat]);
      }
    } else {
      set("ruta-publica", toFc([]));
      set("ruta-publica-puntos", toFc([]));
    }
    const proy = props.proyectada;
    if (proy && proy.coords.length > 1) {
      const coords = proy.coords;
      set("ruta-proyectada", toFc([
        lineFeat(coords, { kind: "casing" }),
        lineFeat(coords, { kind: "seg" }),
        pointFeat(coords[0], { kind: "punto", color: "#22c55e" }),
        pointFeat(coords[coords.length - 1], { kind: "punto", color: "#6366f1" }),
      ]));
      encuadre = coords.map((p) => [p.lon, p.lat] as [number, number]);
    } else {
      set("ruta-proyectada", toFc([]));
    }
    if (encuadre && encuadre.length > 1) {
      const b = new maplibregl.LngLatBounds(encuadre[0], encuadre[0]);
      for (const c of encuadre) b.extend(c);
      map.fitBounds(b, { padding: 40, maxZoom: 16, duration: 800 });
    }
  }, [ready, styleEpoch, props.rutaPublicaSel, props.proyectada]);

  // ============================================================
  // MARKERS DOM
  // ============================================================
  const clearGroup = () => {
    for (const m of groupMarkersRef.current) m.remove();
    groupMarkersRef.current = [];
  };

  // puntos de capas + banderas de inicio de rutas + POIs del editor
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    clearGroup();
    const add = (lngLat: [number, number], el: HTMLElement, onClick?: () => void) => {
      if (onClick) el.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
      const mk = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
      groupMarkersRef.current.push(mk);
      return mk;
    };
    // POIs / normativa / urbana (burbuja de emoji con «Ruta aquí»)
    const puntoCapas: [CapaPuntoBase[], (pt: CapaPuntoBase) => string][] = [
      [CAPA_POIS.filter((p) => props.capasVis["pois"]), (pt) => COLOR_SUB_POI[(pt as (typeof CAPA_POIS)[number])["sub"]]],
      [CAPA_NORMATIVA.filter((p) => props.capasVis["normativa"]), () => COLOR_NORMATIVA],
      [CAPA_URBANA.filter((p) => props.capasVis["urbana"]), () => COLOR_URBANA],
    ];
    for (const [pts, colorOf] of puntoCapas) {
      for (const pt of pts) {
        if (pt.sinMarcador) continue;
        add([pt.position.lon, pt.position.lat], poiEl(pt.emoji, colorOf(pt)), () =>
          setPopupSel({ kind: "punto", emoji: pt.emoji, nombre: pt.nombre, detalle: pt.detalle, position: pt.position })
        );
      }
    }
    // bandera verde al inicio de cada ruta predefinida visible
    for (const r of CAPA_RUTAS) {
      if (!props.capasVis[r.id]) continue;
      const tr = rutaTrazado(r);
      if (tr.coords.length < 2) continue;
      add([tr.coords[0].lon, tr.coords[0].lat], banderaInicioEl());
    }
    // POIs del editor 📍
    if (props.editorActivo) {
      for (const p of props.editorPois) {
        const d = document.createElement("div");
        d.innerHTML = `<div style="font-size:18px;line-height:1">📍</div>`;
        add([p.lon, p.lat], d.firstChild as HTMLElement);
      }
    }
  }, [ready, styleEpoch, props.capasVis, props.editorActivo, props.editorPois]);

  // incidencias
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const incRef = incMarkersRef.current;
    for (const m of incRef) m.remove();
    incRef.length = 0;
    for (const inc of props.incidents) {
      const el = incidentEl(inc.type);
      el.addEventListener("click", (e) => { e.stopPropagation(); setPopupSel({ kind: "incidente", inc }); });
      const mk = new maplibregl.Marker({ element: el }).setLngLat([inc.lon, inc.lat]).addTo(map);
      incRef.push(mk);
    }
  }, [ready, styleEpoch, props.incidents]);

  // marcadores personales (Pro)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const arr = markMarkersRef.current;
    for (const m of arr) m.remove();
    arr.length = 0;
    for (const mk of props.marks) {
      const el = markEl();
      el.addEventListener("click", (e) => { e.stopPropagation(); setPopupSel({ kind: "mark", m: mk }); });
      const m = new maplibregl.Marker({ element: el }).setLngLat([mk.lon, mk.lat]).addTo(map);
      arr.push(m);
    }
  }, [ready, styleEpoch, props.marks]);

  // bandera de destino
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (props.dest) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = new maplibregl.Marker({ element: flagEl() }).setLngLat([props.dest.position.lon, props.dest.position.lat]).addTo(map);
      } else {
        destMarkerRef.current.setLngLat([props.dest.position.lon, props.dest.position.lat]);
      }
    } else if (destMarkerRef.current) {
      destMarkerRef.current.remove();
      destMarkerRef.current = null;
    }
  }, [ready, styleEpoch, props.dest]);

  // pin del ciclista (recrear solo si cambia el pin elegido)
  const puckPinRef = useRef<string | undefined>(undefined);
  const puckArrowRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !props.position) return;
    if (!puckMarkerRef.current || props.userPin !== puckPinRef.current) {
      const { el, arrow } = userPinEl(props.userPin);
      puckPinRef.current = props.userPin;
      puckArrowRef.current = arrow;
      puckMarkerRef.current?.remove();
      puckMarkerRef.current = new maplibregl.Marker({ element: el, rotationAlignment: "map" })
        .setLngLat([props.position.lon, props.position.lat])
        .addTo(map);
    }
    puckMarkerRef.current.setLngLat([props.position.lon, props.position.lat]);
  }, [ready, styleEpoch, props.position, props.userPin]);

  // ángulo del pin = rumbo de la RUTA si la hay (route-first, igual
  // que el minimapa); course GPS solo en ride libre.
  useEffect(() => {
    if (!ready) return;
    const hdg = props.rumboPin ?? 0;
    if (puckArrowRef.current) puckArrowRef.current.style.transform = `rotate(${Math.round(hdg)}deg)`;
  }, [ready, props.rumboPin, props.position]);

  // sin posición viva el puck se retira
  useEffect(() => {
    if (props.position || !puckMarkerRef.current) return;
    puckMarkerRef.current.remove();
    puckMarkerRef.current = null;
    puckArrowRef.current = null;
    puckPinRef.current = undefined;
  }, [props.position]);

  // círculo de precisión GPS (<100 m, como la era Leaflet)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("accuracy") as maplibregl.GeoJSONSource | undefined;
    if (props.position && props.accuracyM !== null && props.accuracyM < 100) {
      if (!src) {
        map.addSource("accuracy", { type: "geojson", data: toFc([]) });
        map.addLayer({
          id: "accuracy", type: "fill", source: "accuracy",
          paint: { "fill-color": "#ffffff", "fill-opacity": 0.08, "fill-outline-color": "#ffffff" },
        });
      }
      (map.getSource("accuracy") as maplibregl.GeoJSONSource)?.setData(
        toFc([polyFeat(circlePolygon(props.position.lat, props.position.lon, props.accuracyM))])
      );
    } else if (src) {
      src.setData(toFc([]));
    }
  }, [ready, styleEpoch, props.position, props.accuracyM]);

  // ============================================================
  // POPUP React
  // ============================================================
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!popupHostRef.current) popupHostRef.current = document.createElement("div");
    if (!popupRootRef.current) popupRootRef.current = createRoot(popupHostRef.current);
    if (!popupRef.current) {
      popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "300px" });
      popupRef.current.on("close", () => setPopupSel(null));
    }
    if (!popupSel) {
      popupRef.current.remove();
      popupAddedRef.current = false;
      return;
    }
    const root = popupRootRef.current;
    const popup = popupRef.current;
    const onSetDest = props.onSetDest;
    if (popupSel.kind === "incidente") {
      root.render(
        createElement(IncidentePopupBody, {
          inc: popupSel.inc,
          onVote: props.onVoteIncidente,
          onDelete: props.onDeleteIncidente,
          onShare: props.onShareIncidente,
          onReport: props.onReportIncidente,
        })
      );
      popup.setLngLat([popupSel.inc.lon, popupSel.inc.lat]);
    } else if (popupSel.kind === "punto") {
      root.render(
        createElement("div", { className: "min-w-[190px] text-[13px]" },
          createElement("div", { className: "font-semibold mb-0.5" }, `${popupSel.emoji} ${popupSel.nombre}`),
          createElement("div", { className: "text-zinc-600 text-[12px]" }, popupSel.detalle),
          onSetDest
            ? createElement("button", {
                onClick: () => { onSetDest({ name: popupSel.nombre, position: popupSel.position }); popup.remove(); },
                className: "mt-1.5 font-medium text-sky-600 hover:underline",
              }, t("mapa.rutaAqui"))
            : null
        )
      );
      popup.setLngLat([popupSel.position.lon, popupSel.position.lat]);
    } else {
      root.render(
        createElement("div", { className: "min-w-[170px] text-[13px]" },
          createElement("div", { className: "font-semibold mb-1" }, `📍 ${popupSel.m.name}`),
          createElement("div", { className: "flex gap-3" },
            onSetDest
              ? createElement("button", {
                  onClick: () => { onSetDest({ name: popupSel.m.name, position: { lat: popupSel.m.lat, lon: popupSel.m.lon } }); popup.remove(); },
                  className: "font-medium text-sky-600 hover:underline",
                }, t("mapa.rutaAqui"))
              : null,
            createElement("button", {
              onClick: () => { props.onRemoveMark(popupSel.m.id); popup.remove(); },
              className: "font-medium text-red-600 hover:underline",
            }, t("mapa.eliminar"))
          )
        )
      );
      popup.setLngLat([popupSel.m.lon, popupSel.m.lat]);
    }
    popup.setDOMContent(popupHostRef.current);
    if (!popupAddedRef.current) {
      popup.addTo(map);
      popupAddedRef.current = true;
    }
  }, [ready, popupSel, props.votesVer, props.lang]);

  // ============================================================
  // CÁMARA GL
  // ============================================================
  // rumbo: el hook del mapa grande ya resuelve LA RUTA → course →
  // actual, y NORTE fija 0. Aquí solo lo aplicamos a la cámara.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const cur = map.getBearing();
    const d = ((props.mapBearing - cur + 540) % 360) - 180;
    if (Math.abs(d) < 0.4) return;
    map.easeTo({ bearing: props.mapBearing, duration: 300, easing: (x) => x });
  }, [ready, props.mapBearing]);

  // seguimiento del pin en navegación (paneo continuo, como la era
  // Leaflet; el zoom inicial 17 se fija en el primer follow)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!props.navOn) {
      followedRef.current = false;
      return;
    }
    if (!props.position || skipFollowRef.current) return;
    const first = !followedRef.current;
    followedRef.current = true;
    if (first) {
      map.jumpTo({ center: [props.position.lon, props.position.lat], zoom: FOLLOW_ZOOM });
    } else {
      map.easeTo({ center: [props.position.lon, props.position.lat], duration: 900, easing: (x) => x });
    }
  }, [ready, props.navOn, props.position]);

  // localizar: flyTo una vez (igual que LocateHandler)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !props.locateTarget) return;
    skipFollowRef.current = false;
    map.flyTo({ center: [props.locateTarget.lon, props.locateTarget.lat], zoom: Math.max(map.getZoom(), 16), duration: 800 });
  }, [ready, props.locateTarget]);

  // enfoque del panel de capas (FocusHandler)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !props.focus) return;
    const f = props.focus;
    if (f.kind === "punto") {
      map.flyTo({ center: [f.p.lon, f.p.lat], zoom: Math.max(map.getZoom(), 15.5), duration: 800 });
    } else if (f.coords.length > 1) {
      const b = new maplibregl.LngLatBounds([f.coords[0].lon, f.coords[0].lat], [f.coords[0].lon, f.coords[0].lat]);
      for (const c of f.coords) b.extend([c.lon, c.lat]);
      map.fitBounds(b, { padding: 40, maxZoom: 16, duration: 800 });
    }
  }, [ready, props.focus]);

  // encuadre ÚNICO de la ruta recién trazada desde el buscador
  // (RouteFitter): cada incremento del contador encuadra UNA vez.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || props.routeFitN === 0) return;
    if (!props.route || props.route.coords.length < 2) return;
    const b = new maplibregl.LngLatBounds([props.route.coords[0].lon, props.route.coords[0].lat], [props.route.coords[0].lon, props.route.coords[0].lat]);
    for (const c of props.route.coords) b.extend([c.lon, c.lat]);
    map.fitBounds(b, { padding: 44, maxZoom: 16, duration: 800 });
  }, [ready, props.routeFitN, props.route]);

  return <div ref={boxRef} className="h-full w-full" />;
}
