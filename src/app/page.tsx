"use client";

// ============================================================
// Cumbre30 - arquitectura de navegación del rediseño (brief §1):
//   · Bottom nav con 4 destinos: Ride · Explorar · Acceso · Perfil
//     (el QR se usa en la portada: siempre a un toque; «Perfil» es
//     el Perfil Ciclista desde v1.13.16 - la pantalla de datos y
//     pagos se llama «Cuenta» y vive en el menú lateral).
//   · Menú lateral con 4 zonas: CUMBRE30 PRO · Mi actividad ·
//     Cuenta · Plan actual.
//   · Header compacto: marca + estado GPS + plan + menú.
//   · El control Demo/GPS, pitidos y voz viven en Configuración.
// Todo lo que ya funcionaba se conserva: motor de ride, navegación
// (computeRoute), historial, QR, premios, licencia Pro.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, Bike, Map as MapIcon, QrCode } from "lucide-react";
import { RideView } from "@/components/RideView";
import { HistoryTab } from "@/components/HistoryTab";
import { VehicleConfirmModal } from "@/components/VehicleConfirmModal";
import PopupReglaRuta from "@/components/PopupReglaRuta";
import { AppDrawer, type MenuScreen } from "@/components/AppDrawer";
import { BannerPedalea } from "@/components/BannerPedalea";
import { PlanPill, ProContextModal } from "@/components/ProUI";
import { PlanesTab } from "@/components/PlanesTab";
import { StatsTab } from "@/components/StatsTab";
import { CulturaView } from "@/components/CulturaView";
import { ConfigTab } from "@/components/ConfigTab";
import { HelpTab } from "@/components/HelpTab";
import { FallOverlay } from "@/components/FallOverlay";
import ExperienciaPostRide from "@/components/ExperienciaPostRide";
import { useRideEngine, type Source } from "@/hooks/useRideEngine";
import { useReglasParque } from "@/hooks/useReglasParque";
import { useSeguridadRide } from "@/hooks/useSeguridadRide";
import { useMe } from "@/hooks/useMe";
import PanelSesionRequerida from "@/components/PanelSesionRequerida";
import { useNavEngine } from "@/hooks/useNavEngine";
import { useProLicense } from "@/lib/proLicense";
import { applyThemeColor, useRideTheme } from "@/lib/rideTheme";
import { linkRidesToAccount, setRideOwner } from "@/lib/history";
import { chequearNovedadesMuro } from "@/lib/novedadesMuro";
import { runMetricBackfill } from "@/lib/rideBackfill";
import { courseHeading } from "@/lib/geo";
import { createSmoother, snapToNet, snapToRoute } from "@/lib/navSnap";
import { loadNetwork, routeProgress, type LatLng, type Network } from "@/lib/routing";
import { alerts } from "@/lib/alertEngine";
import { programarAvisoHorario } from "@/lib/notificaciones";
import { autoCheckAlAbrir, registrarToqueActualizacion } from "@/lib/actualizacion";
import { t, useLang } from "@/lib/i18n";
import { DemoLanding, type DemoDest } from "@/components/DemoLanding";
import type { ExplorarSub } from "@/components/ExplorarView";
import type { ProLockFeature } from "@/lib/planData";

/** Pantalla de carga de las secciones con import dinámico (i18n-aware). */
function Loading({ k, className }: { k: string; className: string }) {
  useLang();
  return (
    <div className={`${className} text-sm text-muted-foreground`}>
      {t(k)}
    </div>
  );
}

// Tab bar 100% eager (v1.29.33, corrige UX-1): las 4 pantallas de la
// barra inferior viajan en el bundle principal, así que tras la primera
// carga con red, navegar entre pestañas SIN CONEXIÓN ya no dispara la
// carga de un chunk lazy que el SW no tiene (crash offline Credencial).
import Wallet from "@/components/Wallet";
import ExplorarView from "@/components/ExplorarView";
import { PerfilTab } from "@/components/PerfilTab";

// Rediseño Explorar (2026-11-21): la pestaña ya no ES el mapa — es el
// módulo «Rutas, segmentos y comunidad» (ExplorarView) y el mapa vive
// como una subsección más dentro de él.

const ProfileTab = dynamic(() => import("@/components/ProfileTab"), {
  ssr: false,
  loading: () => (
    <Loading
      k="pg.cargandoPerfil"
      className="h-40 rounded-xl border border-border bg-card flex items-center justify-center"
    />
  ),
});

const EducacionTab = dynamic(() => import("@/components/EducacionTab").then((m) => ({ default: m.EducacionTab })), {
  ssr: false,
  loading: () => (
    <Loading
      k="pg.cargandoEducacion"
      className="h-40 rounded-xl border border-border bg-card flex items-center justify-center"
    />
  ),
});

/** Destinos de la barra inferior (los 4 del brief + Perfil Ciclista). */
type TabScreen = "ride" | "explorar" | "acceso" | "ciclista";
/** Sub-pantallas accesibles desde el menú lateral. */
type SubScreen = MenuScreen; // historial | stats | perfil | config | ayuda | planes
type Screen = TabScreen | SubScreen;

/** Claves i18n de las sub-pantallas del menú lateral. */
const SUB_KEYS: Record<SubScreen, string> = {
  historial: "menu.historial",
  stats: "menu.stats",
  cultura: "menu.cultura",
  educacion: "menu.educacion",
  perfil: "menu.perfil",
  config: "menu.config",
  ayuda: "menu.ayuda",
  planes: "menu.planes",
};
// "premios" y "amigos" ya no son pantallas (v1.14.0): son secciones del
// Perfil Ciclista (screen "ciclista"), unificadas según el brief. 

function GpsChip({ status, simRunning }: { status: string; simRunning: boolean }) {
  useLang(); // re-render al cambiar el idioma
  if (simRunning) {
    return (
      <span className="rounded-full border border-emerald-700 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[11px] font-medium" role="status">
        {t("gps.demo")}
      </span>
    );
  }
  const map: Record<string, { text: string; cls: string }> = {
    idle: { text: t("gps.idle"), cls: "border-border text-muted-foreground" },
    requesting: { text: t("gps.buscar"), cls: "border-amber-700 text-amber-700 dark:text-amber-300 animate-pulse" },
    active: { text: t("gps.activo"), cls: "border-emerald-700 text-emerald-700 dark:text-emerald-300" },
    denied: { text: t("gps.denegado"), cls: "border-red-700 text-red-700 dark:text-red-300" },
    error: { text: t("gps.error"), cls: "border-red-700 text-red-700 dark:text-red-300" },
  };
  const s = map[status] ?? map.idle;
  return (
    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${s.cls}`} role="status">
      {s.text}
    </span>
  );
}

export default function Home() {
  useLang(); // re-render de header/nav al cambiar el idioma
  const ride = useRideEngine();
  // FASE 1 (ciclocomputador integral): las reglas Parquemet son UN
  // consumidor del motor, registrado aquí. Sin él el ride funciona
  // completo en cualquier lugar (geocerca, fiscalización 30, horario
  // y avisos del parque viven en useReglasParque).
  // FASE 2: la seguridad (detección de caída) es OTRO consumidor,
  // GENERAL: se registra siempre y funciona con o sin el parque.
  const parque = useReglasParque(ride);
  const seguridad = useSeguridadRide(ride);
  const { me, ready } = useMe();
  const { pro } = useProLicense();
  const [screen, setScreen] = useState<Screen>("ride");
  // UX-6 (v1.29.33): sección inicial del Perfil Ciclista — el drawer
  // lleva directo a «Desafíos y recompensas» sin pasar por la ADN.
  const [perfilSeccion, setPerfilSeccion] = useState<"adn" | "desafios" | undefined>(undefined);
  // Subsección activa del módulo Explorar (rediseño 2026-11-21): el
  // módulo es controlado desde aquí para que el velocímetro pueda
  // abrir directo el mapa («Explorar mapa») y la pestaña recuerde
  // dónde estaba el ciclista.
  const [explorarSub, setExplorarSub] = useState<ExplorarSub>("rutas");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [proLock, setProLock] = useState<ProLockFeature | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [historyKey, setHistoryKey] = useState(0);
  // Separación web/APK (v1.11.0): el APK es el producto GPS - el demo se
  // prueba en vivo en la web (botón "Probar demo" del modal en /geo) y la
  // web corre el demo por defecto. Escape hatch de desarrollo: ?gps=1.
  // Fase F: el switch ?gps=1 se resuelve DESPUÉS del montaje — leerlo en
  // el inicializador renderizaba "Demo" en el servidor y "GPS real" en el
  // cliente (mismatch de hidratación que el ensayo in-vivo registró).
  const [source, setSource] = useState<Source>("sim");
  // Portada /demo (2026-12-01): la web muestra primero la PRESENTACIÓN
  // del producto (DemoLanding) y «Probar la experiencia» entra a la app
  // real en modo demo. El APK (export estático, NEXT_PUBLIC_STATIC=1) y
  // los escape hatches ?gps=1 / ?app=1 la saltan: el teléfono y los
  // enlaces de desarrollo abren directo en el ciclocomputador. La
  // constante de build es estable en servidor y cliente (sin mismatch).
  const esApk = process.env.NEXT_PUBLIC_STATIC === "1";
  const [vista, setVista] = useState<"portada" | "app">(esApk ? "app" : "portada");
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC === "1") {
      setSource("gps");
      return;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has("gps")) setSource("gps");
      if (params.has("gps") || params.has("app")) setVista("app");
    } catch {
      // sin window: queda demo
    }
  }, []);

  const status = ride.status; // idle | running | paused
  const active = status !== "idle"; // el ride (o su pausa) está en curso
  // Tema Pro de color: remapea el acento por CSS (html[data-accent]).
  const rideTheme = useRideTheme();
  useEffect(() => {
    applyThemeColor(rideTheme.color);
  }, [rideTheme.color]);
  // Notificaciones locales (Ola 1, APK): re-programa el aviso de luces
  // y el de cierre del parque cada vez que se abre la app.
  useEffect(() => {
    void programarAvisoHorario();
    // Actualizaciones (v1.12.4, APK): chequeo al abrir (a lo más una
    // vez al día) y tocar la notificación abre la descarga.
    registrarToqueActualizacion();
    void autoCheckAlAbrir();
  }, []);
  // Invitación de amigo (Ola 2): /geo?agregar=usuario abre Comunidad →
  // Siguiendo (AmigosTab, única sede desde 2026-11-22) con el nombre
  // prellenado (después del montaje, sin romper la hidratación).
  const [invitado, setInvitado] = useState<string | null>(null);
  useEffect(() => {
    const quien = new URLSearchParams(window.location.search).get("agregar");
    if (quien) {
      setInvitado(quien);
      setScreen("explorar");
      setExplorarSub("siguiendo");
    }
  }, []);
  // Enlace viaje ↔ cuenta: rides nuevos y antiguos quedan asociados al
  // correo de la sesión; sin correo son locales del dispositivo.
  const userEmail = me?.user.email ?? null;
  // Política de invitado (2026-11-21): libres el mapa — ride y la
  // subsección «Explorar mapa» — más Cuenta (la puerta de inicio de
  // sesión) y Ajustes (idioma/sonido/accesibilidad, sin datos de
  // servidor). Todo lo demás vive en la cuenta: se sustituye por
  // PanelSesionRequerida y NUNCA llama al servidor (adiós 401
  // ruidosos de invitado). Antes de la sonda inicial (ready=false)
  // el contenido se pinta normal: sin muro parpadeante.
  const esInvitado = ready && !userEmail;
  const enMapaLibre = screen === "explorar" && explorarSub === "mapa";
  // Siguiendo (AmigosTab) también queda libre para invitados: es la
  // sede de la invitación por enlace y NO llama al servidor sin sesión.
  const enSiguiendo = screen === "explorar" && explorarSub === "siguiendo";
  const sesionRequerida =
    esInvitado && screen !== "ride" && screen !== "perfil" && screen !== "config" && !enMapaLibre && !enSiguiendo;
  useEffect(() => {
    setRideOwner(userEmail);
    if (userEmail) linkRidesToAccount(userEmail);
  }, [userEmail]);
  // Novedades del muro en rutas guardadas (propuesta Pro, Ola 3): al
  // abrir con sesión y plan Pro consulta y avisa (nativa solo en APK;
  // en web queda la etiqueta dentro del muro).
  useEffect(() => {
    if (userEmail && pro.active) void chequearNovedadesMuro();
  }, [userEmail, pro.active]);
  // Backfill del Perfil Ciclista (v1.13.17): rides sin métricas derivadas
  // se recalculan desde su pista local (IndexedDB) y suben. Una vez por
  // apertura, en segundo plano a los 12 s para no competir con el arranque
  // ni con el GPS; web y APK comparten este punto de entrada.
  const backfillRef = useRef(false);
  useEffect(() => {
    if (!userEmail || backfillRef.current) return;
    backfillRef.current = true;
    const id = setTimeout(() => {
      void runMetricBackfill(userEmail).catch(() => undefined);
    }, 12_000);
    return () => clearTimeout(id);
  }, [userEmail]);
  // Navegación compartida: velocímetro (minimapa) + mapa grande.
  // Sigue viva también en pausa: revisar la ruta no requiere ride activo.
  const nav = useNavEngine(ride.position, active, ride.modalidad);
  // Rumbo (v1.12.8): course nativo del GPS (Doppler con avance ≥4 km/h) con
  // respaldo en el curso derivado del recorrido (≥3 m de avance); detenido
  // ambos dan null y la cámara conserva la última orientación válida.
  const heading = useMemo(
    () => (ride.course !== null && ride.course !== undefined ? ride.course : courseHeading(ride.track)),
    [ride.course, ride.track]
  );

  // Pin de PANTALLA sobre la calzada (v1.12.8): filtro anti-saltos de GPS +
  // snapping a la ruta activa (ventana alrededor del vértice más cercano) o
  // a la vía más cercana del grafo. SOLO cambia lo que se dibuja en el
  // minimapa: el recorrido grabado y las estadísticas siguen del fix crudo.
  const smootherRef = useRef(createSmoother());
  const lastOkRef = useRef<LatLng | null>(null);
  const [netSnap, setNetSnap] = useState<Network | null>(null);
  const hasFix = ride.position !== null;
  useEffect(() => {
    if (!hasFix || netSnap) return;
    let alive = true;
    void loadNetwork().then((n) => {
      if (alive) setNetSnap(n);
    });
    return () => {
      alive = false;
    };
  }, [hasFix, netSnap]);

  const posDisplay = useMemo<LatLng | null>(() => {
    const raw = ride.position;
    if (!raw) return null;
    const ok = smootherRef.current(raw, ride.speedKmh ?? 0, ride.accuracyM);
    if (ok) lastOkRef.current = ok;
    const base = lastOkRef.current ?? raw;
    let snapped: LatLng | null = null;
    if (nav.route && nav.route.coords.length > 1) {
      const prog = routeProgress(nav.route, base);
      snapped = snapToRoute(nav.route, prog.nearestIdx, base);
    }
    if (!snapped && netSnap) snapped = snapToNet(netSnap, base);
    return snapped ?? base;
  }, [ride.position, ride.speedKmh, ride.accuracyM, nav.route, netSnap]);

  const toggleSound = () => {
    const v = !soundOn;
    setSoundOn(v);
    alerts.prefs.soundEnabled = v;
    if (v) alerts.unlock();
  };
  const toggleVoice = () => {
    const v = !voiceOn;
    setVoiceOn(v);
    alerts.prefs.enabled = v;
  };

  const startRide = () => {
    ride.start(source);
    setScreen("ride");
  };
  const finishRide = () => {
    ride.stop();
    setHistoryKey((k) => k + 1);
  };

  const go = (s: Screen) => {
    setScreen(s);
    setDrawerOpen(false);
  };

  const mapProps = useMemo(
    () => ({
      track: ride.track,
      position: ride.position,
      accuracyM: ride.accuracyM,
      heading,
      userPin: me?.user.selectedPin,
      route: nav.route,
      dest: nav.dest,
    }),
    [ride.track, ride.position, ride.accuracyM, heading, me?.user.selectedPin, nav.route, nav.dest]
  );

  /** Portada → app real: entra a la vista pedida (o Ride por defecto)
      y aterriza en la subsección de Explorar cuando la lleva. */
  const abrirDemo = (dest?: DemoDest) => {
    if (dest?.explorarSub) setExplorarSub(dest.explorarSub);
    setScreen(dest?.screen ?? "ride");
    setVista("app");
  };

  // Portada de la demo (solo web): presentación del producto. La app
  // sigue viva detrás (los hooks ya corren); al entrar no se reinicia nada.
  if (vista === "portada") {
    return <DemoLanding onAbrirDemo={abrirDemo} />;
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* A-04: aviso del plan Pedalea Seguro (cierre con fecha). */}
      <BannerPedalea />
      {/* Header compacto (brief §2.1): marca · GPS · plan · menú */}
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0">
            <Bike className="h-5 w-5 text-(--c30-on-accent)" aria-hidden />
          </div>
          {/* Web: la marca devuelve a la portada de la demo. En el APK el
              teléfono abre directo en la app y la marca no es interactiva. */}
          {esApk ? (
            <div className="min-w-0">
              <h1 className="font-bold leading-tight tracking-tight">
                Cumbre<span className="text-emerald-600 dark:text-emerald-400">30</span>
              </h1>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">{t("nav.subtitle")}</p>
            </div>
          ) : (
            <button
              onClick={() => setVista("portada")}
              aria-label={t("dl.volverPortada")}
              title={t("dl.volverPortada")}
              className="min-w-0 text-left transition-opacity hover:opacity-75"
            >
              <h1 className="font-bold leading-tight tracking-tight">
                Cumbre<span className="text-emerald-600 dark:text-emerald-400">30</span>
              </h1>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">{t("nav.subtitle")}</p>
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <GpsChip status={ride.gpsStatus} simRunning={status === "running" && ride.source === "sim"} />
            <PlanPill pro={pro.active} onClick={() => go("planes")} />
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label={t("nav.abrirMenu")}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 6h16M4 12h16M4 18h10" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Contenido: Explorar va a pantalla completa (el mapa llena la
          vista y lo demás flota encima); el resto mantiene su Layout. */}
      <main
        className={
          screen === "explorar"
            ? "flex min-h-0 flex-1 flex-col w-full max-w-md mx-auto overflow-hidden"
            : "flex-1 w-full max-w-md mx-auto px-4 pt-4 pb-28"
        }
      >
        {sesionRequerida ? (
          <PanelSesionRequerida
            onIrCuenta={() => go("perfil")}
            onVolverMapa={screen === "explorar" ? () => setExplorarSub("mapa") : undefined}
          />
        ) : (
        <>
        {screen === "ride" && (
          <RideView
            speedKmh={ride.speedKmh}
            maxKmh={ride.maxKmh}
            avgKmh={ride.avgKmh}
            distanceKm={ride.distanceKm}
            elapsedSec={ride.elapsedSec}
            gainM={ride.gainM}
            slopePct={ride.slopePct}
            insidePark={parque.insidePark}
            speedState={parque.speedState}
            overLimitSec={parque.overLimitSec}
            maxInParkKmh={parque.maxInParkKmh}
            accuracyM={ride.accuracyM}
            events={ride.events}
            status={status}
            autoPausada={ride.autoPausada}
            source={source}
            position={ride.position}
            posDisplay={posDisplay}
            track={ride.track}
            heading={heading}
            userPin={me?.user.selectedPin}
            nav={nav}
            onOpenMap={() => {
              // Velocímetro → mapa grande: cae directo en «Explorar mapa».
              setExplorarSub("mapa");
              go("explorar");
            }}
            onStart={startRide}
            onPause={ride.pause}
            onResume={ride.resume}
            onFinish={finishRide}
            onSensorSpeed={ride.setVelocidadSensor}
            modalidad={ride.modalidad}
            onModalidad={ride.setModalidad}
            terreno={ride.terreno}
            onTerreno={ride.setTerreno}
          />
        )}

        {screen === "explorar" && (
          <ExplorarView
            {...mapProps}
            navLoading={nav.loading}
            navNote={nav.note}
            onSetDest={nav.setDestination}
            onProLocked={(f) => setProLock(f)}
            sub={explorarSub}
            onSub={setExplorarSub}
            invitado={invitado}
            onGoHistorial={() => go("historial")}
          />
        )}

        {screen === "acceso" && <Wallet />}

        {/* Perfil Ciclista (v1.13.16): 4ª pestaña. Sin sesión muestra la
            invitación a Cuenta - el perfil no se inventa datos. */}
        {screen === "ciclista" && (
          <PerfilTab
            onGoCuenta={() => go("perfil")}
            onGoPro={() => go("planes")} // desafíos Pro → comparación FREE/PRO
            seccionInicial={perfilSeccion}
          />
        )}

        {screen !== "ride" && screen !== "explorar" && screen !== "acceso" && screen !== "ciclista" && (
          <section aria-label={t(SUB_KEYS[screen])}>
            <h2 className="mb-3 text-xl font-bold tracking-tight text-foreground">{t(SUB_KEYS[screen])}</h2>
            {screen === "planes" && <PlanesTab />}
            {screen === "historial" && (
              <HistoryTab
                refreshKey={historyKey}
                user={
                  me
                    ? { email: me.user.email, username: me.user.username, selectedPin: me.user.selectedPin }
                    : undefined
                }
                onGoPro={() => go("perfil")} // activar Pro ahora vive en Perfil → Pagos y suscripciones
              />
            )}
            {screen === "stats" && <StatsTab onGoPro={() => go("planes")} />}
            {/* Cultura Ciclista (2026-11-22): catálogo editorial en la base propia. */}
            {screen === "cultura" && <CulturaView />}
            {/* Desafíos y recompensas: sección del Perfil Ciclista (v1.14.0); Amigos vive en Comunidad → Siguiendo desde 2026-11-22 */}
            {screen === "perfil" && <ProfileTab />}
            {screen === "config" && (
              <ConfigTab
                soundOn={soundOn}
                onToggleSound={toggleSound}
                voiceOn={voiceOn}
                onToggleVoice={toggleVoice}
                pro={pro.active}
                onGoPro={() => go("planes")}
              />
            )}
            {screen === "ayuda" && <HelpTab />}
            {screen === "educacion" && <EducacionTab />}
          </section>
        )}
        </>
        )}

        {/* v1.12.11: popup de reglas de accesos (F3/D3) - compartido por
            minimapa y mapa grande a través del motor de navegación. */}
        <PopupReglaRuta decision={nav.decision} onElegir={nav.resolverDecision} onCancelar={nav.cancelarDecision} />
      </main>

      {/* Barra inferior: 4 destinos (Ride · Explorar · Acceso · Perfil) */}
      <nav
        aria-label={t("pg.navegacionAria")}
        className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-3 py-1.5">
          <BottomTab icon={<Bike className="h-[22px] w-[22px]" />} label={t("nav.ride")} on={screen === "ride"} onClick={() => go("ride")} />
          <BottomTab icon={<MapIcon className="h-[22px] w-[22px]" />} label={t("nav.explorar")} on={screen === "explorar"} onClick={() => go("explorar")} />
          {/* "acceso" es el id interno histórico; visible: credencial Pedalea Seguro */}
          <BottomTab icon={<QrCode className="h-[22px] w-[22px]" />} label={t("nav.credencial")} on={screen === "acceso"} onClick={() => go("acceso")} />
          {/* Perfil Ciclista: id interno "ciclista" (el "perfil" del menú es Cuenta) */}
          <BottomTab icon={<Activity className="h-[22px] w-[22px]" />} label={t("nav.perfil")} on={screen === "ciclista"} onClick={() => go("ciclista")} />
        </div>
      </nav>

      {/* Menú lateral: PRO · Mi actividad · Cuenta · Plan actual */}
      <AppDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        pro={pro.active}
        username={me?.user.username}
        email={me?.user.email}
        onNavigate={(s) => go(s)}
        onIrDesafios={() => {
          setPerfilSeccion("desafios");
          go("ciclista");
        }}
      />

      {/* Modal contextual de funciones Pro (buscador / marcadores) */}
      <ProContextModal feature={proLock} onClose={() => setProLock(null)} onDiscover={() => { setProLock(null); go("planes"); }} />

      {/* ¿Fuiste en bici?: corrección del flag de vehículo detectado */}
      <VehicleConfirmModal pending={ride.pendingConfirm} onAnswer={ride.confirmVehicle} />

      {/* Fase única (motor GPS): ride interrumpido recuperable desde el
          checkpoint del motor — crasheo del WebView o muerte del proceso.
          Retomar continúa el ride; Descartar borra el checkpoint. */}
      {ride.recuperacion && (
        <DialogoRecuperarRide
          rec={ride.recuperacion}
          onRetomar={ride.retomarRide}
          onDescartar={ride.descartarRecuperacion}
        />
      )}

      {/* Fase F (v2.1 §6/§8): experiencia post-ride — solo rides GPS con
          ruta proyectada (routeRef). Al abrirse marca la copia local
          COMPLETADA (binaria) y ofrece registrar la experiencia con la
          fecha del ride y su rideId; jamás lleva la pista GPS. */}
      {ride.resumenCerrado?.source === "gps" && (
        <ExperienciaPostRide key={ride.resumenCerrado.id} resumen={ride.resumenCerrado} onCerrar={ride.descartarResumenCerrado} />
      )}

      {/* Detección de caída (2026-11-14): overlay "¿Estás bien?" a nivel
          de app, activo aunque el ciclista esté en otra pestaña. FASE 2:
          la detección es GENERAL (useSeguridadRide) y corre en cualquier
          ubicación; el parque solo aporta sus accesos como zonas de
          exclusión. Los teléfonos de emergencia son inyectables: fuera
          del parque se listan las líneas nacionales de siempre. */}
      <FallOverlay
        alert={seguridad.fallAlert}
        position={ride.position}
        onDismiss={seguridad.dismissFall}
        onHelp={seguridad.requestFallHelp}
      />
    </div>
  );
}

function BottomTab({ icon, label, on, onClick }: { icon: React.ReactNode; label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={on ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-bold transition-colors ${
        on ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <span className={`flex items-center justify-center rounded-full px-4 py-0.5 ${on ? "bg-emerald-600/15" : ""}`}>{icon}</span>
      {label}
    </button>
  );
}

/** Fase única: diálogo de recuperación de ride interrumpido. Minimal,
 *  coherente con los modales de la app (fondo oscuro fijo, borde,
 *  dos acciones). El texto lleva la fecha del checkpoint formateada. */
function DialogoRecuperarRide({
  rec,
  onRetomar,
  onDescartar,
}: {
  rec: { fecha: number; distanciaKm: number; elapsedMin: number };
  onRetomar: () => void;
  onDescartar: () => void;
}) {
  useLang();
  const fecha = new Date(rec.fecha);
  const hh = String(fecha.getHours()).padStart(2, "0");
  const mm = String(fecha.getMinutes()).padStart(2, "0");
  const texto = t("motor.recupTexto")
    .replace("{0}", rec.distanciaKm.toFixed(1))
    .replace("{1}", Math.round(rec.elapsedMin).toString())
    .replace("{2}", `${hh}:${mm}`);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5" role="dialog" aria-modal="true" aria-label={t("motor.recupTitulo")}>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
        <h2 className="text-base font-bold tracking-tight">{t("motor.recupTitulo")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{texto}</p>
        <div className="mt-4 flex gap-2">
          <button
            onClick={onRetomar}
            className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white active:scale-[0.98]"
          >
            {t("motor.recupRetomar")}
          </button>
          <button
            onClick={onDescartar}
            className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-muted-foreground active:scale-[0.98]"
          >
            {t("motor.recupDescartar")}
          </button>
        </div>
      </div>
    </div>
  );
}
