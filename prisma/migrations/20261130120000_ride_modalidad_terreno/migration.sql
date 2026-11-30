-- FASE 3 (2026-11-30): modalidad ciclista + terreno por actividad.
-- Migración PURAMENTE ADITIVA: sin destructividad, los rides
-- históricos quedan en el default "ruta" (ver lib/modalidades.ts)
-- y terreno NULL (= sin declarar). No se toca ninguna fila existente
-- más allá del default de columna.

ALTER TABLE "Ride" ADD COLUMN "modalidad" TEXT NOT NULL DEFAULT 'ruta';
ALTER TABLE "Ride" ADD COLUMN "terreno" TEXT;
