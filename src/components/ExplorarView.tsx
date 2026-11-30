"use client";

// ============================================================
// ExplorarView - rediseño de la pestaña Explorar (mockup del
// cliente, 2026-11-21): «Rutas, segmentos y comunidad» es el
// protagonista y el MAPA pasa a ser una subsección más («Explorar
// mapa»), dejando de ser la pantalla entera.
//
//   · Hero + conmutador grande: Rutas y segmentos · Comunidad.
//   · Rutas: Mis rutas · Mis segmentos (trazados propios; los
//     oficiales del cerro viven solo en Estadísticas → Pro,
//     decisión del cliente 2026-11-22) · Explorar mapa · Crear ·
//     Guardados.
//   · Comunidad: Descubrir · Rutas compartidas · Experiencias ·
//     Siguiendo · Mi aporte.
//
// Todo cuelga de lo ya construido — sin duplicar lógica:
//   · Biblioteca (rutasStore) y su overlay completo siguen viviendo
//     en MapView; el módulo la abre con órdenes y la sección que
//     corresponde (tabInicial).
//   · Trazados del usuario (trazasUsuario), catálogo público
//     (rutasApi), amigos y el mapa completo con todas sus
//     herramientas (búsqueda, capas, avisos, editor, trazados).
// Las acciones cruzan secciones con un bus de órdenes puntual
// (OrdenExplorar): el mapa se monta al entrar a «Explorar mapa» y
// aplica la orden una sola vez.
// Experiencias: la app registra la experiencia al cerrar un ride
// con ruta proyectada (fase F §6/§8); aún no hay muro público, así
// que la sección muestra un estado honesto con el CTA al catálogo.
// ============================================================

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  Bookmark,
  Compass,
  Heart,
  Map as MapIcon,
  MessagesSquare,
  Navigation,
  PencilRuler,
  Route,
  Share2,
  Trash2,
  Upload,
  Users,
} from "lucide-react";

import { rutasStore, type RutaV2 } from "@/lib/rutasStore";
import { useTrazas, removeTraza, type TrazaGuardada } from "@/lib/trazasUsuario";
import { catalogoRutas, misFavoritas, muroExperiencias, misExperiencias, FILTROS_MURO_VACIOS, type RutaFavorita, type RutaPublica, type ExperienciaMuro, type MuroExperiencias, type MisExperiencias, type FiltrosMuro } from "@/lib/rutasApi";
import { CONDICIONES } from "@/components/ComunidadTab";
import { useMe } from "@/hooks/useMe";
import { useProLicense } from "@/lib/proLicense";
import { buildRutaGpxBlob } from "@/lib/gpx";
import { buildExperienciaImage, sharePngBlob } from "@/lib/shareAdn";
import { chequearNovedadesMuro, marcarMuroVisto } from "@/lib/novedadesMuro";
import { PARK_POLYGON } from "@/lib/park";
import { ETIQUETAS_DIFICULTAD, type Dificultad } from "@/lib/dificultad";
import CatalogoTab from "@/components/CatalogoTab";
import { AmigosTab } from "@/components/AmigosTab";
import type { MapViewProps, OrdenExplorar } from "@/components/MapView";
import { t, ttsLocale, useLang } from "@/lib/i18n";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center bg-card text-sm text-muted-foreground">
      {t("pg.cargandoMapa")}
    </div>
  ),
});

/** Subsecciones del módulo (conmutador + subnavs del mockup). */
export type ExplorarSub =
  | "rutas"
  | "segmentos"
  | "mapa"
  | "crear"
  | "guardados"
  | "descubrir"
  | "compartidas"
  | "experiencias"
  | "siguiendo"
  | "aporte";

type Seccion = "rutas" | "comunidad";

/** Snapshot de servidor ESTABLE (patrón BibliotecaRutas): un literal
 *  nuevo por llamada de getServerSnapshot dispara el aviso de
 *  useSyncExternalStore y una hidratación inestable. */
const SERVIDOR_VACIO: RutaV2[] = [];

/** Bbox del parque para «Rutas que podrían gustarte»: el catálogo es
 *  geográfico y la app vive alrededor del Parque Metropolitano. */
function bboxParque(): { n: number; s: number; e: number; o: number } {
  let n = -90;
  let s = 90;
  let e = -180;
  let o = 180;
  for (const p of PARK_POLYGON) {
    n = Math.max(n, p.lat);
    s = Math.min(s, p.lat);
    e = Math.max(e, p.lon);
    o = Math.min(o, p.lon);
  }
  return { n, s, e, o };
}

const difEtiqueta = (n: number): string => {
  const d = Math.min(5, Math.max(1, Math.round(n))) as Dificultad;
  return ETIQUETAS_DIFICULTAD[d];
};

function ExplorarView({
  sub,
  onSub,
  onGoHistorial,
  invitado,
  ...mapProps
}: Omit<MapViewProps, "orden"> & {
  sub: ExplorarSub;
  onSub: (s: ExplorarSub) => void;
  /** «Desde una actividad»: hoy el camino real es un trazado guardado
   *  (mapa → Mis trazados → Crear ruta). El Historial queda a un
   *  toque para revisar los rides que ya terminaron. */
  onGoHistorial?: () => void;
  /** Invitación de amigo (/geo?agregar=usuario): prellena el campo de
   *  AmigosTab en «Siguiendo» — única sede del módulo desde 2026-11-22. */
  invitado?: string | null;
}) {
  useLang();
  // Conmutador grande. La invitación por enlace (/geo?agregar=usuario)
  // abre Comunidad → Siguiendo: si llega `invitado`, el conmutador
  // arranca en «comunidad» (con el sub solo quedaría un área vacía).
  const [seccion, setSeccion] = useState<Seccion>(invitado ? "comunidad" : "rutas");
  // Segmentos (cliente 2026-11-22): sin categorías — solo «Mías», los
  // trazados propios del ciclista. Los 7 oficiales del cerro se listan
  // únicamente en Estadísticas → Pro (única sede del cronometraje).
  // Bus de órdenes hacia el mapa embebido: un contador por orden y el
  // objeto completo en estado; MapView aplica cada n una sola vez.
  const [orden, setOrden] = useState<OrdenExplorar | undefined>(undefined);
  const ordenNRef = useRef(0);
  const enviar = useCallback((o: Omit<OrdenExplorar, "n">) => {
    ordenNRef.current += 1;
    setOrden({ ...o, n: ordenNRef.current });
  }, []);
  /** Navegar al mapa SIN orden (limpia la anterior: al remontarse el
   *  mapa no debe repetir «trazar ruta» de hace tres clics). */
  const irAlMapa = useCallback(() => {
    setOrden(undefined);
    onSub("mapa");
  }, [onSub]);
  const mapaConOrden = useCallback(
    (o: Omit<OrdenExplorar, "n">) => {
      onSub("mapa");
      enviar(o);
    },
    [onSub, enviar]
  );

  // ----------------------------------------------------------------
  // Datos reales: biblioteca local + trazados + favoritas + catálogo
  // ----------------------------------------------------------------
  const rutas = useSyncExternalStore(rutasStore.subscribe, () => rutasStore.get(), () => SERVIDOR_VACIO);
  const trazas = useTrazas();
  const { me } = useMe();
  const { pro } = useProLicense();
  const userEmail = me?.user.email ?? null;
  const [favoritas, setFavoritas] = useState<RutaFavorita[] | null>(null);
  const [destacadas, setDestacadas] = useState<RutaPublica[] | null>(null);
  const [destacadasNota, setDestacadasNota] = useState(false);
  // Muro de experiencias (2026-11-21): feed real de la comunidad.
  const [muro, setMuro] = useState<MuroExperiencias | null>(null);
  // UX-4 (v1.29.33): rutas PUBLICADAS del servidor. El conteo y la
  // lista de «Mis rutas» mostraban 00 aunque el ciclista tuviera
  // publicaciones, porque solo se miraba el store local del dispositivo
  // (borradores del editor). El servidor es la verdad para publicadas.
  const [publicadasServidor, setPublicadasServidor] = useState<RutaServidor[] | null>(null);
  // Filtros del muro (propuesta Pro): controlarlos sin plan abre el
  // modal Pro; el feed se reconsulta con cada cambio aplicado.
  const [filtros, setFiltros] = useState<FiltrosMuro>(FILTROS_MURO_VACIOS);
  const filtrosActivos = filtros.condiciones.length > 0 || filtros.desde !== "" || filtros.hasta !== "" || filtros.amigos;
  /** Free → modal Pro (no toca el estado); Pro → toggle honesto. */
  const gateFiltros = (): boolean => {
    if (!pro.active) {
      mapProps.onProLocked?.("muro");
      return true;
    }
    return false;
  };
  // Mis experiencias (propuesta Pro): solo se consultan con plan Pro
  // activo — el panel completo del aporte es beneficio Pro.
  const [mias, setMias] = useState<MisExperiencias | null>(null);
  useEffect(() => {
    let alive = true;
    const ir = async () => {
      if (!userEmail || !pro.active) {
        if (alive) setMias(null);
        return;
      }
      const r = await misExperiencias();
      if (alive) setMias(r.ok && r.mias ? r.mias : { experiencias: [], total: 0, rutasCubiertas: 0 });
    };
    const id = setTimeout(() => void ir(), 0);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [userEmail, pro.active]);
  // Novedades del muro en mis rutas guardadas (propuesta Pro): el
  // contador se cierra cuando el usuario entra a la subsección.
  const [nuevas, setNuevas] = useState(0);
  useEffect(() => {
    // Diferido al siguiente tick (patrón del módulo: el efecto no
    // marca estado de forma síncrona).
    const id = setTimeout(() => {
      if (!userEmail || !pro.active) {
        setNuevas(0);
        return;
      }
      void chequearNovedadesMuro().then((n) => setNuevas(n));
    }, 0);
    return () => clearTimeout(id);
  }, [userEmail, pro.active]);
  // Favoritas y destacadas son LECTURAS CON SESIÓN: sin cuenta no se
  // golpea el servidor (evita 401 ruidosos de invitados); el estado
  // honesto es la lista vacía. El catálogo inline de «Rutas
  // compartidas» (CatalogoTab) mantiene su comportamiento propio.
  useEffect(() => {
    let alive = true;
    const ir = async () => {
      if (!userEmail) {
        if (alive) {
          setFavoritas([]);
          setDestacadas([]);
          setDestacadasNota(true);
        }
        return;
      }
      const f = await misFavoritas();
      if (alive) setFavoritas(f.ok && f.favoritas ? f.favoritas : []);
      const c = await catalogoRutas({ ...bboxParque(), take: 6 });
      if (!alive) return;
      if (c.ok && c.routes.length > 0) {
        setDestacadas(c.routes);
        setDestacadasNota(false);
      } else {
        setDestacadas([]);
        setDestacadasNota(true);
      }
    };
    const id = setTimeout(() => void ir(), 0);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [userEmail]);

  // Muro de experiencias: lectura CON SESIÓN, igual que favoritas —
  // sin cuenta no se golpea el servidor (política de invitado, sin
  // 401) y el estado honesto es el muro vacío. Se reconsulta cuando
  // cambian los filtros aplicados (propuesta Pro, Grupo B).
  useEffect(() => {
    let alive = true;
    const ir = async () => {
      if (!userEmail) {
        if (alive) setMuro({ experiencias: [], total: 0, ciclistas: 0 });
        return;
      }
      const m = await muroExperiencias(30, filtros);
      if (alive) setMuro(m.ok && m.muro ? m.muro : { experiencias: [], total: 0, ciclistas: 0 });
    };
    const id = setTimeout(() => void ir(), 0);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [userEmail, filtros]);

  const listaPublicadas = rutas.filter((r) => r.serverId);
  const listaBorradores = rutas.filter((r) => r.status === "borrador");
  const trazasSegmento = trazas.filter((tz) => tz.kind === "segmento");

  // UX-4: GET /api/routes lista las rutas del propio usuario
  // (ownerId=me — route.ts:49). Sin sesión no se consulta (misma
  // política de invitado que el muro: sin 401). Si falla la red, el
  // conteo cae al store local como respaldo honesto.
  useEffect(() => {
    let alive = true;
    const ir = async () => {
      if (!userEmail) {
        if (alive) setPublicadasServidor(null);
        return;
      }
      try {
        const r = await fetch("/api/routes", { credentials: "include" });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { routes?: RutaServidor[] };
        if (alive) setPublicadasServidor(d.routes ?? []);
      } catch {
        if (alive) setPublicadasServidor(null);
      }
    };
    const id = setTimeout(() => void ir(), 0);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [userEmail]);

  /** Descarga el GPX de una ruta local (mismo patrón que la ficha). */
  const descargarGpx = (r: RutaV2): void => {
    const slug = (r.nombre || "ruta-cumbre30").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "ruta-cumbre30";
    const blob = buildRutaGpxBlob({ nombre: r.nombre, descripcion: r.descripcion, coords: r.coords, eleM: r.eleM });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.gpx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /** Exportación legible del historial propio (propuesta Pro, Grupo D):
   *  CSV con comillas escapadas — Excel/LibreOffice/Numbers lo abren
   *  sin drama. Solo vive en el panel Pro del aporte. */
  const exportarMiasCsv = (datos: MisExperiencias): void => {
    const celdaCsv = (s: string): string => `"${s.replace(/"/g, '""')}"`;
    const filas = [["fecha", "ruta", "km", "condiciones", "comentario"].join(",")];
    for (const x of datos.experiencias) {
      filas.push([
        celdaCsv(x.fechaRealizacion),
        celdaCsv(x.ruta.nombre),
        String(x.ruta.distKm).replace(".", ","),
        celdaCsv(x.condiciones.join("; ")),
        celdaCsv(x.comentario ?? ""),
      ].join(","));
    }
    const blob = new Blob([`\uFEFF${filas.join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mis-experiencias-cumbre30.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const seccionRutas: { id: ExplorarSub; label: string }[] = [
    { id: "rutas", label: t("ex.tabRutas") },
    { id: "segmentos", label: t("ex.tabSegmentos") },
    { id: "mapa", label: t("ex.tabMapa") },
    { id: "crear", label: t("ex.tabCrear") },
    { id: "guardados", label: t("ex.tabGuardados") },
  ];
  const seccionComunidad: { id: ExplorarSub; label: string }[] = [
    { id: "descubrir", label: t("ex.tabDescubrir") },
    { id: "compartidas", label: t("ex.tabCompartidas") },
    { id: "experiencias", label: t("ex.tabExperiencias") },
    { id: "siguiendo", label: t("ex.tabSiguiendo") },
    { id: "aporte", label: t("ex.tabAporte") },
  ];

  const esRutas = seccion === "rutas";
  const subnav = esRutas ? seccionRutas : seccionComunidad;

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="explorar-view">
      {sub !== "mapa" ? (
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-28">
          {/* Hero */}
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">{t("ex.heroEyebrow")}</p>
          <h2 className="mt-1 text-2xl font-bold leading-tight tracking-tight text-foreground">{t("ex.heroTitulo")}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("ex.heroSub")}</p>

          {/* Conmutador grande (mockup: switcher de 2 opciones) */}
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-1.5" role="tablist" aria-label={t("ex.heroTitulo")}>
            {(
              [
                { id: "rutas" as Seccion, ico: <Route className="h-5 w-5" />, b: t("ex.swRutas"), small: t("ex.swRutasSub") },
                { id: "comunidad" as Seccion, ico: <Users className="h-5 w-5" />, b: t("ex.swComunidad"), small: t("ex.swComunidadSub") },
              ]
            ).map((sw) => (
              <button
                key={sw.id}
                role="tab"
                aria-selected={seccion === sw.id}
                data-testid={`ex-switch-${sw.id}`}
                onClick={() => {
                  setSeccion(sw.id);
                  onSub(sw.id === "rutas" ? "rutas" : "descubrir");
                }}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left transition-colors ${
                  seccion === sw.id
                    ? "border-emerald-600/60 bg-emerald-600/10 text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${seccion === sw.id ? "bg-emerald-600/15 text-emerald-600 dark:text-emerald-400" : "bg-accent text-muted-foreground"}`}>
                  {sw.ico}
                </span>
                <span className="min-w-0">
                  {/* Baja del informe UX (v1.29.33): el truncate cortaba el
                      nombre clave («Rutas y seg…»). Ahora envuelve a 2 líneas. */}
                  <span className="block text-[12.5px] font-bold leading-snug">{sw.b}</span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">{sw.small}</span>
                </span>
              </button>
            ))}
          </div>

          {/* Subnav de la sección activa */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto border-b border-border pb-2.5" role="tablist" aria-label={esRutas ? t("ex.swRutas") : t("ex.swComunidad")}>
            {subnav.map((tb) => (
              <button
                key={tb.id}
                role="tab"
                aria-selected={sub === tb.id}
                data-testid={`ex-tab-${tb.id}`}
                onClick={() => (tb.id === "mapa" ? irAlMapa() : onSub(tb.id))}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  sub === tb.id
                    ? "bg-emerald-600 text-white"
                    : "border border-border bg-card text-muted-foreground hover:border-emerald-500"
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {/* Contenido de la subsección */}
          {esRutas && sub === "rutas" && (
            <section className="mt-4" data-testid="ex-contenido-rutas">
              <p className="text-[13px] text-muted-foreground">{t("ex.rutasSub")}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <StatCard n={rutas.length} label={t("ex.statCreadas")} />
                {/* UX-4: el servidor es la verdad para publicadas; sin
                    datos (offline / sin sesión) respaldo al store local. */}
                <StatCard n={publicadasServidor ? publicadasServidor.length : listaPublicadas.length} label={t("ex.statPublicadas")} />
                <StatCard n={listaBorradores.length} label={t("ex.statBorradores")} />
              </div>
              {rutas.length === 0 && publicadasServidor && publicadasServidor.length > 0 && (
                // UX-4: sin borradores locales pero CON publicaciones en
                // el servidor — en vez del vacío que pedía «créalas»,
                // se listan las publicadas (creadas en este u otro
                // dispositivo) para cerrar la inconsistencia.
                <div className="mt-3 rounded-xl border border-border bg-card/60 p-3" data-testid="ex-publicadas-servidor">
                  <p className="text-[12px] font-bold text-foreground">{t("ex.publicadasServTitulo", publicadasServidor.length)}</p>
                  <ul className="mt-1.5 grid gap-1">
                    {publicadasServidor.slice(0, 8).map((r) => (
                      <li key={r.id} className="flex min-w-0 items-baseline gap-2 text-[12px]">
                        <span className="min-w-0 flex-1 truncate text-foreground/90">{r.nombre}</span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">{r.distKm.toFixed(1)} km</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] leading-snug text-muted-foreground/80">{t("ex.publicadasServNota")}</p>
                </div>
              )}
              {rutas.length === 0 && !publicadasServidor?.length ? (
                <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t("ex.vacioRutas")}</p>
              ) : (
                <ul className="mt-3 grid gap-1.5">
                  {rutas.map((r) => (
                    <FilaRutaModulo
                      key={r.id}
                      r={r}
                      onEncuadrar={() => mapaConOrden({ tipo: "encuadrar", rutaLocal: r })}
                      onNavegar={() => mapaConOrden({ tipo: "navegar-ruta", rutaLocal: r })}
                      onEditar={r.status === "borrador" ? () => mapaConOrden({ tipo: "editar-borrador", rutaLocal: r }) : undefined}
                      onPublicar={r.status === "borrador" && !r.serverId ? () => mapaConOrden({ tipo: "publicar", rutaLocal: r }) : undefined}
                      onGpx={() => descargarGpx(r)}
                    />
                  ))}
                </ul>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => mapaConOrden({ tipo: "biblioteca", tabBiblioteca: "mias" })}
                  data-testid="ex-biblioteca"
                  className="flex-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:border-emerald-500"
                >
                  {t("ex.bibAbierta")}
                </button>
                <button
                  onClick={() => mapaConOrden({ tipo: "trazar-ruta" })}
                  data-testid="ex-crear-ruta"
                  className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {t("ex.nuevaRuta")}
                </button>
              </div>
            </section>
          )}

          {esRutas && sub === "segmentos" && (
            <section className="mt-4" data-testid="ex-contenido-segmentos">
              <p className="text-[13px] text-muted-foreground">{t("ex.segSub")}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <StatCard n={trazasSegmento.length} label={t("ex.segStatGuardados")} />
                <StatCard n={trazasSegmento.filter((tz) => tz.origen === "motor").length} label={t("ex.segStatMotor")} />
                <StatCard n={trazasSegmento.filter((tz) => tz.origen === "gpx").length} label={t("ex.segStatGpx")} />
              </div>
              {trazasSegmento.length === 0 ? (
                <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t("ex.vacioSegmentos")}</p>
              ) : (
                <ul className="mt-3 grid gap-1.5">
                  {trazasSegmento.map((tz) => (
                    <li key={tz.id} className="rounded-xl border border-border bg-card px-2.5 py-2" data-testid={`ex-segmento-${tz.id}`}>
                      <div className="flex items-center gap-2">
                        <MilestoneIcon />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-foreground">{tz.nombre}</span>
                          <span className="block truncate text-[10px] text-muted-foreground">
                            {tz.distKm.toFixed(1)} km{tz.gainM > 0 ? ` · +${Math.round(tz.gainM)} m` : ""} · {tz.createdAt.slice(0, 10)}
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        <MiniBoton onClick={() => mapaConOrden({ tipo: "encuadrar", rutaLocal: { id: tz.id, nombre: tz.nombre, coords: tz.coords } })}>
                          {t("ex.verEnMapa")}
                        </MiniBoton>
                        <MiniBoton onClick={() => mapaConOrden({ tipo: "desde-traza", traza: tz })}>{t("ex.crearElegir")}</MiniBoton>
                        <MiniBoton
                          onClick={() => removeTraza(tz.id)}
                          className="hover:border-red-400 hover:text-red-500"
                          aria-label={t("bib.accEliminar")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </MiniBoton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <button
                onClick={() => mapaConOrden({ tipo: "trazar-segmento" })}
                data-testid="ex-trazar-segmento"
                className="mt-3 w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                {t("ex.trazarSegmento")}
              </button>
            </section>
          )}

          {esRutas && sub === "crear" && (
            <section className="mt-4" data-testid="ex-contenido-crear">
              <p className="text-[13px] text-muted-foreground">{t("ex.crearSub")}</p>
              <div className="mt-3 grid gap-2.5">
                <CardCrear
                  ico={<PencilRuler className="h-5 w-5" />}
                  titulo={t("ex.crearDibujar")}
                  sub={t("ex.crearDibujarSub")}
                  cta={t("ex.crearComenzar")}
                  primario
                  onClick={() => mapaConOrden({ tipo: "trazar-ruta" })}
                />
                <CardCrear
                  ico={<Upload className="h-5 w-5" />}
                  titulo={t("ex.crearGpx")}
                  sub={t("ex.crearGpxSub")}
                  cta={t("ex.crearSeleccionar")}
                  onClick={() => mapaConOrden({ tipo: "importar-gpx" })}
                />
                <CardCrear
                  ico={<Activity className="h-5 w-5" />}
                  titulo={t("ex.crearActividad")}
                  sub={t("ex.crearActividadSub")}
                  cta={t("ex.crearElegir")}
                  onClick={() => mapaConOrden({ tipo: "actividades" })}
                  secundario={onGoHistorial}
                  secundarioLabel={t("menu.historial")}
                />
              </div>
            </section>
          )}

          {esRutas && sub === "guardados" && (
            <section className="mt-4" data-testid="ex-contenido-guardados">
              <p className="text-[13px] text-muted-foreground">{t("ex.guardadosSub")}</p>
              {favoritas === null ? (
                <p className="mt-5 text-center text-xs text-muted-foreground">{t("cat.cargando")}</p>
              ) : favoritas.length === 0 ? (
                <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t("ex.vacioGuardados")}</p>
              ) : (
                <ul className="mt-3 grid gap-1.5">
                  {favoritas.map((f) => (
                    <li key={f.id}>
                      <button
                        onClick={() => mapaConOrden({ tipo: "biblioteca", tabBiblioteca: "favoritas" })}
                        className="flex w-full items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left hover:border-emerald-500"
                        data-testid={`ex-favorita-${f.id}`}
                      >
                        <Heart className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-foreground">{f.nombre}</span>
                          <span className="block truncate text-[10px] text-muted-foreground">
                            {f.creador} · {f.distKm.toFixed(1)} km{f.gainM != null ? ` · +${Math.round(f.gainM)} m` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {!esRutas && sub === "descubrir" && (
            <section className="mt-4" data-testid="ex-contenido-descubrir">
              <div className="relative overflow-hidden rounded-2xl border border-emerald-700/40 bg-gradient-to-br from-emerald-900/30 to-card p-4">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">{t("ex.descEyebrow")}</p>
                <h3 className="mt-1.5 max-w-[20rem] text-xl font-bold leading-tight text-foreground">{t("ex.descTitulo")}</h3>
                <p className="mt-1.5 max-w-[22rem] text-[13px] text-muted-foreground">{t("ex.descSub")}</p>
                <button
                  onClick={() => onSub("compartidas")}
                  data-testid="ex-desc-cta"
                  className="mt-3 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {t("ex.descCta")}
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <MiniPanel titulo={t("ex.descCerca")} sub={t("ex.descCercaSub")} />
                <MiniPanel titulo={t("ex.descInspiracion")} sub={t("ex.descInspiracionSub")} />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <h4 className="text-sm font-bold text-foreground">{t("ex.descGustarte")}</h4>
                <button onClick={() => onSub("compartidas")} className="text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400">
                  {t("ex.descVerTodas")}
                </button>
              </div>
              {destacadas === null ? (
                <p className="mt-3 text-center text-xs text-muted-foreground">{t("cat.cargando")}</p>
              ) : destacadas.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  {destacadasNota ? t("ex.descVacio") : t("bib.vacioCatalogo")}
                </p>
              ) : (
                <ul className="mt-2.5 grid gap-2">
                  {destacadas.map((r) => (
                    <TarjetaPublica key={r.id} r={r} onVerEnMapa={() => mapaConOrden({ tipo: "ver-ruta", rutaPublica: r })} onIrAInicio={() => mapaConOrden({ tipo: "ir-inicio", rutaPublica: r })} />
                  ))}
                </ul>
              )}
            </section>
          )}

          {!esRutas && sub === "compartidas" && (
            <section className="mt-4" data-testid="ex-contenido-compartidas">
              <p className="text-[13px] text-muted-foreground">{t("ex.compSub")}</p>
              <div className="mt-3">
                <CatalogoTab
                  activo
                  onVerEnMapa={(r) => mapaConOrden({ tipo: "ver-ruta", rutaPublica: r })}
                  onIrAInicio={(r) => mapaConOrden({ tipo: "ir-inicio", rutaPublica: r })}
                  fichaExterna={null}
                  onFichaCerrada={() => undefined}
                />
              </div>
            </section>
          )}

          {!esRutas && sub === "experiencias" && (
            <section className="mt-4" data-testid="ex-contenido-experiencias">
              <p className="text-[13px] text-muted-foreground">{t("ex.expSub")}</p>
              {/* Filtros (propuesta Pro, Grupo B): condición, rango de
                  fechas y amigos primero. FREE ve los controles; al
                  tocarlos abre el modal Pro — el feed sin filtros es
                  y sigue siendo gratuito. */}
              {/* Novedades en rutas guardadas (propuesta Pro): al entrar
                  al muro se cierra el contador — tocar la etiqueta lo
                  marca como visto. */}
              {nuevas > 0 && (
                <button
                  onClick={() => {
                    marcarMuroVisto();
                    setNuevas(0);
                  }}
                  data-testid="ex-muro-novedades"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                >
                  {t("ex.muroNovedades", nuevas)}
                </button>
              )}
              <div className="mt-3 rounded-2xl border border-border bg-card p-2.5" data-testid="ex-muro-filtros">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground">{t("ex.muroFiltros")}{pro.active ? "" : " · Pro"}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {CONDICIONES.map((c) => {
                    const on = filtros.condiciones.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        data-testid={`ex-muro-filtro-${c.id}`}
                        onClick={() => {
                          if (gateFiltros()) return;
                          setFiltros((f) => ({ ...f, condiciones: on ? f.condiciones.filter((x) => x !== c.id) : [...f.condiciones, c.id] }));
                        }}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${on ? "bg-emerald-600 text-white" : "border border-border bg-background text-muted-foreground"}`}
                      >
                        {t(c.clave)}
                      </button>
                    );
                  })}
                  <button
                    data-testid="ex-muro-filtro-amigos"
                    onClick={() => {
                      if (gateFiltros()) return;
                      setFiltros((f) => ({ ...f, amigos: !f.amigos }));
                    }}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${filtros.amigos ? "bg-emerald-600 text-white" : "border border-border bg-background text-muted-foreground"}`}
                  >
                    {t("ex.muroAmigos")}
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                    {t("ex.muroDesde")}
                    <input
                      type="date"
                      value={filtros.desde}
                      data-testid="ex-muro-desde"
                      onChange={(e) => {
                        if (gateFiltros()) return;
                        setFiltros((f) => ({ ...f, desde: e.target.value }));
                      }}
                      className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-foreground"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                    {t("ex.muroHasta")}
                    <input
                      type="date"
                      value={filtros.hasta}
                      data-testid="ex-muro-hasta"
                      onChange={(e) => {
                        if (gateFiltros()) return;
                        setFiltros((f) => ({ ...f, hasta: e.target.value }));
                      }}
                      className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-foreground"
                    />
                  </label>
                  {filtrosActivos && (
                    <button
                      data-testid="ex-muro-limpiar"
                      onClick={() => setFiltros(FILTROS_MURO_VACIOS)}
                      className="ml-auto rounded-full border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {t("ex.muroLimpiar")}
                    </button>
                  )}
                </div>
              </div>
              {muro === null ? (
                <p className="mt-4 text-center text-xs text-muted-foreground">{t("cat.cargando")}</p>
              ) : muro.experiencias.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-border bg-card p-5 text-center">
                  <MessagesSquare className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <p className="mt-2 text-sm font-bold text-foreground">{t("ex.expVacioTitulo")}</p>
                  <p className="mx-auto mt-1.5 max-w-sm text-xs leading-snug text-muted-foreground">{t("ex.expVacioSub")}</p>
                  <button
                    onClick={() => onSub("compartidas")}
                    className="mt-3 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    {t("ex.expVacioCta")}
                  </button>
                </div>
              ) : (
                <>
                  <p
                    className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400"
                    data-testid="ex-muro-conteo"
                  >
                    {t("ex.muroConteo", muro.total, muro.ciclistas)}
                  </p>
                  <ul className="mt-2 grid gap-2" data-testid="ex-muro-lista">
                    {muro.experiencias.map((e) => (
                      <TarjetaMuro key={e.id} e={e} onVerRuta={() => onSub("compartidas")} onProBloqueado={() => mapProps.onProLocked?.("muro")} />
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {!esRutas && sub === "siguiendo" && (
            <section className="mt-4" data-testid="ex-contenido-siguiendo">
              <p className="text-[13px] text-muted-foreground">{t("ex.sigSub")}</p>
              <div className="mt-2">
                <AmigosTab invitado={invitado} />
              </div>
            </section>
          )}

          {!esRutas && sub === "aporte" && (
            <section className="mt-4" data-testid="ex-contenido-aporte">
              <p className="text-[13px] text-muted-foreground">{t("ex.apSub")}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <StatCard n={listaPublicadas.length} label={t("ex.apStatPublicadas")} />
                <StatCard n={listaBorradores.length} label={t("ex.apStatBorradores")} />
                <StatCard n={favoritas?.length ?? 0} label={t("ex.apStatFavoritas")} />
              </div>
              {/* Panel Pro del aporte (propuesta Pro, Grupo C): histórico
                  completo de mis experiencias + rutas cubiertas. FREE
                  sigue viendo el resumen básico de arriba. */}
              {pro.active && (
                <div className="mt-3 rounded-2xl border border-border bg-card p-3" data-testid="ex-aporte-pro">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-400">{t("ex.apMisExp")}</p>
                  {mias === null ? (
                    <p className="mt-2 text-center text-xs text-muted-foreground">{t("cat.cargando")}</p>
                  ) : (
                    <>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <StatCard n={mias.total} label={t("ex.apExpTotal")} />
                        <StatCard n={mias.rutasCubiertas} label={t("ex.apRutasCubiertas")} />
                      </div>
                      {mias.experiencias.length === 0 ? (
                        <p className="mt-2 rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">{t("ex.apExpVacio")}</p>
                      ) : (
                        <>
                          <ul className="mt-2 grid gap-1">
                            {mias.experiencias.slice(0, 8).map((x) => (
                              <li key={x.id} className="rounded-lg border border-border/60 px-2 py-1" data-testid="ex-aporte-exp">
                                <p className="text-[10px] font-bold text-foreground">
                                  {x.fechaRealizacion} <span className="font-normal text-muted-foreground">· {x.ruta.nombre}</span>
                                </p>
                                {x.comentario && <p className="line-clamp-1 text-[10.5px] text-muted-foreground">{x.comentario}</p>}
                              </li>
                            ))}
                          </ul>
                          <button
                            onClick={() => exportarMiasCsv(mias)}
                            data-testid="ex-aporte-exportar"
                            className="mt-2 w-full rounded-xl border border-border px-3 py-1.5 text-[11px] font-bold text-muted-foreground hover:border-emerald-500 hover:text-foreground"
                          >
                            {t("ex.apExportar")}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
              {listaPublicadas.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t("ex.apVacio")}</p>
              ) : (
                <ul className="mt-3 grid gap-1.5">
                  {listaPublicadas.map((r) => (
                    <FilaRutaModulo
                      key={r.id}
                      r={r}
                      onEncuadrar={() => mapaConOrden({ tipo: "encuadrar", rutaLocal: r })}
                      onNavegar={() => mapaConOrden({ tipo: "navegar-ruta", rutaLocal: r })}
                      onGpx={() => descargarGpx(r)}
                    />
                  ))}
                </ul>
              )}
              <button
                onClick={() => mapaConOrden({ tipo: "biblioteca", tabBiblioteca: "mias" })}
                className="mt-3 w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                {t("ex.apPublicar")}
              </button>
            </section>
          )}
        </div>
      ) : (
        /* «Explorar mapa»: el mapa completo como UNA subsección del
           módulo — compacto arriba, mapa llenando el resto. El wrapper
           es flex-column: MapView (flex-1, hijos absolutos) exige un
           padre flex para tomar la altura restante. */
        <div className="flex min-h-0 flex-1 flex-col" data-testid="ex-contenido-mapa">
          <div className="px-4 pt-3 pb-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">{t("ex.heroEyebrow")}</p>
            <p className="mt-0.5 text-sm font-bold text-foreground">{t("ex.tabMapa")}</p>
            <p className="text-[11px] text-muted-foreground">{t("ex.mapaSub")}</p>
            {/* Conmutador compacto: desde el mapa también se puede
                saltar de sección sin abandonar el módulo. */}
            <div className="mt-2 flex gap-1.5">
              {(["rutas", "comunidad"] as Seccion[]).map((s) => (
                <button
                  key={s}
                  data-testid={`ex-switchm-${s}`}
                  onClick={() => {
                    setSeccion(s);
                    onSub(s === "rutas" ? "rutas" : "descubrir");
                  }}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors ${
                    seccion === s
                      ? "bg-emerald-600 text-white"
                      : "border border-border bg-card text-muted-foreground hover:border-emerald-500"
                  }`}
                >
                  {s === "rutas" ? t("ex.swRutas") : t("ex.swComunidad")}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label={esRutas ? t("ex.swRutas") : t("ex.swComunidad")}>
              {subnav.map((tb) => (
                <button
                  key={tb.id}
                  role="tab"
                  aria-selected={sub === tb.id}
                  data-testid={`ex-tabmapa-${tb.id}`}
                  onClick={() => (tb.id === "mapa" ? irAlMapa() : onSub(tb.id))}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    sub === tb.id
                      ? "bg-emerald-600 text-white"
                      : "border border-border bg-card text-muted-foreground hover:border-emerald-500"
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            <MapView {...mapProps} orden={orden} />
          </div>
        </div>
      )}
    </div>
  );
}

/** UX-4: fila de ruta publicada que devuelve GET /api/routes (solo lo
 *  que la lista de «Publicadas» necesita; el resto queda en el servidor). */
type RutaServidor = { id: string; nombre: string; distKm: number; status: string; dificultadFisica: number };

/** Caja de estadística (mockup: .stat). */
function StatCard({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5">
      <strong className="block text-xl font-extrabold text-emerald-600 dark:text-emerald-400">{String(n).padStart(2, "0")}</strong>
      <span className="mt-0.5 block text-[10px] leading-tight text-muted-foreground">{label}</span>
    </div>
  );
}

/** Fila de ruta local con acciones cortas (navegar / editar / GPX). */
function FilaRutaModulo({
  r,
  onEncuadrar,
  onNavegar,
  onEditar,
  onPublicar,
  onGpx,
}: {
  r: RutaV2;
  onEncuadrar: () => void;
  onNavegar?: () => void;
  onEditar?: () => void;
  onPublicar?: () => void;
  onGpx?: () => void;
}) {
  const esBorrador = r.status === "borrador";
  return (
    <li className="rounded-xl border border-border bg-card px-2.5 py-2" data-testid={`ex-ruta-${r.id}`}>
      <div className="flex items-center gap-2">
        <MapIcon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-foreground">{r.nombre}</span>
            <span className={`shrink-0 rounded px-1 py-px text-[9px] font-bold ${esBorrador ? "bg-violet-500/15 text-violet-700 dark:text-violet-300" : "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"}`}>
              {esBorrador ? t("bib.badgeBorrador") : t("bib.badgeTrazada")}
            </span>
            {r.serverId && <span className="shrink-0 rounded bg-emerald-600/10 px-1 py-px text-[9px] font-bold text-emerald-700 dark:text-emerald-300">{t("pub.badgePublicada")}</span>}
          </span>
          <span className="block truncate text-[10px] text-muted-foreground">
            {r.distKm.toFixed(1)} km{r.gainM != null ? ` · +${Math.round(r.gainM)} m` : ""}
          </span>
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {onNavegar && r.coords.length > 1 && <MiniBoton onClick={onNavegar}><Navigation className="mr-1 inline h-3 w-3" />{t("navf.navegar")}</MiniBoton>}
        <MiniBoton onClick={onEncuadrar}>{t("ex.verEnMapa")}</MiniBoton>
        {onEditar && <MiniBoton onClick={onEditar}>{t("bib.accEditar")}</MiniBoton>}
        {onPublicar && <MiniBoton onClick={onPublicar}>{t("pub.publicar")}</MiniBoton>}
        {onGpx && <MiniBoton onClick={onGpx}>GPX</MiniBoton>}
      </div>
    </li>
  );
}

/** Tarjeta de ruta pública del catálogo (descubrir): datos reales,
 *  dificultad con etiquetas y «ver en el mapa» (geometría protegida). */
function TarjetaPublica({ r, onVerEnMapa, onIrAInicio }: { r: RutaPublica; onVerEnMapa: () => void; onIrAInicio: () => void }) {
  return (
    <li className="rounded-xl border border-border bg-card px-2.5 py-2.5" data-testid={`ex-publica-${r.id}`}>
      <div className="flex items-center gap-1.5">
        <span className="truncate text-xs font-semibold text-foreground">{r.nombre}</span>
        <span className="ml-auto shrink-0 rounded-full bg-emerald-600/10 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
          {t(r.modalidad === "mtb" ? "edi.modalidadMtb" : "edi.modalidadPavimento")}
        </span>
      </div>
      <p className="truncate text-[10px] text-muted-foreground">{r.creador}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {r.distKm.toFixed(1)} km{r.gainM != null ? ` · +${Math.round(r.gainM)} m` : ""}
        {" · "}
        {t("edi.difFisica")} {difEtiqueta(r.dificultadFisica)}
      </p>
      <div className="mt-1.5 flex gap-1.5">
        <MiniBoton onClick={onVerEnMapa} className="border-emerald-600/50 text-emerald-700 dark:text-emerald-300">
          {t("ex.verEnMapa")}
        </MiniBoton>
        {r.inicioAproxLat != null && r.inicioAproxLon != null && (
          <MiniBoton onClick={onIrAInicio}>{t("cat.irALlegar")}</MiniBoton>
        )}
      </div>
    </li>
  );
}

/** Tarjeta del modo «Crear» (mockup: 3 opciones). */
function CardCrear({
  ico,
  titulo,
  sub,
  cta,
  onClick,
  primario,
  secundario,
  secundarioLabel,
}: {
  ico: React.ReactNode;
  titulo: string;
  sub: string;
  cta: string;
  onClick: () => void;
  primario?: boolean;
  /** Acción secundaria honesta (p. ej. revisar rides en el Historial). */
  secundario?: () => void;
  secundarioLabel?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-600/10 text-emerald-600 dark:text-emerald-400">{ico}</span>
      <p className="mt-2 text-sm font-bold text-foreground">{titulo}</p>
      <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{sub}</p>
      <div className="mt-2.5 flex gap-2">
        <button
          onClick={onClick}
          className={`rounded-xl px-3.5 py-2 text-xs font-bold ${primario ? "bg-emerald-600 text-white hover:bg-emerald-500" : "border border-border bg-background text-foreground hover:border-emerald-500"}`}
        >
          {cta}
        </button>
        {secundario && secundarioLabel && (
          <button onClick={secundario} className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold text-muted-foreground hover:border-emerald-500 hover:text-foreground">
            {secundarioLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/** Mini panel informativo (mockup: .mini). */
function MiniPanel({ titulo, sub }: { titulo: string; sub: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
      <p className="mt-1.5 text-xs font-bold text-foreground">{titulo}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{sub}</p>
    </div>
  );
}

/** Botón pequeño de acción (una fila puede llevar varios). */
function MiniBoton({ children, onClick, className, ariaLabel }: { children: React.ReactNode; onClick: () => void; className?: string; ariaLabel?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={ariaLabel}
      className={`rounded-lg border border-border bg-background px-2 py-1 text-[10px] font-bold text-foreground hover:border-emerald-500 ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

/** Icono de segmento (tramo) para la lista de Mis segmentos. */
function MilestoneIcon() {
  return <Bookmark className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />;
}

/** Tarjeta del muro de experiencias (2026-11-21): quien lo vivió,
 *  cuándo, en qué ruta, las condiciones tipificadas del día, el
 *  comentario, la observación y hasta 6 fotos. Sin GPS, sin datos
 *  privados: username público + resumen de la ruta (igual que la
 *  ficha). «Ver ruta» lleva al catálogo de compartidas; «compartir»
 *  genera la tarjeta imagen (propuesta Pro, Grupo D). */
function TarjetaMuro({ e, onVerRuta, onProBloqueado }: { e: ExperienciaMuro; onVerRuta: () => void; onProBloqueado: () => void }) {
  useLang();
  const { pro } = useProLicense();
  const [compartiendo, setCompartiendo] = useState(false);
  // Fecha de realización en el idioma activo; ISO de solo fecha se
  // fija al mediodía para que la zona horaria no la corra un día.
  const d = new Date(e.fechaRealizacion.length === 10 ? `${e.fechaRealizacion}T12:00:00` : e.fechaRealizacion);
  const fecha = Number.isNaN(d.getTime()) ? e.fechaRealizacion : new Intl.DateTimeFormat(ttsLocale(), { day: "numeric", month: "short", year: "numeric" }).format(d);
  const inicial = (e.username || "?").slice(0, 1).toUpperCase();
  const km = new Intl.NumberFormat(ttsLocale(), { maximumFractionDigits: 1 }).format(e.ruta.distKm);

  /** Tarjeta imagen (Pro): canvas de shareAdn → panel del sistema o
   *  descarga de respaldo. Sin plan, modal Pro honesto. */
  const compartir = async () => {
    if (!pro.active) {
      onProBloqueado();
      return;
    }
    setCompartiendo(true);
    try {
      const blob = await buildExperienciaImage({
        username: e.username,
        pro: e.pro,
        fechaRealizacion: e.fechaRealizacion,
        rutaNombre: e.ruta.nombre,
        rutaKm: e.ruta.distKm,
        comentario: e.comentario,
        condiciones: e.condiciones,
        textos: { eyebrow: t("ex.muroTarjetaEyebrow"), sinComentario: t("ex.muroSinComentario") },
      });
      await sharePngBlob(blob, `experiencia-${e.id}.png`, t("ex.muroTarjetaMsg", e.ruta.nombre));
    } catch {
      // sin canvas o sin panel de sistema: nada visible, sin ruido
    }
    setCompartiendo(false);
  };
  return (
    <li className="rounded-2xl border border-border bg-card p-3.5" data-testid="ex-muro-tarjeta">
      <div className="flex items-center gap-2.5">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-600/15 text-xs font-bold text-emerald-700 dark:text-emerald-300 ${e.pro ? "ring-2 ring-amber-400" : ""}`} aria-hidden>
          {inicial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-foreground">
            {e.username}
            {e.pro && (
              <span className="ml-1.5 inline-block rounded-full bg-amber-500/15 px-1.5 py-px align-middle text-[8px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400" title={t("ex.muroProAria")} data-testid="ex-muro-pro">
                {t("ex.muroPro")}
              </span>
            )}
          </p>
          <p className="text-[10.5px] text-muted-foreground">{fecha}</p>
        </div>
        <button
          onClick={() => void compartir()}
          aria-label={t("ex.muroCompartir")}
          data-testid="ex-muro-compartir"
          disabled={compartiendo}
          className="shrink-0 rounded-full border border-border p-1.5 text-muted-foreground hover:border-emerald-500 hover:text-foreground disabled:opacity-60"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onVerRuta}
          title={e.ruta.nombre}
          aria-label={`${t("ex.muroVerRuta")}: ${e.ruta.nombre}`}
          className="ml-auto max-w-[10.5rem] shrink-0 truncate rounded-full border border-border px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 hover:bg-accent dark:text-emerald-300"
        >
          {e.ruta.nombre} · {km} km
        </button>
      </div>
      {e.comentario && <p className="mt-2 text-[13px] leading-snug text-foreground">{e.comentario}</p>}
      {e.condiciones.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {e.condiciones.map((c) => {
            const et = CONDICIONES.find((x) => x.id === c);
            return et ? (
              <span key={c} className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {t(et.clave)}
              </span>
            ) : null;
          })}
        </div>
      )}
      {e.observacion && (
        <p className="mt-1.5 text-xs italic leading-snug text-muted-foreground" aria-label={t("ex.muroObsAria")}>
          “{e.observacion}”
        </p>
      )}
      {e.fotos.length > 0 && (
        <div className="mt-2 flex gap-1.5">
          {e.fotos.map((u, i) => (
            <img key={`${e.id}-f${i}`} src={u} alt={t("ex.muroFotoAria")} loading="lazy" className="h-20 w-24 rounded-lg object-cover" />
          ))}
        </div>
      )}
    </li>
  );
}

export default ExplorarView;
