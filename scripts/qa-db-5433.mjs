// Lanzador del postgres embebido para QA local (127.0.0.1:5433/cumbre30).
// Uso: node scripts/qa-db-5433.mjs   (queda corriendo en primer plano;
//      lanzarlo con run_in_background y detenerlo con kill al terminar)
import EmbeddedPostgres from "embedded-postgres";

const DIR = "/tmp/pg-qa-5433";
const exists = (await import("node:fs")).existsSync(DIR);
const pg = new EmbeddedPostgres({
  databaseDir: DIR,
  user: "postgres",
  password: "postgres",
  authMethod: "password",
  persistent: true,
  port: 5433,
});
if (!exists) {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("cumbre30");
  console.log("qa-db: cluster nuevo inicializado en 5433");
} else {
  await pg.start();
  console.log("qa-db: cluster existente arrancado en 5433");
}
setInterval(() => {}, 1 << 30); // mantener vivo
