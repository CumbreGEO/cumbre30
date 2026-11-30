"use client";

// ============================================================
// useReglasParque - CONSUMIDOR Parquemet del ciclocomputador.
// ------------------------------------------------------------
// FASE 1 (2026-11-30): todas las reglas del parque San Cristóbal
// viven aquí (antes concentradas dentro de useRideEngine):
// geocerca con histéresis, accesos, zonas de riesgo, corredores
// direccionales, bajadas fiscalizadas, horario, detección de caída
// y fiscalización 30 km/h. La lógica es ReglasRideParque
// (src/lib/reglasRideParque.ts); este hook la registra como
// consumidora del motor, publica su estado a la UI de React y
// lleva la alerta de caída (overlay «¿Estás bien?»).
//
// El ciclocomputador (useRideEngine + src/motor) NO sabe nada de
// este módulo: sin registrarlo, el ride funciona completo en
// cualquier lugar y no se dispara ninguna regla del parque.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { ReglasRideParque, type EstadoVelocidad } from "@/lib/reglasRideParque";
import { RideNative, isNativeApp } from "@/lib/rideNative";
import { t } from "@/lib/i18n";
import type { ConsumidorRide, RideEngineApi } from "@/hooks/useRideEngine";

export function useReglasParque(ride: RideEngineApi) {
  // Estado de UI derivado del parque (mismas piezas que publicaba el
  // hook histórico; RideView y el resumen no cambian).
  const [insidePark, setInsidePark] = useState(false);
  const [speedState, setSpeedState] = useState<EstadoVelocidad>("ok");
  const [overLimitSec, setOverLimitSec] = useState(0);
  const [maxInParkKmh, setMaxInParkKmh] = useState<number | null>(null);
  // Detección de caída: alerta viva para el overlay "¿Estás bien?"
  // (se renderiza a nivel de app en page.tsx).
  const [fallAlert, setFallAlert] = useState<{ at: number; help: boolean } | null>(null);

  const reglasRef = useRef<ReglasRideParque | null>(null);
  const getReglas = useCallback((): ReglasRideParque => {
    if (!reglasRef.current) {
      reglasRef.current = new ReglasRideParque({
        log: (kind, text) => ride.logEvent(kind, text),
        alCaida: () => {
          setFallAlert({ at: Date.now(), help: false });
          ride.logEvent("danger", t("log.caidaDetectada"));
          // misma vibración de alerta de caída de siempre
          if (isNativeApp()) {
            void RideNative.vibrate({ pattern: [0, 400, 200, 400, 200, 400], repeat: 0 }).catch(() =>
              navigator.vibrate?.([400, 200, 400])
            );
          } else {
            navigator.vibrate?.([400, 200, 400, 200, 400]);
          }
        },
      });
    }
    return reglasRef.current;
  }, [ride.logEvent]);

  /** Publica los contadores de la clase al estado de React. */
  const sincronizar = useCallback(() => {
    const r = getReglas();
    setInsidePark(r.dentro);
    setSpeedState(r.estadoVel);
    setOverLimitSec(r.overLimitSec);
    setMaxInParkKmh(r.maxEnParque);
  }, [getReglas]);

  const dismissFall = useCallback(() => {
    setFallAlert(null);
    ride.logEvent("info", t("log.caidaBien"));
  }, [ride.logEvent]);

  const requestFallHelp = useCallback(() => {
    setFallAlert((prev) => (prev ? { ...prev, help: true } : prev));
    ride.logEvent("danger", t("log.caidaAyuda"));
  }, [ride.logEvent]);

  // Registro como consumidor del ciclocomputador (una vez por montaje;
  // registrarConsumidor es estable). El desmontaje libera la suscripción.
  useEffect(() => {
    const consumidor: ConsumidorRide = {
      alFix: (ctx) => {
        getReglas().alFix(ctx);
        sincronizar();
      },
      alIniciar: () => {
        getReglas().reiniciar();
        getReglas().cargarBajadas30();
        getReglas().alIniciar();
        sincronizar();
      },
      alPausar: () => {
        getReglas().alPausar();
        sincronizar();
      },
      alReanudar: () => {
        getReglas().alReanudar();
      },
      alRetomar: (extra) => {
        getReglas().reiniciar();
        getReglas().retomarDe(extra);
        sincronizar();
      },
      alReiniciar: () => {
        getReglas().reiniciar();
        setFallAlert(null);
        sincronizar();
      },
      extraCheckpoint: () => getReglas().extrasCheckpoint(),
      extraResumen: () => getReglas().resumenParque(),
    };
    return ride.registrarConsumidor(consumidor);
  }, [ride.registrarConsumidor, getReglas, sincronizar]);

  return {
    /** true = dentro de la geocerca del parque (histéresis 18 m). */
    insidePark,
    /** Fiscalización 30 km/h: ok | caution | over (solo dentro). */
    speedState,
    /** Segundos sobre el límite dentro del parque. */
    overLimitSec,
    /** Velocidad máxima dentro del parque (null si nunca entró). */
    maxInParkKmh,
    /** Alerta de caída confirmada (overlay a nivel de app). */
    fallAlert,
    dismissFall,
    requestFallHelp,
  };
}

export type ReglasParqueApi = ReturnType<typeof useReglasParque>;
