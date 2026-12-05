// ============================================================
// Configuración global única de MapLibre GL (v1.29.40).
// El bundler rompe la resolución automática del worker
// (import.meta.url), así que lo servimos nosotros:
// public/maplibre-gl-worker.mjs - mismo archivo incluido en el
// APK como asset. Importar ESTE módulo (side-effect) en cada
// componente que cree un mapa GL; la llamada es idempotente.
// ============================================================
import { setWorkerUrl } from "maplibre-gl";

setWorkerUrl("/maplibre-gl-worker.mjs?v=6.16.0");
