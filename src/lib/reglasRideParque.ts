// ============================================================
// reglasRideParque - CONSUMIDOR especializado del ciclocomputador:
// las reglas del Parque Metropolitano de Santiago (FASE 1, 2026-11-30).
// ------------------------------------------------------------
// Antes vivían DENTRO de useRideEngine (en su pipeline de fixes);
// desde esta fase son un consumidor registrado del motor: el
// ciclocomputador funciona completo en cualquier lugar y estas
// reglas solo operan cuando el consumidor está registrado (page.tsx
// lo registra con useReglasParque). Lógica y umbrales idénticos a
// los que funcionaban dentro del hook: geocerca con histéresis de
// 18 m, accesos (< 80 m), zonas de riesgo, corredores direccionales
// (Pío Nono / puente Tupahue), bajadas fiscalizadas 30, horario,
// detección de caída GPS y máquina de fiscalización 30 km/h.
//
// Sin React, sin UI: los avisos salen por los adaptadores inyectados
// (bitácora + motor de alertas + callback de caída). En pruebas se
// inyectan dobles; en la app, alerts y useReglasParque.
// ============================================================

import {
  CAUTION_KMH,
  GATES,
  LIMIT_KMH,
  PARK_POLYGON,
  RISK_ZONES,
} from "@/lib/park";
import { haversineM, pointInPolygon, distToPolygonM } from "@/lib/geo";
import { estadoParque, minutosParaCierre, cierraHoraTexto } from "@/lib/horario";
import { GATE_PIO_NONO, PUENTE_TUPAHUE_CUMBRE, enCorredorPioNono } from "@/lib/reglasParque";
import { alerts } from "@/lib/alertEngine";
import { FallDetector, fallConfigOn } from "@/lib/fallDetect";
import { t, vozHoraCierre, vozHoras } from "@/lib/i18n";
import type { FixBruto } from "@/motor/tipos";

/** Estado de la fiscalización de velocidad (antes SpeedState del hook). */
export type EstadoVelocidad = "ok" | "caution" | "over";

/** Tipos de entrada de la bitácora del ride (compartidos con la UI). */
export type BitacoraKind = "info" | "warn" | "danger" | "zone" | "gate";

/** Contexto de un fix validado que entrega el ciclocomputador. */
export type CtxFixParque = {
  fix: FixBruto;
  /** Fix aceptado previo (para deltas); null al comienzo. */
  previo: FixBruto | null;
  velKmh: number;
  dtSec: number;
  pendientePct: number;
  /** Pausa manual activa: el GPS sigue vivo pero nada se acumula ni avisa. */
  pausada: boolean;
  /** FSM del motor en "corriendo" (la auto-pausa da false). */
  corriendo: boolean;
};

/** Adaptador del motor de alertas (en producción: alerts de alertEngine). */
export type AlertasRide = {
  speak(key: string, text: string, minIntervalSec?: number): void;
  beepTriple(): void;
  startCaution(): void;
  startOver(): void;
  stopAll(): void;
  updateHaptics(kmh: number | null, limiteKmh: number): void;
};

export type DepsReglasParque = {
  /** Entrada en la bitácora compartida del ride. */
  log(kind: BitacoraKind, text: string): void;
  /** Caída confirmada (el consumidor decide UI/vibración/SOS). */
  alCaida(): void;
  /** Por defecto el motor de alertas de la app. */
  alertas?: AlertasRide;
};

/** Zona de riesgo → clave de voz i18n (los nombres propios quedan en park.ts). */
const ZONA_KEY: Record<string, string> = {
  "anahuac": "zona.anahuac",
  "antiluen": "zona.antiluen",
  "jardin-japones": "zona.jardinJapones",
  "salida-pv": "zona.salidaPv",
  "zoologico": "zona.zoologico",
};

export class ReglasRideParque {
  private readonly alertas: AlertasRide;
  private readonly log: DepsReglasParque["log"];
  private readonly alCaida: DepsReglasParque["alCaida"];

  // --- contadores del parque (viajan en el checkpoint del motor) ---
  private lastFix: FixBruto | null = null; // fix aceptado previo (deltas)
  private parkDistanceM = 0;
  private overSec = 0;
  private inside = false;
  private state: EstadoVelocidad = "ok";
  private maxEnParqueKmh: number | null = null;
  private zoneLastTrigger: Record<string, number> = {};
  private gateLastTrigger: Record<string, number> = {};
  // Reglas direccionales del cliente (2026-11-12).
  private pioPrevD: number | null = null;
  private pioStreak = 0;
  private pioStreakD: number | null = null;
  private pioLastTrigger = 0;
  private puentePrevD: number | null = null;
  private puenteStreak = 0;
  private puenteStreakD: number | null = null;
  private puenteLastTrigger = 0;
  // Bajadas fiscalizadas + horario al límite (2026-11-13).
  private b30Mod: typeof import("@/lib/bajadas30") | null = null;
  private b30LastTrigger: Record<string, number> = {};
  private horarioLastCheck = 0;
  private horarioVoiceLast: Record<string, number> = {};
  // Detección de caída (GPS).
  private fall = new FallDetector();

  constructor(deps: DepsReglasParque) {
    this.log = deps.log;
    this.alCaida = deps.alCaida;
    this.alertas = deps.alertas ?? alerts;
  }

  // ---------- estado para la UI (lo lee useReglasParque) ----------

  get dentro(): boolean {
    return this.inside;
  }

  get estadoVel(): EstadoVelocidad {
    return this.state;
  }

  get overLimitSec(): number {
    return this.overSec;
  }

  get maxEnParque(): number | null {
    return this.maxEnParqueKmh;
  }

  // ---------- ciclo de vida (invocado por useReglasParque) ----------

  /** Reset general (Iniciar y Finalizar). El cooldown de caída
   *  sobrevive a los resets (FallDetector.reset no lo limpia). */
  reiniciar(): void {
    this.lastFix = null;
    this.parkDistanceM = 0;
    this.overSec = 0;
    this.inside = false;
    this.state = "ok";
    this.maxEnParqueKmh = null;
    this.zoneLastTrigger = {};
    this.gateLastTrigger = {};
    this.pioPrevD = null;
    this.pioStreak = 0;
    this.pioStreakD = null;
    this.pioLastTrigger = 0;
    this.puentePrevD = null;
    this.puenteStreak = 0;
    this.puenteStreakD = null;
    this.puenteLastTrigger = 0;
    this.b30Mod = null;
    this.b30LastTrigger = {};
    this.horarioLastCheck = 0;
    this.horarioVoiceLast = {};
    this.fall.reset();
  }

  /** Corredores de las bajadas 30: carga perezosa (Iniciar/Retomar). */
  cargarBajadas30(): void {
    void import("@/lib/bajadas30")
      .then((m) => { this.b30Mod = m; })
      .catch(() => { /* sin detección de bajadas esta sesión */ });
  }

  /** Aviso de horario al INICIAR (independiente de la ubicación). */
  alIniciar(): void {
    const mInicio = minutosParaCierre();
    if (mInicio <= 0) {
      this.log("warn", t("log.fueraHorario", t("aviso.msgCierre")));
      this.alertas.speak("horario-inicio", t("voz.fueraHorario", vozHoras().abre, vozHoraCierre()), 4);
    } else if (mInicio <= 30) {
      this.log("warn", t("log.horarioInicio", cierraHoraTexto(), mInicio));
      this.alertas.speak("horario-inicio", t("voz.cierreProximo", vozHoraCierre(), Math.max(5, Math.round(mInicio / 5) * 5)), 4);
    }
  }

  /** Pausa manual: la fiscalización se apaga y la caída no se evalúa
   *  (pausa esperada: no confundir con caída). */
  alPausar(): void {
    this.state = "ok";
    this.fall.reset();
  }

  /** Reanudación: re-arma el detector de caída desde cero. */
  alReanudar(): void {
    this.fall.reset();
  }

  /** Restaura los contadores guardados en el checkpoint del motor
   *  (ride interrumpido) — mismas claves que siempre. */
  retomarDe(extra: Record<string, number | boolean | string | null> | undefined): void {
    const ex = (extra ?? {}) as Partial<{
      overSec: number;
      maxInParkKmh: number | null;
      parkDistanceM: number;
      limiteEstado: EstadoVelocidad;
      dentro: boolean;
    }>;
    this.overSec = typeof ex.overSec === "number" ? ex.overSec : 0;
    this.parkDistanceM = typeof ex.parkDistanceM === "number" ? ex.parkDistanceM : 0;
    this.state = ex.limiteEstado === "caution" || ex.limiteEstado === "over" ? ex.limiteEstado : "ok";
    this.inside = ex.dentro === true;
    this.maxEnParqueKmh = typeof ex.maxInParkKmh === "number" ? ex.maxInParkKmh : null;
    this.cargarBajadas30();
  }

  /** Contadores propios para el checkpoint del motor (claves de siempre:
   *  los checkpoints previos de la app se siguen restaurando igual). */
  extrasCheckpoint(): Record<string, number | boolean | string | null> {
    return {
      overSec: this.overSec,
      maxInParkKmh: this.maxEnParqueKmh,
      parkDistanceM: this.parkDistanceM,
      limiteEstado: this.state,
      dentro: this.inside,
    };
  }

  /** Campos del resumen que dependen del parque (para el RideSummary). */
  resumenParque(): { maxInParkKmh: number | null; inParkKm: number; overLimitSec: number } {
    return {
      maxInParkKmh: this.maxEnParqueKmh,
      inParkKm: Number((this.parkDistanceM / 1000).toFixed(2)),
      overLimitSec: this.overSec,
    };
  }

  // ---------- reglas por fix (idénticas a las del hook histórico) ----------

  alFix(ctx: CtxFixParque): void {
    const { fix, previo, velKmh, dtSec, pendientePct, pausada, corriendo } = ctx;

    // PAUSA (manual o auto): el GPS sigue vivo pero nada se acumula ni
    // se avisa. Solo continuidad del fix previo (deltas al reanudar).
    if (pausada) {
      this.lastFix = fix;
      return;
    }

    const dt = dtSec;

    // Geofence del parque con HISTERÉSIS (18 m al borde)
    const rawInside = pointInPolygon(fix, PARK_POLYGON);
    const dFront = distToPolygonM(fix, PARK_POLYGON);
    const GEO_HISTERESIS_M = 18;
    const inside = this.inside
      ? rawInside || dFront > GEO_HISTERESIS_M
      : rawInside && dFront > GEO_HISTERESIS_M;
    if (inside !== this.inside) {
      this.inside = inside;
      if (inside) {
        this.log("info", t("log.ingresoParque"));
        this.alertas.speak("park-in", t("voz.ingresandoParque"), 4);
      } else {
        this.log("info", t("log.salidaParque"));
        this.alertas.speak("park-out", t("voz.saliendoParque"), 4);
      }
    }
    if (inside && previo) {
      const dValid = haversineM(previo, fix);
      // km del parque con el mismo criterio de movimiento unificado del
      // motor (2.5 km/h): en reposo la deriva no suma km del parque.
      if (dValid < 100 && fix.accuracyM < 60 && velKmh > 2.5) {
        this.parkDistanceM += dValid;
      }
    }

    // Accesos (< 80 m) con cooldown
    for (const gate of GATES) {
      const dg = haversineM(fix, gate.position);
      const last = this.gateLastTrigger[gate.id] ?? 0;
      if (dg < 80 && fix.t - last > 120_000) {
        this.gateLastTrigger[gate.id] = fix.t;
        const cerrado = !estadoParque(new Date(fix.t)).abierto;
        if (cerrado) {
          this.log("gate", t("log.cercaGateCerrado", gate.name));
          this.alertas.speak(`gate-${gate.id}`, t("voz.parqueCerrado"), 60);
        } else if (gate.ciclistas) {
          this.log("gate", t("log.cercaGateCiclistas", gate.name));
          this.alertas.speak(`gate-${gate.id}`, t("voz.accesoExclusivo"), 60);
        } else {
          this.log("gate", t("log.cercaGateNoBici", gate.name));
          this.alertas.speak(`gate-${gate.id}`, t("voz.accesoNoBici"), 60);
        }
      }
    }

    // Zonas de riesgo
    for (const zone of RISK_ZONES) {
      const dz = haversineM(fix, zone.position);
      const last = this.zoneLastTrigger[zone.id] ?? 0;
      if (dz >= zone.radiusM && dz < zone.radiusM + 100 && fix.t - last > 150_000) {
        this.zoneLastTrigger[zone.id] = fix.t;
        this.log("zone", t("log.zona100", zone.name));
        this.alertas.speak(`zone-approach-${zone.id}`, t("voz.zona100", zone.name), 30);
      }
      if (dz < zone.radiusM && fix.t - last > 150_000) {
        this.zoneLastTrigger[zone.id] = fix.t;
        this.log("zone", t("log.zonaRiesgo", zone.name));
        const zk = ZONA_KEY[zone.id];
        this.alertas.speak(`zone-${zone.id}`, zk ? t(zk) : zone.voice, 10);
        this.alertas.beepTriple();
      }
    }

    // Reglas direccionales (Pío Nono bajada / puente Tupahue)
    if (inside && velKmh > 1.5) {
      const dPio = haversineM(fix, GATE_PIO_NONO);
      const dPioPrev = this.pioPrevD;
      if (enCorredorPioNono(fix.lat, fix.lon) && dPio < 2100) {
        if (dPioPrev !== null && dPio < dPioPrev - 1) {
          this.pioStreak += 1;
          const dPioStart = this.pioStreakD ?? dPioPrev;
          if (this.pioStreak >= 3 && dPioStart - dPio >= 15 && dPio < 1500 && fix.t - this.pioLastTrigger > 180_000) {
            this.pioLastTrigger = fix.t;
            this.pioStreak = 0;
            this.pioStreakD = null;
            this.log("warn", t("log.pioBajada"));
            this.alertas.speak("pio-bajada", t("voz.pioBajada"), 30);
          }
        } else if (dPioPrev !== null && dPio > dPioPrev + 1) {
          this.pioStreak = 0;
          this.pioStreakD = null;
        }
        this.pioPrevD = dPio;
      } else {
        this.pioPrevD = null;
        this.pioStreak = 0;
        this.pioStreakD = null;
      }
      if (estadoParque(new Date(fix.t)).nivel === "tupa") {
        const dPuen = haversineM(fix, PUENTE_TUPAHUE_CUMBRE);
        const dPuenPrev = this.puentePrevD;
        if (dPuen < 500) {
          if (dPuenPrev !== null && dPuen < dPuenPrev - 1) {
            this.puenteStreak += 1;
            const dPuenStart = this.puenteStreakD ?? dPuenPrev;
            if (this.puenteStreak >= 3 && dPuenStart - dPuen >= 12 && fix.t - this.puenteLastTrigger > 180_000) {
              this.puenteLastTrigger = fix.t;
              this.puenteStreak = 0;
              this.puenteStreakD = null;
              this.log("warn", t("log.corteCumbre"));
              this.alertas.speak("corte-cumbre", `${t("aviso.msgTupahue")} ${t("voz.corteCumbreAlt")}`, 30);
            }
          } else if (dPuenPrev !== null && dPuen > dPuenPrev + 1) {
            this.puenteStreak = 0;
            this.puenteStreakD = null;
          }
          this.puentePrevD = dPuen;
        } else {
          this.puentePrevD = null;
          this.puenteStreak = 0;
          this.puenteStreakD = null;
        }
      } else {
        this.puentePrevD = null;
        this.puenteStreak = 0;
        this.puenteStreakD = null;
      }
    } else {
      this.pioPrevD = null;
      this.pioStreak = 0;
      this.pioStreakD = null;
      this.puentePrevD = null;
      this.puenteStreak = 0;
      this.puenteStreakD = null;
    }

    // Bajadas fiscalizadas (30 km/h) con pendiente del MOTOR
    if (inside && velKmh > 3 && pendientePct < -0.8 && this.b30Mod) {
      const hit = this.b30Mod.enBajada30(fix.lat, fix.lon);
      if (hit && fix.t - (this.b30LastTrigger[hit.id] ?? 0) > 240_000) {
        this.b30LastTrigger[hit.id] = fix.t;
        this.log("warn", t("log.bajada30", hit.nombre));
        this.alertas.speak(`b30-${hit.id}`, t("voz.bajada30"), 30);
      }
    }

    // Horario al límite
    if (inside && fix.t - this.horarioLastCheck > 30_000) {
      this.horarioLastCheck = fix.t;
      const mC = minutosParaCierre(new Date(fix.t));
      if (mC <= 0) {
        if (fix.t - (this.horarioVoiceLast["cerrado"] ?? 0) > 600_000) {
          this.horarioVoiceLast["cerrado"] = fix.t;
          this.log("danger", t("log.parqueCerrado", cierraHoraTexto()));
          this.alertas.speak("horario-cerrado", t("voz.parqueYaCerro", vozHoraCierre()), 60);
        }
      } else if (mC <= 30) {
        if (fix.t - (this.horarioVoiceLast["proximo"] ?? 0) > 600_000) {
          this.horarioVoiceLast["proximo"] = fix.t;
          const min5 = Math.max(5, Math.round(mC / 5) * 5);
          this.log("warn", t("log.horarioLimite", cierraHoraTexto(), mC));
          this.alertas.speak("horario-proximo", t("voz.cierreProximo", vozHoraCierre(), min5), 60);
        }
      }
    }

    // Detección de caída (GPS puro): corre en corriendo Y autoPausada
    // (la inmovilidad post-golpe también pausa el motor), no en pausa manual.
    if (fallConfigOn()) {
      const trig = this.fall.update({ lat: fix.lat, lon: fix.lon, speedKmh: velKmh, t: fix.t });
      if (trig) this.alCaida();
    }

    // Máquina de estados de velocidad (fiscalización 30 km/h)
    let nextState: EstadoVelocidad = "ok";
    if (this.inside) {
      switch (this.state) {
        case "ok":
          nextState = velKmh >= LIMIT_KMH ? "over" : velKmh >= CAUTION_KMH ? "caution" : "ok";
          break;
        case "caution":
          if (velKmh >= LIMIT_KMH) nextState = "over";
          else if (velKmh < CAUTION_KMH - 0.6) nextState = "ok";
          else nextState = "caution";
          break;
        case "over":
          if (velKmh < LIMIT_KMH - 0.6) nextState = velKmh >= CAUTION_KMH ? "caution" : "ok";
          else nextState = "over";
          break;
      }
    }
    if (this.inside && velKmh >= LIMIT_KMH) this.overSec += dt;
    this.alertas.updateHaptics(this.inside && corriendo ? velKmh : null, LIMIT_KMH);

    if (nextState !== this.state) {
      if (nextState === "caution") {
        this.alertas.startCaution();
        this.alertas.speak("caution", t("voz.precaucion", Math.round(velKmh)), 10);
        this.log("warn", t("log.precaucion", Math.round(velKmh)));
      } else if (nextState === "over") {
        this.alertas.startOver();
        this.alertas.speak("over", t("voz.exceso"), 6);
        this.log("danger", t("log.exceso", Math.round(velKmh)));
      } else {
        this.alertas.stopAll();
        if (this.state !== "ok") this.log("info", t("log.velocidadOk"));
      }
      this.state = nextState;
    }

    if (this.inside) this.maxEnParqueKmh = Math.max(this.maxEnParqueKmh ?? 0, velKmh);
    this.lastFix = fix;
  }
}
