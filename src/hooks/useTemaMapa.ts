"use client";

// ============================================================
// Hook compartido por los mapas (v1.29.35): true = tema oscuro
// (base Dark) / false = tema claro (base Positron). Arranca
// leyendo el MISMO storage que ThemeProvider (sin parpadeo en
// el primer render) y se sincroniza con next-themes al
// hidratar y al togglear el sol/luna.
// ============================================================
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { temaInicialDark } from "@/lib/baseMap";

export function useTemaMapa(): boolean {
  const { resolvedTheme } = useTheme();
  const [dark, setDark] = useState<boolean>(temaInicialDark);
  useEffect(() => {
    if (resolvedTheme != null) setDark(resolvedTheme === "dark");
  }, [resolvedTheme]);
  return dark;
}
