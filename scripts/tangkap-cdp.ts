/**
 * Klien Chrome DevTools Protocol minimal untuk `scripts/tangkap.ts`: meluncurkan Microsoft Edge (atau Chrome) yang
 * sudah terpasang dalam mode headless, lalu bicara lewat WebSocket bawaan Node (tanpa dependensi, tanpa unduhan).
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";

export const CALON_PERAMBAN = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/microsoft-edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

export const tidur = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Port TCP bebas (dengar di port 0, lalu tutup). */
export async function portBebas(): Promise<number> {
  return new Promise((selesai, gagal) => {
    const s = net.createServer();
    s.unref();
    s.on("error", gagal);
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      const port = typeof a === "object" && a ? a.port : 0;
      s.close(() => selesai(port));
    });
  });
}

/** Mematikan proses beserta anak-anaknya (Windows: taskkill /T). Aman dipanggil berkali-kali. */
export function matikanPohon(anak: ChildProcess | null | undefined): void {
  if (!anak || anak.pid === undefined || anak.exitCode !== null) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(anak.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-anak.pid, "SIGKILL");
  } catch {
    try {
      anak.kill("SIGKILL");
    } catch {
      /* sudah mati */
    }
  }
}

type Pesan = { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { message: string }; sessionId?: string };
type Pendengar = (params: Record<string, unknown>, sessionId: string | undefined) => void;

/** Satu sambungan WebSocket ke peramban; perintah per sesi target memakai `sessionId` (attach flatten). */
export class Cdp {
  private ws: WebSocket;
  private nomor = 0;
  private tunggu = new Map<number, { selesai: (v: unknown) => void; gagal: (e: Error) => void; metode: string }>();
  private pendengar = new Map<string, Set<Pendengar>>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(String(ev.data)) as Pesan;
      if (m.id !== undefined) {
        const t = this.tunggu.get(m.id);
        if (!t) return;
        this.tunggu.delete(m.id);
        if (m.error) t.gagal(new Error(`${t.metode}: ${m.error.message}`));
        else t.selesai(m.result);
      } else if (m.method) {
        for (const f of this.pendengar.get(m.method) ?? []) f(m.params ?? {}, m.sessionId);
      }
    });
    ws.addEventListener("close", () => {
      for (const t of this.tunggu.values()) t.gagal(new Error("Sambungan DevTools tertutup."));
      this.tunggu.clear();
    });
  }

  static async sambung(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise<void>((selesai, gagal) => {
      ws.addEventListener("open", () => selesai(), { once: true });
      ws.addEventListener("error", () => gagal(new Error(`Tidak bisa menyambung ke ${url}`)), { once: true });
    });
    return new Cdp(ws);
  }

  kirim<T = Record<string, unknown>>(metode: string, params: Record<string, unknown> = {}, sessionId?: string, batasMs = 120_000): Promise<T> {
    const id = ++this.nomor;
    return new Promise<T>((selesai, gagal) => {
      const waktu = setTimeout(() => {
        this.tunggu.delete(id);
        gagal(new Error(`${metode}: tidak ada jawaban dalam ${batasMs} ms`));
      }, batasMs);
      this.tunggu.set(id, {
        metode,
        selesai: (v) => {
          clearTimeout(waktu);
          selesai(v as T);
        },
        gagal: (e) => {
          clearTimeout(waktu);
          gagal(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method: metode, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  dengar(metode: string, f: Pendengar): () => void {
    let set = this.pendengar.get(metode);
    if (!set) this.pendengar.set(metode, (set = new Set()));
    set.add(f);
    return () => set.delete(f);
  }

  tutup() {
    try {
      this.ws.close();
    } catch {
      /* abaikan */
    }
  }
}

export type Peramban = { cdp: Cdp; proses: ChildProcess; folderProfil: string; jalur: string };

/** Meluncurkan Edge/Chrome headless dengan profil sementara dan port debug bebas. */
/** `diluncurkan` dipanggil segera setelah spawn, agar penangan sinyal bisa membersihkan peramban yang belum siap. */
export async function luncurkanPeramban(jalurPilihan?: string, diluncurkan?: (proses: ChildProcess, folderProfil: string) => void): Promise<Peramban> {
  const jalur = [jalurPilihan, ...CALON_PERAMBAN].find((p): p is string => !!p && fs.existsSync(p));
  if (!jalur) throw new Error(`Microsoft Edge atau Chrome tidak ditemukan. Coba --peramban <jalur exe>. Dicari: ${CALON_PERAMBAN.join(", ")}`);
  const port = await portBebas();
  const folderProfil = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-tangkap-profil-"));
  const proses = spawn(
    jalur,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${folderProfil}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "--disable-extensions",
      "--disable-sync",
      "--disable-background-networking",
      "--disable-component-update",
      "--mute-audio",
      "--force-color-profile=srgb",
      "about:blank",
    ],
    { stdio: "ignore", detached: process.platform !== "win32" },
  );
  diluncurkan?.(proses, folderProfil);
  let ws: string | null = null;
  // Peluncur msedge.exe di Windows boleh keluar lebih dulu sementara peramban sebenarnya tetap jalan.
  for (let i = 0; i < 150 && !ws; i++) {
    await tidur(200);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) ws = ((await r.json()) as { webSocketDebuggerUrl: string }).webSocketDebuggerUrl;
    } catch {
      /* belum siap */
    }
  }
  if (!ws) {
    matikanPohon(proses);
    matikanProfil(folderProfil);
    throw new Error(`Peramban ${jalur} tidak membuka port debug ${port}.`);
  }
  return { cdp: await Cdp.sambung(ws), proses, folderProfil, jalur };
}

/** Mematikan semua proses peramban yang memakai folder profil ini (peluncur bisa sudah keluar lebih dulu). */
export function matikanProfil(folderProfil: string): void {
  if (process.platform !== "win32") return;
  const pola = path.basename(folderProfil).replace(/'/g, "");
  spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${pola}*' -and $_.Name -ne 'powershell.exe' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
    ],
    { stdio: "ignore" },
  );
}

/** Menutup peramban: Browser.close lewat CDP, lalu pohon proses dan sisa proses berprofil sama. */
export async function tutupPeramban(p: Peramban | null): Promise<void> {
  if (!p) return;
  await p.cdp.kirim("Browser.close", {}, undefined, 3000).catch(() => undefined);
  p.cdp.tutup();
  matikanPohon(p.proses);
  await tidur(300);
  matikanProfil(p.folderProfil);
  await tidur(1000);
  try {
    fs.rmSync(p.folderProfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch {
    /* profil sementara; dibersihkan OS */
  }
}
