"use client";

// Última red: si el propio layout raíz falla, global-error reemplaza el
// documento completo. Debe renderizar <html> y <body> por sí mismo.
import { t, useLang } from "@/lib/i18n";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useLang();
  return (
    <html lang="es">
      <body style={{ background: "#09090b", color: "#f4f4f5", margin: 0, fontFamily: "system-ui, sans-serif" }}>
        <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", padding: "1.5rem", textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 0.75rem" }}>
              Cumbre<span style={{ color: "#34d399" }}>30</span> — {t("err.titulo")}
            </h1>
            <p style={{ color: "#a1a1aa", fontSize: "0.9rem", maxWidth: "26rem", margin: "0 auto 1.25rem" }}>{t("err.mensaje")}</p>
            <button
              onClick={reset}
              style={{ background: "#34d399", color: "#052e16", border: 0, borderRadius: "0.75rem", padding: "0.75rem 1.5rem", fontWeight: 600, minHeight: "2.75rem" }}
            >
              {t("err.reintentar")}
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
