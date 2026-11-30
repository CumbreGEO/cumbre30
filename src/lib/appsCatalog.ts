// ============================================================
// Catálogo de aplicaciones de Cumbre GEO - fuente única del sitio
// público (/geo). Agregar una app nueva = agregar un objeto a APPS:
// el carrusel, el modal de detalle y el acceso a planes se generan
// solos desde esta estructura.
//
// Fuentes de los datos reales:
//   · Versión:        src/lib/appVersion.ts (fuente única de la app)
//   · Textos:         download/play-store/ficha-play-store.md
//   · Capturas:       public/apps/cumbre30/ (las mismas de Play Store)
//   · Plan Pro:       /pro (página de venta existente, sin cambios)
// ============================================================

import { APP_VERSION, APP_VERSION_CODE } from "@/lib/appVersion";
import { CONTACT_EMAIL } from "@/lib/proConfig";

export type SeccionDetalle = { titulo: string; cuerpo: string };

export type ImagenApp = { src: string; alt: string };

export type AppCatalogo = {
  id: string;
  nombre: string;
  /** Ruta pública del ícono (vacío en apps aún no lanzadas). */
  icono: string;
  /** false → tarjeta "Próximamente" sin botones. */
  disponible: boolean;
  tagline: string;
  descripcionBreve: string;
  imagenes: ImagenApp[];
  /** null en apps sin versión pública aún. */
  version: string | null;
  versionCode: number | null;
  detalleCompleto: SeccionDetalle[];
  /** Botón de descarga APK: false → deshabilitado con nota. */
  apk: { disponible: boolean; url: string | null; nota: string };
  /** Ruta nombrada de los planes de la app (entry point externo).
   *  El botón "Ver planes" cambia de vista internamente sin recargar;
   *  la URL queda como referencia y para enlaces salientes. */
  planes: { publicado: boolean; url: string | null };
  /**
   * Accesos exclusivos de esta app (soporte y privacidad): se muestran
   * al final de su modal de detalle, con el mismo diseño del sitio.
   * Requeridos por Play Store por app; null en apps que aún no los tienen.
   * NO van en el footer del sitio: ahí solo vive la marca Cumbre GEO.
   */
  enlaces?: {
    contacto: string;
    privacidad: string;
    /** Términos y condiciones de uso (opcional: se muestra solo si existe). */
    terminos?: string;
    eliminarCuenta: string;
  } | null;
};

export const APPS: AppCatalogo[] = [
  {
    id: "cumbre30",
    nombre: "Cumbre30",
    icono: "/icons/icon-512.png",
    disponible: true,
    tagline: "Ciclocomputador integral: GPS, navegación, sensores, seguridad y estadísticas para toda modalidad.",
    descripcionBreve:
      "Cumbre30 es un ciclocomputador integral: registra tus pedaleos con GPS, te guía con navegación giro a giro, se conecta a tus sensores (cardio, velocidad y cadencia) y convierte tus rides en estadísticas. Elige tu modalidad — ruta, MTB, gravel, urbano o cicloturismo — y pedalea sin señal: todo funciona offline, incluidos los avisos informativos del Parque Metropolitano de Santiago, como el límite de 30 km/h.",
    imagenes: [
      { src: "/apps/cumbre30/01-ride.jpg", alt: "Pantalla Ride del ciclocomputador Cumbre30: velocidad, mapa en vivo, botón SOS y estadísticas del ride" },
      { src: "/apps/cumbre30/02-mapa.jpg", alt: "Mapa de Cumbre30 con búsqueda de direcciones y capas de rutas, senderos, accesos y puntos de interés" },
      { src: "/apps/cumbre30/03-perfil.jpg", alt: "Perfil de Cumbre30 con inicio de sesión y creación de cuenta para guardar tus rides y logros" },
    ],
    version: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    detalleCompleto: [
      {
        titulo: "Funciones principales",
        cuerpo:
          "• Ciclocomputador completo: velocidad actual y máxima, distancia, tiempo, desnivel acumulado y mapa en tiempo real.\n" +
          "• Modalidades de un toque: ruta, MTB, gravel, urbano o cicloturismo, con terreno declarable; el historial y las estadísticas se filtran por modalidad.\n" +
          "• Navegación giro a giro hacia cualquier destino y ruta proyectada: sigue un GPX o una ruta del catálogo con % de avance y aviso si sales del trazado.\n" +
          "• Búsqueda de ruta que considera tu modalidad en la ciudad: ciclovías (urbano), senderos (MTB) o calles tranquilas (cicloturismo).\n" +
          "• Sensores Bluetooth: cardio (HRM), velocidad de rueda y cadencia de pedales (CSC), con reconexión automática.\n" +
          "• Detección de caídas: si detecta un impacto fuerte te ofrece contactar emergencias, pedalees donde pedalees.\n" +
          "• Estadísticas que muestran tu progreso: últimos 30 días contra el periodo anterior, récords personales y evolución en las rutas que repites.\n" +
          "• Búsqueda de direcciones: la ruta llega hasta el destino exacto (pin).\n" +
          "• Rutas del catálogo con el acceso recomendado al parque: desde el oriente sube por Costanera Sur · Puente Centenario (~9 km), el camino más directo al cerro.\n" +
          "• Módulo Parquemet: límite 30 km/h con alertas de voz, pitidos y vibración dentro del parque, más zonas de riesgo, accesos y horarios.\n" +
          "• Desafíos por nivel (diarios, semanales y mensuales) con pines exclusivos para tu perfil.\n" +
          "• Perfil ciclista con arquetipo, 6 ejes y medidas de tus últimos 90 días: VAM, watts estimados, off-road y CO₂ evitado.\n" +
          "• Credencial digital de enrolamiento Parquemet con código QR.\n" +
          "• Historial de rides con trazado GPS, exportación en GPX y resumen para compartir.\n" +
          "• Detección de viaje en vehículo motorizado para que tus estadísticas reflejen solo tus pedaleos.\n" +
          "• App completa en español, inglés y portugués, con modo claro y oscuro.",
      },
      {
        titulo: "Requisitos y compatibilidad",
        cuerpo:
          "• Android 7.0 o superior.\n• No requiere datos móviles en el cerro: mapas, rutas, GPS y alertas funcionan 100% offline.\n• Tamaño de descarga aproximado: 53 MB.",
      },
      {
        titulo: "Permisos que usa y para qué",
        cuerpo:
          "• Ubicación (precisa): se usa mientras pedaleas, con servicio en primer plano y notificación visible; no se usa en segundo plano.\n• Notificaciones: para la notificación del ride activo y avisos de la app.\n• Vibración: para las alertas de la app, como el límite de 30 km/h del parque.\n• Evitar que el teléfono duerma: mantiene el registro del ride mientras lo usas.\n• Tus rides viven en tu teléfono; no se comparten con terceros.",
      },
      {
        titulo: "Por qué Cumbre30",
        // Propuesta de valor para el ciclista (sin historial de versiones:
        // lo que cambió release a release no es lo que la app ofrece).
        cuerpo:
          "• 100% offline en el cerro: mapas, rutas, GPS y alertas funcionan sin datos móviles.\n" +
          "• Tus rides viven en tu teléfono: no se comparten con terceros y puedes descargarlos (GPX) o borrarlos cuando quieras.\n" +
          "• El parque, como un módulo más: avisos de ingreso y cierre del Parque Metropolitano, credencial Parquemet y teléfono de emergencias 1466 integrado.\n" +
          "• Sin publicidad: nada que interrumpa tu pedaleo.\n" +
          "• Gratis para todo lo esencial, con Plan Pro opcional (temas de color y pantalla de ride personalizable).\n" +
          "• Actualizaciones constantes y soporte directo por correo.",
      },
    ],
    // APK directo: ACTIVO - descarga vía /api/apk, que redirige al APK de la
    // versión vigente en GitHub Releases (repo cumbre30/cumbre30). Cada tag
    // v* que se publica dispara el workflow build-apk.yml, que construye el
    // APK y crea el Release con dos assets: cumbre30-vX.Y.Z-codeN.apk y
    // cumbre30-latest.apk - el botón siempre sirve la última versión sin
    // tocar código. (Historia: antes apuntaba a Google Drive v1.8.7 code 33.)
    apk: {
      disponible: true,
      url: "/api/apk",
      nota: "",
    },
    planes: { publicado: true, url: "/cumbre30pro" },
    // Play exige estos accesos por app; viven al final del modal de
    // detalle de Cumbre30 (no en el footer del sitio).
    enlaces: {
      contacto: `mailto:${CONTACT_EMAIL}`,
      // Rutas por app (/geo/cumbre30/...) para diferenciar la información
      // entre apps de Cumbre GEO. La raíz (/privacidad, etc.) redirige a
      // estas en la web y sigue existiendo dentro del export del APK.
      privacidad: "/geo/cumbre30/privacidad",
      terminos: "/geo/cumbre30/terminos",
      eliminarCuenta: "/geo/cumbre30/eliminar-cuenta",
    },
  },
  {
    id: "proxima-app",
    nombre: "Próxima app",
    icono: "",
    disponible: false,
    tagline: "Estamos preparando la siguiente aplicación de Cumbre GEO.",
    descripcionBreve: "",
    imagenes: [],
    version: null,
    versionCode: null,
    detalleCompleto: [],
    apk: { disponible: false, url: null, nota: "" },
    planes: { publicado: false, url: null },
    enlaces: null,
  },
];

/** Busca una app del catálogo por id. */
export function getApp(id: string): AppCatalogo | undefined {
  return APPS.find((a) => a.id === id);
}
