"use client";

// Red de seguridad de render (v1.29.33): cualquier excepción de cliente
// —incluida la carga fallida de un chunk sin conexión— cae aquí en vez
// de la pantalla blanca "Application error" de Next. Mantiene el tema
// oscuro de la app y ofrece reintentar (reset remonta el segmento).
import { useEffect } from "react";
import { t, useLang } from "@/lib/i18n";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useLang();
  useEffect(() => {
    console.error("Límite de error de render:", error.message);
  }, [error]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="text-5xl" aria-hidden>🚴</div>
      <h1 className="text-lg font-bold text-foreground">{t("err.titulo")}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{t("err.mensaje")}</p>
      <button
        onClick={reset}
        className="min-h-11 rounded-xl bg-primary px-6 font-semibold text-primary-foreground active:scale-[0.98]"
      >
        {t("err.reintentar")}
      </button>
    </div>
  );
}
