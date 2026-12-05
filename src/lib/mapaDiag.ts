// ============================================================
// Diagnóstico de mapas: con la cartografía unificada en MapLibre GL
// (v1.29.40, web + APK) el soporte WebGL del WebView ES el motor:
// GPU reportada, WebGL1/2 y versión de Android/Chrome se muestran
// en Configuración → Acerca de (una captura vale como reporte).
// ============================================================

export type MapaDiag = {
  cuando: string;
  android: string;
  webview: string;
  webgl1: boolean;
  webgl2: boolean;
  gpu: string;
  motorMapas: string;
};

/** Sonda WebGL: ¿hay contexto y qué GPU reporta? Sin pintar nada. */
export function recolectarDiagMapa(): MapaDiag {
  let webgl1 = false;
  let webgl2 = false;
  let gpu = "(sin WebGL)";
  try {
    const c = document.createElement("canvas");
    const g2 = c.getContext("webgl2") as WebGL2RenderingContext | null;
    if (g2) {
      webgl2 = true;
      gpu = leerGpu(g2);
      g2.getExtension("WEBGL_lose_context")?.loseContext();
    } else {
      const g1 = c.getContext("webgl") as WebGLRenderingContext | null;
      if (g1) {
        webgl1 = true;
        gpu = leerGpu(g1);
        g1.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }
  } catch {
    // GL bloqueado: queda "(sin WebGL)"
  }
  const ua = navigator.userAgent;
  const mAnd = ua.match(/Android\s+([\d.]+)/i);
  const mChrome = ua.match(/Chrome\/([\d.]+)/i);
  return {
    cuando: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
    android: mAnd ? `Android ${mAnd[1]}` : "no-Android",
    webview: mChrome ? `Chrome/${mChrome[1].split(".").slice(0, 2).join(".")}` : "n/d",
    webgl1,
    webgl2,
    gpu,
    motorMapas: "MapLibre GL JS (unificado web + APK)",
  };
}

function leerGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info") as { UNMASKED_RENDERER_WEBGL?: number } | null;
    const real = ext?.UNMASKED_RENDERER_WEBGL != null ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string) : null;
    return real || (gl.getParameter(gl.RENDERER) as string) || "n/d";
  } catch {
    return "n/d";
  }
}
