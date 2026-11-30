"use client";

import { useEffect } from "react";

/** Registra el service worker para soporte offline e instalación PWA.
 *  v1.29.33 (UX-1): el patrón anterior esperaba el evento window.load,
 *  pero ese patrón falla silenciosamente cuando la hidratación termina
 *  DESPUÉS del load (bundle grande del tab bar eager) o cuando un
 *  recurso externo demora el load — el listener se coloca tarde y el
 *  registro nunca ocurre: la app entera quedaba sin SW. El registro es
 *  idempotente y barato: se hace directo al montar el componente. */
export function RegisterSW() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // registro no disponible (p. ej. contexto no seguro)
    });
  }, []);
  return null;
}
