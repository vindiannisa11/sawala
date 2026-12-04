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

// Alat uji hanya untuk uji/; kode aplikasi tidak pernah memuatnya (juga pembaca workbook uji).
const LARANGAN_UJI = { regex: "(^|/)uji(/|$)", message: "Kode src/ tidak boleh mengimpor apa pun dari uji/." };

// Mesin hitung murni (RANCANGAN §6): tanpa basis data, tanpa lapisan akses. Data masuk lewat DataHitung.
const LARANGAN_AKSES_HITUNG = {
  regex: "(^|/)inti/akses(/|$)|^\\.\\./akses(/|$)",
  message: "Mesin hitung murni: tidak boleh mengimpor lapisan akses. Data masuk lewat DataHitung dari src/inti/akses/muat.ts.",
};
// Hanya `import type` yang boleh dari drizzle-orm dan skema (jenis enum dipakai oleh hitung/jenis.ts); nilai tabel tidak.
const HITUNG_HANYA_JENIS = {
  patterns: [
    { group: ["drizzle-orm", "drizzle-orm/*"], allowTypeImports: true, message: "Mesin hitung murni: drizzle-orm hanya boleh diimpor sebagai jenis (import type)." },
    { group: ["@libsql/*"], message: "Mesin hitung murni: tidak boleh menyentuh basis data." },
    {
      regex: "(^|/)inti/skema(/|$)|^\\.\\./skema(/|$)",
      allowTypeImports: true,
      message: "Mesin hitung hanya boleh mengambil jenis dari skema (import type), bukan nilai tabel.",
    },
  ],
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/inti/akses/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [...LARANGAN_DB.patterns, LARANGAN_UJI] }] },
  },
  {
    // Inti tidak pernah mengimpor modul (RANCANGAN §4.3).
    files: ["src/inti/**/*.{ts,tsx}"],
    ignores: ["src/inti/akses/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [...LARANGAN_DB.patterns, LARANGAN_MODUL, LARANGAN_UJI] }] },
  },
  {
    files: ["src/inti/akses/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: [LARANGAN_MODUL, LARANGAN_UJI] }] },
  },
  {
    // Blok sesudahnya menggantikan opsi aturan yang sama, jadi semua larangan inti diulang di sini.
    files: ["src/inti/hitung/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [...LARANGAN_DB.patterns, LARANGAN_MODUL, LARANGAN_UJI, LARANGAN_AKSES_HITUNG] }],
      "@typescript-eslint/no-restricted-imports": ["error", HITUNG_HANYA_JENIS],
    },
  },
  {
    // Bagian hitung Modul Tanaman juga murni; hanya pemuatnya (muat.ts) yang membaca basis data lewat lapisan akses.
    files: ["src/modul/tanaman/hitung/**/*.{ts,tsx}"],
    ignores: ["src/modul/tanaman/hitung/muat.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [...LARANGAN_DB.patterns, LARANGAN_UJI, LARANGAN_AKSES_HITUNG] }],
      "@typescript-eslint/no-restricted-imports": ["error", HITUNG_HANYA_JENIS],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "drizzle/**"]),
]);

export default eslintConfig;
