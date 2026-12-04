/**
 * Gudang draf di HP: IndexedDB mentah (Tahap 2 K-6, §6.2). Hanya klien; semua akses IndexedDB terjadi di dalam fungsi,
 * jadi berkas ini aman diimpor modul yang ikut dirender di server.
 *
 * DB "sawala", store "draf" (keyPath "kunci", indeks "pemilik" = [usaha_id, pengguna_id]).
 * IndexedDB dipakai (bukan localStorage) karena draf menyimpan Blob foto dan tetap jalan di http LAN.
 */
import { lepasTurunan, urutkanDraf, type Draf } from "./rekaman";

const NAMA_DB = "sawala";
const STORE = "draf";
const SALURAN = "sawala-draf";

let janjiDb: Promise<IDBDatabase> | null = null;

export function gudangTersedia(): boolean {
  return typeof indexedDB !== "undefined";
}

function janji<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, gagal) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => gagal(r.error);
  });
}

function buka(versi?: number): Promise<IDBDatabase> {
  return new Promise((ok, gagal) => {
    const r = versi === undefined ? indexedDB.open(NAMA_DB) : indexedDB.open(NAMA_DB, versi);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: "kunci" });
        s.createIndex("pemilik", ["usaha_id", "pengguna_id"]);
      }
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => gagal(r.error);
    r.onblocked = () => gagal(new Error("Penyimpanan draf sedang dipakai tab lain. Tutup tab Sawala yang lain lalu coba lagi."));
  });
}

/**
 * Membuka DB tanpa nomor versi tetap: bila DB "sawala" pernah dibuat tanpa store (misalnya oleh skrip lain), versinya
 * dinaikkan satu dan store dibuat, sehingga penulisan draf tidak pernah gagal karena store hilang.
 */
export function bukaGudang(): Promise<IDBDatabase> {
  if (!gudangTersedia()) return Promise.reject(new Error("Penyimpanan draf tidak tersedia di peramban ini."));
  if (!janjiDb) {
    janjiDb = (async () => {
      let db = await buka();
      if (!db.objectStoreNames.contains(STORE)) {
        const v = db.version + 1;
        db.close();
        db = await buka(v);
      }
      db.onversionchange = () => {
        db.close();
        janjiDb = null;
      };
      db.onclose = () => {
        janjiDb = null;
      };
      return db;
    })().catch((e) => {
      janjiDb = null;
      throw e;
    });
  }
  return janjiDb;
}

async function denganStore<T>(mode: IDBTransactionMode, kerja: (s: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const db = await bukaGudang();
  const tx = db.transaction(STORE, mode);
  const selesai = new Promise<void>((ok, gagal) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => gagal(tx.error);
    tx.onabort = () => gagal(tx.error ?? new Error("Penyimpanan draf dibatalkan."));
  });
  const hasil = await kerja(tx.objectStore(STORE));
  await selesai;
  return hasil;
}

// ---------------------------------------------------------------------------
// Pemberitahuan perubahan (tab ini + tab lain lewat BroadcastChannel)
// ---------------------------------------------------------------------------

const pendengar = new Set<() => void>();
let saluran: BroadcastChannel | null = null;

function pastikanSaluran() {
  if (saluran || typeof BroadcastChannel === "undefined") return;
  saluran = new BroadcastChannel(SALURAN);
  saluran.onmessage = () => pendengar.forEach((f) => f());
}

function beriTahu() {
  pendengar.forEach((f) => f());
  saluran?.postMessage("ubah");
}

/** Dipanggil setiap kali draf berubah (tab ini atau tab lain). Mengembalikan fungsi berhenti. */
export function pantauDraf(fn: () => void): () => void {
  pastikanSaluran();
  pendengar.add(fn);
  return () => {
    pendengar.delete(fn);
  };
}

// ---------------------------------------------------------------------------
// Operasi
// ---------------------------------------------------------------------------

export async function simpanDraf(d: Draf): Promise<void> {
  await denganStore("readwrite", (s) => janji(s.put(d)));
  beriTahu();
}

export async function ambilDraf(kunci: string): Promise<Draf | null> {
  const d = await denganStore("readonly", (s) => janji(s.get(kunci) as IDBRequest<Draf | undefined>));
  return d ?? null;
}

/** Semua draf di HP ini (semua kebun dan akun), urut tertua dulu. */
export async function semuaDraf(): Promise<Draf[]> {
  const isi = await denganStore("readonly", (s) => janji(s.getAll() as IDBRequest<Draf[]>));
  return urutkanDraf(isi);
}

/** Draf satu kebun dan satu akun, urut tertua dulu. */
export async function daftarDraf(usaha_id: string, pengguna_id: string): Promise<Draf[]> {
  const isi = await denganStore("readonly", (s) => janji(s.index("pemilik").getAll([usaha_id, pengguna_id]) as IDBRequest<Draf[]>));
  return urutkanDraf(isi);
}

export async function hapusDraf(kunci: string): Promise<void> {
  await denganStore("readwrite", (s) => janji(s.delete(kunci)));
  beriTahu();
}

/**
 * Membuang draf atas permintaan pengguna (tombol Buang) dan melepas turunannya (Kritik 15, `lepasTurunan`) dalam satu
 * transaksi: turunan diubah SEBELUM asal dihapus. Mengembalikan banyak turunan yang diubah. Draf yang sudah terkirim
 * tetap dihapus dengan `hapusDraf` (turunannya memang harus menunggu asal itu di server).
 */
export async function buangDraf(kunci: string): Promise<number> {
  const n = await denganStore("readwrite", async (s) => {
    const semua = await janji(s.getAll() as IDBRequest<Draf[]>);
    const ganti = lepasTurunan(semua, kunci);
    for (const d of ganti) await janji(s.put(d));
    await janji(s.delete(kunci));
    return ganti.length;
  });
  beriTahu();
  return n;
}

/** Mengubah sebagian kolom draf dalam satu transaksi. Draf yang sudah dihapus diabaikan (mengembalikan null). */
export async function ubahDraf(kunci: string, ubah: Partial<Omit<Draf, "kunci">> | ((d: Draf) => Partial<Omit<Draf, "kunci">>)): Promise<Draf | null> {
  const hasil = await denganStore("readwrite", async (s) => {
    const lama = (await janji(s.get(kunci) as IDBRequest<Draf | undefined>)) ?? null;
    if (!lama) return null;
    const patch = typeof ubah === "function" ? ubah(lama) : ubah;
    const baru: Draf = { ...lama, ...patch, kunci };
    if (patch.galat === undefined && "galat" in patch) delete baru.galat;
    await janji(s.put(baru));
    return baru;
  });
  if (hasil) beriTahu();
  return hasil;
}

let sudahMintaTetap = false;

/** Minta peramban tidak menghapus penyimpanan saat ruang HP menipis (sekali per sesi halaman). */
export function mintaSimpanTetap(): void {
  if (sudahMintaTetap || typeof navigator === "undefined") return;
  sudahMintaTetap = true;
  navigator.storage?.persist?.().catch(() => {});
}
