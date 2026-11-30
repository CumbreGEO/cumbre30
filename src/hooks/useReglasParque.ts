"use client";

// ============================================================
// useReglasParque - CONSUMIDOR Parquemet del ciclocomputador.
// ------------------------------------------------------------
// FASE 1 (2026-11-30): todas las reglas del parque San Cristóbal
// viven aquí (antes concentradas dentro de useRideEngine).
// FASE 2 (2026-11-30): la detección de caída deja de ser una regla
// del parque — es una capacidad general (useSeguridadRide +
// seguridadRide.ts) que funciona en cualquier lugar. Este hook se
// limita a registrar los accesos del parque como ZONAS DE EXCLUSIÓN
// de la seguridad general (parar en una portería es normal), sin
// que el módulo general sepa nada de Parquemet.
//
// El ciclocomputador (useRideEngine + src/motor) NO sabe nada de
// este módulo: sin registrarlo, el ride funciona completo en
// cualquier lugar y no se dispara ninguna regla del parque.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { ReglasRideParque, type EstadoVelocidad } from "@/lib/reglasRideParque";
import { registrarZonasExclusionSeguridad } from "@/lib/seguridadRide";
import { GATES } from "@/lib/park";
import type { ConsumidorRide, RideEngineApi } from "@/hooks/useRideEngine";

export function useReglasParque(ride: RideEngineApi) {
  // Estado de UI derivado del parque (mismas piezas que publicaba el
  // hook histórico; RideView y el resumen no cambian).
  const [insidePark, setInsidePark] = useState(false);
  const [speedState, setSpeedState] = useState<EstadoVelocidad>("ok");
  const [overLimitSec, setOverLimitSec] = useState(0);
  const [maxInParkKmh, setMaxInParkKmh] = useState<number | null>(null);

  const reglasRef = useRef<ReglasRideParque | null>(null);
  const getReglas = useCallback((): ReglasRideParque => {
    if (!reglasRef.current) {
      reglasRef.current = new ReglasRideParque({
        log: (kind, text) => ride.logEvent(kind, text),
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

  // Registro como consumidor del ciclocomputador (una vez por montaje;
  // registrarConsumidor es estable). El desmontaje libera la suscripción.
  useEffect(() => {
    // FASE 2: los accesos del parque son zonas de exclusión de la
    // seguridad GENERAL (fallDetect/seguridadRide): no evaluar caídas
    // a < 60 m de una portería, como siempre, pero ahora vía
    // inyección — el módulo general no importa park.ts.
    registrarZonasExclusionSeguridad(
      GATES.map((g) => ({ lat: g.position.lat, lon: g.position.lon, radioM: 60 }))
    );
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
  };
}

export type ReglasParqueApi = ReturnType<typeof useReglasParque>;
