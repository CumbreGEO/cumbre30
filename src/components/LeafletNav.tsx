"use client";

// ============================================================
// Lienzo de navegación con Leaflet (tiles RÁSTER) para el
// WebView del APK. El WebView del dispositivo no renderiza
// MapLibre (ni Native bajo el WebView, ni GL JS: WebGL caído),
// así que priorizamos funcionamiento: Leaflet clásico con
// <img> de OpenStreetMap - funciona en cualquier equipo.
//
// v1.12.9 - cámara estilo Waze:
//  · En navegación el mapa queda BLOQUEADO AL RUMBO de la ruta:
//    la dirección de avance apunta siempre hacia arriba (el
//    «norte» de la vista es el rumbo). En los giros ROTAN el
//    mapa y las tiles; el pin se mantiene fijo y centrado.
//  · Seguimiento pegado: recentra en cada fix con animación
//    continua (~duración del intervalo entre fixes), sin saltos.
//  · Brújula (v1.13.6): UN solo botón, el del minimapa, que fija
//    el modo por prop (camMode). El botón interno propio se eliminó:
//    rendía dos rombos superpuestos y el externo no movía el mapa.
//  · Pin: puck plano centrado sobre la posición (snapped a la
//    calzada por navSnap) con flecha al rumbo - la burbuja del
//    pin personal queda para el mapa grande; el puck no tapa
//    edificios ni veredas al norte de la posición.
//
// ROTACIÓN (v1.13.7): nativa vía plugin leaflet-rotate (setBearing).
// El wrapper CSS de v1.12.9 (transform + will-change + filter sobre
// un div al 150%) se eliminó: en el WebView del dispositivo giraba
// el rectángulo pero NO el mapa. El plugin rota los paneles internos
// de Leaflet: tiles, ruta y gestos quedan coherentes.
// v1.13.11: setBearing(-mapBearing) - convención MapLibre (cámara mira
// hacia B ⇒ mundo rota -B); leaflet-rotate rota +b: sin negar quedaba
// espejado (ruta horizontal, no vertical).
// v1.13.12: los markers viven en el leaflet-norotate-pane (billboard,
// NO giran con el mapa): la flecha del puck lleva rumboPin-mapBearing
// (en rumbo ⇒ ARRIBA) y la burbuja del destino va sin contra-rotación.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { cartoTileUrl, CARTO_SUBDOMAINS, CARTO_ATTR, OSM_FRANCE_URL } from "@/lib/baseMap";
import GlBaseLayer from "@/components/GlBaseLayer";
import { useTemaMapa } from "@/hooks/useTemaMapa";
import "leaflet/dist/leaflet.css";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
} from "react-leaflet";
// El orden IMPORTA: el setup pone L en la global ANTES de que el
// IIFE del plugin lo lea al evaluarse.
import "@/lib/leaflet-rotate-setup";
import "leaflet-rotate";
import type { LatLng } from "@/lib/park";
import { groupSegments, type NavRoute } from "@/lib/routing";
import { useCamaraRumbo, type ModoCamara } from "@/hooks/useCamaraRumbo";
import { DEFAULT_PIN } from "@/lib/pins";
import { flagIcon, userPinIcon } from "@/lib/mapIcons";

type Props = {
  position: LatLng | null;
  heading: number | null;
  track: LatLng[];
  accuracyM: number | null;
  onRoute: boolean;
  route: NavRoute | null;
  dest: { name: string; position: LatLng } | null;
  userPin?: string;
  locateTarget: LatLng | null;
  /** v1.13.6: modo de cámara impuesto por la brújula única del minimapa
   *  (RUMBO = mapa girado a la marcha, NORTE = fijo con la flecha girando).
   *  Antes cada lienzo tenía su propio botón y estado: dos rombos que se
   *  pisaban y el externo no afectaba al mapa. */
  camMode?: ModoCamara;
  /** Rumbo de cámara (mapBearing) para la aguja de la brújula externa. */
  onBearing?: (b: number) => void;
};

/** Seguimiento Waze: recentra en cada fix con animación continua
 *  (duración ≈ intervalo entre fixes → el pin queda «pegado» al
 *  centro, sin saltos). Si el usuario arrastró (modo norte) se
 *  pausa; lo reactiva el botón localizarme. */
function Follow({
  position,
  onRoute,
  locateTarget,
  modo,
}: {
  position: LatLng | null;
  onRoute: boolean;
  locateTarget: LatLng | null;
  modo: ModoCamara;
}) {
  const map = useMap();
  const skip = useRef(false);
  const zoomedOnce = useRef(false);
  const navZoomRef = useRef(false);

  useEffect(() => {
    const onDrag = () => { skip.current = true; };
    map.on("dragstart", onDrag);
    return () => { map.off("dragstart", onDrag); };
  }, [map]);

  // En modo «rumbo» el arrastre queda deshabilitado (la vista es de
  // navegación); en «norte» se puede explorar con el dedo.
  useEffect(() => {
    if (modo === "rumbo") {
      map.dragging.disable();
      skip.current = false;
    } else {
      map.dragging.enable();
    }
  }, [modo, map]);

  useEffect(() => {
    if (!position || skip.current) return;
    let zoom: number;
    if (!zoomedOnce.current) {
      zoom = onRoute ? 17 : 16; // primer fix: acercar según modo
      zoomedOnce.current = true;
    } else if (onRoute && !navZoomRef.current) {
      zoom = 17; // arrancó la navegación: más cerca de la calzada
      navZoomRef.current = true;
    } else {
      zoom = map.getZoom(); // respetar el zoom del ciclista
    }
    // v1.13.8: en RUMBO el recentrado es SECO (sin paneo animado): el
    // pin queda CLAVADO al centro fix a fix y el mapa se mueve bajo él
    // (Waze real). La animación de 0.9 s dejaba al pin «flotando» lejos
    // del centro entre fixes - se veía moverse o salir del cuadro.
    if (modo === "rumbo") {
      map.setView([position.lat, position.lon], zoom, { animate: false });
    } else {
      map.setView([position.lat, position.lon], zoom, {
        animate: true,
        duration: 0.9, // ≈ intervalo entre fixes (1 Hz): paneo continuo
        easeLinearity: 1,
      });
    }
  }, [position, onRoute, modo, map]);

  useEffect(() => {
    if (!locateTarget) return;
    skip.current = false;
    map.flyTo([locateTarget.lat, locateTarget.lon], Math.max(map.getZoom(), 16), { duration: 0.8 });
  }, [locateTarget, map]);

  return null;
}

/** v1.13.8: Leaflet solo escucha el resize de la VENTANA; si el
 *  contenedor del minimapa cambia de tamaño por otra vía (temas Pro,
 *  rotación del teléfono), el mapa queda con el tamaño interno viejo:
 *  el centro matemático se desplaza del centro visible y el pin sale
 *  del cuadro. ResizeObserver → invalidateSize (mantiene el centro). */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Rotación del mapa (v1.13.7): aplica mapBearing con setBearing del
 *  plugin - rotación NATIVA de Leaflet (paneles internos), no CSS de
 *  un wrapper. El hook ya cuantiza el estado a pasos grandes; el
 *  guard de delta evita setBearing redundantes entre renders.
 *  v1.13.11 CONVENCIÓN: el hook entrega el bearing con semántica
 *  MapLibre (la cámara MIRA hacia mapBearing: el mundo rota -B y la
 *  dirección B queda ARRIBA, como en NavCanvas web - por eso en la web
 *  el rumbo quedó bien). leaflet-rotate setBearing(b) rota el contenido
 *  del mapa +b horario: aplicar B directo ESPEJABA la cámara del APK -
 *  la ruta quedaba horizontal (no vertical) y el pin a cualquier lado
 *  (verificado in-vivo: una línea al este con setBearing(90) pintaba el
 *  este hacia ABAJO). Negando el bearing, Leaflet replica exactamente
 *  la cámara de la web; aguja (rotate -B), burbuja (rotate +B) y puck
 *  (svg rotate(rumboPin)) ya asumían esta convención y quedan
 *  coherentes. */
function Bearing({ mapBearing }: { mapBearing: number }) {
  const map = useMap();
  useEffect(() => {
    const target = -mapBearing;
    const d = ((target - map.getBearing() + 540) % 360) - 180;
    if (Math.abs(d) < 0.5) return;
    map.setBearing(target);
  }, [map, mapBearing]);
  return null;
}

export default function LeafletNav({
  position,
  heading,
  track,
  accuracyM,
  onRoute,
  route,
  dest,
  userPin,
  locateTarget,
  camMode,
  onBearing,
}: Props) {
  // v1.29.37 (pedido del cliente: «debe ser el mismo para ambos, el
  // de minimap»): base MapLibre GL con el MISMO estilo OpenFreeMap
  // del minimapa; si OpenFreeMap falla, baseRaster=true y cae al
  // ráster CARTO de respaldo (y de ahí a OSM France).
  const dark = useTemaMapa();
  const [baseRaster, setBaseRaster] = useState(false);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const tileErrRef = useRef(0);
  const failoverRef = useRef(false);
  const center = position ?? { lat: -33.408, lon: -70.636 };
  // Cámara Waze compartida (hook v1.12.10): rumbo bloqueado mientras hay
  // navegación O rumbo GPS conocido - la ruta se ve recta y el pin queda
  // fijo al centro; norte arriba cuando todo está en reposo (exploración).
  // v1.13.6: el MODO lo fija la brújula única del minimapa (modoForzado);
  // el hook calcula el bearing dentro de cada modo: v1.13.10 en RUMBO
  // manda el rumbo de la RUTA (el trazado queda hacia arriba, pedido del
  // cliente) y el course GPS es respaldo; norte = 0 fijo.
  const { modo, mapBearing, routeBearing } = useCamaraRumbo({
    activa: onRoute || heading !== null,
    heading,
    route: onRoute ? route : null,
    position,
    modoForzado: camMode,
  });
  // La aguja de la brújula externa apunta hacia donde queda el norte en
  // pantalla (mismo canal que NavCanvas): el hook ya cuantiza a pasos
  // grandes, así que esto no introduce re-renders extra.
  useEffect(() => {
    onBearing?.(mapBearing);
  }, [mapBearing, onBearing]);
  // v1.13.10: la flecha del puck apunta al rumbo de la RUTA si la hay -
  // el mismo rumbo que lleva la cámara: en modo rumbo se ve hacia ARRIBA
  // y en norte apunta hacia donde corre la ruta sobre el mapa norte-
  // arriba. Course GPS sólo sin ruta (ride libre). Antes heading ganaba
  // siempre y en el APK la flecha «apuntaba a cualquier lado» (course
  // viejo/basura con el ciclista parado).
  const rumboPin = routeBearing ?? heading ?? (modo === "rumbo" ? mapBearing : null);

  // Segmentos de la ruta (v1.13.1): memoizados fuera del render para que
  // los ticks de brújula no recalculen groupSegments sobre cientos de
  // vértices (era el grueso del retraso del minimapa en el APK).
  const segments = useMemo(
    () => (onRoute && route && route.coords.length > 1 ? groupSegments(route.coords, route.flags, 0, route.coords.length - 2) : []),
    [onRoute, route]
  );

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: "#09090b" }}>
      {/* Contenedor SOBREDIMENSIONADO (150%): margen de tiles para que
          las esquinas no queden vacías cuando el mapa rota vía plugin
          (<Bearing/>). SIN transform CSS - la rotación del wrapper de
          v1.12.9/v1.13.1 giraba el rectángulo pero no el mapa en el
          WebView del dispositivo, y el filter de v1.13.3 era el otro
          sospechoso de romper la composición. */}
      <div
        style={{
          position: "absolute",
          left: "-25%",
          top: "-25%",
          width: "150%",
          height: "150%",
        }}
      >
        <MapContainer
          center={[center.lat, center.lon]}
          zoom={16}
          zoomControl={false}
          // v1.13.7: rotación nativa del mapa (plugin leaflet-rotate).
          // Sin control flotante ni gesto de dos dedos: el rumbo lo fija
          // la brújula única del minimapa.
          rotate
          bearing={0}
          rotateControl={false}
          touchRotate={false}
          // v1.13.1: SIN control de atribución de Leaflet - vivía dentro
          // del wrapper rotado y al girar la cámara salía del viewport
          // («se pierde la etiqueta de OSM», queja del cliente). La
          // atribución exigida por la ODbL ahora es una capa FIJA fuera
          // (abajo a la derecha), igual en web y APK.
          attributionControl={false}
          className="h-full w-full"
          style={{ background: "#09090b" }}
        >
          {baseRaster ? (
            <TileLayer
              ref={baseLayerRef}
              // Respaldo (v1.29.37): ráster CARTO solo si OpenFreeMap
              // falló; después OSM France tras 8 errores de tile.
              eventHandlers={{
                tileerror: () => {
                  const layer = baseLayerRef.current;
                  if (!layer) return;
                  tileErrRef.current += 1;
                  if (!failoverRef.current && tileErrRef.current >= 8) {
                    failoverRef.current = true;
                    layer.setUrl(OSM_FRANCE_URL);
                  }
                },
              }}
              url={cartoTileUrl(dark)}
              subdomains={CARTO_SUBDOMAINS}
              attribution={CARTO_ATTR}
              maxZoom={19}
            />
          ) : (
            // v1.29.37: MapLibre GL con el MISMO estilo vectorial
            // OpenFreeMap (positron/dark) del minimapa web y del APK.
            <GlBaseLayer dark={dark} onFallback={() => setBaseRaster(true)} />
          )}

          {/* Ruta activa: casing oscuro + segmentos por condición.
              Memoizado (v1.13.1): antes se recalculaba groupSegments en
              cada tick de brújula y el APK se arrastraba. */}
          {onRoute && route && route.coords.length > 1 && (
            <>
              <Polyline
                positions={route.coords.map((p) => [p.lat, p.lon] as [number, number])}
                pathOptions={{ color: "#05070a", weight: 10, opacity: 0.8 }}
                interactive={false}
              />
              {segments.map((g, i) => (
                <Polyline
                  key={`seg-${i}`}
                  positions={g.coords.map((p) => [p.lat, p.lon] as [number, number])}
                  pathOptions={{
                    color: g.ciclovia ? "#a855f7" : "#f4f4f5",
                    weight: g.ciclovia ? 6.5 : 5.5,
                    opacity: 0.98,
                    lineCap: "round",
                    lineJoin: "round",
                  }}
                  interactive={false}
                />
              ))}
              <CircleMarker
                center={[route.coords[0].lat, route.coords[0].lon]}
                radius={6}
                pathOptions={{ color: "#fafafa", weight: 2.5, fillColor: "#22c55e", fillOpacity: 1 }}
                interactive={false}
              />
            </>
          )}

          {/* Destino - v1.13.12: flagIcon(0): el marker vive en el
              leaflet-norotate-pane (billboard, no gira con el mapa), así
              que la burbuja NO necesita contra-rotación para verse derecha
              (la +mapBearing legacy la inclinaba cuando la cámara giraba). */}
          {dest && <Marker position={[dest.position.lat, dest.position.lon]} icon={flagIcon(0)} interactive={false} />}

          {/* Recorrido del ride */}
          {track.length > 1 && (
            <Polyline positions={track.map((p) => [p.lat, p.lon])} pathOptions={{ color: "#a3e635", weight: 4, opacity: 0.9 }} interactive={false} />
          )}

          {/* Posición actual: círculo de precisión + puck centrado.
              En navegación: puck PLANO (flecha al rumbo, anclado al
              centro de la posición - no flota sobre edificios como la
              burbuja, cuya punta dejaba el cuerpo ~25 m al norte).
              Fuera de navegación: pin personal elegido. */}
          {position && (
            <>
              {accuracyM !== null && accuracyM < 100 && (
                <Circle
                  center={[position.lat, position.lon]}
                  radius={accuracyM}
                  pathOptions={{ color: "#ffffff", weight: 1, fillColor: "#ffffff", fillOpacity: 0.08 }}
                  interactive={false}
                />
              )}
              <Marker
                position={[position.lat, position.lon]}
                icon={userPinIcon(onRoute ? DEFAULT_PIN : userPin ?? DEFAULT_PIN, rumboPin, mapBearing)}
                zIndexOffset={500}
              />
            </>
          )}

          <Follow position={position} onRoute={onRoute} locateTarget={locateTarget} modo={modo} />
          <AutoResize />
          <Bearing mapBearing={mapBearing} />
        </MapContainer>
      </div>

      {/* Atribución OSM (v1.13.1): FIJA fuera del wrapper rotado - la
          licencia ODbL exige visible siempre, girada o no. Misma
          posición que la web (esquina inferior derecha del mapa). */}
      <div
        className="absolute bottom-0 right-0 z-[800] rounded-tl-md bg-white/85 px-1.5 py-0.5 text-[9px] leading-tight text-zinc-800 dark:bg-zinc-900/85 dark:text-zinc-300"
        style={{ pointerEvents: "none" }}
      >
        {baseRaster ? (
          <>
            &copy;{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ pointerEvents: "auto" }}
            >
              OpenStreetMap
            </a>{" "}
            contributors ·{" "}
            <a
              href="https://carto.com/attributions"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ pointerEvents: "auto" }}
            >
              CARTO
            </a>
          </>
        ) : (
          // v1.29.37: la misma atribución del minimapa («OpenFreeMap
          // © OpenMapTiles Data from OpenStreetMap»).
          <>
            <a
              href="https://openfreemap.org/"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ pointerEvents: "auto" }}
            >
              OpenFreeMap
            </a>{" "}
            &copy;{" "}
            <a
              href="https://openmaptiles.org/"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ pointerEvents: "auto" }}
            >
              OpenMapTiles
            </a>{" "}
            · Data from{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ pointerEvents: "auto" }}
            >
              OpenStreetMap
            </a>
          </>
        )}
        {" "}·{" "}
        <a
          href="https://opendatacommons.org/licenses/odbl/1-0/"
          target="_blank"
          rel="noreferrer"
          className="underline"
          style={{ pointerEvents: "auto" }}
        >
          ODbL
        </a>
      </div>
    </div>
  );
}
