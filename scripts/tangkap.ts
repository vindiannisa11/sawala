/**
 * Penangkap layar yang bisa diulang (pengganti tangkapan manual di screenshots/). Jalankan dari akar proyek:
 *
 *   npm run tangkap -- [--keluar screenshots] [--saring "01-01|03-0"] [--viewport desktop|mobile|semua]
 *                      [--url http://localhost:3107 --benih <folder benih>] [--peramban <jalur msedge.exe>]
 *
 * Tanpa --url skrip ini: (1) menyemai basis data baru di folder sementara (`tangkap-benih.ts`, proses anak dengan
 * kondisi react-server), (2) menyalakan `next dev` di port bebas dengan SAWALA_DB_URL ke benih itu, (3) meluncurkan
 * Microsoft Edge (cadangan: Chrome) headless lewat Chrome DevTools Protocol, (4) masuk dengan memasang kuki sesi per
 * peran, (5) menangkap setiap layar di `scripts/tangkap-layar.json` satu halaman penuh, lalu mematikan server dan
 * peramban (juga saat galat). Keluaran: <keluar>/desktop/<name>.png, <keluar>/mobile/<name>.png, <keluar>/index.json
 * (digabung dengan index.json yang sudah ada menurut name). FLOW.md dan index.html tidak disentuh.
 *
 * Dengan --url: server sudah jalan dengan basis data dari `--benih <folder>` (berisi benih.json hasil
 * `node --conditions=react-server --import tsx scripts/tangkap-benih.ts <folder>`).
 *
 * Tidak ada sandi yang dicetak; token sesi hanya ada di folder sementara benih.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { pilahArgumen, teksOpsi } from "./_bersama";
import { Cdp, luncurkanPeramban, matikanPohon, matikanProfil, portBebas, tidur, tutupPeramban, type Peramban } from "./tangkap-cdp";
import type { Benih } from "./tangkap-benih";

// ---------------------------------------------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------------------------------------------

/** Satu langkah interaksi sebelum tangkap. */
export type Langkah =
  | { klik: string; harap?: string }
  | { klikSelektor: string; harap?: string }
  | { isi: string; teks: string }
  | { tunggu: number }
  | { tungguSelektor: string }
  | { tungguTeks: string }
  | { gulirKe: string };

export type EntriLayar = {
  name: string;
  label: string;
  flow: string;
  role: string;
  /** Templat jalur: {usaha}, {usahaTutup}, {usahaKosong}, {hutang}, {hutangHapus}, {unit}, {pustaka}, {bahan}, {templat}, {belanja}, {kegiatan}, {penjualan}, {belanjaTutup}, {undangan}, {aturUlang}. */
  path: string;
  harapStatus?: number;
  /** Jalur akhir yang diharapkan bila berbeda dari `path` (templat yang sama). */
  harapPath?: string;
  langkah?: Langkah[];
  /** "penuh" (bawaan): satu halaman penuh; "viewport": hanya layar (lembar/dialog terbuka). */
  tangkap?: "penuh" | "viewport";
};

type HasilIndeks = {
  flow: string;
  name: string;
  label: string;
  role: string;
  path: string;
  httpStatus: number | null;
  title: string | null;
  finalPath: string | null;
  desktopHeight: number | null;
  mobileHeight: number | null;
  desktop: string | null;
  mobile: string | null;
  error: boolean;
  actionOk?: boolean;
  /** Sebab galat per viewport (hanya bila error). */
  galat?: string[];
};

const VIEWPORT = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
} as const;
type NamaViewport = keyof typeof VIEWPORT;

const UA_HP = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
/** Batas tinggi tangkapan penuh (px CSS), sama dengan tangkapan lama. */
const TINGGI_MAKS = 12_000;
const NAMA_KUKI = "sawala_sesi";

function isiTemplat(t: string, id: Record<string, string>): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = id[k];
    if (!v) throw new Error(`Penampung {${k}} tidak ada di benih.`);
    return k === "undangan" || k === "aturUlang" ? encodeURIComponent(v) : v;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Server dan benih
// ---------------------------------------------------------------------------------------------------------------

const AKAR = path.resolve(import.meta.dirname, "..");

function jalankanBenih(folder: string, dimulai?: (proses: ChildProcess) => void): Promise<void> {
  return new Promise((selesai, gagal) => {
    const anak = spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", path.join("scripts", "tangkap-benih.ts"), folder], {
      cwd: AKAR,
      stdio: ["ignore", "inherit", "inherit"],
    });
    dimulai?.(anak);
    anak.on("exit", (kode) => (kode === 0 ? selesai() : gagal(new Error(`Benih gagal (kode ${kode}).`))));
    anak.on("error", gagal);
  });
}

/** `dimulai` dipanggil segera setelah spawn, agar penangan sinyal bisa mematikan server yang belum siap. */
async function nyalakanServer(folder: string, port: number, dimulai?: (proses: ChildProcess) => void): Promise<{ proses: ChildProcess; log: string[] }> {
  const url = `http://localhost:${port}`;
  const log: string[] = [];
  const proses = spawn(process.execPath, [path.join(AKAR, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(port)], {
    cwd: AKAR,
    env: {
      ...process.env,
      SAWALA_DB_URL: "file:" + path.join(folder, "sawala.db").split(path.sep).join("/"),
      SAWALA_URL: url,
      SAWALA_KUKI_TIDAK_AMAN: "1",
      SAWALA_BERKAS_DIR: path.join(folder, "berkas"),
      SAWALA_CADANGAN_DIR: path.join(folder, "cadangan"),
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  dimulai?.(proses);
  const simpan = (b: Buffer) => {
    for (const baris of b.toString("utf8").split(/\r?\n/)) if (baris.trim()) log.push(baris);
    if (log.length > 400) log.splice(0, log.length - 400);
  };
  proses.stdout?.on("data", simpan);
  proses.stderr?.on("data", simpan);
  const mulai = Date.now();
  while (Date.now() - mulai < 240_000) {
    if (proses.exitCode !== null) throw new Error(`next dev berhenti (kode ${proses.exitCode}):\n${log.slice(-20).join("\n")}`);
    try {
      const r = await fetch(`${url}/masuk`, { redirect: "manual" });
      if (r.status < 500) return { proses, log };
    } catch {
      /* belum siap */
    }
    await tidur(1000);
  }
  matikanPohon(proses);
  throw new Error(`next dev tidak siap dalam 240 detik:\n${log.slice(-20).join("\n")}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------------------------------------------

/** Pembantu di halaman: cari elemen terlihat menurut teks (persis, awalan, lalu memuat). */
const PEMBANTU = `
window.__tk = {
  terlihat(el) {
    if (!el || !el.isConnected) return false;
    const d = el.closest('dialog');
    if (d && !d.open) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  },
  rata(t) { return (t || '').replace(/\\s+/g, ' ').trim().toLowerCase(); },
  cari(teks) {
    const calon = [...document.querySelectorAll('button, a, [role=button], summary, label')].filter((e) => this.terlihat(e));
    const t = this.rata(teks);
    const bersih = (e) => this.rata(e.innerText).replace(/^[+›‹]\\s*/, '').replace(/\\s*[›‹]$/, '');
    return calon.find((e) => bersih(e) === t) || calon.find((e) => bersih(e).startsWith(t)) || calon.find((e) => bersih(e).includes(t)) || null;
  },
  cariTeks(teks) {
    const t = this.rata(teks);
    const semua = [...document.querySelectorAll('h1,h2,h3,h4,legend,label,p,span,div')].filter((e) => this.terlihat(e) && this.rata(e.innerText).startsWith(t));
    return semua.sort((a, b) => a.innerText.length - b.innerText.length)[0] || null;
  },
};
true;
`;

const SEMBUNYIKAN_DEV = `(() => {
  if (!document.getElementById('__tk-dev')) {
    const st = document.createElement('style');
    st.id = '__tk-dev';
    st.textContent = 'nextjs-portal { display: none !important; }';
    document.head.appendChild(st);
  }
  return true;
})()`;

type Sesi = { cdp: Cdp; sid: string; frameId: string };

async function nilai<T>(s: Sesi, ekspresi: string, tunggu = false): Promise<T> {
  const r = await s.cdp.kirim<{ result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }>(
    "Runtime.evaluate",
    { expression: ekspresi, returnByValue: true, awaitPromise: tunggu },
    s.sid,
  );
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

async function tungguSampai(s: Sesi, ekspresi: string, batasMs: number): Promise<boolean> {
  const mulai = Date.now();
  while (Date.now() - mulai < batasMs) {
    if (await nilai<boolean>(s, ekspresi).catch(() => false)) return true;
    await tidur(250);
  }
  return false;
}

async function buka(s: Sesi, url: string): Promise<{ status: number | null; galat: string | null }> {
  let status: number | null = null;
  let loaderId: string | null = null;
  const lepas = s.cdp.dengar("Network.responseReceived", (p, sid) => {
    if (sid !== s.sid || p.type !== "Document" || p.frameId !== s.frameId) return;
    if (loaderId && p.loaderId !== loaderId) return;
    status = (p.response as { status: number }).status;
  });
  let muat = false;
  const lepasMuat = s.cdp.dengar("Page.loadEventFired", (_p, sid) => {
    if (sid === s.sid) muat = true;
  });
  try {
    const r = await s.cdp.kirim<{ loaderId?: string; errorText?: string }>("Page.navigate", { url }, s.sid);
    loaderId = r.loaderId ?? null;
    if (r.errorText) return { status, galat: r.errorText };
    const mulai = Date.now();
    while (!muat && Date.now() - mulai < 120_000) await tidur(100);
    if (!muat) return { status, galat: "halaman tidak selesai dimuat dalam 120 detik" };
    await nilai(s, "document.fonts.ready.then(() => true)", true).catch(() => undefined);
    await tidur(700);
    await nilai(s, PEMBANTU);
    return { status, galat: null };
  } finally {
    lepas();
    lepasMuat();
  }
}

async function jalankanLangkah(s: Sesi, langkah: Langkah[]): Promise<string | null> {
  for (const l of langkah) {
    if ("klik" in l || "klikSelektor" in l) {
      const cari = "klik" in l ? `__tk.cari(${JSON.stringify(l.klik)})` : `[...document.querySelectorAll(${JSON.stringify(l.klikSelektor)})].find((e) => __tk.terlihat(e))`;
      const nama = "klik" in l ? `"${l.klik}"` : l.klikSelektor;
      let ok = false;
      // Tombol baru hidup sesudah hidrasi React: ulangi klik sampai harapan terpenuhi.
      for (let coba = 0; coba < 8 && !ok; coba++) {
        const ada = await nilai<boolean>(s, `(() => { const e = ${cari}; if (!e) return false; e.scrollIntoView({block: 'center'}); e.click(); return true; })()`);
        if (!ada) {
          await tidur(1000);
          continue;
        }
        if (!l.harap) {
          ok = true;
          break;
        }
        ok = await tungguSampai(s, `!!document.querySelector(${JSON.stringify(l.harap)})`, 2500);
      }
      if (!ok) return `langkah klik ${nama} gagal`;
      await tidur(600);
    } else if ("isi" in l) {
      const ada = await tungguSampai(s, `(() => { const e = document.querySelector(${JSON.stringify(l.isi)}); if (!e) return false; e.focus(); e.select && e.select(); return true; })()`, 10_000);
      if (!ada) return `isian ${l.isi} tidak ditemukan`;
      await s.cdp.kirim("Input.insertText", { text: l.teks }, s.sid);
    } else if ("tunggu" in l) {
      await tidur(l.tunggu);
    } else if ("tungguSelektor" in l) {
      if (!(await tungguSampai(s, `!!document.querySelector(${JSON.stringify(l.tungguSelektor)})`, 20_000))) return `selektor ${l.tungguSelektor} tidak muncul`;
      await tidur(600);
    } else if ("tungguTeks" in l) {
      if (!(await tungguSampai(s, `document.body.innerText.includes(${JSON.stringify(l.tungguTeks)})`, 20_000))) return `teks "${l.tungguTeks}" tidak muncul`;
    } else if ("gulirKe" in l) {
      const ada = await nilai<boolean>(s, `(() => { const e = __tk.cariTeks(${JSON.stringify(l.gulirKe)}); if (!e) return false; e.scrollIntoView({block: 'start'}); return true; })()`);
      if (!ada) return `teks "${l.gulirKe}" tidak ditemukan untuk digulir`;
      await tidur(500);
    }
  }
  return null;
}

async function potret(s: Sesi, vp: NamaViewport, cara: "penuh" | "viewport", berkas: string): Promise<number> {
  const v = VIEWPORT[vp];
  // Indikator dan panel dev Next (portal) tidak ikut tangkapan.
  await nilai(s, SEMBUNYIKAN_DEV).catch(() => undefined);
  let tinggi: number = v.height;
  let data: string;
  if (cara === "viewport") {
    ({ data } = await s.cdp.kirim<{ data: string }>("Page.captureScreenshot", { format: "png" }, s.sid));
  } else {
    // Viewport dibesarkan setinggi isi, bukan captureBeyondViewport: dengan captureBeyondViewport elemen
    // position:fixed (bilah navigasi bawah) tergambar di posisi viewport asli, di tengah halaman, menutupi isi.
    const ukurIsi = "Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)";
    await nilai(s, "window.scrollTo(0, 0); true");
    try {
      tinggi = Math.min(Math.max(Math.ceil(await nilai<number>(s, ukurIsi)), v.height), TINGGI_MAKS);
      // Ukur ulang setelah reflow (isi bisa berubah bila tinggi viewport berubah); paling banyak tiga kali.
      for (let coba = 0; coba < 3; coba++) {
        await s.cdp.kirim("Emulation.setDeviceMetricsOverride", { ...v, height: tinggi }, s.sid);
        await tidur(400);
        await nilai(s, "window.scrollTo(0, 0); true");
        const baru = Math.min(Math.max(Math.ceil(await nilai<number>(s, ukurIsi)), v.height), TINGGI_MAKS);
        if (baru <= tinggi) break;
        tinggi = baru;
      }
      ({ data } = await s.cdp.kirim<{ data: string }>(
        "Page.captureScreenshot",
        { format: "png", clip: { x: 0, y: 0, width: v.width, height: tinggi, scale: 1 } },
        s.sid,
      ));
    } finally {
      await s.cdp.kirim("Emulation.setDeviceMetricsOverride", { ...v }, s.sid).catch(() => undefined);
    }
  }
  fs.mkdirSync(path.dirname(berkas), { recursive: true });
  fs.writeFileSync(berkas, Buffer.from(data, "base64"));
  return tinggi;
}

async function sesiBaru(cdp: Cdp, vp: NamaViewport): Promise<Sesi> {
  const { browserContextId } = await cdp.kirim<{ browserContextId: string }>("Target.createBrowserContext", { disposeOnDetach: true });
  const { targetId } = await cdp.kirim<{ targetId: string }>("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId: sid } = await cdp.kirim<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
  await cdp.kirim("Page.enable", {}, sid);
  await cdp.kirim("Network.enable", {}, sid);
  await cdp.kirim("Runtime.enable", {}, sid);
  await cdp.kirim("Network.setBypassServiceWorker", { bypass: true }, sid);
  const v = VIEWPORT[vp];
  await cdp.kirim("Emulation.setDeviceMetricsOverride", { ...v }, sid);
  if (v.mobile) {
    await cdp.kirim("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
    await cdp.kirim("Emulation.setUserAgentOverride", { userAgent: UA_HP, platform: "Android" }, sid);
  }
  await cdp.kirim("Emulation.setTimezoneOverride", { timezoneId: "Asia/Jakarta" }, sid).catch(() => undefined);
  const { frameTree } = await cdp.kirim<{ frameTree: { frame: { id: string } } }>("Page.getFrameTree", {}, sid);
  return { cdp, sid, frameId: frameTree.frame.id };
}

async function pasangPeran(s: Sesi, basis: string, peran: string, benih: Benih, namaKuki: string): Promise<void> {
  await s.cdp.kirim("Network.clearBrowserCookies", {}, s.sid);
  if (peran === "anon") return;
  const token = benih.sesi[peran];
  if (!token) throw new Error(`Tidak ada sesi untuk peran "${peran}" di benih.`);
  await s.cdp.kirim("Network.setCookie", { name: namaKuki, value: token, url: basis, path: "/", httpOnly: true, sameSite: "Lax" }, s.sid);
}

// ---------------------------------------------------------------------------------------------------------------
// Utama
// ---------------------------------------------------------------------------------------------------------------

const BANTUAN = `Penangkap layar Sawala

  npm run tangkap -- [pilihan]

Pilihan:
  --keluar <folder>        Folder keluaran (bawaan screenshots). Menulis desktop/, mobile/, index.json.
  --saring <pola>          Regex nama layar, mis. "01-01|03-03|11-0". Bawaan semua.
  --viewport <v>           desktop, mobile, atau semua (bawaan semua).
  --url <alamat>           Pakai server yang sudah jalan (wajib --benih). Tanpa ini next dev dinyalakan sendiri.
  --benih <folder>         Folder berisi benih.json dan sawala.db (dipakai bersama --url, atau dipakai ulang).
  --port <n>               Port next dev (bawaan: port bebas).
  --peramban <jalur>       Jalur msedge.exe/chrome.exe.
  --kuki <nama>            Nama kuki sesi (bawaan sawala_sesi).
`;

async function utama(): Promise<number> {
  const { opsi } = pilahArgumen(process.argv.slice(2));
  if (opsi.bantuan || opsi.help) {
    console.log(BANTUAN);
    return 0;
  }
  const keluar = path.resolve(teksOpsi(opsi, "keluar") ?? path.join(AKAR, "screenshots"));
  const saring = teksOpsi(opsi, "saring");
  const pilihVp = teksOpsi(opsi, "viewport") ?? "semua";
  if (!["desktop", "mobile", "semua"].includes(pilihVp)) throw new Error("--viewport harus desktop, mobile, atau semua.");
  const daftarVp: NamaViewport[] = pilihVp === "semua" ? ["desktop", "mobile"] : [pilihVp as NamaViewport];
  const namaKuki = teksOpsi(opsi, "kuki") ?? NAMA_KUKI;

  const manifest = JSON.parse(fs.readFileSync(path.join(AKAR, "scripts", "tangkap-layar.json"), "utf8")) as EntriLayar[];
  const pola = saring ? new RegExp(saring) : null;
  const entri = manifest.filter((e) => !pola || pola.test(e.name));
  if (!entri.length) throw new Error(`Tidak ada layar yang cocok dengan --saring ${saring}.`);

  let server: ChildProcess | null = null;
  let logServer: string[] = [];
  let peramban: Peramban | null = null;
  let folderSementara: string | null = null;
  /** Peramban yang sudah diluncurkan tetapi belum dikembalikan luncurkanPeramban (proses dan profil). */
  let perambanAwal: { proses: ChildProcess; folderProfil: string } | null = null;
  const hapusSinkron = (folder: string | null | undefined) => {
    if (!folder) return;
    try {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch {
      /* masih terkunci; dibiarkan */
    }
  };
  /**
   * Pembersihan sinkron (sinyal dan exit): pohon proses server dan peramban. Dari penangan sinyal (`hapusFolder`)
   * folder benih sementara (berisi token sesi) dan profil peramban ikut dihapus, karena blok finally tidak jalan.
   */
  const bersihkan = (hapusFolder = false) => {
    const p = (peramban as Peramban | null) ?? perambanAwal;
    if (p) {
      matikanPohon(p.proses);
      matikanProfil(p.folderProfil);
    }
    peramban = null;
    perambanAwal = null;
    matikanPohon(server);
    server = null;
    if (hapusFolder) {
      if (p) hapusSinkron(p.folderProfil);
      hapusSinkron(folderSementara);
      folderSementara = null;
    }
  };
  const henti = () => {
    bersihkan(true);
    process.exit(130);
  };
  process.once("SIGINT", henti);
  process.once("SIGTERM", henti);
  process.once("exit", () => bersihkan());

  try {
    let folderBenih = teksOpsi(opsi, "benih");
    let basis = teksOpsi(opsi, "url")?.replace(/\/$/, "");
    if (basis && !folderBenih) throw new Error("--url perlu --benih <folder berisi benih.json> agar sesi dan id cocok dengan basis data server.");
    if (!folderBenih) {
      folderSementara = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-tangkap-"));
      folderBenih = folderSementara;
      console.log("Menyemai basis data sementara...");
      // Proses penyemai didaftarkan di `server` selama berjalan, supaya sinyal juga mematikannya.
      await jalankanBenih(folderBenih, (proses) => {
        server = proses;
      });
      server = null;
    }
    folderBenih = path.resolve(folderBenih);
    const benih = JSON.parse(fs.readFileSync(path.join(folderBenih, "benih.json"), "utf8")) as Benih;
    if (!basis) {
      const port = Number(teksOpsi(opsi, "port") ?? (await portBebas()));
      console.log(`Menyalakan next dev di port ${port}...`);
      const s = await nyalakanServer(folderBenih, port, (proses) => {
        server = proses;
      });
      server = s.proses;
      logServer = s.log;
      basis = `http://localhost:${port}`;
    }
    peramban = await luncurkanPeramban(teksOpsi(opsi, "peramban"), (proses, folderProfil) => {
      perambanAwal = { proses, folderProfil };
    });
    perambanAwal = null;
    console.log(`Peramban: ${peramban.jalur}`);

    // index.json: gabung dengan yang sudah ada menurut name, urutan manifest.
    const berkasIndeks = path.join(keluar, "index.json");
    const lama = new Map<string, HasilIndeks>();
    if (fs.existsSync(berkasIndeks)) for (const x of JSON.parse(fs.readFileSync(berkasIndeks, "utf8")) as HasilIndeks[]) lama.set(x.name, x);
    const relatif = (p: string) => path.relative(AKAR, p).split(path.sep).join("/");
    const tulisIndeks = () => {
      const urut = manifest.map((m) => lama.get(m.name)).filter((x): x is HasilIndeks => !!x);
      const sisa = [...lama.values()].filter((x) => !manifest.some((m) => m.name === x.name));
      fs.mkdirSync(keluar, { recursive: true });
      fs.writeFileSync(berkasIndeks, JSON.stringify([...urut, ...sisa], null, 2) + "\n", "utf8");
    };

    const galatPer = new Map<string, Record<string, string | null>>();
    const aksiPer = new Map<string, Record<string, boolean>>();
    let nomor = 0;
    const total = entri.length * daftarVp.length;
    for (const vp of daftarVp) {
      const s = await sesiBaru(peramban.cdp, vp);
      let peranKini: string | null = null;
      for (const e of entri) {
        nomor++;
        const harapPath = isiTemplat(e.harapPath ?? e.path, benih.id);
        const jalur = isiTemplat(e.path, benih.id);
        const galat: string[] = [];
        let status: number | null = null;
        let judul: string | null = null;
        let akhir: string | null = null;
        let tinggi: number | null = null;
        let aksiOk: boolean | undefined;
        try {
          if (peranKini !== e.role) {
            await pasangPeran(s, basis, e.role, benih, namaKuki);
            peranKini = e.role;
          }
          const b = await buka(s, basis + jalur);
          status = b.status;
          if (b.galat) galat.push(b.galat);
          if (e.langkah?.length) {
            const g = await jalankanLangkah(s, e.langkah);
            aksiOk = g === null;
            if (g) galat.push(g);
          }
          judul = await nilai<string>(s, "document.title").catch(() => null);
          akhir = await nilai<string>(s, "location.pathname + location.search").catch(() => null);
          const berkas = path.join(keluar, vp, `${e.name}.png`);
          tinggi = await potret(s, vp, e.tangkap ?? "penuh", berkas);
        } catch (x) {
          galat.push(x instanceof Error ? x.message : String(x));
        }
        const harapStatus = e.harapStatus ?? 200;
        if (status !== harapStatus) galat.push(`HTTP ${status ?? "?"}, harapan ${harapStatus}`);
        if (akhir !== null && akhir !== harapPath) galat.push(`tersasar ke ${akhir}`);
        const ringkas = galat.length ? `GALAT: ${galat.join("; ")}` : "ok";
        console.log(`[${nomor}/${total}] ${vp} ${e.name} ${status ?? "?"} ${akhir ?? "?"} ${tinggi ?? "?"}px ${ringkas}`);

        const x: HasilIndeks = lama.get(e.name) ?? {
          flow: e.flow,
          name: e.name,
          label: e.label,
          role: e.role,
          path: jalur,
          httpStatus: null,
          title: null,
          finalPath: null,
          desktopHeight: null,
          mobileHeight: null,
          desktop: null,
          mobile: null,
          error: false,
        };
        Object.assign(x, { flow: e.flow, label: e.label, role: e.role, path: jalur, httpStatus: status, title: judul, finalPath: akhir });
        if (vp === "desktop") {
          x.desktopHeight = tinggi;
          x.desktop = relatif(path.join(keluar, "desktop", `${e.name}.png`));
        } else {
          x.mobileHeight = tinggi;
          x.mobile = relatif(path.join(keluar, "mobile", `${e.name}.png`));
        }
        // actionOk hanya dari run ini (semua viewport yang ditangkap), tanpa mewarisi nilai index.json lama.
        // Langkah yang tidak sempat jalan (galat sebelumnya) dihitung gagal.
        if (e.langkah?.length) {
          const aksi = aksiPer.get(e.name) ?? {};
          aksi[vp] = aksiOk ?? false;
          aksiPer.set(e.name, aksi);
          x.actionOk = Object.values(aksi).every(Boolean);
        } else delete x.actionOk;
        const per = galatPer.get(e.name) ?? {};
        per[vp] = galat.length ? `${vp}: ${galat.join("; ")}` : null;
        galatPer.set(e.name, per);
        const semua = Object.values(per).filter((g): g is string => !!g);
        x.error = semua.length > 0;
        if (semua.length) x.galat = semua;
        else delete x.galat;
        lama.set(e.name, x);
        tulisIndeks();
      }
      await peramban.cdp.kirim("Target.detachFromTarget", { sessionId: s.sid }).catch(() => undefined);
    }

    const hasil = entri.map((e) => lama.get(e.name)!);
    const gagal = hasil.filter((x) => x.error);
    console.log(`\nSelesai: ${hasil.length - gagal.length}/${hasil.length} layar lulus. Keluaran: ${keluar}`);
    const perPeran = new Map<string, { lulus: number; gagal: number }>();
    for (const x of hasil) {
      const p = perPeran.get(x.role) ?? { lulus: 0, gagal: 0 };
      if (x.error) p.gagal++;
      else p.lulus++;
      perPeran.set(x.role, p);
    }
    for (const [peran, p] of perPeran) console.log(`  ${peran}: ${p.lulus} lulus, ${p.gagal} gagal`);
    for (const x of gagal) console.log(`  GAGAL ${x.name}: ${(x.galat ?? []).join(" | ")}`);
    if (benih.gagal.length) console.log(`Langkah benih yang gagal: ${benih.gagal.join("; ")}`);
    const galatServer = logServer.filter((b) => /⨯|Error:|error/i.test(b)).slice(-10);
    if (gagal.length && galatServer.length) console.log(`Cuplikan log server:\n${galatServer.join("\n")}`);
    return gagal.length ? 2 : 0;
  } finally {
    await tutupPeramban(peramban);
    peramban = null;
    bersihkan();
    if (folderSementara) {
      try {
        await tidur(1500);
        fs.rmSync(folderSementara, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
      } catch {
        console.log(`Folder sementara tidak terhapus (masih terkunci): ${folderSementara}`);
      }
    }
  }
}

utama().then(
  (kode) => process.exit(kode),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
