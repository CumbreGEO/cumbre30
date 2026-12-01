// ============================================================
// Base cartográfica (v1.29.35, pedido del cliente): estilo
// Positron de día y Dark de noche.
// · MapLibre (minimapa web y APK nativo): estilos vectoriales
//   OpenFreeMap, sin key (positron / dark) + OSM como datos.
// · Leaflet (mapa grande, navegación web/APK y preview de
//   publicación): equivalente ráster CARTO (light_all /
//   dark_all), el mismo diseño Positron.
// El ráster OSM France de siempre (v1.12.14b) queda como
// RESPALDO por failover: «peor es quedarse sin mapa».
// ============================================================
import type { StyleSpecification } from "maplibre-gl";
import type { TileLayer as LeafletTileLayer } from "leaflet";

/** Estilos vectoriales OpenFreeMap (verificados: HTTP 200, style v8). */
export const OFM_POSITRON_URL = "https://tiles.openfreemap.org/styles/positron";
export const OFM_DARK_URL = "https://tiles.openfreemap.org/styles/dark";
export const ofmStyleUrl = (dark: boolean) => (dark ? OFM_DARK_URL : OFM_POSITRON_URL);

/** Ráster CARTO para Leaflet: mismo diseño Positron/Dark. {r} = @2x en retina. */
export const cartoTileUrl = (dark: boolean) =>
  dark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
export const CARTO_SUBDOMAINS = "abcd";
export const CARTO_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** Respaldo ráster OSM France (la base hasta v1.29.34). */
export const OSM_FRANCE_URL = "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png";
export const OSM_FRANCE_SUBDOMAINS = "abc";
export const OSM_FRANCE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>';

const CACHE_KEY = (dark: boolean) => `c30-ofm-style-${dark ? "dark" : "positron"}`;

/** Tema inicial leído del MISMO storage que next-themes
 *  ("cumbre30-theme", defaultTheme="dark" en ThemeProvider.tsx). Permite
 *  que los mapas elijan su base en el primer render sin esperar la
 *  hidratación. Solo-cliente: fuera de window devuelve el default. */
export function temaInicialDark(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return (localStorage.getItem("cumbre30-theme") ?? "dark") !== "light";
  } catch {
    return true;
  }
}

/** Descarga el JSON de estilo OpenFreeMap y lo cachea en localStorage.
 *  Sin red usa la última copia cacheada; sin red y sin caché devuelve
 *  null y el llamador cae al ráster OSM France (navStyle). */
export async function fetchCachedStyle(dark: boolean): Promise<StyleSpecification | null> {
  try {
    const r = await fetch(ofmStyleUrl(dark));
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = (await r.json()) as StyleSpecification;
    try {
      localStorage.setItem(CACHE_KEY(dark), JSON.stringify(json));
    } catch {
      /* cuota llena: seguimos sin caché */
    }
    return json;
  } catch {
    try {
      const raw = localStorage.getItem(CACHE_KEY(dark));
      return raw ? (JSON.parse(raw) as StyleSpecification) : null;
    } catch {
      return null;
    }
  }
}

/** Failover Leaflet: N errores de tile → cambia UNA única vez a OSM
 *  France. Prioriza funcionamiento (v1.3.2: peor es quedarse sin mapa). */
export function conectaFailoverTiles(layer: LeafletTileLayer, maxErrores = 8): void {
  let n = 0;
  layer.on("tileerror", () => {
    if (n < 0) return; // ya cambiamos
    n += 1;
    if (n >= maxErrores) {
      layer.setUrl(OSM_FRANCE_URL);
      n = -1;
    }
  });
}
