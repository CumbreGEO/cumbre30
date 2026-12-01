// ============================================================
// Base cartográfica (v1.29.37, pedido del cliente: «debe ser el
// mismo para ambos, el de minimap»): TODAS las bases usan ya el
// MISMO estilo vectorial OpenFreeMap (positron día / dark noche,
// sin key) renderizado con MapLibre GL:
// · Minimapa web y APK nativo: MapLibre directo (v1.29.36).
// · Leaflet (mapa grande, navegación web y preview de publicación):
//   plugin oficial @maplibre/maplibre-gl-leaflet — el GL vive DENTRO
//   del mapa Leaflet y los overlays (parque, rutas, GPS) siguen
//   intactos encima (v1.29.37).
// El ráster CARTO light_all/dark_all queda como RESPALDO 1 y el
// OSM France de siempre como RESPALDO 2 por failover: «peor es
// quedarse sin mapa».
// ============================================================
import type { StyleSpecification } from "maplibre-gl";
import type { TileLayer as LeafletTileLayer, MaplibreGL } from "leaflet";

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

/** Atribución de la base vectorial OpenFreeMap (v1.29.37): el MISMO
 *  texto que pinta el minimapa MapLibre en su control de atribución
 *  («OpenFreeMap © OpenMapTiles Data from OpenStreetMap»). */
export const OFM_ATTR_HTML =
  '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; ' +
  '<a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">&copy; OpenMapTiles</a> &middot; Data from ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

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

/** Failover MapLibre GL (v1.29.37): N errores del mapa GL con el estilo
 *  ya cargado (tiles/recursos fallando en caliente) → avisa UNA única
 *  vez para que el llamador caiga al ráster CARTO. Si el estilo no
 *  descargó, fetchCachedStyle ya devuelve null y se cae directamente. */
export function conectaFailoverGL(layer: MaplibreGL, alFallar: () => void, maxErrores = 5): void {
  let n = 0;
  layer.getMaplibreMap().on("error", () => {
    if (n < 0) return; // ya avisamos
    n += 1;
    if (n >= maxErrores) {
      n = -1;
      alFallar();
    }
  });
}
