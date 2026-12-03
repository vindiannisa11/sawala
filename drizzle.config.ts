import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "turso",
  schema: ["./src/inti/skema/index.ts", "./src/modul/tanaman/skema/index.ts"],
  out: "./drizzle",
  dbCredentials: { url: process.env.SAWALA_DB_URL ?? "file:data/sawala.db" },
});
