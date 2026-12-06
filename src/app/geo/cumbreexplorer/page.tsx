// ============================================================
// /geo/cumbreexplorer: página de la línea EXPLORACIÓN & CAFÉ.
// Presenta el ecosistema CumbreExplorer y destaca CafinderCL como
// su primer producto. Espejo de /geo/cumbredocs.
//   · Solo funcionalidades y alcance definidos por el producto:
//     nada de features inventadas ni integraciones prometidas.
//   · Estado real: web v2.25.1 en línea (cafindercl.cumbregeo.cl).
//     Sin planes ni pagos por ahora: no se muestran botones de compra.
//   · Estética: misma paleta corporativa del sitio (#geo-root),
//     acotada a #ce-root para no filtrarse al resto del sitio.
// ============================================================
import type { Metadata } from "next";
import CumbreExplorerSite from "@/components/CumbreExplorerSite";

export const metadata: Metadata = {
  // SEO propio de la línea: no compite con Cumbre30 ni con RAPIQO —
  // se centra en descubrimiento y cafeterías de especialidad.
  title: "CumbreExplorer · Cafeterías de especialidad | CumbreGeo",
  description:
    "CumbreExplorer es la línea de descubrimiento de CumbreGeo. Su primer producto es CafinderCL: mapa y guía de cafeterías de especialidad de Chile con reseñas, rankings verificados y rutas cafeteras, ya disponible en cafindercl.cumbregeo.cl.",
  alternates: { canonical: "/geo/cumbreexplorer" },
  openGraph: {
    title: "CumbreExplorer · Cafeterías de especialidad | CumbreGeo",
    description:
      "La línea de descubrimiento de CumbreGeo. CafinderCL, su primer producto: mapa y guía de cafeterías de especialidad de Chile con reseñas, rankings verificados y rutas cafeteras. Ya disponible en cafindercl.cumbregeo.cl.",
    url: "/geo/cumbreexplorer",
    siteName: "CumbreGeo",
    images: [{ url: "/og-cumbregeo.jpg", width: 1200, height: 630, alt: "CumbreExplorer por CumbreGeo" }],
    locale: "es_CL",
    type: "website",
  },
};

export default function CumbreExplorerPage() {
  return <CumbreExplorerSite />;
}
