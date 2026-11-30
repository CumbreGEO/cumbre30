"use client";

// ============================================================
// seguridadRide - CONSUMIDOR GENERAL de seguridad del
// ciclocomputador (FASE 2, 2026-11-30).
// ------------------------------------------------------------
// La detección de caídas (fallDetect.ts, 100% GPS) vivía dentro
// del consumidor Parquemet: sin el parque registrado no había
// seguridad en ningún otro lugar. Desde FASE 2 es una capacidad
// general: este consumidor se registra SIEMPRE (con o sin
// Parquemet) y funciona en cualquier ubicación.
//
//   · Corre en cada fix no pausado (corriendo o auto-pausada: la
//     inmovilidad post-golpe también auto-pausa el motor).
//   · Zonas de exclusión INYECTABLES: cualquier módulo (p. ej.
//     useReglasParque con los accesos del parque) puede registrar
//     zonas donde parar es normal y no debe evaluarse una caída.
//     Este módulo NO conoce Parquemet.
//   · El cooldown sobrevive a pausas y a la recuperación de un
//     ride interrumpido: viaja en el checkpoint del motor
//     (clave `caidaUltTs`) y se restaura en alRetomar.
//   · Los algoritmos de detección no cambian (FallDetector
//     intacto); solo cambia quién lo alimenta.
//
// No es un sistema de emergencia certificado: la UI pregunta
// («¿Estás bien?»), y el contacto con terceros es opt-in vía ICE.
// ============================================================

import { FallDetector, fallConfigOn, type ZonaExclusion } from "@/lib/fallDetect";
import type { CtxFixConsumidor, ExtraCheckpoint } from "@/hooks/useRideEngine";

export type DepsSeguridadRide = {
  /** Caída confirmada: la capa UI decide overlay/vibración/SOS. */
  alCaida(): void;
};

export class SeguridadRide {
  private readonly alCaida: DepsSeguridadRide["alCaida"];
  private fall = new FallDetector();

  constructor(deps: DepsSeguridadRide) {
    this.alCaida = deps.alCaida;
  }

  /** Zonas de exclusión (accesos del parque u otras). Delegada al
   *  detector; ver fallDetect.setZonasExclusion. */
  setZonasExclusion(zonas: ZonaExclusion[]): void {
    this.fall.setZonasExclusion(zonas);
  }

  // ---------- ciclo de vida del consumidor ----------

  /** Nuevo ride (Iniciar): detector desde cero. El cooldown
   *  sobrevive (FallDetector.reset no lo limpia). */
  alIniciar(): void {
    this.fall.reset();
  }

  /** Pausa manual: pausa esperada, no confundir con caída. */
  alPausar(): void {
    this.fall.reset();
  }

  /** Reanudación: re-arma el detector desde cero. */
  alReanudar(): void {
    this.fall.reset();
  }

  /** Ride interrumpido retomado: restaura el cooldown guardado en
   *  el checkpoint (si una caída se confirmó hace poco, no se
   *  re-dispara apenas retomas). */
  alRetomar(extra: ExtraCheckpoint | undefined): void {
    const ex = (extra ?? {}) as Partial<{ caidaUltTs: number | null }>;
    if (typeof ex.caidaUltTs === "number" && ex.caidaUltTs > 0) {
      this.fall.restaurarCooldown(ex.caidaUltTs);
    }
  }

  /** Reset general (Finalizar). El cooldown sigue vivo por diseño. */
  alReiniciar(): void {
    this.fall.reset();
  }

  /** Fix validado del motor (~1 Hz): alimenta el detector. Corre en
   *  corriendo Y auto-pausada, no en pausa manual (igual que en el
   *  consumidor Parquemet de siempre). */
  alFix(ctx: CtxFixConsumidor): void {
    if (!fallConfigOn()) return;
    const { fix, velKmh, pausada } = ctx;
    if (pausada) return;
    const trig = this.fall.update({ lat: fix.lat, lon: fix.lon, speedKmh: velKmh, t: fix.t });
    if (trig) this.alCaida();
  }

  /** Contadores propios para el checkpoint del motor: solo la marca
   *  de tiempo del último trigger (null = nunca). */
  extrasCheckpoint(): ExtraCheckpoint {
    return { caidaUltTs: this.fall.ultimoTrigger() };
  }
}

// ---------- zonas de exclusión de la sesión ----------

// Registro a nivel de módulo: los consumidores especializados (p. ej.
// useReglasParque) registran SUS zonas sin que la seguridad general
// importe nada del parque. Aplica a las instancias creadas después
// del registro y a la instancia viva vía setZonasExclusion.
let zonasSesion: ZonaExclusion[] = [];
const instancias: Set<SeguridadRide> = new Set();

/** Registra las zonas de exclusión de la sesión (idempotente). */
export function registrarZonasExclusionSeguridad(zonas: ZonaExclusion[]): void {
  zonasSesion = zonas;
  for (const inst of instancias) inst.setZonasExclusion(zonas);
}

/** Crea la instancia del consumidor y la deja suscrita a las zonas
 *  de la sesión (useSeguridadRide la usa una vez por montaje). */
export function crearSeguridadRide(deps: DepsSeguridadRide): SeguridadRide {
  const inst = new SeguridadRide(deps);
  inst.setZonasExclusion(zonasSesion);
  instancias.add(inst);
  return inst;
}

/** Libera la instancia al desmontar el hook dueño. */
export function liberarSeguridadRide(inst: SeguridadRide): void {
  instancias.delete(inst);
}
