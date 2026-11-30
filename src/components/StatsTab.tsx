"use client";

// ============================================================
// Estadísticas generales - con subsecciones:
//   · "General": totales del historial local (FREE) + teaser del
//     resumen mensual avanzado (PRO).
//   · "Pro": resumen mes a mes (statsMonthly) y estadísticas por
//     segmento del cerro (función Pro, validada: lib/segments
//     se evalúa solo con viajes GPS reales de la cuenta).
//
// 2026-11-21: esta pestaña es la ÚNICA sede del cronometraje de
// segmentos - Mis viajes retiró su subsección «Pro» porque
// repetía exactamente esta pantalla (cliente: «dejamos lo pro
// sólo en estadísticas generales»). Los tramos oficiales también
// se listan en Explorar → Segmentos → Predefinidas (catálogo,
// sin cronometraje).
//
// Solo viajes con GPS real de la cuenta activa: los de demostración
// (simulación, sin GPS) no cuentan en ninguna estadística y los de
// otra cuenta no se mezclan (gpsOnly + ridesForAccount de lib/history).
// ============================================================

import { useMemo, useState, useSyncExternalStore } from "react";
import { CalendarRange, Gauge, Clock, Lock, Mountain, Route, TrendingUp, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { bikeOnly, historyStore, ridesForAccount } from "@/lib/history";
import { formatClock } from "@/lib/geo";
import { computeSegmentStats, fmtEffort, SEGMENTS } from "@/lib/segments";
import { userSegmentDefs } from "@/lib/trazasUsuario";
import { bestMonth, deltaVsPrev, monthlyBuckets } from "@/lib/statsMonthly";
import { useProLicense } from "@/lib/proLicense";
import { useMe } from "@/hooks/useMe";
import { ProTag } from "@/components/ProUI";
import { SubTabs } from "@/components/SubTabs";
import { t, useLang } from "@/lib/i18n";
import { MODALIDADES, filtrarPorModalidad, claveI18nModalidad, type FiltroModalidad } from "@/lib/modalidades";
import { compararPeriodos, evolucionPorRuta, frecuenciaSemanal } from "@/lib/comparativas";
import { recordsDe, recordsLista, type RecordPersonal } from "@/lib/records";

function Kpi({ icon, label, value, unit }: { icon: React.ReactNode; label: string; value: string; unit?: string }) {
  return (
    <Card className="p-3.5">
      {/* Texto centrado (cliente 2026-11-13): etiqueta y valor al centro de la tarjeta. */}
      <div className="flex items-center justify-center gap-1.5 text-center text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1.5 text-center font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">
        {value}
        {unit && <span className="ml-1 font-sans text-[11px] font-semibold text-muted-foreground">{unit}</span>}
      </p>
    </Card>
  );
}

export function StatsTab({ onGoPro }: { onGoPro: () => void }) {
  const rides = useSyncExternalStore(historyStore.subscribe, historyStore.get, historyStore.getServer);
  const { pro } = useProLicense();
  useLang();
  const { me } = useMe();

  // Subsecciones: General (totales) | Pro (segmentos del cerro)
  const [sub, setSub] = useState<"general" | "pro">("general");
  // FASE 3: estadísticas por modalidad (los rides históricos sin
  // campo cuentan como la modalidad default, igual que en historial).
  const [filtroMod, setFiltroMod] = useState<FiltroModalidad>("todas");

  // Todas las estadísticas provienen exclusivamente de viajes con GPS
  // real en bici, enlazados a la cuenta (sin sesión: solo locales del
  // teléfono; los demo y los rides en vehículo no cuentan).
  const accountEmail = me?.user.email ?? null;
  const gpsRidesCuenta = useMemo(
    () => bikeOnly(ridesForAccount(rides, accountEmail)),
    [rides, accountEmail],
  );
  // FASE 3: el filtro por modalidad se aplica UNA vez y alimenta
  // totales, mensual y segmentos por igual.
  const gpsRides = useMemo(
    () => filtrarPorModalidad(gpsRidesCuenta, filtroMod),
    [gpsRidesCuenta, filtroMod],
  );

  const totals = useMemo(() => {
    const dist = gpsRides.reduce((a, r) => a + r.distanceKm, 0);
    const time = gpsRides.reduce((a, r) => a + r.elapsedSec, 0);
    const gain = gpsRides.reduce((a, r) => a + r.gainM, 0);
    const max = gpsRides.reduce((a, r) => Math.max(a, r.maxKmh), 0);
    // Velocidad promedio global: km recorridos / tiempo total.
    const avg = time > 0 ? (dist / time) * 3600 : 0;
    return { dist, time, gain, max, avg, count: gpsRides.length };
  }, [gpsRides]);

  const segStats = useMemo(
    () => (pro.active ? computeSegmentStats(gpsRides) : []),
    [pro.active, gpsRides],
  );

  // v1.13.15: segmentos CREADOS POR EL USUARIO (creador de trazados).
  // A diferencia de los oficiales, corren sin gate Pro: son tuyos.
  // userSegmentDefs() lee localStorage al recomputar (montar la
  // pestaña / cambiar rides): al guardar un segmento en el mapa y
  // volver aquí, la lista sale fresca.
  const userSegStats = useMemo(() => computeSegmentStats(gpsRides, userSegmentDefs()), [gpsRides]);

  // Estadísticas avanzadas (Pro): resumen de los últimos 6 meses.
  const months = useMemo(() => monthlyBuckets(gpsRides, 6), [gpsRides]);
  const best = useMemo(() => bestMonth(months), [months]);
  const delta = useMemo(() => deltaVsPrev(months), [months]);

  // Rachas: tarjeta trasladada al Perfil → Desafíos y recompensas (v1.14.0).

  // FASE 5: análisis comparativo y récords — todo LOCAL sobre el
  // historial ya filtrado (gpsRides respeta el filtro de modalidad).
  const comparacion = useMemo(() => compararPeriodos(gpsRides, 30), [gpsRides]);
  const records = useMemo(() => recordsDe(gpsRides), [gpsRides]);
  const evolucion = useMemo(() => evolucionPorRuta(gpsRides).slice(0, 3), [gpsRides]);
  const frecuencia = useMemo(() => frecuenciaSemanal(gpsRides, 8), [gpsRides]);
  const freqProm = frecuencia.length
    ? Math.round((frecuencia.reduce((a, f) => a + f.viajes, 0) / frecuencia.length) * 10) / 10
    : 0;

  return (
    <div className="flex flex-col gap-4">
      <SubTabs
        ariaLabel={t("st.subAria")}
        value={sub}
        onChange={(k) => setSub(k as "general" | "pro")}
        tabs={[
          { key: "general", label: t("st.tabGeneral") },
          { key: "pro", label: "Pro", crown: true },
        ]}
      />

      {sub === "general" && (
        <>
          {/* FASE 3: estadísticas según modalidad */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="radiogroup" aria-label={t("modc.selTitulo")}>
            {(["todas", ...MODALIDADES] as FiltroModalidad[]).map((m) => {
              const sel = filtroMod === m;
              return (
                <button
                  key={m}
                  onClick={() => setFiltroMod(m)}
                  role="radio"
                  aria-checked={sel}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                    sel
                      ? "border-emerald-700 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {m === "todas" ? t("modc.todas") : t(claveI18nModalidad(m))}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Kpi icon={<Route className="h-3.5 w-3.5" />} label={t("st.kDistancia")} value={totals.dist.toFixed(1)} unit="km" />
            <Kpi icon={<Trophy className="h-3.5 w-3.5" />} label={t("st.kViajes")} value={String(totals.count)} />
            <Kpi icon={<Clock className="h-3.5 w-3.5" />} label={t("st.kTiempo")} value={formatClock(totals.time)} />
            <Kpi icon={<Mountain className="h-3.5 w-3.5" />} label={t("st.kDesnivel")} value={`+${Math.round(totals.gain)}`} unit="m" />
            <Kpi icon={<Gauge className="h-3.5 w-3.5" />} label={t("st.velMax")} value={totals.max.toFixed(1)} unit="km/h" />
            <Kpi icon={<Gauge className="h-3.5 w-3.5" />} label={t("st.velProm")} value={totals.avg.toFixed(1)} unit="km/h" />
          </div>
          <p className="-mt-1 text-center text-[11px] text-muted-foreground">
            {t("st.notaGps")}
          </p>

          {/* Rachas de actividad se trasladó al Perfil → Desafíos y
              recompensas (v1.14.0), como apertura de esa sección. */}

          {/* FASE 5: mes en marcha vs mes anterior (30 días móviles) */}
          {comparacion.anterior.km > 0 && (
            <Card className="border-border bg-card/80 p-4">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t("cmp.mesVsAnterior")}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold tabular-nums text-foreground">
                  {comparacion.actual.km.toFixed(1)}
                </span>
                <span className="text-xs text-muted-foreground">km</span>
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 font-mono text-[12px] font-bold ${
                    (comparacion.kmPct ?? 0) >= 0
                      ? "bg-emerald-600/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-600/15 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {(comparacion.kmPct ?? 0) >= 0 ? "+" : ""}
                  {(comparacion.kmPct ?? 0).toFixed(0)}%
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t("cmp.detalle", Math.round(comparacion.anterior.km), comparacion.anterior.viajes, comparacion.actual.viajes)}
              </p>
            </Card>
          )}

          {/* FASE 5: récords personales (sin ranking competitivo) */}
          {recordsLista(records).length > 0 && (
            <Card className="border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">
                <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {t("rec.titulo")}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                {recordsLista(records).map((r) => (
                  <RecordFila key={r.clave} rec={r} />
                ))}
              </div>
            </Card>
          )}

          {/* FASE 5: evolución sobre la MISMA ruta (≥2 intentos) */}
          {evolucion.length > 0 && (
            <Card className="border-border bg-card/80 p-4">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">
                <Route className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                {t("cmp.tusRutas")}
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                {evolucion.map((e) => (
                  <div key={e.rutaId} className="flex items-center gap-2 text-[12.5px]">
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">{e.nombre}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">×{e.intentos}</span>
                    <span className="shrink-0 font-mono tabular-nums text-[11px] text-muted-foreground">
                      {e.velocidadPrimera}→{e.velocidadUltima}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                        e.mejoraPct >= 0
                          ? "bg-emerald-600/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-600/15 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {e.mejoraPct >= 0 ? "+" : ""}
                      {e.mejoraPct}%
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* FASE 5: frecuencia de actividad (promedio semanal) */}
          {freqProm > 0 && (
            <p className="-mt-1 text-center text-[11px] text-muted-foreground">
              {t("cmp.frecuencia", freqProm)}
            </p>
          )}

          {/* Teaser del resumen mensual avanzado (Pro) */}
          {!pro.active && (
            <Card className="border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-start gap-3">
                <CalendarRange className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">{t("st.resumenMensual")}</p>
                    <ProTag />
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                    {t("st.resumenSub")}
                  </p>
                  <Button
                    onClick={onGoPro}
                    size="sm"
                    className="mt-3 h-9 bg-amber-500 font-bold text-zinc-950 hover:bg-amber-400"
                  >
                    <Lock className="mr-1.5 h-3.5 w-3.5" /> {t("st.conPro")}
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {sub === "pro" && (
        <>
          {/* Resumen mensual - estadísticas avanzadas (Pro) */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.resumenMensualTitulo")}</p>
              {!pro.active && <ProTag />}
            </div>
            {pro.active ? (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-3 gap-2">
                  <Kpi icon={<TrendingUp className="h-3.5 w-3.5" />} label={t("st.esteMes")} value={(months[months.length - 1]?.km ?? 0).toFixed(1)} unit="km" />
                  <Kpi icon={<CalendarRange className="h-3.5 w-3.5" />} label={t("st.mesAnterior")} value={(months[months.length - 2]?.km ?? 0).toFixed(1)} unit="km" />
                  <Kpi icon={<Trophy className="h-3.5 w-3.5" />} label={t("st.mejorMes")} value={(best?.km ?? 0).toFixed(1)} unit="km" />
                </div>
                {delta && (
                  <p className="text-center text-[11.5px] text-muted-foreground">
                    {t("st.variacion")}<b className="text-foreground">{delta}</b>
                    {best ? t("st.recordMes", best.label, best.km.toFixed(1)) : ""}
                  </p>
                )}
                <Card className="overflow-hidden p-0">
                  <table className="w-full border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-muted/70">
                        <th className="px-3 py-2 text-left text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.thMes")}</th>
                        <th className="px-2 py-2 text-right text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.thKm")}</th>
                        <th className="px-2 py-2 text-right text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.thViajes")}</th>
                        <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.thDesnivel")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {months.map((m) => (
                        <tr key={m.ym} className={m.ym === best?.ym ? "bg-amber-500/10" : ""}>
                          <td className="px-3 py-2 font-medium capitalize text-foreground">
                            {m.label}{m.ym === best?.ym ? " 🏆" : ""}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-foreground">{m.km.toFixed(1)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-muted-foreground">{m.rides}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">+{Math.round(m.gainM)} m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
                <p className="text-center text-[11px] text-muted-foreground">{t("st.ultimos6")}</p>
              </div>
            ) : (
              <Card className="p-4 text-center text-xs leading-relaxed text-muted-foreground">
                {t("st.proTeaserMes")}
                <Button onClick={onGoPro} size="sm" className="mt-3 h-9 bg-amber-500 font-bold text-zinc-950 hover:bg-amber-400">
                  <Lock className="mr-1.5 h-3.5 w-3.5" /> {t("st.desbloquearPro")}
                </Button>
              </Card>
            )}
          </div>

          {/* Segmentos del cerro - función Pro validada (lib/segments) */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("his.segmentosCerro")}</p>
              {!pro.active && <ProTag />}
            </div>
            {pro.active ? (
              segStats.length ? (
                <div className="flex flex-col gap-2">
                  {segStats.map((s) => (
                    <Card key={s.def.id} className="flex items-center gap-3 p-3.5">
                      <span className="text-xl">🏁</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-bold text-foreground">{s.def.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {s.count === 1 ? t("his.intento", s.count) : t("his.intentos", s.count)}
                          {s.pb ? t("st.conRecord", fmtEffort(s.pb.timeSec)) : ""}
                        </p>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="p-4 text-center text-xs text-muted-foreground">
                  {t("st.segVacio")}
                </Card>
              )
            ) : (
              <>
                {/* Todos los segmentos existen (subidas + bajadas 30 + enduro):
                    el nivel gratis los ve bloqueados */}
                <div className="flex flex-col gap-2">
                  {SEGMENTS.map((def) => (
                    <Card key={def.id} className="flex items-center gap-3 p-3.5">
                      <span className="text-xl">🏁</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-bold text-foreground">{def.name}</p>
                        <p className="text-[11px] leading-snug text-muted-foreground">{def.detail}</p>
                      </div>
                      <Lock className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                    </Card>
                  ))}
                </div>
                <Button onClick={onGoPro} size="sm" className="h-9 shrink-0 self-center rounded-lg bg-emerald-600 px-3 text-xs font-bold text-(--c30-on-accent) hover:bg-emerald-500">
                  <Lock className="mr-1 h-3 w-3" /> {t("st.conPro")}
                </Button>
              </>
            )}
          </div>

          {/* v1.13.15 - Tus segmentos (creador de trazados): sin gate Pro,
              corren sobre tus viajes GPS como los oficiales. */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-muted-foreground">{t("st.tusSegmentos")}</p>
            </div>
            {userSegStats.length ? (
              <div className="flex flex-col gap-2">
                {userSegStats.map((s) => (
                  <Card key={s.def.id} className="flex items-center gap-3 p-3.5">
                    <span className="text-xl">📏</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-foreground">{s.def.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {s.def.detail} · {s.count === 1 ? t("his.intento", s.count) : t("his.intentos", s.count)}
                        {s.pb ? t("st.conRecord", fmtEffort(s.pb.timeSec)) : ""}
                      </p>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="p-4 text-center text-xs leading-relaxed text-muted-foreground">
                {t("st.tusSegmentosVacio")}
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// FASE 5: fila de récord personal (icono por tipo + valor + fecha corta).
function RecordFila({ rec }: { rec: RecordPersonal }) {
  const etiquetas: Record<RecordPersonal["clave"], string> = {
    distancia: "rec.distancia",
    desnivel: "rec.desnivel",
    duracion: "rec.duracion",
    velLlano: "rec.velLlano",
    vam: "rec.vam",
  };
  const formatos: Record<RecordPersonal["clave"], (v: number) => string> = {
    distancia: (v) => `${v.toFixed(1)} km`,
    desnivel: (v) => `+${Math.round(v)} m`,
    duracion: (v) => formatClock(v),
    velLlano: (v) => `${v.toFixed(1)} km/h`,
    vam: (v) => `${Math.round(v)} m/h`,
  };
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[12px] text-muted-foreground">{t(etiquetas[rec.clave])}</span>
      <span className="font-mono text-[12.5px] font-bold tabular-nums text-foreground">{formatos[rec.clave](rec.valor)}</span>
    </div>
  );
}
