"use client";

// ============================================================
// useSeguridadRide - CONSUMIDOR GENERAL de seguridad (FASE 2).
// ------------------------------------------------------------
// Registra SeguridadRide (src/lib/seguridadRide.ts) como
// consumidor del motor y publica la alerta de caída a la UI de
// React (overlay «¿Estás bien?» a nivel de app en page.tsx).
// Funciona CON o SIN Parquemet: es una capacidad general del
// ciclocomputador, no una regla del parque.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { crearSeguridadRide, liberarSeguridadRide } from "@/lib/seguridadRide";
import { RideNative, isNativeApp } from "@/lib/rideNative";
import { t } from "@/lib/i18n";
import type { ConsumidorRide, RideEngineApi } from "@/hooks/useRideEngine";

export function useSeguridadRide(ride: RideEngineApi) {
  // Alerta de caída viva para el overlay (se renderiza a nivel de app).
  const [fallAlert, setFallAlert] = useState<{ at: number; help: boolean } | null>(null);

  const dismissFall = useCallback(() => {
    setFallAlert(null);
    ride.logEvent("info", t("log.caidaBien"));
  }, [ride.logEvent]);

  const requestFallHelp = useCallback(() => {
    setFallAlert((prev) => (prev ? { ...prev, help: true } : prev));
    ride.logEvent("danger", t("log.caidaAyuda"));
  }, [ride.logEvent]);

  // Registro como consumidor del ciclocomputador (una vez por montaje;
  // registrarConsumidor es estable). El desmontaje libera la
  // suscripción y la instancia del registro de zonas de sesión.
  useEffect(() => {
    const seguridad = crearSeguridadRide({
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
    const consumidor: ConsumidorRide = {
      alFix: (ctx) => seguridad.alFix(ctx),
      alIniciar: () => seguridad.alIniciar(),
      alPausar: () => seguridad.alPausar(),
      alReanudar: () => seguridad.alReanudar(),
      alRetomar: (extra) => seguridad.alRetomar(extra),
      alReiniciar: () => {
        seguridad.alReiniciar();
        setFallAlert(null);
      },
      extraCheckpoint: () => seguridad.extrasCheckpoint(),
    };
    const baja = ride.registrarConsumidor(consumidor);
    return () => {
      baja();
      liberarSeguridadRide(seguridad);
    };
  }, [ride.registrarConsumidor, ride.logEvent]);

  return {
    /** Alerta de caída confirmada (overlay a nivel de app). */
    fallAlert,
    dismissFall,
    requestFallHelp,
  };
}

export type SeguridadRideApi = ReturnType<typeof useSeguridadRide>;
