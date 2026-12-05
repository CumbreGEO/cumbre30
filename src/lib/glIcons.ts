// ============================================================
// Iconos DOM compartidos para markers de MapLibre GL (v1.29.40).
// Con la unificación GL (toda la cartografía en MapLibre, sin
// Leaflet) los marcadores son elementos DOM: los de burbuja son
// billboard (siempre derechos en pantalla, la cámara GL no los
// gira) y el pin del ciclista lleva rotationAlignment "map" con el
// ángulo del rumbo SOLO en la flecha interna (misma semántica que
// ya usaba el minimapa GL: la raíz contra-rota el bearing de la
// cámara y restarlo otra vez contaba el giro dos veces).
// Sustituye a los L.divIcon de mapIcons.ts (eliminado con Leaflet).
// ============================================================

import { PINS, DEFAULT_PIN, type PinId } from "@/lib/pins";
import { INCIDENT_BY_ID } from "@/lib/incidents";
import type { RouteStep } from "@/lib/routing";

/** Elemento DOM del pin del ciclista para el MAPA GRANDE (34 px, sin
 *  halo - el halo pulsante c30-puck es del minimapa). Devuelve el
 *  elemento raíz y la flecha interna para girarla al rumbo. */
export function userPinEl(pinId: string | undefined, headingDeg: number | null = null): { el: HTMLElement; arrow: HTMLElement | null } {
  const p = PINS[(pinId ?? DEFAULT_PIN) as PinId] ?? PINS[DEFAULT_PIN as PinId];
  const wrap = document.createElement("div");
  if (p.id === DEFAULT_PIN) {
    const deg = Math.round(headingDeg ?? 0);
    wrap.innerHTML = `<div style="width:34px;height:34px;filter:drop-shadow(0 2px 5px rgba(0,0,0,.65));">
  <svg width="34" height="34" viewBox="0 0 34 34" style="transform:rotate(${deg}deg);transition:transform .4s ease;">
    <circle cx="17" cy="17" r="12.5" fill="${p.color}" stroke="#fafafa" stroke-width="3"/>
    <path d="M17 9 L21.5 19.5 L17 17.2 L12.5 19.5 Z" fill="#09090b"/>
  </svg>
</div>`;
    const arrow = wrap.querySelector("svg") as unknown as HTMLElement;
    return { el: wrap, arrow };
  }
  wrap.innerHTML = `<div style="width:34px;height:38px;">
  <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px 9999px 9999px 4px;background:${p.color};border:3px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.6);font-size:16px;line-height:1;">${p.emoji}</div>
</div>`;
  return { el: wrap, arrow: null };
}

/** Elemento DOM del pin del ciclista para el MINIMAPA (38 px con halo
 *  pulsante c30-puck; clases en globals.css). Mismo contrato. */
export function puckEl(pinId: string | undefined): { el: HTMLElement; arrow: HTMLElement | null } {
  const p = PINS[(pinId ?? DEFAULT_PIN) as PinId] ?? PINS[DEFAULT_PIN as PinId];
  const wrap = document.createElement("div");
  wrap.className = "c30-puck";
  if (p.id === DEFAULT_PIN) {
    wrap.innerHTML = `<div class="c30-puck-pulse"></div>
      <div class="c30-puck-arrow-wrap" style="width:38px;height:38px;filter:drop-shadow(0 2px 6px rgba(0,0,0,.7));">
        <svg width="38" height="38" viewBox="0 0 34 34">
          <circle cx="17" cy="17" r="12.5" fill="${p.color}" stroke="#fafafa" stroke-width="3"/>
          <path d="M17 9 L21.5 19.5 L17 17.2 L12.5 19.5 Z" fill="#09090b"/>
        </svg>
      </div>`;
    const arrow = wrap.querySelector(".c30-puck-arrow-wrap") as HTMLElement;
    return { el: wrap, arrow };
  }
  wrap.innerHTML = `<div class="c30-puck-pulse"></div>
    <div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px 9999px 9999px 4px;background:${p.color};border:3px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.65);font-size:17px;line-height:1;">${p.emoji}</div>`;
  return { el: wrap, arrow: null };
}

/** Marcador de incidencia del mapa grande (30 px). */
export function incidentEl(type: string): HTMLElement {
  const t = INCIDENT_BY_ID[type] ?? INCIDENT_BY_ID.otro;
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${t.color};border:2.5px solid #09090b;box-shadow:0 0 0 2px ${t.color}66;font-size:14px;line-height:1;">${t.emoji}</div>`;
  return d.firstChild as HTMLElement;
}

/** Marcador de incidencia compacto del minimapa (22 px). */
export function miniIncidentEl(type: string): HTMLElement {
  const t = INCIDENT_BY_ID[type] ?? INCIDENT_BY_ID.otro;
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:9999px;background:${t.color};border:2px solid #09090b;box-shadow:0 0 0 1.5px ${t.color}55;font-size:11px;line-height:1;">${t.emoji}</div>`;
  return d.firstChild as HTMLElement;
}

/** Marcador genérico de capa (POI, normativa, conexión urbana): burbuja de emoji. */
export function poiEl(emoji: string, color: string): HTMLElement {
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};border:2.5px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.55);font-size:13px;line-height:1;">${emoji}</div>`;
  return d.firstChild as HTMLElement;
}

/** Bandera de destino (celeste). */
export function flagEl(): HTMLElement {
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#0ea5e9;border:2.5px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.6);font-size:13px;line-height:1;">🏁</div>`;
  return d.firstChild as HTMLElement;
}

/** Bandera VERDE del punto de inicio de una ruta predefinida. */
export function banderaInicioEl(): HTMLElement {
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#16a34a;border:2.5px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.6);">
  <svg width="15" height="15" viewBox="0 0 96 96"><path d="M30 88 L30 14" stroke="#fafafa" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M33 14 L78 30 L33 46 Z" fill="#fafafa"/></svg>
</div>`;
  return d.firstChild as HTMLElement;
}

/** Marcador personal guardado por el ciclista (Pro). */
export function markEl(): HTMLElement {
  const d = document.createElement("div");
  d.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px 9999px 9999px 4px;background:#10b981;border:2.5px solid #fafafa;box-shadow:0 2px 8px rgba(0,0,0,.6);font-size:13px;line-height:1;">📍</div>`;
  return d.firstChild as HTMLElement;
}

/** Insignia blanca del próximo giro (estilo Waze) sobre la ruta del minimapa. */
export function badgeEl(icon: RouteStep["icon"]): HTMLElement {
  const stroke = `stroke="#09090b" stroke-width="15" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  let inner: string;
  if (icon === "left") {
    inner = `<path d="M64 84 L64 58 Q64 38 44 38 L30 38" ${stroke}/><path d="M40 18 L12 38 L40 58 Z" fill="#09090b"/>`;
  } else if (icon === "right") {
    inner = `<path d="M32 84 L32 58 Q32 38 52 38 L66 38" ${stroke}/><path d="M56 18 L84 38 L56 58 Z" fill="#09090b"/>`;
  } else if (icon === "uturn") {
    inner = `<path d="M30 84 L30 44 Q30 20 52 20 Q74 20 74 44 L74 58" ${stroke}/><path d="M56 52 L74 80 L92 52 Z" fill="#09090b"/>`;
  } else if (icon === "end") {
    inner = `<path d="M44 86 L44 20" ${stroke}/><path d="M44 16 L82 16 L82 46 L44 46 Z" fill="#09090b"/>`;
  } else {
    inner = `<path d="M48 84 L48 40" ${stroke}/><path d="M48 12 L70 44 L26 44 Z" fill="#09090b"/>`;
  }
  const d = document.createElement("div");
  d.innerHTML = `<div style="width:30px;height:30px;border-radius:8px;background:#fafafa;border:2px solid #09090b;box-shadow:0 2px 8px rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;">
  <svg width="22" height="22" viewBox="0 0 96 96">${inner}</svg>
</div>`;
  return d.firstChild as HTMLElement;
}
