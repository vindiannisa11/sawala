import { defineConfig } from "drizzle-kit";

// Dialek "sqlite" (bukan "turso"): dialek turso menghasilkan SQL migrasi yang rusak (migrasi 0001).
// Dialek sqlite memakai jalur berkas biasa; awalan "file:" dari SAWALA_DB_URL dibuang. `generate` tidak tersambung
// ke basis data; jalur ini hanya dipakai perintah yang tersambung (misalnya studio).
const url = process.env.SAWALA_DB_URL ?? "file:data/sawala.db";

export default defineConfig({
  dialect: "sqlite",
  schema: ["./src/inti/skema/index.ts", "./src/modul/tanaman/skema/index.ts"],
  out: "./drizzle",
  dbCredentials: { url: url.startsWith("file:") ? url.slice("file:".length) : url },
});
