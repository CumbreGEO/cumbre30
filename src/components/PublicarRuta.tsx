"use client";

// ============================================================
// VISTA PREVIA DE PUBLICACIÓN (fase D, arquitectura v2.1 §3.2).
// Publicar exige pasar por aquí: mapa con la geometría PROTEGIDA
// y, como capa superpuesta opt-in, la ORIGINAL para comparar;
// metros recortados por extremo con su nivel (A/B/C); advertencia
// si el tope de recorte quedó excedido (CT-P6); la lista exacta de
// datos que salen del dispositivo; y la confirmación obligatoria
// «revisé la protección aplicada». El payload del POST lleva SOLO
// la geometría protegida (CT-P1/P4: el original jamás sale).
// Sin red: la publicación queda en el outbox y reintenta sola.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap } from "maplibre-gl";
import { ShieldCheck, Send, TriangleAlert } from "lucide-react";
import { protegerRuta } from "@/lib/proteccionRuta";
import { publicarRuta } from "@/lib/rutasApi";
import { borradores } from "@/lib/rutasBorrador";
import { rutasStore, type RutaV2 } from "@/lib/rutasStore";
import { t, useLang } from "@/lib/i18n";
import { ofmStyleUrl } from "@/lib/baseMap";
import { circlePolygon, navStyle, OSM_ORG_FALLBACK_TILES } from "@/lib/navStyle";
import { polyFeat, toFc } from "@/lib/navCanvasLogic";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibreWorker";
import { useTemaMapa } from "@/hooks/useTemaMapa";
import type { FeatureCollection } from "geojson";

type BboxMapa = { n: number; s: number; e: number; o: number };

export default function PublicarRuta({
  rutaId,
  abierto,
  onClose,
}: {
  rutaId: string | null;
  abierto: boolean;
  onClose: () => void;
}) {
  useLang();
  const ruta = useMemo(
    () => (rutaId ? rutasStore.get().find((r) => r.id === rutaId && r.status === "borrador") ?? null : null),
    [rutaId],
  );
  const [verOriginal, setVerOriginal] = useState(false);
  const [revisada, setRevisada] = useState(false);
  const [aceptaTope, setAceptaTope] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const mapaRef = useRef<HTMLDivElement | null>(null);
  // v1.29.40 - preview 100% MapLibre GL (mismo motor que toda la app;
  // sin el plugin gl-leaflet de Leaflet). attributionControl nativo:
  // el estilo trae la atribución de su fuente, igual que el minimapa.
  const dark = useTemaMapa();
  const mapRef = useRef<MlMap | null>(null);
  const aplicaEstiloRef = useRef<((e: string | maplibregl.StyleSpecification) => void) | null>(null);
  const baseErrRef = useRef(0);
  const lastDarkRef = useRef(dark);
  const [styleEpoch, setStyleEpoch] = useState(0);
  const prot = useMemo(() => {
    if (!ruta) return null;
    try {
      return protegerRuta(ruta.coords);
    } catch {
      return null;
    }
  }, [ruta]);

  // Mapa de vista previa: instancia propia (el overlay vive en un
  // portal a body, fuera del mapa grande). Se crea al abrir y se
  // DESTRUYE al cerrar (el contenedor DOM se desmonta: un mapa GL
  // sobreviviente apuntaría a un nodo muerto). Instala fuentes/capas
  // idempotentes tras cada recambio de estilo.
  useEffect(() => {
    if (!abierto) {
      mapRef.current?.remove();
      mapRef.current = null;
      aplicaEstiloRef.current = null;
      baseErrRef.current = 0;
      return;
    }
    const el = mapaRef.current;
    if (!el || mapRef.current) return;
    const map = new maplibregl.Map({
      container: el,
      style: navStyle(),
      center: [-70.636, -33.408],
      zoom: 13,
      attributionControl: { compact: false },
    });
    mapRef.current = map;
    const aplicaEstilo = (e: string | maplibregl.StyleSpecification) => map.setStyle(e, { diff: false });
    aplicaEstiloRef.current = aplicaEstilo;
    const APP_SOURCES = new Set(["pub-prot", "pub-original", "pub-puntas"]);
    let cambioPendiente = false;
    const install = (m: MlMap) => {
      const addSource1 = (id: string, spec: maplibregl.GeoJSONSourceSpecification) => {
        if (!m.getSource(id)) m.addSource(id, spec);
      };
      const addLayer1 = (layer: maplibregl.AddLayerObject) => {
        if (!m.getLayer(layer.id)) m.addLayer(layer);
      };
      addSource1("pub-prot", { type: "geojson", data: toFc([]) });
      addSource1("pub-original", { type: "geojson", data: toFc([]) });
      addSource1("pub-puntas", { type: "geojson", data: toFc([]) });
      addLayer1({ id: "pub-puntas", type: "fill", source: "pub-puntas", paint: { "fill-color": "#059669", "fill-opacity": 0.15, "fill-outline-color": "#059669" } });
      addLayer1({
        id: "pub-prot", type: "line", source: "pub-prot",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#059669", "line-width": 4, "line-opacity": 0.95 },
      });
      addLayer1({
        id: "pub-original", type: "line", source: "pub-original",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#8b5cf6", "line-width": 3, "line-opacity": 0.9, "line-dasharray": [1, 1] },
      });
    };
    map.on("styledata", () => {
      if (!cambioPendiente || !map.isStyleLoaded()) return;
      cambioPendiente = false;
      install(map);
      setStyleEpoch((e) => e + 1);
    });
    map.on("load", () => install(map));
    map.on("error", (e) => {
      if (baseErrRef.current < 0) return;
      const ev = e as unknown as { sourceId?: string; error?: { message?: string } };
      if (ev.sourceId && APP_SOURCES.has(ev.sourceId)) return;
      const msg = ev.error?.message ?? "";
      if (!ev.sourceId && !/tile|base|fetch|status|ajax|glyph/i.test(msg)) return;
      baseErrRef.current += 1;
      if (baseErrRef.current >= 5) {
        // OpenFreeMap caído → ráster OSM France; si ese también falla,
        // OSM.org («peor es quedarse sin mapa», v1.3.2).
        if (baseErrRef.current < 5) return;
        baseErrRef.current = 0;
        cambioPendiente = true;
        aplicaEstilo(navStyle());
        map.once("styledata", () => {
          const src = map.getSource("base") as maplibregl.RasterTileSource | undefined;
          if (src && typeof src.setTiles === "function") {
            src.setTiles(OSM_ORG_FALLBACK_TILES);
            baseErrRef.current = -1; // un solo cambio por sesión
          }
        });
      }
    });
    // Base vectorial Positron/Dark llega por setStyle un instante
    // después (mismo arranque del minimapa, v1.29.35).
    cambioPendiente = true;
    aplicaEstilo(ofmStyleUrl(dark));
    lastDarkRef.current = dark;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      aplicaEstiloRef.current = null;
    };
  }, [abierto]);

  // Tema: reconstruir la base al cambiar claro/oscuro (el estilo es
  // distinto; el ráster de failover sigue igual).
  useEffect(() => {
    const map = mapRef.current;
    if (!abierto || !map) return;
    if (lastDarkRef.current === dark) return;
    lastDarkRef.current = dark;
    baseErrRef.current = 0;
    aplicaEstiloRef.current?.(ofmStyleUrl(dark));
  }, [abierto, dark]);

  // --- geometría viva (se re-aplica tras cada recambio de estilo) ---
  useEffect(() => {
    const map = mapRef.current;
    if (!abierto || !prot || !map) return;
    const set = (id: string, fc: FeatureCollection) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(fc);
    };
    set("pub-prot", toFc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: prot.coords.map((p) => [p.lon, p.lat]) } }]));
    set(
      "pub-original",
      verOriginal && ruta && ruta.coords.length > 1
        ? toFc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ruta.coords.map((p) => [p.lon, p.lat]) } }])
        : toFc([])
    );
    set(
      "pub-puntas",
      toFc([
        polyFeat(circlePolygon(prot.inicioAprox.lat, prot.inicioAprox.lon, 150), { id: "ini" }),
        polyFeat(circlePolygon(prot.finAprox.lat, prot.finAprox.lon, 150), { id: "fin" }),
      ])
    );
    // Encuadre de la vista: geometría protegida (y original si se ve).
    const pts: [number, number][] = prot.coords.map((p) => [p.lon, p.lat]);
    if (verOriginal && ruta) for (const p of ruta.coords) pts.push([p.lon, p.lat]);
    if (pts.length > 1) {
      const b = new maplibregl.LngLatBounds(pts[0], pts[0]);
      for (const c of pts) b.extend(c);
      map.fitBounds(b, { padding: 16, duration: 600 });
    }
  }, [abierto, prot, verOriginal, ruta, styleEpoch]);

  if (!abierto || !ruta || !prot) return null;

  const topeExcedido = prot.registro.topeExcedido;
  const puedePublicar = revisada && (!topeExcedido || aceptaTope) && !enviando && !ruta.serverId;

  const publicar = async () => {
    if (!puedePublicar) return;
    setEnviando(true);
    setResultado(null);
    // Elevación: lo que el dispositivo tiene (eleM) viaja; si no hay,
    // el servidor la muestrea al publicar (eleFuente 'servicio').
    const eleM = ruta.eleM;
    const ele = eleM && eleM.length === ruta.coords.length
      ? (() => {
          let loss = 0;
          let prev: number | null = null;
          const validos = eleM.filter((e): e is number => e != null);
          for (const e of eleM) { if (e != null && prev != null && e < prev) loss += prev - e; if (e != null) prev = e; }
          return {
            gainM: ruta.gainM, lossM: Math.round(loss),
            minEle: validos.length ? Math.round(Math.min(...validos)) : null,
            maxEle: validos.length ? Math.round(Math.max(...validos)) : null,
          };
        })()
      : undefined;
    const r = await publicarRuta({
      nombre: ruta.nombre,
      descripcion: ruta.descripcion ?? null,
      modalidad: ruta.modalidad === "mtb" ? "montana" : "urbana",
      coords: prot.coords,
      attrs: ruta.attrs ?? [],
      dificultadFisica: ruta.dificultadFisica,
      dificultadTecnica: ruta.dificultadTecnica,
      proteccion: prot.registro as unknown as Record<string, unknown>,
      ele,
      eleFuente: ele ? (ruta.eleFuente ?? "gpx") : undefined,
      pois: (ruta.pois ?? []).map((p) => ({ lat: p.lat, lon: p.lon, tipo: p.tipo, nombre: p.nombre, nota: p.nota })),
    });
    setEnviando(false);
    if (r.ok) {
      borradores.actualizarBorrador(ruta.id, { ultimaRevisionAt: new Date().toISOString() });
      const lista = rutasStore.get();
      const idx = lista.findIndex((x) => x.id === ruta.id);
      if (idx >= 0) rutasStore.update(ruta.id, { serverId: r.id, publicadaAt: new Date().toISOString() });
      setResultado(t("pub.exito", String(r.version)));
    } else if (r.error === "encolada") {
      setResultado(t("pub.encolada"));
    } else {
      setResultado(r.error);
    }
  };

  const nivelLabel = (nivel: "A" | "B" | "C") => nivel === "A" ? t("pub.nivelA") : nivel === "B" ? t("pub.nivelB") : t("pub.nivelC");

  return (
    <div className="fixed inset-0 z-[910] flex flex-col bg-background/98 backdrop-blur" data-testid="publicar-overlay">
      <div className="flex items-center gap-2 border-b border-border bg-card/95 px-3 py-2.5">
        <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{t("pub.titulo")}</p>
        <button onClick={onClose} aria-label={t("pub.cerrar")} className="rounded-lg border border-border px-2 py-1 text-muted-foreground hover:border-red-400">
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2.5 pb-8">
        {/* Mapa de vista previa */}
        <div className="relative overflow-hidden rounded-xl border border-border" data-testid="pub-mapa">
          <div ref={mapaRef} className="h-56 w-full" />
          <label className="absolute left-2 top-2 z-[500] flex items-center gap-1.5 rounded-lg bg-card/95 px-2 py-1 text-[11px] font-bold text-foreground shadow">
            <input type="checkbox" checked={verOriginal} onChange={(e) => setVerOriginal(e.target.checked)} data-testid="pub-ver-original" />
            {t("pub.verOriginal")}
          </label>
        </div>

        {/* Recortes por extremo */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5" data-testid="pub-recortes">
          <div className="rounded-lg border border-border bg-card px-2 py-1.5">
            <p className="text-[9px] font-bold text-muted-foreground">{t("pub.recorteIni")}</p>
            <p className="text-xs font-bold text-foreground">−{prot.registro.ini.recorteM} m · {nivelLabel(prot.registro.ini.nivel)}</p>
          </div>
          <div className="rounded-lg border border-border bg-card px-2 py-1.5">
            <p className="text-[9px] font-bold text-muted-foreground">{t("pub.recorteFin")}</p>
            <p className="text-xs font-bold text-foreground">−{prot.registro.fin.recorteM} m · {nivelLabel(prot.registro.fin.nivel)}</p>
          </div>
        </div>
        {topeExcedido && (
          <div className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] font-bold text-amber-700 dark:text-amber-300" data-testid="pub-tope-excedido">
            <TriangleAlert className="mr-1 inline h-3.5 w-3.5" />{t("pub.topeExcedido")}
            <label className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
              <input type="checkbox" checked={aceptaTope} onChange={(e) => setAceptaTope(e.target.checked)} data-testid="pub-acepta-tope" />
              {t("pub.aceptaTope")}
            </label>
          </div>
        )}

        {/* Qué sale y qué no sale del dispositivo */}
        <div className="mt-2.5 rounded-lg border border-border bg-card p-2.5" data-testid="pub-datos">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{t("pub.saleTitulo")}</p>
          <ul className="mt-1 grid gap-0.5 text-[11px] text-foreground/90">
            <li>· {t("pub.saleGeometria", String(prot.coords.length), String(ruta.coords.length))}</li>
            <li>· {t("pub.saleExtremos")}</li>
            <li>· {t("pub.saleMeta")}</li>
            <li>· {t("pub.saleDif")}</li>
            <li>· {t("pub.salePois", String(ruta.pois?.length ?? 0))}</li>
            <li>· {t("pub.saleElev")}</li>
          </ul>
          <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{t("pub.noSaleTitulo")}</p>
          <ul className="mt-1 grid gap-0.5 text-[11px] text-muted-foreground">
            <li>· {t("pub.noSaleOriginal")}</li>
            <li>· {t("pub.noSaleExtremos")}</li>
          </ul>
        </div>

        {/* Confirmación obligatoria */}
        <label className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-600/40 bg-emerald-600/10 px-2.5 py-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-200" data-testid="pub-revisada-wrap">
          <input type="checkbox" className="mt-0.5" checked={revisada} onChange={(e) => setRevisada(e.target.checked)} data-testid="pub-revisada" />
          {t("pub.revisada")}
        </label>

        <button
          onClick={publicar}
          disabled={!puedePublicar}
          className={`mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white ${puedePublicar ? "bg-emerald-600 hover:bg-emerald-500" : "bg-muted-foreground/40"}`}
          data-testid="pub-confirmar"
        >
          <Send className="mr-1 inline h-4 w-4" />{enviando ? t("pub.publicando") : t("pub.publicar")}
        </button>
        {resultado && <p className="mt-2 rounded-lg bg-card px-2.5 py-2 text-[11px] text-foreground" data-testid="pub-resultado">{resultado}</p>}
      </div>
    </div>
  );
}

// Tipo exportado para la integración del mapa (bbox del viewport no se
// usa aquí, pero la ficha pública del catálogo sí lo necesita).
export type { BboxMapa };
