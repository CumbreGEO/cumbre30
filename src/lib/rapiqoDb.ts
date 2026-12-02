// ============================================================
// RAPIQO — cliente Prisma EXCLUSIVO para la base "rapiqo"
// (separación en Neon: la base de Cumbre30 queda intacta en su
// propio proyecto/base y RAPIQO vive en la suya).
//
// RAPIQO_DATABASE_URL → cadena de la base "rapiqo" en Neon.
// Si la variable no existe (transición / desarrollo local), cae
// a DATABASE_URL para mantener el comportamiento anterior y no
// romper nada hasta que la variable esté publicada en Vercel.
// ============================================================
import { PrismaClient } from "@prisma/client";

const globalForRapiqoPrisma = globalThis as unknown as {
  rapiqoPrisma: PrismaClient | undefined;
};

function urlRapiqo(): string {
  return process.env.RAPIQO_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
}

export const rapiqoDb =
  globalForRapiqoPrisma.rapiqoPrisma ??
  new PrismaClient({
    datasourceUrl: urlRapiqo(),
    log: [],
  });

if (process.env.NODE_ENV !== "production") {
  globalForRapiqoPrisma.rapiqoPrisma = rapiqoDb;
}
