"use client";

// ============================================================
// Menú lateral del rediseño - 4 zonas (brief §1):
//   CUMBRE30 PRO · Mi actividad · Cuenta · Plan actual
// Cuenta consolida lo del ciclista: perfil (con subsecciones
// mis datos / pagos y suscripciones, porque la licencia
// va con el correo), configuración y ayuda.
// Desliza desde la izquierda; el fondo cierra. Sin decoración
// extra: jerarquía clara y agrupación por propósito.
// ============================================================

import { useEffect, useMemo } from "react";
import { useSyncExternalStore } from "react";
import {
  Bike,
  BookOpen,
  ChartLine,
  ChevronRight,
  Crown,
  GraduationCap,
  HelpCircle,
  History,
  Settings,
  Trophy,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { bikeOnly, historyStore, ridesForAccount } from "@/lib/history";
import { PlanBadge, ProPromoCard } from "@/components/ProUI";
import { t, useLang } from "@/lib/i18n";

export type MenuScreen =
  | "historial"
  | "stats"
  | "cultura"
  | "educacion"
  | "perfil"
  | "config"
  | "ayuda"
  | "planes";
// "premios" y "amigos" dejaron de ser pantallas (v1.14.0): su contenido
// vive como secciones del Perfil Ciclista (barra inferior).

function MenuItem({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold text-foreground hover:bg-accent"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1">
        {label}
        {hint && <span className="block text-[11px] font-medium text-muted-foreground">{hint}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </button>
  );
}

export function AppDrawer({
  open,
  onClose,
  pro,
  username,
  email,
  onNavigate,
  onIrDesafios,
}: {
  open: boolean;
  onClose: () => void;
  pro: boolean;
  username?: string;
  email?: string;
  onNavigate: (s: MenuScreen) => void;
  /** UX-6 (v1.29.33): entrada directa a «Desafíos y recompensas»
   *  (abre Perfil Ciclista con la sección preseleccionada). */
  onIrDesafios?: () => void;
}) {
  const rides = useSyncExternalStore(historyStore.subscribe, historyStore.get, historyStore.getServer);
  useLang();
  // Contador del menú: solo viajes con GPS real en bici de la cuenta
  // activa (los demo y los rides en vehículo no cuentan; sin sesión
  // solo los locales del teléfono).
  const gpsCount = useMemo(
    () => bikeOnly(ridesForAccount(rides, email ?? null)).length,
    [rides, email],
  );

  // Cierra con Escape (accesibilidad básica)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const go = (s: MenuScreen) => {
    onClose();
    onNavigate(s);
  };

  const initial = (username || email || "C").trim().charAt(0).toUpperCase();

  return (
    <>
      {/* Fondo */}
      <div
        onClick={onClose}
        aria-hidden
        className={`fixed inset-0 z-[800] bg-black/60 transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        aria-label={t("drawer.menuAria")}
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-[801] flex w-[84%] max-w-[340px] flex-col overflow-y-auto border-r border-border bg-sidebar pb-6 pt-[max(14px,env(safe-area-inset-top))] transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Identidad */}
        <div className="flex items-center gap-3 px-4 pb-4 pt-1">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-[16px] font-extrabold text-emerald-50">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold leading-tight text-foreground">{username || t("drawer.ciclista")}</p>
            <p className="truncate text-[11px] text-muted-foreground">{email || t("drawer.sinCuenta")}</p>
          </div>
          <button onClick={onClose} aria-label={t("drawer.cerrar")} className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Zona 1: CUMBRE30 PRO */}
        <div className="px-3">
          {pro ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-extrabold tracking-wide text-emerald-600 dark:text-emerald-300">
                <Crown className="h-3.5 w-3.5" /> {t("drawer.proActivo")}
              </div>
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                {t("drawer.proGracias")}
              </p>
            </div>
          ) : (
            <ProPromoCard onDiscover={() => go("planes")} />
          )}
        </div>

        {/* Zona 2: Mi actividad */}
        <div className="mt-4 px-3">
          <p className="px-1 pb-1 pt-2 text-[10.5px] font-extrabold uppercase tracking-widest text-muted-foreground/70">{t("drawer.zonaActividad")}</p>
          <MenuItem icon={<History className="h-5 w-5" />} label={t("menu.historial")} onClick={() => go("historial")} />
          <MenuItem icon={<ChartLine className="h-5 w-5" />} label={t("menu.stats")} onClick={() => go("stats")} />
          {/* UX-6 (v1.29.33): los desafíos llevan 2 filas de la matriz
              FREE/PRO — merecen entrada propia en el drawer en vez de
              quedar enterrados como sub-pestaña de Perfil Ciclista. */}
          {onIrDesafios && (
            <MenuItem icon={<Trophy className="h-5 w-5" />} label={t("menu.premios")} onClick={onIrDesafios} />
          )}
          {/* Cultura Ciclista (2026-11-22): catálogo editorial propio —
              libros, películas y documentales del ciclismo. */}
          <MenuItem icon={<BookOpen className="h-5 w-5" />} label={t("menu.cultura")} hint={t("drawer.culturaHint")} onClick={() => go("cultura")} />
          {/* Desafíos y recompensas: sección del Perfil Ciclista desde v1.14.0; Amigos vive en Comunidad → Siguiendo (2026-11-22) */}
        </div>

        {/* Zona 3: Aprende - Centro de Educación Ciclista */}
        <div className="mt-3 px-3">
          <p className="px-1 pb-1 pt-2 text-[10.5px] font-extrabold uppercase tracking-widest text-muted-foreground/70">{t("drawer.zonaAprende")}</p>
          <MenuItem icon={<GraduationCap className="h-5 w-5" />} label={t("menu.educacion")} hint={t("drawer.eduHint")} onClick={() => go("educacion")} />
        </div>

        {/* Zona 4: Cuenta - abre subsecciones (datos/pagos) */}
        <div className="mt-3 px-3">
          <p className="px-1 pb-1 pt-2 text-[10.5px] font-extrabold uppercase tracking-widest text-muted-foreground/70">{t("drawer.zonaCuenta")}</p>
          <MenuItem icon={<UserRound className="h-5 w-5" />} label={t("menu.perfil")} hint={t("drawer.perfilHint")} onClick={() => go("perfil")} />
          <MenuItem icon={<Settings className="h-5 w-5" />} label={t("menu.config")} hint={t("drawer.configHint")} onClick={() => go("config")} />
          <MenuItem icon={<HelpCircle className="h-5 w-5" />} label={t("menu.ayuda")} hint={t("drawer.ayudaHint")} onClick={() => go("ayuda")} />
        </div>

        {/* Zona 5: Plan actual */}
        <div className="mt-3 px-3">
          <p className="px-1 pb-1 pt-2 text-[10.5px] font-extrabold uppercase tracking-widest text-muted-foreground/70">{t("drawer.zonaPlan")}</p>
          <button
            onClick={() => go("planes")}
            className="flex w-full items-center gap-3 rounded-xl border border-dashed border-border px-3 py-3 text-left hover:border-emerald-500/60"
          >
            <PlanBadge pro={pro} />
            <span className="min-w-0 flex-1 text-[12px] text-muted-foreground">
              {pro ? t("drawer.planPro") : t("drawer.planFree")}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
          </button>
        </div>

        <div className="mt-auto px-4 pt-6 text-center text-[10.5px] leading-relaxed text-muted-foreground/60">
          Cumbre30 · {t("nav.subtitle")}
          <br />
          {gpsCount === 1 ? t("drawer.viajeRegistrado", gpsCount) : t("drawer.viajesRegistrados", gpsCount)}
        </div>
      </aside>
    </>
  );
}

/** Export auxiliar para el icono de bici en el header (consistencia). */
export { Bike };
