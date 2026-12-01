"use client";

// ============================================================
// Portada /demo (2026-12-01): presentación de producto de Cumbre30
// a partir del mockup del cliente (referencia visual y de contenido).
//
// Arquitectura: la portada NO reemplaza a la app. La web (`/` y el
// rewrite /demo) la muestra primero y «Probar la experiencia» entra
// a la app real en modo demo (page.tsx cambia de vista). El APK
// (NEXT_PUBLIC_STATIC=1) y los escape hatches ?gps=1 / ?app=1 la
// saltan siempre: el teléfono abre directo en el ciclocomputador.
//
// Reglas que respeta:
//   · Los valores de velocidad/distancia/tiempo son DEMOSTRATIVOS y
//     van etiquetados (badge «DEMO VISUAL», notas por panel). Jamás
//     se presentan como actividad GPS real ni hay GPS simulado aquí:
//     el GPS simulado de verdad vive en el motor (useRideEngine sim).
//   · La matriz FREE/PRO de este bloque replica planData.ts (PLAN_ROWS)
//     y los textos comerciales vigentes; el precio sale de proConfig.
//     No crea gates ni toca pagos: la compra sigue en /pro.
//   · Componentes reales reutilizados: Speedometer (presentacional),
//     i18n trilingüe, iconos lucide. Las áreas del bloque demo
//     navegan a las vistas REALES de la app (RideView, ExplorarView
//     sub experiencias, StatsTab, Wallet) al pulsar «Abrir en la
//     demo real».
// ============================================================

import {
  Bike,
  Bluetooth,
  Check,
  Compass,
  Gauge,
  Map as MapIcon,
  QrCode,
  Route,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState, type MouseEvent } from "react";
import { Speedometer } from "@/components/Speedometer";
import { PRO_PRICE_LABEL } from "@/lib/proConfig";
import { t, useLang } from "@/lib/i18n";
import type { ExplorarSub } from "@/components/ExplorarView";

/** Destino dentro de la app real al abrir la demo interactiva. */
export type DemoDest = {
  screen: "ride" | "explorar" | "stats" | "acceso";
  explorarSub?: ExplorarSub;
};

type Props = { onAbrirDemo: (dest?: DemoDest) => void };

// Paleta: identidad Cumbre30 de globals.css (.dark) vía tokens
// semánticos — fondo #101C19, tarjeta #151817, secundario #1B2420,
// texto #F5F8F6, texto secundario #9AA6A0, borde #24302B y acento
// #00A86B (bg/text-primary, sigue los temas Pro de acento). Las
// superficies profundas usan el tono sidebar #0C1512 y los degradados
// el verde profundo del brief #075C3B. Scoped a esta portada: no toca
// globals.css ni los temas Pro de la app.
const LINE = "border-border";

/** Capacidades (bloque 2): 8 tarjetas validadas contra lo implementado. */
const CAPACIDADES: { icon: LucideIcon; titulo: string; desc: string }[] = [
  { icon: Gauge, titulo: "dl.cap1.t", desc: "dl.cap1.d" },
  { icon: Route, titulo: "dl.cap2.t", desc: "dl.cap2.d" },
  { icon: Bluetooth, titulo: "dl.cap3.t", desc: "dl.cap3.d" },
  { icon: TrendingUp, titulo: "dl.cap4.t", desc: "dl.cap4.d" },
  { icon: Trophy, titulo: "dl.cap5.t", desc: "dl.cap5.d" },
  { icon: Compass, titulo: "dl.cap6.t", desc: "dl.cap6.d" },
  { icon: QrCode, titulo: "dl.cap7.t", desc: "dl.cap7.d" },
  { icon: Users, titulo: "dl.cap8.t", desc: "dl.cap8.d" },
];

/** Checks del bloque explorar (bloque 3). */
const EXP_CHECKS = ["dl.exp.c1", "dl.exp.c2", "dl.exp.c3", "dl.exp.c4"];

/** Pestañas del bloque demo (bloque 4) y su destino en la app real. */
const PESTANAS: { id: PanelId; tab: string; icon: LucideIcon; dest: DemoDest }[] = [
  { id: "ride", tab: "dl.dm.tabRide", icon: Gauge, dest: { screen: "ride" } },
  { id: "explorar", tab: "dl.dm.tabExplorar", icon: MapIcon, dest: { screen: "explorar" } },
  { id: "stats", tab: "dl.dm.tabStats", icon: TrendingUp, dest: { screen: "stats" } },
  { id: "experiencias", tab: "dl.dm.tabExperiencias", icon: Users, dest: { screen: "explorar", explorarSub: "experiencias" } },
  { id: "credencial", tab: "dl.dm.tabCredencial", icon: QrCode, dest: { screen: "acceso" } },
];

type PanelId = "ride" | "explorar" | "stats" | "experiencias" | "credencial";

/** Contenido ilustrativo por pestaña: [valor, etiqueta i18n] ×3 + notas. */
const PANELES: Record<
  PanelId,
  { titulo: string; numero?: string; unidad?: string; stats: [string, string][]; nota: string; scope: string }
> = {
  ride: {
    titulo: "dl.dm.ride.t",
    stats: [
      ["18.42 km", "dl.dm.ride.s1"],
      ["48:32", "dl.dm.ride.s2"],
      ["312 m", "dl.dm.ride.s3"],
    ],
    nota: "dl.dm.ride.nota",
    scope: "dl.dm.ride.scope",
  },
  explorar: {
    titulo: "dl.dm.exp.t",
    numero: "dl.dm.exp.n",
    unidad: "dl.dm.exp.u",
    stats: [
      ["dl.dm.exp.s1v", "dl.dm.exp.s1"],
      ["dl.dm.exp.s2v", "dl.dm.exp.s2"],
      ["dl.dm.exp.s3v", "dl.dm.exp.s3"],
    ],
    nota: "dl.dm.exp.nota",
    scope: "dl.dm.exp.scope",
  },
  stats: {
    titulo: "dl.dm.stats.t",
    numero: "dl.dm.stats.n",
    unidad: "dl.dm.stats.u",
    stats: [
      ["8", "dl.dm.stats.s1"],
      ["126 km", "dl.dm.stats.s2"],
      ["1.840 m", "dl.dm.stats.s3"],
    ],
    nota: "dl.dm.stats.nota",
    scope: "dl.dm.stats.scope",
  },
  experiencias: {
    titulo: "dl.dm.exp2.t",
    numero: "dl.dm.exp2.n",
    unidad: "dl.dm.exp2.u",
    stats: [
      ["1–6", "dl.dm.exp2.s1"],
      ["dl.dm.exp2.s2v", "dl.dm.exp2.s2"],
      ["dl.dm.exp2.s3", "dl.dm.exp2.s3b"],
    ],
    nota: "dl.dm.exp2.nota",
    scope: "dl.dm.exp2.scope",
  },
  credencial: {
    titulo: "dl.dm.cred.t",
    numero: "dl.dm.cred.n",
    unidad: "dl.dm.cred.u",
    stats: [
      ["dl.dm.cred.s1v", "dl.dm.cred.s1"],
      ["dl.dm.cred.s2v", "dl.dm.cred.s2"],
      ["dl.dm.cred.s3v", "dl.dm.cred.s3"],
    ],
    nota: "dl.dm.cred.nota",
    scope: "dl.dm.cred.scope",
  },
};

// Listas FREE/PRO del bloque 5: réplica literal de la matriz validada
// (planData.ts PLAN_ROWS + auditoría 2026-11-30). NO agregan ni quitan
// funciones: el ciclocomputador, GPS, navegación, sensores, seguridad,
// modalidades, récords y comparativas son FREE, como manda la matriz.
const LISTA_FREE = [
  "dl.pl.f1",
  "dl.pl.f2",
  "dl.pl.f3",
  "dl.pl.f4",
  "dl.pl.f5",
  "dl.pl.f6",
  "dl.pl.f7",
  "dl.pl.f8",
  "dl.pl.f9",
  "dl.pl.f10",
  "dl.pl.f11",
  "dl.pl.f12",
  "dl.pl.f13",
  "dl.pl.f14",
  "dl.pl.f15",
];

const LISTA_PRO = [
  "dl.pl.p1",
  "dl.pl.p2",
  "dl.pl.p3",
  "dl.pl.p4",
  "dl.pl.p5",
  "dl.pl.p6",
  "dl.pl.p7",
  "dl.pl.p8",
  "dl.pl.p9",
  "dl.pl.p10",
  "dl.pl.p11",
  "dl.pl.p12",
];

export function DemoLanding({ onAbrirDemo }: Props) {
  useLang(); // re-render al cambiar el idioma
  const [panel, setPanel] = useState<PanelId>("ride");

  /** Anclas con scroll suave (header sticky → scroll-margin en secciones). */
  const irA = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const activo = PANELES[panel];

  return (
    <div className="dark min-h-dvh bg-background font-sans text-foreground antialiased">
      {/* ---------- Header sticky con anclas ---------- */}
      <header className={`sticky top-0 z-30 border-b ${LINE} bg-background/85 backdrop-blur`}>
        <div className="mx-auto flex h-[68px] max-w-[1160px] items-center justify-between gap-6 px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Bike className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-lg font-extrabold leading-none tracking-tight">
              CUMBRE30
              <span className="mt-0.5 block text-[9px] font-bold tracking-[0.22em] text-muted-foreground">BY CUMBRE GEO</span>
            </p>
          </div>
          <nav aria-label={t("dl.nav.experiencia")} className="hidden items-center gap-6 text-[13px] text-foreground/80 lg:flex">
            <a href="#capacidades" onClick={irA("capacidades")} className="transition-colors hover:text-primary">{t("dl.nav.capacidades")}</a>
            <a href="#explorar" onClick={irA("explorar")} className="transition-colors hover:text-primary">{t("dl.nav.explorar")}</a>
            <a href="#demo" onClick={irA("demo")} className="transition-colors hover:text-primary">{t("dl.nav.demo")}</a>
            <a href="#planes" onClick={irA("planes")} className="transition-colors hover:text-primary">{t("dl.nav.planes")}</a>
            <a href="#experiencia" onClick={irA("experiencia")} className="transition-colors hover:text-primary">{t("dl.nav.experiencia")}</a>
          </nav>
          <button
            onClick={() => onAbrirDemo()}
            className="rounded-full bg-primary px-4 py-2.5 text-[13px] font-extrabold text-primary-foreground transition-transform active:scale-[0.97] sm:px-5"
          >
            {t("dl.nav.cta")}
          </button>
        </div>
      </header>

      <main>
        {/* ---------- Bloque 1 · Hero ---------- */}
        <section className="relative overflow-hidden" aria-labelledby="dl-h1">
          {/* halo verde del mockup */}
          <div
            aria-hidden
            className="pointer-events-none absolute -top-52 right-[-160px] h-[650px] w-[650px] rounded-full"
            style={{ background: "radial-gradient(circle, rgba(0,168,107,.16), transparent 67%)" }}
          />
          <div className="mx-auto grid max-w-[1160px] items-center gap-10 px-5 pb-14 pt-12 md:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:pb-16">
            <div className="relative">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.eyebrow")}</p>
              <h1 id="dl-h1" className="mt-4 text-[clamp(40px,7vw,68px)] font-extrabold leading-[1.02] tracking-tight">
                {t("dl.h1a")}
                <br />
                <span className="text-primary">{t("dl.h1b")}</span>
              </h1>
              <p className="mt-5 max-w-[570px] text-[17px] leading-relaxed text-foreground/80">{t("dl.lead")}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => onAbrirDemo()}
                  className="rounded-full bg-primary px-6 py-3 text-sm font-extrabold text-primary-foreground transition-transform active:scale-[0.97]"
                >
                  {t("dl.cta.demo")}
                </button>
                <a
                  href="#capacidades"
                  onClick={irA("capacidades")}
                  className="rounded-full border border-border px-6 py-3 text-sm font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                >
                  {t("dl.cta.capacidades")}
                </a>
              </div>
              <p className="mt-5 text-[12.5px] text-muted-foreground">{t("dl.hero.micro")}</p>
            </div>

            {/* El ciclocomputador, protagonista: velocímetro REAL de la app
                con valores demostrativos identificados. */}
            <div>
              <div className="rounded-[30px] border border-primary/20 p-4 shadow-[0_35px_90px_rgba(0,0,0,0.38)] sm:p-6" style={{ background: "linear-gradient(145deg,#075C3B,#101C19)" }}>
                <div className="mb-5 flex items-center justify-between text-[11px] font-bold tracking-[0.18em] text-muted-foreground">
                  <span>CUMBRE30 · RIDE</span>
                  <span className="flex items-center gap-2 text-primary">
                    <i className="h-2 w-2 rounded-full bg-primary shadow-[0_0_12px_#00A86B]" aria-hidden />
                    {t("dl.frame.badge")}
                  </span>
                </div>
                <div className="rounded-3xl border border-white/10 bg-[#0C1512] px-5 pb-5 pt-6">
                  <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.16em] text-muted-foreground">
                    <span>GPS · {t("gps.demo")}</span>
                    <span>MTB · GRAVEL · {t("modc.urbano")}</span>
                  </div>
                  <div className="py-7 text-center">
                    <Speedometer speedKmh={24.8} idle={false} over={false} caution={false} inPark={false} style="digital" size="grande" />
                  </div>
                  <div className={`grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center`}>
                    {[
                      ["18.42", t("dl.dm.ride.s1")],
                      ["00:48", t("dl.dm.ride.s2")],
                      ["312", t("dl.dm.ride.s3")],
                    ].map(([v, l]) => (
                      <div key={l}>
                        <b className="block text-xl font-extrabold text-foreground">{v}</b>
                        <span className="text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">{l}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    { icon: Bluetooth, label: t("dl.cap3.t") },
                    { icon: Route, label: t("dl.cap2.t") },
                    { icon: ShieldCheck, label: t("dl.cap5.t") },
                  ].map(({ icon: I, label }) => (
                    <span key={label} className={`flex items-center gap-1.5 rounded-xl border ${LINE} bg-secondary px-3 py-2 text-[11px] text-foreground/90`}>
                      <I className="h-3.5 w-3.5 text-primary" aria-hidden />
                      {label}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-center text-[11px] text-muted-foreground">{t("dl.hero.nota")}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Bloque 2 · Capacidades ---------- */}
        <section id="capacidades" className={`scroll-mt-24 border-y ${LINE} bg-[#0C1512] py-14 md:py-20`} aria-labelledby="dl-cap-h2">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="mb-9 max-w-[680px]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.cap.eyebrow")}</p>
              <h2 id="dl-cap-h2" className="mt-3 text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">{t("dl.cap.h2")}</h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.cap.sub")}</p>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {CAPACIDADES.map(({ icon: I, titulo, desc }) => (
                <article key={titulo} className={`min-h-[185px] rounded-2xl border ${LINE} bg-card p-5`}>
                  <span className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <I className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="text-[15.5px] font-bold">{t(titulo)}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{t(desc)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Bloque 3 · Explorar y navegar ---------- */}
        <section id="explorar" className="scroll-mt-24 py-14 md:py-20" aria-labelledby="dl-exp-h2">
          <div className="mx-auto grid max-w-[1160px] items-center gap-9 px-5 lg:grid-cols-2">
            {/* Ilustración conceptual (mockup): ruta estilizada, NO un mapa
                ni un GPS falso; la nota lo deja explícito. */}
            <div
              role="img"
              aria-label={t("dl.exp.mapaAria")}
              className="relative min-h-[320px] overflow-hidden rounded-3xl border p-6"
              style={{
                background:
                  "radial-gradient(ellipse at 30% 25%, rgba(0,168,107,.18), transparent 35%), linear-gradient(135deg,#12241C,#101C19)",
              }}
            >
              <div
                aria-hidden
                className="absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    "linear-gradient(35deg,transparent 47%,#9AA6A0 48%,transparent 49%),linear-gradient(125deg,transparent 47%,#9AA6A0 48%,transparent 49%)",
                  backgroundSize: "90px 90px",
                }}
              />
              <div
                aria-hidden
                className="absolute left-[12%] top-[18%] h-[67%] w-[75%] rounded-[48%_0_0_48%] border-4 border-transparent border-b-[#00A86B] border-l-[#00A86B] drop-shadow-[0_0_7px_rgba(0,168,107,0.5)]"
                style={{ transform: "rotate(-15deg)" }}
              />
              <span aria-hidden className="absolute left-[18%] top-[28%] h-3.5 w-3.5 rounded-full border-[3px] border-[#A7E5BD] bg-primary shadow-[0_0_0_7px_rgba(0,168,107,0.15)]" />
              <span aria-hidden className="absolute bottom-[24%] right-[20%] h-3.5 w-3.5 rounded-full border-[3px] border-[#A7E5BD] bg-primary shadow-[0_0_0_7px_rgba(0,168,107,0.15)]" />
              <div className={`absolute bottom-6 left-6 rounded-2xl border ${LINE} bg-[#0C1512]/85 px-4 py-3 text-[12px] text-foreground/80`}>
                <b className="block text-sm font-bold text-primary">{t("dl.exp.mapaB")}</b>
                {t("dl.exp.mapaS")}
              </div>
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.exp.eyebrow")}</p>
              <h2 id="dl-exp-h2" className="mt-3 text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">
                {t("dl.exp.h2a")}
                <br />
                {t("dl.exp.h2b")}
              </h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.exp.sub")}</p>
              <ul className="mt-6 space-y-1">
                {EXP_CHECKS.map((k) => (
                  <li key={k} className="flex gap-3 py-2 text-[14px] text-foreground/90">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={3} aria-hidden />
                    {t(k)}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[11.5px] text-muted-foreground">{t("dl.exp.nota")}</p>
            </div>
          </div>
        </section>

        {/* ---------- Bloque 4 · Demo interactiva ---------- */}
        <section id="demo" className={`scroll-mt-24 border-y ${LINE} bg-[#0C1512] py-14 md:py-20`} aria-labelledby="dl-dm-h2">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="mb-9 max-w-[720px]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.dm.eyebrow")}</p>
              <h2 id="dl-dm-h2" className="mt-3 text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">{t("dl.dm.h2")}</h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.dm.sub")}</p>
            </div>

            <div className={`grid gap-4 rounded-[25px] border ${LINE} bg-[#0C1512] p-4 md:grid-cols-[250px_1fr]`}>
              {/* Conmutador de áreas (horizontal en móvil, lateral en desktop) */}
              <aside className="flex gap-1.5 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible md:px-2.5 md:py-4" aria-label={t("dl.dm.lado")}>
                <strong className="hidden text-[11px] font-extrabold tracking-[0.18em] text-muted-foreground md:block">{t("dl.dm.lado")}</strong>
                {PESTANAS.map(({ id, tab, icon: I }) => (
                  <button
                    key={id}
                    onClick={() => setPanel(id)}
                    aria-pressed={panel === id}
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-[13px] transition-colors md:w-full ${
                      panel === id ? "bg-primary/15 font-extrabold text-primary" : "text-muted-foreground hover:text-foreground/90"
                    }`}
                  >
                    <I className="h-4 w-4" aria-hidden />
                    {t(tab)}
                  </button>
                ))}
              </aside>

              {/* Panel del área activa */}
              <div className="rounded-2xl bg-secondary p-5 sm:p-6">
                <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.16em] text-muted-foreground">
                  <span>{t(activo.titulo)}</span>
                  <span className="flex items-center gap-2 text-primary">
                    <i className="h-2 w-2 rounded-full bg-primary shadow-[0_0_12px_#00A86B]" aria-hidden />
                    {t("dl.dm.vista")}
                  </span>
                </div>

                {panel === "ride" ? (
                  /* Ciclocomputador REAL de la app con valores demostrativos. */
                  <div className="py-8 text-center">
                    <Speedometer speedKmh={24.8} idle={false} over={false} caution={false} inPark={false} style="digital" size="grande" />
                  </div>
                ) : (
                  <p className="mt-6 font-extrabold tracking-tight text-foreground">
                    <span className="text-[clamp(38px,5vw,56px)] leading-none">{t(PANELES[panel].numero ?? "")}</span>
                    <span className="ml-2 text-[15px] text-muted-foreground">{t(PANELES[panel].unidad ?? "")}</span>
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  {activo.stats.map(([v, l]) => (
                    <div key={l} className={`rounded-xl border ${LINE} bg-[#0C1512] p-3.5`}>
                      <b className="block text-[17px] font-extrabold text-foreground">{t(v)}</b>
                      <span className="mt-0.5 block text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">{t(l)}</span>
                    </div>
                  ))}
                </div>

                <p className={`mt-5 border-t ${LINE} pt-4 text-[11.5px] leading-relaxed text-muted-foreground`}>{t(activo.nota)}</p>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{t(activo.scope)}</p>

                <button
                  onClick={() => onAbrirDemo(PESTANAS.find((p) => p.id === panel)?.dest)}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-[13px] font-extrabold text-primary-foreground transition-transform active:scale-[0.97]"
                >
                  {t("dl.dm.abrir")}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Bloque 5 · FREE / PRO ---------- */}
        <section id="planes" className="scroll-mt-24 py-14 md:py-20" aria-labelledby="dl-pl-h2">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="mb-9 max-w-[720px]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.pl.eyebrow")}</p>
              <h2 id="dl-pl-h2" className="mt-3 text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">
                {t("dl.pl.h2a")}
                <br />
                {t("dl.pl.h2b")}
              </h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.pl.sub")}</p>
            </div>

            <div className="grid max-w-[900px] gap-4 lg:grid-cols-2">
              {/* FREE */}
              <article className={`rounded-3xl border ${LINE} bg-card p-6 sm:p-7`}>
                <span className="text-[10px] font-extrabold tracking-[0.18em] text-primary">{t("dl.pl.free.tag")}</span>
                <h3 className="mt-2 text-2xl font-extrabold tracking-tight">FREE</h3>
                <p className="mb-5 mt-1 text-[13px] text-muted-foreground">{t("dl.pl.free.desc")}</p>
                <ul>
                  {LISTA_FREE.map((k) => (
                    <li key={k} className={`flex gap-2.5 border-t ${LINE} py-2.5 text-[13px] leading-snug text-foreground/90`}>
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={3} aria-hidden />
                      {t(k)}
                    </li>
                  ))}
                </ul>
                <a
                  href="#demo"
                  onClick={irA("demo")}
                  className="mt-6 inline-block rounded-full border border-border px-5 py-2.5 text-[13px] font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                >
                  {t("dl.pl.ctaFree")}
                </a>
              </article>

              {/* PRO */}
              <article className="rounded-3xl border border-primary/55 p-6 sm:p-7" style={{ background: "linear-gradient(145deg,#075C3B,#151817)" }}>
                <span className="text-[10px] font-extrabold tracking-[0.18em] text-primary">{t("dl.pl.pro.tag")}</span>
                <h3 className="mt-2 text-2xl font-extrabold tracking-tight">PRO</h3>
                <p className="mb-3 mt-1 text-[13px] text-muted-foreground">{t("dl.pl.pro.desc")}</p>
                {/* Precio: el valor y formato VIGENTES de la implementación
                    (proConfig), sin inventar ni modificar el comercial. */}
                <p className="mb-5 text-xl font-extrabold tracking-tight text-primary">{PRO_PRICE_LABEL}</p>
                <ul>
                  {LISTA_PRO.map((k) => (
                    <li key={k} className={`flex gap-2.5 border-t ${LINE} py-2.5 text-[13px] leading-snug text-foreground/90`}>
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={3} aria-hidden />
                      {t(k)}
                    </li>
                  ))}
                </ul>
                <a
                  href="/pro"
                  className="mt-6 inline-block rounded-full bg-primary px-5 py-2.5 text-[13px] font-extrabold text-primary-foreground transition-transform active:scale-[0.97]"
                >
                  {t("dl.pl.ctaPro")}
                </a>
              </article>
            </div>
            <p className="mt-4 max-w-[900px] text-[12px] text-muted-foreground">{t("dl.pl.micro")}</p>
          </div>
        </section>

        {/* ---------- Bloque 6 · Experiencias y comunidad ---------- */}
        <section id="experiencia" className={`scroll-mt-24 border-y ${LINE} bg-[#0C1512] py-14 md:py-20`} aria-labelledby="dl-cx-h2">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="mb-9 max-w-[720px]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">{t("dl.cx.eyebrow")}</p>
              <h2 id="dl-cx-h2" className="mt-3 text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">{t("dl.cx.h2")}</h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.cx.sub")}</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {[
                { q: "dl.cx.q1", s: "dl.cx.q1s" },
                { q: "dl.cx.q2", s: "dl.cx.q2s" },
              ].map(({ q, s }) => (
                <article key={q} className={`rounded-3xl border ${LINE} bg-card p-6`}>
                  <p className="text-[17px] leading-relaxed text-foreground">«{t(q)}»</p>
                  <p className="mt-3 text-[12.5px] text-muted-foreground">{t(s)}</p>
                </article>
              ))}
            </div>
            <p className="mt-4 text-[11.5px] text-muted-foreground">{t("dl.cx.nota")}</p>
          </div>
        </section>

        {/* ---------- Bloque 7 · Cierre y conversión ---------- */}
        <section id="descarga" className="py-14 md:py-20" aria-labelledby="dl-cta-h2">
          <div className="mx-auto max-w-[1160px] px-5">
            <div
              className="rounded-[28px] border border-primary/25 px-6 py-12 text-center sm:px-10"
              style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(0,168,107,.15), transparent 65%), #151817" }}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">CUMBRE30 · BY CUMBRE GEO</p>
              <h2 id="dl-cta-h2" className="mx-auto mt-3 max-w-[680px] text-[clamp(28px,4vw,42px)] font-extrabold leading-[1.08] tracking-tight">
                {t("dl.cta.h2")}
              </h2>
              <p className="mx-auto mt-4 max-w-[580px] text-[15.5px] leading-relaxed text-muted-foreground">{t("dl.cta.texto")}</p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="/api/apk"
                  className="rounded-full bg-primary px-6 py-3 text-sm font-extrabold text-primary-foreground transition-transform active:scale-[0.97]"
                >
                  {t("dl.cta.descarga")}
                </a>
                <a
                  href="/pro"
                  className="rounded-full border border-border px-6 py-3 text-sm font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                >
                  {t("dl.cta.pro")}
                </a>
                <a
                  href="/geo"
                  className="rounded-full border border-border px-6 py-3 text-sm font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                >
                  {t("dl.cta.geo")} ↗
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className={`border-t ${LINE} py-8`}>
        <div className={`mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t ${LINE} px-5 pt-6 text-[12px] text-muted-foreground`}>
          <span>© Cumbre30 · by Cumbre GEO</span>
          <span>{t("dl.foot.l2")}</span>
          <span className="flex items-center gap-4">
            <a href="/geo" className="transition-colors hover:text-primary">cumbregeo.cl</a>
            <a href="/geo/cumbre30/privacidad" className="transition-colors hover:text-primary">{t("dl.foot.privacidad")}</a>
            <a href="/geo/cumbre30/terminos" className="transition-colors hover:text-primary">{t("dl.foot.terminos")}</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
