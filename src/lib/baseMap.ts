// ============================================================
// Base cartográfica (v1.29.40, cartografía unificada): TODAS las
// bases usan el MISMO estilo vectorial OpenFreeMap (positron día /
// dark noche, sin key) renderizado con MapLibre GL en web y en el
// APK. El ráster OSM France queda como RESPALDO del failover y el
// OSM estándar como RESPALDO 2: «peor es quedarse sin mapa».
// (Leaflet y el plugin gl-leaflet quedaron fuera con la unificación.)
// ============================================================
import type { StyleSpecification } from "maplibre-gl";

/** Estilos vectoriales OpenFreeMap (verificados: HTTP 200, style v8). */
export const OFM_POSITRON_URL = "https://tiles.openfreemap.org/styles/positron";
export const OFM_DARK_URL = "https://tiles.openfreemap.org/styles/dark";
export const ofmStyleUrl = (dark: boolean) => (dark ? OFM_DARK_URL : OFM_POSITRON_URL);

/** Atribución de la base vectorial OpenFreeMap: el MISMO
 *  texto que pinta el minimapa MapLibre en su control de atribución
 *  («OpenFreeMap © OpenMapTiles Data from OpenStreetMap»). */
export const OFM_ATTR_HTML =
  '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; ' +
  '<a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">&copy; OpenMapTiles</a> &middot; Data from ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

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
