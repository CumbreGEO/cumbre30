"use client";

// ============================================================
// v1.29.37 (pedido del cliente: «MapView dice CARTO, debe ser el
// mismo para ambos, el de minimap»): capa base MapLibre GL con el
// MISMO estilo vectorial OpenFreeMap del minimapa (positron/dark),
// renderizada DENTRO del mapa Leaflet con el plugin oficial
// @maplibre/maplibre-gl-leaflet. Los overlays Leaflet (parque,
// riesgo, porteras, rutas, marcadores, GPS) no se tocan: siguen
// viviendo encima del canvas GL.
// Sin estilo (sin red y sin caché) o con errores repetidos del GL
// → avisa al padre para caer al ráster CARTO (peor es quedarse
// sin mapa).
// ============================================================

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { MaplibreGL } from "leaflet";
import "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import { conectaFailoverGL, fetchCachedStyle } from "@/lib/baseMap";

export default function GlBaseLayer({ dark, onFallback }: { dark: boolean; onFallback: () => void }) {
  const map = useMap();
  const fallbackRef = useRef(onFallback);
  fallbackRef.current = onFallback;

  useEffect(() => {
    let alive = true;
    let gl: MaplibreGL | null = null;
    (async () => {
      const style = await fetchCachedStyle(dark);
      if (!alive) return;
      if (!style) {
        fallbackRef.current();
        return;
      }
      gl = L.maplibreGL({ style });
      gl.addTo(map);
      conectaFailoverGL(gl, () => {
        if (alive) fallbackRef.current();
      });
    })();
    return () => {
      alive = false;
      gl?.remove();
    };
  }, [map, dark]);

  return null;
}
