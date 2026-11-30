"use client";

import { useEffect, useRef, useState } from "react";
import { Bluetooth, BluetoothConnected, BluetoothOff, HeartPulse, Gauge, Loader2, Info, RotateCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  btSupported,
  connectHeartRate,
  connectWheelSpeed,
  isNativeBle,
  puedeReconectar,
  reconectarSensor,
} from "@/lib/sensors";
import { t, useLang } from "@/lib/i18n";

// ============================================================
// Panel de sensores Bluetooth (velocidad de rueda + pulso).
// Textos vía i18n (claves sens.*); el mensaje de error crudo del
// navegador ({error}) se muestra tal cual, no es traducible.
// B-01: la frecuencia cardíaca es un dato de salud, así que el
// emparejamiento del sensor de pulso exige un consentimiento
// explícito una vez (se recuerda en localStorage).
// FASE 2 (2026-11-30):
//  · Cadencia: si el sensor CSC reporta biela, se muestra la rpm
//    junto a la velocidad (solo los sensores de pedales la traen).
//  · Reconexión: al caerse la conexión BLE se reintenta con el
//    MISMO sensor (sin selector) hasta 5 veces, 4 s entre intentos.
// ============================================================

type Status = "idle" | "connecting" | "connected" | "reconectando" | "error";

/** Política de reconexión automática: intentos y espera entre ellos. */
const REINTENTOS_MAX = 5;
const REINTENTO_MS = 4000;

/** Consentimiento de datos de salud (B-01): on = autorizado una vez. */
const SALUD_KEY = "cumbre30-consenso-salud-v1";
function consentSaludOtorgado(): boolean {
  try {
    return localStorage.getItem(SALUD_KEY) === "1";
  } catch {
    return false;
  }
}

export function SensorPanel({
  onSensorSpeed,
  onBpm,
}: {
  /** Solo se muestra la fila de velocidad de rueda si alguien consume la velocidad. */
  onSensorSpeed?: (kmh: number | null) => void;
  /** Callback por cada lectura de pulso (y null al desconectar). */
  onBpm?: (bpm: number | null) => void;
}) {
  const lang = useLang(); // re-render al cambiar el idioma
  const [hrStatus, setHrStatus] = useState<Status>("idle");
  const [hrName, setHrName] = useState<string | null>(null);
  const [bpm, setBpm] = useState<number | null>(null);
  const [spdStatus, setSpdStatus] = useState<Status>("idle");
  const [spdName, setSpdName] = useState<string | null>(null);
  const [rpm, setRpm] = useState<number | null>(null); // FASE 2: cadencia del CSC (si el sensor la reporta)
  const [error, setError] = useState<string | null>(null);
  const [pidiendoConsent, setPidiendoConsent] = useState(false);
  const supported = btSupported();
  const native = isNativeBle();
  // Reconexión automática: intentos y timers por sensor (se limpian al desmontar).
  const reintentosRef = useRef<{ hr: number; spd: number }>({ hr: 0, spd: 0 });
  const timersRef = useRef<{ hr: ReturnType<typeof setTimeout> | null; spd: ReturnType<typeof setTimeout> | null }>({ hr: null, spd: null });

  // Limpieza de timers al desmontar (el panel vive oculto en RideView).
  useEffect(() => {
    return () => {
      if (timersRef.current.hr) clearTimeout(timersRef.current.hr);
      if (timersRef.current.spd) clearTimeout(timersRef.current.spd);
    };
  }, []);

  const cancelarReconexion = (tipo: "hr" | "spd") => {
    reintentosRef.current[tipo] = 0;
    if (timersRef.current[tipo]) {
      clearTimeout(timersRef.current[tipo]);
      timersRef.current[tipo] = null;
    }
  };

  /** Reintenta con el mismo sensor: hasta REINTENTOS_MAX, separados
   *  REINTENTO_MS. Sin registro de reconexión (nunca se conectó) no
   *  hace nada: queda esperando el emparejamiento manual de siempre. */
  const programarReconexion = (tipo: "hr" | "spd", alLograr: (name: string) => void) => {
    if (!puedeReconectar(tipo)) return;
    const n = reintentosRef.current[tipo] + 1;
    if (n > REINTENTOS_MAX) {
      setHrStatus((s) => (tipo === "hr" ? "idle" : s));
      setSpdStatus((s) => (tipo === "spd" ? "idle" : s));
      return;
    }
    reintentosRef.current[tipo] = n;
    if (tipo === "hr") setHrStatus("reconectando");
    else setSpdStatus("reconectando");
    timersRef.current[tipo] = setTimeout(() => {
      reconectarSensor(tipo)
        .then((name) => {
          reintentosRef.current[tipo] = 0;
          alLograr(name);
        })
        .catch(() => programarReconexion(tipo, alLograr));
    }, REINTENTO_MS);
  };

  const connectHr = async () => {
    cancelarReconexion("hr");
    setError(null);
    setHrStatus("connecting");
    try {
      const name = await connectHeartRate((v) => {
        setBpm(v);
        onBpm?.(v);
      }, () => {
        setHrStatus("idle");
        setBpm(null);
        setHrName(null);
        onBpm?.(null);
        // FASE 2: reconexión automática con el mismo sensor
        programarReconexion("hr", (n) => {
          setHrName(n);
          setHrStatus("connected");
        });
      });
      reintentosRef.current.hr = 0;
      setHrName(name);
      setHrStatus("connected");
    } catch (e) {
      setHrStatus("idle");
      if ((e as Error).name !== "NotFoundError") setError((e as Error).message);
    }
  };

  const connectSpd = async () => {
    cancelarReconexion("spd");
    setError(null);
    setSpdStatus("connecting");
    try {
      const name = await connectWheelSpeed(
        (kmh) => onSensorSpeed?.(kmh),
        () => {
          setSpdStatus("idle");
          setSpdName(null);
          setRpm(null);
          onSensorSpeed?.(null);
          // FASE 2: reconexión automática con el mismo sensor
          programarReconexion("spd", (n) => {
            setSpdName(n);
            setSpdStatus("connected");
          });
        },
        undefined,
        (r) => setRpm(r) // cadencia del bloque biela (si el sensor la reporta)
      );
      reintentosRef.current.spd = 0;
      setSpdName(name);
      setSpdStatus("connected");
    } catch (e) {
      setSpdStatus("idle");
      if ((e as Error).name !== "NotFoundError") setError((e as Error).message);
    }
  };

  /** Emparejar pulso: exige consentimiento de salud la primera vez (B-01). */
  const pedirPulso = () => {
    if (!consentSaludOtorgado()) {
      setPidiendoConsent(true);
      return;
    }
    void connectHr();
  };

  const aceptarConsent = () => {
    try {
      localStorage.setItem(SALUD_KEY, "1");
    } catch {
      // sin almacenamiento: el consentimiento se pedirá cada vez
    }
    setPidiendoConsent(false);
    void connectHr();
  };

  const chip = (s: Status) =>
    s === "connected"
      ? "text-emerald-300 border-emerald-700"
      : s === "connecting" || s === "reconectando"
        ? "text-amber-300 border-amber-700"
        : "text-zinc-500 border-zinc-700";

  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-zinc-500 mb-2 flex items-center gap-1.5">
        <Bluetooth className="h-3.5 w-3.5" /> {t("sens.titulo")}
      </div>
      <Card className="bg-zinc-900/80 border-zinc-800 p-4 flex flex-col gap-3">
        {onSensorSpeed && (
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 text-sm ${spdStatus === "connected" ? "text-zinc-100" : "text-zinc-400"} flex-1 min-w-0`}>
            {spdStatus === "connected" ? <BluetoothConnected className="h-4 w-4 text-emerald-400 shrink-0" /> : spdStatus === "connecting" ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <Gauge className="h-4 w-4 shrink-0" />}
            <span className="truncate">{spdName ?? t("sens.spdNombre")}</span>
            {spdStatus === "connected" && <span className="text-[10px] text-emerald-400 shrink-0">{t("sens.sustituyeGps")}</span>}
            {rpm !== null && spdStatus === "connected" && (
              <span className="font-mono text-sky-300 font-bold shrink-0">
                {Math.round(rpm)} <span className="text-[10px] font-sans font-normal text-zinc-500">{t("sens.rpm")}</span>
              </span>
            )}
          </div>
          {spdStatus === "connected" ? (
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${chip(spdStatus)}`}>{t("sens.conectado")}</span>
          ) : spdStatus === "reconectando" ? (
            <span className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${chip(spdStatus)}`}>
              <RotateCw className="h-3 w-3 animate-spin" /> {t("sens.reconectando")}
            </span>
          ) : (
            <Button size="sm" variant="outline" onClick={connectSpd} disabled={!supported || spdStatus === "connecting"} className="border-zinc-700 text-zinc-300 hover:bg-zinc-800 h-9">
              {t("sens.emparejar")}
            </Button>
          )}
        </div>
        )}

        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 text-sm ${hrStatus === "connected" ? "text-zinc-100" : "text-zinc-400"} flex-1 min-w-0`}>
            {hrStatus === "connected" ? <BluetoothConnected className="h-4 w-4 text-red-400 shrink-0" /> : hrStatus === "connecting" ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <HeartPulse className="h-4 w-4 shrink-0" />}
            <span className="truncate">{hrName ?? t("sens.hrNombre")}</span>
            {bpm !== null && <span className="font-mono text-red-300 font-bold shrink-0">{bpm} <span className="text-[10px] font-sans font-normal text-zinc-500">bpm</span></span>}
          </div>
          {hrStatus === "connected" ? (
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${chip(hrStatus)}`}>{t("sens.conectado")}</span>
          ) : hrStatus === "reconectando" ? (
            <span className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${chip(hrStatus)}`}>
              <RotateCw className="h-3 w-3 animate-spin" /> {t("sens.reconectando")}
            </span>
          ) : (
            <Button size="sm" variant="outline" onClick={pedirPulso} disabled={!supported || hrStatus === "connecting"} className="border-zinc-700 text-zinc-300 hover:bg-zinc-800 h-9">
              {t("sens.emparejar")}
            </Button>
          )}
        </div>

        {/* Consentimiento explícito de salud (B-01): solo para el pulso. */}
        {pidiendoConsent && hrStatus !== "connected" && (
          <div className="rounded-lg border border-zinc-700 bg-zinc-800/60 p-3 text-[12px] leading-snug text-zinc-300">
            <p>{t("sens.consentTexto")}</p>
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={aceptarConsent} className="h-8 bg-red-600 hover:bg-red-500 text-white font-semibold">
                {t("sens.consentAceptar")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPidiendoConsent(false)} className="h-8 border-zinc-700 text-zinc-300 hover:bg-zinc-800">
                {t("sens.consentCancelar")}
              </Button>
            </div>
          </div>
        )}

        {!supported && (
          <p className="text-xs text-amber-300/80 flex items-start gap-1.5">
            <BluetoothOff className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            {t("sens.noWebBt")}
          </p>
        )}
        {error && <p className="text-xs text-red-300 flex items-start gap-1.5"><BluetoothOff className="h-3.5 w-3.5 mt-0.5 shrink-0" />{error}</p>}
        {native && !error && (
          <p className="text-[11px] text-zinc-500 flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            {t("sens.nativoNota")}
          </p>
        )}
        {supported && !error && (
          <p className="text-[11px] text-zinc-500 flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 shrink-0" />
            {t("sens.cscNota")}
          </p>
        )}
      </Card>
    </div>
  );
}
