// ============================================================
// Sensores Bluetooth - dos vías según el entorno:
//  · APK (Capacitor nativo): plugin @capacitor-community/bluetooth-le.
//    Bluetooth 100% nativo de Android: pide permisos, abre el selector
//    de dispositivos del sistema y empareja por GATT. No Web Bluetooth
//    (el WebView no lo implementa).
//  · Web (navegador): Web Bluetooth API (Chrome/Edge desktop y Android).
//    iOS Safari no la soporta → degradación elegante.
// Servicios: Pulso cardíaco (HRM 0x180D) y Velocidad/cadencia (CSC 0x1816).
//
// FASE 2 (2026-11-30):
//  · El parser CSC es una función PURA y testeable (pasoCsc): trama
//    → { velocidad kmh, cadencia rpm }. La trama CSC trae bloque de
//    RUEDA (flags bit 0) y bloque de BIELA (flags bit 1): los sensores
//    de pedales reportan cadencia que antes se descartaba.
//  · Gestión de reconexión: al conectar se registra CÓMO reconectar
//    con el MISMO sensor (sin volver a abrir el selector, que en web
//    exige gesto del usuario). reconectarSensor() reintenta directo.
//  · El estado del CSC se resetea por conexión: re-emparejar no
//    produce un salto de revoluciones del sensor anterior.
// Arquitectura abierta (FASE 2 §4): agregar otro sensor (p. ej.
// potencia CPS 0x1818) = nuevo servicio + parser puro propio; el
// contrato de callbacks no cambia para los consumidores existentes.
// ============================================================

import { Capacitor } from "@capacitor/core";

/** Circunferencia de rueda en metros (700×25c ≈ 2.105). Ajustable. */
export const WHEEL_CIRCUMFERENCE_M = 2.105;

// UUIDs BLE estándar (16 bits expandidos)
const HR_SERVICE = "0000180d-0000-1000-8000-00805f9b34fb";
const HR_MEASUREMENT = "00002a37-0000-1000-8000-00805f9b34fb";
const CSC_SERVICE = "00001816-0000-1000-8000-00805f9b34fb";
const CSC_MEASUREMENT = "00002a5b-0000-1000-8000-00805f9b34fb";

/** true en el APK: BLE nativo de Android vía plugin. */
export function isNativeBle(): boolean {
  return Capacitor.isNativePlatform();
}

export function btSupported(): boolean {
  if (isNativeBle()) return true; // el plugin nativo viaja dentro del APK
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

// ---------- vía nativa (APK) ----------

/**
 * Flujo nativo común: 1) BleClient.initialize pide los permisos de
 * Bluetooth (Android 12+: BLUETOOTH_SCAN/CONNECT; el sistema muestra
 * el diálogo), 2) requestDevice abre el selector nativo filtrado por
 * servicio, 3) connect + startNotifications entrega las tramas GATT.
 */
async function connectNative(
  tipo: TipoSensor,
  service: string,
  characteristic: string,
  onValue: (dv: DataView) => void,
  onDisconnect: () => void
): Promise<string> {
  const { BleClient } = await import("@capacitor-community/bluetooth-le");
  await BleClient.initialize({ androidNeverForLocation: true });
  const device = await BleClient.requestDevice({ services: [service] });
  deviceIds[tipo] = device.deviceId; // para la reconexión sin selector
  await conectarNativeExistente(device.deviceId, device.name || "Sensor BLE", service, characteristic, onValue, onDisconnect);
  return device.name || "Sensor BLE";
}

/** Conexión nativa a un deviceId YA conocido (reconexión sin selector). */
async function conectarNativeExistente(
  deviceId: string,
  nombre: string,
  service: string,
  characteristic: string,
  onValue: (dv: DataView) => void,
  onDisconnect: () => void
): Promise<string> {
  const { BleClient } = await import("@capacitor-community/bluetooth-le");
  await BleClient.connect(deviceId, onDisconnect);
  await BleClient.startNotifications(deviceId, service, characteristic, (value: DataView) =>
    onValue(value)
  );
  return nombre;
}

// ---------- parsers GATT (comunes a ambas vías) ----------

/** Trama Heart Rate Measurement (0x2A37): flags + bpm (uint8 o uint16). */
export function parseHrm(dv: DataView): number | null {
  const flags = dv.getUint8(0);
  const bpm = flags & 0x01 ? dv.getUint16(1, true) : dv.getUint8(1);
  return bpm > 0 && bpm < 260 ? bpm : null;
}

// ---------- CSC: estado y paso puro ----------

/** Estado acumulado de un sensor CSC (rueda y biela por separado). */
export type EstadoCsc = {
  revs: number | null; // revoluciones de RUEDA acumuladas (uint32)
  time: number | null; // tiempo de evento de rueda (1/1024 s, uint16)
  crankRevs: number | null; // revoluciones de BIELA acumuladas (uint16)
  crankTime: number | null; // tiempo de evento de biela (1/1024 s, uint16)
};

export const estadoCscVacio: EstadoCsc = { revs: null, time: null, crankRevs: null, crankTime: null };

let cscEstado: EstadoCsc = { ...estadoCscVacio };

/** Resetea el estado del CSC (por conexión: evita saltos entre
 *  sensores/emparejamientos con revoluciones acumuladas distintas). */
export function resetEstadoCsc(): void {
  cscEstado = { ...estadoCscVacio };
}

/**
 * Paso PURA del parser CSC (0x2A5B) — testeable sin BLE.
 *  · Bloque rueda (flags bit 0): uint32 revs + uint16 tiempo 1/1024 s
 *    → velocidad = Δrevs·circunferencia / Δt.
 *  · Bloque biela (flags bit 1): uint16 revs + uint16 tiempo 1/1024 s
 *    → cadencia rpm = Δrevs·60 / (Δt/1024).
 * Valida rangos (velocidad < 130 km/h, cadencia < 250 rpm) y maneja
 * los overflows de uint32/uint16 del estándar.
 */
export function pasoCsc(
  dv: DataView,
  circunferenciaM: number,
  prev: EstadoCsc
): { estado: EstadoCsc; kmh: number | null; rpm: number | null } {
  const estado: EstadoCsc = { ...prev };
  let kmh: number | null = null;
  let rpm: number | null = null;
  const flags = dv.getUint8(0);
  let off = 1;
  if (flags & 0x01 && dv.byteLength >= off + 6) {
    const cumRevs = dv.getUint32(off, true);
    off += 4;
    const evTime = dv.getUint16(off, true);
    off += 2;
    if (estado.revs !== null && estado.time !== null) {
      let dRevs = cumRevs - estado.revs;
      if (dRevs < 0) dRevs += 0x100000000; // overflow de uint32
      let dT = evTime - estado.time;
      if (dT < 0) dT += 0x10000; // overflow de uint16
      if (dT > 0) {
        const mps = (dRevs * circunferenciaM) / (dT / 1024);
        const v = mps * 3.6;
        if (v >= 0 && v < 130) kmh = v;
      }
    }
    estado.revs = cumRevs;
    estado.time = evTime;
  }
  if (flags & 0x02 && dv.byteLength >= off + 4) {
    const cumCrank = dv.getUint16(off, true);
    off += 2;
    const evCrank = dv.getUint16(off, true);
    if (estado.crankRevs !== null && estado.crankTime !== null) {
      let dRevs = cumCrank - estado.crankRevs;
      if (dRevs < 0) dRevs += 0x10000; // overflow de uint16
      let dT = evCrank - estado.crankTime;
      if (dT < 0) dT += 0x10000; // overflow de uint16
      if (dT > 0) {
        const r = (dRevs * 60) / (dT / 1024);
        if (r >= 0 && r < 250) rpm = r;
      }
    }
    estado.crankRevs = cumCrank;
    estado.crankTime = evCrank;
  }
  return { estado, kmh, rpm };
}

/** Conecta un monitor de pulso y entrega los bpm por callback. */
export async function connectHeartRate(
  onBpm: (bpm: number) => void,
  onDisconnect: () => void
): Promise<string> {
  if (isNativeBle()) {
    const nombre = await connectNative("hr", HR_SERVICE, HR_MEASUREMENT, (dv) => {
      const bpm = parseHrm(dv);
      if (bpm !== null) onBpm(bpm);
    }, onDisconnect);
    registrarReconector("hr", async () => {
      const id = ultimoDeviceId("hr");
      if (!id) throw new Error("sin dispositivo previo");
      return conectarNativeExistente(id, nombre, HR_SERVICE, HR_MEASUREMENT, (dv) => {
        const bpm = parseHrm(dv);
        if (bpm !== null) onBpm(bpm);
      }, onDisconnect);
    });
    return nombre;
  }
  const device = await webBt().requestDevice({ filters: [{ services: ["heart_rate"] }] });
  device.addEventListener("gattserverdisconnected", onDisconnect);
  await conectarWebHR(device, onBpm);
  registrarReconector("hr", async () => conectarWebHR(device, onBpm));
  return device.name ?? "Sensor de pulso";
}

/** Conecta un sensor de velocidad de rueda (CSC) y, si el sensor
 *  reporta biela, también la cadencia (rpm) por `onCadence`. */
export async function connectWheelSpeed(
  onSpeed: (kmh: number) => void,
  onDisconnect: () => void,
  circumferenceM: number = WHEEL_CIRCUMFERENCE_M,
  onCadence?: (rpm: number) => void
): Promise<string> {
  resetEstadoCsc(); // FASE 2: estado limpio por conexión (sin saltos)
  const onValue = (dv: DataView) => {
    const { estado, kmh, rpm } = pasoCsc(dv, circumferenceM, cscEstado);
    cscEstado = estado;
    if (kmh !== null) onSpeed(kmh);
    if (rpm !== null && onCadence) onCadence(rpm);
  };
  if (isNativeBle()) {
    const nombre = await connectNative("spd", CSC_SERVICE, CSC_MEASUREMENT, onValue, onDisconnect);
    registrarReconector("spd", async () => {
      const id = ultimoDeviceId("spd");
      if (!id) throw new Error("sin dispositivo previo");
      resetEstadoCsc();
      return conectarNativeExistente(id, nombre, CSC_SERVICE, CSC_MEASUREMENT, onValue, onDisconnect);
    });
    return nombre;
  }
  const device = await webBt().requestDevice({ filters: [{ services: ["cycling_speed_cadence"] }] });
  device.addEventListener("gattserverdisconnected", onDisconnect);
  await conectarWebCsc(device, circumferenceM, onValue);
  registrarReconector("spd", async () => {
    resetEstadoCsc();
    return conectarWebCsc(device, circumferenceM, onValue);
  });
  return device.name ?? "Sensor de velocidad";
}

// ---------- reconexión (FASE 2) ----------

type TipoSensor = "hr" | "spd";
const reconectores: Record<TipoSensor, (() => Promise<string>) | null> = { hr: null, spd: null };
const deviceIds: Record<TipoSensor, string | null> = { hr: null, spd: null };

function registrarReconector(tipo: TipoSensor, fn: () => Promise<string>): void {
  reconectores[tipo] = fn;
}

function ultimoDeviceId(tipo: TipoSensor): string | null {
  return deviceIds[tipo];
}

/**
 * Reintenta la conexión con el MISMO sensor (sin selector): true si
 * había una reconexión registrada. La UI decide la política de
 * reintentos (SensorPanel: 5 intentos separados 4 s).
 */
export function puedeReconectar(tipo: TipoSensor): boolean {
  return reconectores[tipo] !== null;
}

export async function reconectarSensor(tipo: TipoSensor): Promise<string> {
  const fn = reconectores[tipo];
  if (!fn) throw new Error("sin sensor previo para reconectar");
  return fn();
}

// ---------- vía web (Web Bluetooth) ----------

// --- Tipos mínimos de Web Bluetooth (no incluidos en lib.dom) ---
type BtValueEvent = { target: { value: DataView | null } };
interface BtCharacteristic {
  startNotifications(): Promise<BtCharacteristic>;
  addEventListener(type: "characteristicvaluechanged", cb: (e: BtValueEvent) => void): void;
}
interface BtService {
  getCharacteristic(uuid: string): Promise<BtCharacteristic>;
}
interface BtDevice {
  name?: string;
  id?: string;
  gatt: {
    connect(): Promise<{ getPrimaryService(uuid: string): Promise<BtService> }>;
  };
  addEventListener(type: "gattserverdisconnected", cb: () => void): void;
}
interface BtNavigator {
  bluetooth?: {
    requestDevice(opts: { filters: { services: string[] }[] }): Promise<BtDevice>;
  };
}

function webBt(): NonNullable<BtNavigator["bluetooth"]> {
  const b = (navigator as unknown as BtNavigator).bluetooth;
  if (!b) throw new Error("Web Bluetooth no está disponible en este navegador (iOS Safari no lo soporta).");
  return b;
}

/** Reconexión web HR: mismo device, sin selector ni gesto. */
async function conectarWebHR(device: BtDevice, onBpm: (bpm: number) => void): Promise<string> {
  if (device.id) deviceIds.hr = device.id;
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService("heart_rate");
  const ch = await svc.getCharacteristic("heart_rate_measurement");
  await ch.startNotifications();
  ch.addEventListener("characteristicvaluechanged", (e) => {
    const dv = e.target.value;
    if (!dv) return;
    const bpm = parseHrm(dv);
    if (bpm !== null) onBpm(bpm);
  });
  return device.name ?? "Sensor de pulso";
}

/** Reconexión web CSC: mismo device, sin selector ni gesto. */
async function conectarWebCsc(
  device: BtDevice,
  circumferenceM: number,
  onValue: (dv: DataView) => void
): Promise<string> {
  if (device.id) deviceIds.spd = device.id;
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService("cycling_speed_cadence");
  const ch = await svc.getCharacteristic("csc_measurement");
  await ch.startNotifications();
  ch.addEventListener("characteristicvaluechanged", (e) => {
    const dv = e.target.value;
    if (dv) onValue(dv);
  });
  return device.name ?? "Sensor de velocidad";
}
