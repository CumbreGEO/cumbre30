"use client";

// ============================================================
// useRideEngine - adaptador del MOTOR GPS al producto Cumbre30.
// ------------------------------------------------------------
// FASE 1 (2026-11-30, evolución estratégica a ciclocomputador
// integral): el ciclocomputador es el PRODUCTO CENTRAL y este hook
// ya NO contiene ninguna regla del parque San Cristóbal. El núcleo
// de captura, procesamiento, métricas y sesión vive en src/motor/*
// (agnóstico de React y de Parquemet, reutilizable); las reglas
// especializadas (geocerca, accesos, zonas, corredores, bajadas 30,
// horario, fiscalización 30 km/h, caída) son CONSUMIDORAS que se
// registran con registrarConsumidor() y viven en
// src/lib/reglasRideParque.ts + src/hooks/useReglasParque.ts.
// Sin consumidores registrados, el ciclocomputador funciona
// completo en cualquier lugar del mundo: nada del ciclo de vida ni
// de las métricas depende de estar dentro del parque.
//
// Responsabilidades genéricas del hook:
//   · inyecta la fuente (nativa/web/sim) y el modo ahorro;
//   · curso (rumbo) y huella de vehículo motorizado (genéricos);
//   · velocidad del sensor de rueda CSC como fuente preferente de
//     PANTALLA cuando está fresca (setVelocidadSensor, FASE 1 §5 —
//     antes el callback onSensorSpeed nunca se conectaba);
//   · ciclo de vida + checkpoint/recuperación + tic de reloj;
//   · GPS ambiental sin ride + Wake Lock;
//   · persistencia del resumen (historial + sync). Los campos del
//     parque del resumen (maxInParkKmh/inParkKm/overLimitSec) los
//     aporta el consumidor vía extraResumen(): el esquema del
//     historial, del servidor y de los desafíos no cambia.
//
// Correcciones de la auditoría original integradas en el núcleo:
//   P0-1 checkpoint + recuperación de ride (motor/persistencia),
//   P0-2 banda muerta de distancia (motor/metricas),
//   P0-3 altitud nunca 0 + calidad vertical (fuente + metricas),
//   P0-4 histéresis de desnivel (motor/metricas),
//   P0-5 tiempos por reloj (motor/metricas + actividad),
//   P1-1 pausa/reanudación automáticas (motor/actividad),
//   P1-9 Kalman adaptativo + extrapolación de frenada (motor/kalman).
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { haversineM, bearingDeg, type LatLng } from "@/lib/geo";
import { alerts } from "@/lib/alertEngine";
import { saltarFix, wakeLockSuspendido } from "@/lib/rideBateria";
import { t } from "@/lib/i18n";
import { RideNative, isNativeApp } from "@/lib/rideNative";
import { saveRide, type RideSummary, type TrackPt } from "@/lib/history";
import { computeRideMetrics } from "@/lib/rideMetrics";
import { getRideWeights } from "@/lib/rideWeights";
import { augmentRideOffRoad } from "@/lib/rideOffroad";
import { isMotorizedRide, VEH_LIMIT_KMH, VEH_STREAK_SEC, VEH_TOTAL_SEC } from "@/lib/vehicleDetect";
import { syncRideAfterSave, markRideAsBike } from "@/lib/sync";
import { rutaProyectadaStore, conRouteRef } from "@/lib/rutaProyectada";
import { MotorGPS } from "@/motor/nucleo";
import { crearFuenteNativa, crearFuenteWeb, crearFuenteSim } from "@/lib/fuentes-motor";
import { autoPausaActivada, leerConfigMotor } from "@/lib/motorPerfil";
import { crearAlmacenDuradero, type AlmacenDuradero } from "@/lib/almacenDuradero";
import { modalidadActual, guardarModalidadActual, modalidadDe, terrenoDe, type Modalidad, type Terreno } from "@/lib/modalidades";
import type { EventoMotor, FixBruto } from "@/motor/tipos";

export type SpeedState = "ok" | "caution" | "over";
export type RideStatus = "idle" | "running" | "paused";
export type Source = "gps" | "sim";

export type RideEvent = {
  t: number;
  kind: "info" | "warn" | "danger" | "zone" | "gate";
  text: string;
};

export type GpsStatus = "idle" | "requesting" | "active" | "denied" | "error";

/** Ride interrumpido (checkpoint) que puede retomarse tras un cierre
 *  inesperado del WebView o del proceso Android. */
export type RecuperacionPendiente = {
  fecha: number;
  distanciaKm: number;
  elapsedMin: number;
  fuente: "nativa" | "web" | "sim";
};

/** Extras opacos que viajan en el checkpoint del motor (contadores
 *  propios del hook + los de los consumidores especializados). */
export type ExtraCheckpoint = Record<string, number | boolean | string | null>;

/** Contexto de un fix aceptado que se entrega a los consumidores
 *  especializados (mismo objeto que consume ReglasRideParque). */
export type CtxFixConsumidor = {
  fix: FixBruto;
  /** Fix aceptado previo (para deltas); null al comienzo. */
  previo: FixBruto | null;
  velKmh: number;
  dtSec: number;
  pendientePct: number;
  /** Pausa manual activa: no acumular ni avisar. */
  pausada: boolean;
  /** FSM del motor en "corriendo" (la auto-pausa da false). */
  corriendo: boolean;
};

/** Consumidor especializado del ciclocomputador (FASE 1). Parquemet
 *  es UN consumidor (useReglasParque); otro parque u otro módulo
 *  registra el suyo sin tocar este hook ni el motor. */
export type ConsumidorRide = {
  /** Fix validado del motor (~1 Hz). */
  alFix?(ctx: CtxFixConsumidor): void;
  /** Nuevo ride (botón Iniciar): avisos de arranque tras el reset. */
  alIniciar?(): void;
  /** Pausa manual. */
  alPausar?(): void;
  /** Reanudación manual. */
  alReanudar?(): void;
  /** Ride interrumpido retomado: restaurar contadores del checkpoint. */
  alRetomar?(extra: ExtraCheckpoint | undefined): void;
  /** Reset general al finalizar (y limpiar estados de UI propios). */
  alReiniciar?(): void;
  /** Contadores propios para el checkpoint del motor. */
  extraCheckpoint?(): ExtraCheckpoint | undefined;
  /** Campos del RideSummary que dependen del consumidor. */
  extraResumen?(): Partial<Pick<RideSummary, "maxInParkKmh" | "inParkKm" | "overLimitSec">> | undefined;
};

const TICK_MS = 500;
/** Ventana de frescura de la velocidad del sensor de rueda CSC: los
 *  sensores solo emiten con la rueda girando, así que una lectura
 *  más vieja que esto deja de representar la velocidad actual. */
const SENSOR_FRESH_MS = 3000;

function pushEvent(list: RideEvent[], ev: RideEvent): RideEvent[] {
  return [...list.slice(-40), ev];
}

export function useRideEngine() {
  const [status, setStatus] = useState<RideStatus>("idle");
  const [source, setSource] = useState<Source>("sim");
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("idle");
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [course, setCourse] = useState<number | null>(null); // rumbo nativo del GPS (v1.12.8)
  const [speedKmh, setSpeedKmh] = useState(0);
  const [maxKmh, setMaxKmh] = useState(0);
  const [avgKmh, setAvgKmh] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [gainM, setGainM] = useState(0);
  const [slopePct, setSlopePct] = useState(0);
  const [events, setEvents] = useState<RideEvent[]>([]);
  const [track, setTrack] = useState<LatLng[]>([]);
  const [position, setPosition] = useState<LatLng | null>(null);
  // Auto-pausa (fase única): el ride sigue "running" pero la FSM del
  // motor lo marcó detenido; la UI muestra el chip correspondiente.
  const [autoPausada, setAutoPausada] = useState(false);
  // Ride sospechoso de vehículo esperando la confirmación del usuario
  // ("¿fuiste en bici?"). Ya está guardado (con el flag) y sincronizado:
  // esta confirmación solo corrige el flag si fue falso positivo.
  const [pendingConfirm, setPendingConfirm] = useState<RideSummary | null>(null);
  const pendingRef = useRef<RideSummary | null>(null);
  useEffect(() => { pendingRef.current = pendingConfirm; }, [pendingConfirm]);
  // Fase F (v2.1 §8): resumen del ride recién cerrado — con routeRef
  // cuando había una ruta proyectada al cerrar. Solo alimenta el
  // prompt de experiencia post-ride; el ride mismo no cambia.
  const [resumenCerrado, setResumenCerrado] = useState<RideSummary | null>(null);
  // Recuperación de ride interrumpido (checkpoint del motor).
  const [recuperacion, setRecuperacion] = useState<RecuperacionPendiente | null>(null);
  // FASE 3: modalidad de la actividad (se elige ANTES de iniciar; se
  // recuerda la última usada) y terreno opcional. Viajan al summary
  // al cerrar el ride; no tocan al motor.
  const [modalidad, setModalidadEstado] = useState<Modalidad>(() => modalidadActual());
  const [terreno, setTerrenoEstado] = useState<Terreno | undefined>(undefined);

  // --- huella de vehículo motorizado (GENÉRICA, ver lib/vehicleDetect):
  // funciona en cualquier lugar, no es una regla del parque. ---
  const veh = useRef({ sec: 0, streakSec: 0, streakMax: 0, notified: false });
  // Fix aceptado previo (curso derivado y deltas de los consumidores).
  const prevFixRef = useRef<FixBruto | null>(null);
  // Consumidores especializados registrados (Parquemet, u otro parque).
  const consumidores = useRef<Set<ConsumidorRide>>(new Set());
  // Velocidad del sensor de rueda CSC (última lectura y su hora).
  const sensorRef = useRef<{ kmh: number; t: number } | null>(null);

  // --- motor (núcleo reutilizable) ---
  const motorRef = useRef<MotorGPS | null>(null);
  const fuenteRef = useRef<{ tipo: "nativa" | "web" | "sim" } | null>(null);
  // Almacén DURADERO del checkpoint (localStorage + espejo nativo por
  // Filesystem). Cierre de fase única: la app INYECTA su persistencia
  // al motor — el contrato AlmacenCheckpoint no cambia.
  const almacenRef = useRef<AlmacenDuradero | null>(null);
  function getAlmacen(): AlmacenDuradero {
    if (!almacenRef.current) almacenRef.current = crearAlmacenDuradero();
    return almacenRef.current;
  }
  function getMotor(): MotorGPS {
    if (!motorRef.current) {
      // Perfil de actividad del consumidor (Cumbre30) inyectado como
      // config parcial; defectos = comportamiento histórico del motor.
      motorRef.current = new MotorGPS({ config: leerConfigMotor(), almacen: getAlmacen() });
      motorRef.current.on((e) => eventoRef.current(e));
    }
    return motorRef.current;
  }

  const logEvent = useCallback((kind: RideEvent["kind"], text: string) => {
    setEvents((prev) => pushEvent(prev, { t: Date.now(), kind, text }));
  }, []);

  /** Registra un consumidor especializado (FASE 1). Devuelve la
   *  des-suscripción. Estable entre renders. */
  const registrarConsumidor = useCallback((c: ConsumidorRide) => {
    consumidores.current.add(c);
    return () => {
      consumidores.current.delete(c);
    };
  }, []);

  /** Velocidad del sensor de rueda CSC (FASE 1 §5): kmh por lectura,
   *  null al desconectar. Mientras la lectura sea fresca (rueda
   *  girando), la PANTALLA prefiere el sensor al GPS — sin el lag del
   *  filtro GPS (etiqueta «sustituye GPS» del panel). Las métricas
   *  guardadas y las alertas siguen del motor GPS (ver informe FASE 1). */
  const setVelocidadSensor = useCallback((kmh: number | null) => {
    sensorRef.current = kmh === null ? null : { kmh, t: Date.now() };
  }, []);

  // FASE 3: selección de modalidad (recordar la última usada) y
  // terreno opcional; ambos con saneo contra la lista cerrada.
  const setModalidad = useCallback((m: string) => {
    const v = modalidadDe(m);
    guardarModalidadActual(v);
    setModalidadEstado(v);
  }, []);
  const setTerreno = useCallback((t: string | undefined) => {
    setTerrenoEstado(terrenoDe(t));
  }, []);

  /** Velocidad a mostrar: sensor CSC fresco tiene prioridad sobre GPS. */
  function velocidadVisible(gpsKmh: number): number {
    const s = sensorRef.current;
    return s !== null && Date.now() - s.t <= SENSOR_FRESH_MS ? s.kmh : gpsKmh;
  }

  /** Contadores combinados para el checkpoint del motor: los genéricos
   *  del hook (vehículo) + los de cada consumidor registrado. */
  const aplicarExtras = useCallback(() => {
    let extra: ExtraCheckpoint = { vehSec: veh.current.sec, vehStreakMax: veh.current.streakMax };
    for (const c of consumidores.current) {
      const ex = c.extraCheckpoint?.();
      if (ex) extra = { ...extra, ...ex };
    }
    getMotor().setExtra(extra);
  }, []);

  /** Publicación de UI del estado del MOTOR (fixes, métricas, track). */
  const publicarMotor = useCallback((fix: FixBruto, velKmh: number, m: {
    distanciaM: number; movingSec: number; elapsedSec: number; velMaxKmh: number;
    gainM: number; pendientePct: number;
  }) => {
    setSpeedKmh(velocidadVisible(velKmh));
    setMaxKmh((mx) => Math.max(mx, velKmh));
    setAvgKmh(m.movingSec > 2 ? (m.distanciaM / m.movingSec) * 3.6 : 0);
    setDistanceKm(m.distanciaM / 1000);
    setElapsedSec(m.elapsedSec);
    setGainM(m.gainM);
    setSlopePct(m.pendientePct);
    setAccuracyM(fix.accuracyM);
    setPosition(fix);
    // Recorrido de UI (más denso que el track GPX; el GPX sale del motor)
    if (fix.accuracyM < 60) {
      setTrack((tr) => (tr.length && haversineM(tr[tr.length - 1], fix) < 2 ? tr : [...tr.slice(-6000), fix]));
    }
  }, []);

  /** Despachador de eventos del motor (referencia mutable: sin cierres
   *  obsoletos entre renders). Curso y vehículo —genéricos— corren
   *  aquí; los consumidores especializados van al final, igual que
  *  cuando las reglas del parque vivían dentro del hook. */
  const eventoRef = useRef<(e: EventoMotor) => void>(() => undefined);
  eventoRef.current = (e: EventoMotor) => {
    switch (e.tipo) {
      case "fix": {
        publicarMotor(e.fix, e.velKmh, {
          distanciaM: e.metricas.distanciaM,
          movingSec: e.metricas.movingSec,
          elapsedSec: e.metricas.elapsedSec,
          velMaxKmh: e.metricas.velMaxKmh,
          gainM: e.metricas.gainM,
          pendientePct: e.metricas.pendientePct,
        });
        // Rumbo (v1.12.8): bearing nativo con avance ≥4 km/h; en web,
        // derivado por delta con avance real (≥4 km/h y ≥3 m).
        const previo = prevFixRef.current;
        let curso: number | null = null;
        if (e.fix.bearing !== null && e.velKmh >= 4) curso = e.fix.bearing;
        else if (!e.fix.bearing && previo && e.velKmh >= 4) {
          const dd = haversineM(previo, e.fix);
          if (dd >= 3) curso = bearingDeg(previo, e.fix);
        }
        setCourse(curso);
        // Huella de vehículo motorizado (genérica; la pausa no acumula)
        const pausada = e.estado === "pausada";
        if (!pausada) {
          const v = veh.current;
          if (e.velKmh > VEH_LIMIT_KMH) {
            v.sec += e.dtSec;
            v.streakSec += e.dtSec;
            if (v.streakSec > v.streakMax) v.streakMax = v.streakSec;
            if (!v.notified && (v.streakMax >= VEH_STREAK_SEC || v.sec >= VEH_TOTAL_SEC)) {
              v.notified = true;
              logEvent("warn", t("log.vehiculo"));
            }
          } else {
            v.streakSec = 0;
          }
        }
        // Consumidores especializados (p. ej. Parquemet): mismos datos
        // que recibía la regla cuando vivía dentro de este hook.
        for (const c of consumidores.current) {
          c.alFix?.({
            fix: e.fix,
            previo,
            velKmh: e.velKmh,
            dtSec: e.dtSec,
            pendientePct: e.metricas.pendientePct,
            pausada,
            corriendo: e.estado === "corriendo",
          });
        }
        prevFixRef.current = e.fix;
        if (!pausada) aplicarExtras();
        break;
      }
      case "estado": {
        if (e.motivo === "auto-parada") {
          setAutoPausada(true);
          logEvent("info", t("log.autoPausa"));
        } else if (e.motivo === "auto-reanudada") {
          setAutoPausada(false);
          logEvent("info", t("log.autoReanudado"));
        }
        break;
      }
      case "alerta": {
        if (e.codigo === "senal-obsoleta") {
          setGpsStatus((s) => (s === "active" ? s : s));
        }
        break;
      }
    }
  };

  const resetVehiculo = useCallback(() => {
    const v = veh.current;
    v.sec = 0;
    v.streakSec = 0;
    v.streakMax = 0;
    v.notified = false;
  }, []);

  /** Fuente según origen, envuelta con el modo ahorro: el consumidor
   *  decide saltar fixes (1 de cada 2 con ahorro activo; el motor no
   *  sabe nada de batería). saltarFix consulta el estado en VIVO, así
   *  que activar/desactivar el ahorro en marcha funciona igual que
   *  antes. elapsed y distancia no se pierden: el núcleo usa el
   *  último fix aceptado como referencia del delta. */
  const crearFuente = useCallback((src: Source) => {
    const base =
      src === "sim"
        ? crearFuenteSim({ speedScale: 12, tickMs: TICK_MS })
        : isNativeApp()
          ? crearFuenteNativa()
          : crearFuenteWeb();
    fuenteRef.current = { tipo: base.tipo };
    return {
      tipo: base.tipo,
      iniciar: (entregar: (f: FixBruto) => void, err: (m: string) => void) =>
        base.iniciar((f) => {
          if (saltarFix(f.t)) return;
          entregar(f);
        }, err),
      detener: () => base.detener(),
    };
  }, []);

  const start = useCallback((src: Source) => {
    alerts.unlock();
    resetVehiculo();
    const e = getMotor();
    // sesión previa (si la hubiese) se cierra sin guardar
    e.detener();
    setSource(src);
    setEvents([]);
    setTrack([]);
    setSpeedKmh(0);
    setMaxKmh(0);
    setAvgKmh(0);
    setDistanceKm(0);
    setElapsedSec(0);
    setGainM(0);
    setSlopePct(0);
    setAccuracyM(null);
    setPosition(null);
    setResumenCerrado(null);
    setAutoPausada(false);
    setStatus("running");
    setRecuperacion(null);
    prevFixRef.current = null;
    sensorRef.current = null;
    logEvent("info", src === "gps" ? t("log.rideGps") : t("log.rideDemo"));
    // Consumidores: reset + avisos de arranque (p. ej. horario del parque)
    for (const c of consumidores.current) c.alIniciar?.();
    if (!wakeLockSuspendido()) void alerts.requestWakeLock();
    aplicarExtras();
    e.iniciar(crearFuente(src));
  }, [logEvent, resetVehiculo, aplicarExtras, crearFuente]);

  /** Retoma un ride interrumpido desde el checkpoint del motor. */
  const retomarRide = useCallback(() => {
    const e = getMotor();
    const cp = e.leerRecuperacion();
    if (!cp) return;
    // restaura contadores genéricos guardados en el checkpoint
    const ex = (cp.extra ?? {}) as ExtraCheckpoint;
    const v = veh.current;
    v.sec = typeof ex.vehSec === "number" ? ex.vehSec : 0;
    v.streakSec = 0;
    v.streakMax = typeof ex.vehStreakMax === "number" ? ex.vehStreakMax : 0;
    v.notified = false;
    // consumidores: restauran SUS contadores del mismo checkpoint
    for (const c of consumidores.current) c.alRetomar?.(ex);
    const src: Source = cp.fuente === "sim" ? "sim" : "gps";
    setSource(src);
    setEvents([]);
    setTrack([]);
    setSpeedKmh(0);
    setMaxKmh(cp.metricas.velMaxKmh);
    setAvgKmh(0);
    setDistanceKm(cp.metricas.distanciaM / 1000);
    setElapsedSec(cp.metricas.elapsedSec);
    setGainM(cp.metricas.gainM);
    setSlopePct(cp.metricas.pendientePct);
    setAccuracyM(null);
    setPosition(null);
    setResumenCerrado(null);
    setAutoPausada(cp.estado === "autoPausada");
    setStatus("running");
    setRecuperacion(null);
    prevFixRef.current = null;
    sensorRef.current = null;
    logEvent("info", t("log.rideRetomado"));
    if (!wakeLockSuspendido()) void alerts.requestWakeLock();
    // track de UI desde el checkpoint
    for (const pt of cp.track) setTrack((tr) => [...tr.slice(-6000), { lat: pt[0], lon: pt[1] }]);
    e.retomar(cp, crearFuente(src));
  }, [logEvent, crearFuente]);

  /** Descarta un ride interrumpido (borra el checkpoint). */
  const descartarRecuperacion = useCallback(() => {
    getMotor().descartarRecuperacion();
    setRecuperacion(null);
    logEvent("info", t("log.recupDescartado"));
  }, [logEvent]);

  // Recuperación pendiente al abrir la app. Primero PRECARGA el espejo
  // nativo duradero (archivo en Directory.Data) y recién entonces
  // pregunta por el ride interrumpido: la capa nativa puede contener
  // un checkpoint más reciente que el localStorage del WebView.
  useEffect(() => {
    let cancelado = false;
    void (async () => {
      await getAlmacen().precargar();
      if (cancelado) return;
      const cp = getMotor().leerRecuperacion();
      if (cp) {
        setRecuperacion({
          fecha: cp.ultimoGuardadoTs,
          distanciaKm: cp.metricas.distanciaM / 1000,
          elapsedMin: cp.metricas.elapsedSec / 60,
          fuente: cp.fuente,
        });
      }
    })();
    return () => {
      cancelado = true;
    };
  }, []);

  const pause = useCallback(() => {
    const e = getMotor();
    if (e.estado !== "corriendo" && e.estado !== "autoPausada") return;
    e.pausar();
    for (const c of consumidores.current) c.alPausar?.();
    alerts.stopAll();
    setStatus("paused");
    setSpeedKmh(0);
    setAutoPausada(false);
    logEvent("info", t("log.pausa"));
  }, [logEvent]);

  const resume = useCallback(() => {
    const e = getMotor();
    if (e.estado !== "pausada" && e.estado !== "autoPausada") return;
    e.reanudar();
    for (const c of consumidores.current) c.alReanudar?.();
    setStatus("running");
    setAutoPausada(false);
    logEvent("info", t("log.reanudado"));
  }, [logEvent]);

  const stop = useCallback(() => {
    const e = getMotor();
    const snap = e.detener();
    alerts.stopAll();
    alerts.releaseWakeLock();
    // Un ride pausado también se guarda: la pausa no borra lo pedaleado.
    const m = snap?.metricas;
    if (m && (m.distanciaM > 50 || m.elapsedSec > 10)) {
      const movingAvg = m.movingSec > 2 ? (m.distanciaM / m.movingSec) * 3.6 : 0;
      const vehicleSuspect =
        source === "gps" &&
        isMotorizedRide({
          vehSec: veh.current.sec,
          vehStreakSec: veh.current.streakMax,
          avgKmh: movingAvg,
          movingSec: m.movingSec,
          maxKmh: m.velMaxKmh,
        });
      const trackPts: TrackPt[] = (snap?.track ?? []).map((pt) => [
        pt[0],
        pt[1],
        pt[2] ?? m.altMinM ?? 0,
        pt[3],
      ]);
      const metrics =
        source === "gps" && trackPts.length > 2 ? computeRideMetrics(trackPts, getRideWeights()) : null;
      // Campos que dependen de consumidores especializados (Parquemet):
      // sin consumidor registrado quedan como siempre en rides fuera del
      // parque (null / 0) — el esquema del historial no cambia.
      let extrasResumen: Partial<Pick<RideSummary, "maxInParkKmh" | "inParkKm" | "overLimitSec">> = {};
      for (const c of consumidores.current) {
        const ex = c.extraResumen?.();
        if (ex) extrasResumen = { ...extrasResumen, ...ex };
      }
      const summary: RideSummary = conRouteRef({
        id: crypto.randomUUID(),
        dateISO: new Date().toISOString(),
        source: source,
        distanceKm: m.distanciaM / 1000,
        maxKmh: m.velMaxKmh,
        maxInParkKmh: extrasResumen.maxInParkKmh ?? null,
        inParkKm: extrasResumen.inParkKm ?? 0,
        avgKmh: movingAvg,
        elapsedSec: m.elapsedSec,
        gainM: m.gainM,
        overLimitSec: extrasResumen.overLimitSec ?? 0,
        motorized: vehicleSuspect || undefined,
        metrics: metrics ?? undefined,
        track: source === "gps" && trackPts.length > 1 ? trackPts : undefined,
        // FASE 3: clasificación de la actividad (modalidad elegida al
        // iniciar + terreno opcional; default "ruta" para compatibilidad).
        modalidad,
        terreno,
      }, rutaProyectadaStore.get());
      saveRide(summary);
      setResumenCerrado(summary);
      logEvent("info", t("log.guardado"));
      void syncRideAfterSave(summary);
      if (metrics) void augmentRideOffRoad(summary, (s) => void syncRideAfterSave(s));
      if (vehicleSuspect) setPendingConfirm(summary);
    }
    for (const c of consumidores.current) c.alReiniciar?.();
    resetVehiculo();
    setStatus("idle");
    setGpsStatus("idle");
    setSpeedKmh(0);
    setAutoPausada(false);
  }, [logEvent, source, resetVehiculo, modalidad, terreno]);

  const confirmVehicle = useCallback((wasBike: boolean) => {
    const s = pendingRef.current;
    pendingRef.current = null;
    setPendingConfirm(null);
    if (!s) return;
    if (!wasBike) return;
    void markRideAsBike(s);
  }, []);

  const descartarResumenCerrado = useCallback(() => setResumenCerrado(null), []);

  // Re-adquirir Wake Lock al volver a la app + checkpoint al ocultar
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        // checkpoint de emergencia al salir de primer plano
        getMotor().forzarCheckpoint();
      } else if (status === "running") {
        void alerts.reacquireIfVisible();
      }
    };
    const onHide = () => getMotor().forzarCheckpoint();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
    };
  }, [status]);

  // Tic de reloj: el tiempo transcurrido y el promedio siguen vivos
  // aunque la señal falle (elapsed es por reloj, no por fixes).
  useEffect(() => {
    if (status !== "running") return;
    const iv = setInterval(() => {
      const e = getMotor();
      // el perfil (auto-pausa) puede cambiar en Ajustes en vivo
      e.setAutoPausa(autoPausaActivada());
      const snap = e.snapshot();
      if (!snap) return;
      setElapsedSec(snap.metricas.elapsedSec);
      setAvgKmh(snap.metricas.movingSec > 2 ? (snap.metricas.distanciaM / snap.metricas.movingSec) * 3.6 : 0);
    }, TICK_MS);
    return () => clearInterval(iv);
  }, [status]);

  // --- GPS ambiental (app cargada, sin ride activo): mapa y navegación
  // parten en TU ubicación. No toca estadísticas. Fase única (A.8): se
  // DETIENE con la app oculta o bloqueada — el chip GNSS no queda vivo
  // sin actividad (auditoría R7); al volver, se reabre. ---
  const ambientRef = useRef<number | null>(null);
  const stopAmbiente = useCallback(() => {
    if (ambientRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(ambientRef.current);
      ambientRef.current = null;
    }
  }, []);
  useEffect(() => {
    if (status !== "idle") return; // durante el ride el GPS del ride manda
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    const abrir = () => {
      if (ambientRef.current !== null || document.visibilityState !== "visible") return;
      setGpsStatus((s) => (s === "idle" || s === "error" ? "requesting" : s));
      ambientRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsStatus("active");
          setAccuracyM(pos.coords.accuracy ?? null);
          setPosition({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) setGpsStatus("denied");
          else setGpsStatus((s) => (s === "requesting" ? "error" : s));
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
      );
    };
    abrir();
    const onVis = () => {
      if (document.visibilityState === "hidden") stopAmbiente();
      else abrir();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stopAmbiente();
    };
  }, [status, stopAmbiente]);

  // Limpieza al desmontar
  useEffect(() => () => {
    getMotor().forzarCheckpoint();
    motorRef.current?.detener();
    alerts.stopAll();
  }, []);

  return {
    status, source, gpsStatus, accuracyM,
    speedKmh, maxKmh, avgKmh, distanceKm, elapsedSec, gainM, slopePct,
    autoPausada,
    events, track, position, course,
    pendingConfirm, confirmVehicle,
    resumenCerrado, descartarResumenCerrado,
    recuperacion, retomarRide, descartarRecuperacion,
    start, pause, resume, stop,
    // FASE 1: extensión para consumidores especializados y sensor CSC
    logEvent, registrarConsumidor, setVelocidadSensor,
    // FASE 3: modalidad de la actividad (selección antes de iniciar)
    modalidad, setModalidad, terreno, setTerreno,
  };
}

/** API completa del hook (para consumidores que lo reciben completo,
 *  p. ej. useReglasParque). */
export type RideEngineApi = ReturnType<typeof useRideEngine>;
