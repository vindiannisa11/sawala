import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const LARANGAN_DB = {
  patterns: [
    {
      group: ["**/inti/akses/db", "@/inti/akses/db", "drizzle-orm/libsql", "drizzle-orm/libsql/*", "@libsql/client"],
      message:
        "Basis data hanya boleh disentuh dari src/inti/akses (RANCANGAN §10). Pakai fungsi lapisan akses dari '@/inti/akses'.",
    },
  ],
};

const LARANGAN_MODUL = { group: ["**/src/modul/**", "@/modul", "@/modul/*", "../../modul/*", "../../../modul/*"], message: "Inti tidak boleh mengimpor modul (RANCANGAN §4.3)." };

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/inti/akses/**"],
    rules: { "no-restricted-imports": ["error", LARANGAN_DB] },
  },
  {
    // Inti tidak pernah mengimpor modul (RANCANGAN §4.3).
    files: ["src/inti/**/*.{ts,tsx}"],
    ignores: ["src/inti/akses/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [...LARANGAN_DB.patterns, LARANGAN_MODUL] }] },
  },
  {
    files: ["src/inti/akses/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: [LARANGAN_MODUL] }] },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "drizzle/**"]),
]);

export default eslintConfig;
