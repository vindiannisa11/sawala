"use client";
/**
 * Pelacak halaman asal di dalam kebun (`/k/[usahaId]/*`) agar tombol kembali (`‹`), tombol selesai sesudah simpan,
 * dan pengalihan sesudah hapus pada formulir Catatan selalu kembali ke halaman pemanggil sebenarnya (mis. Buku ›
 * Transaksi dengan saringannya, Dashboard, Stok, Jadwal, Hari ini, atau Catatan), bukan selalu terlempar ke `/catatan`.
 */
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const KUNCI_EVENT = "sawala:asal-berubah";

function kunciPenyimpanan(usahaId: string): string {
  return `sawala:asal:${usahaId}`;
}

/** Memastikan calon alamat kembali tetap berada di kebun yang sama dan bukan rute formulir catat/ubah. */
export function alamatKembaliAman(usahaId: string, calon: string | null | undefined): string | null {
  if (!calon || typeof calon !== "string") return null;
  const bersih = calon.trim();
  const awalan = `/k/${usahaId}`;
  if (!bersih.startsWith(awalan)) return null;
  const batas = bersih[awalan.length];
  if (batas !== undefined && batas !== "/" && batas !== "?") return null;
  if (bersih.includes("//") || bersih.includes("\\")) return null;
  const jalur = bersih.split("?")[0].split("#")[0];
  const sisa = jalur.slice(awalan.length);
  if (/^\/catatan\/(?:belanja|kegiatan|penjualan)(?:\/|$)/.test(sisa)) return null;
  return bersih;
}

export function labelTujuanKembali(
  usahaId: string,
  href: string,
  peranPengelola: boolean,
  modeBaru = false,
): string {
  const awalan = `/k/${usahaId}`;
  const jalur = href.split("?")[0].split("#")[0];
  const sisa = jalur.startsWith(awalan) ? jalur.slice(awalan.length) : "";
  if (sisa === "" || sisa === "/") {
    if (modeBaru) return peranPengelola ? "Selesai, kembali ke Hari ini" : "Selesai, kembali ke Dashboard";
    return peranPengelola ? "Kembali ke Hari ini" : "Kembali ke Dashboard";
  }
  if (sisa.startsWith("/buku")) return modeBaru ? "Selesai, kembali ke Buku" : "Kembali ke Buku";
  if (sisa.startsWith("/catatan")) return modeBaru ? "Selesai, kembali ke Catatan" : "Kembali ke Catatan";
  if (sisa.startsWith("/stok")) return "Kembali ke Stok";
  if (sisa.startsWith("/jadwal")) return "Kembali ke Jadwal";
  if (sisa.startsWith("/lahan")) return "Kembali ke Lahan";
  if (sisa.startsWith("/laporan")) return "Kembali ke Laporan";
  if (sisa.startsWith("/lainnya/kasbon")) return "Kembali ke Kasbon";
  if (sisa.startsWith("/lainnya")) return "Kembali ke Lainnya";
  if (sisa.startsWith("/lengkapi")) return "Kembali ke Lengkapi data";
  return modeBaru ? "Selesai" : "Kembali";
}

/** Dipasang di `layout.tsx` kebun; merender `null` sehingga tidak mengubah struktur DOM atau hasil cetak. */
export function PerekamAsal({ usahaId }: { usahaId: string }) {
  const jalur = usePathname();
  useEffect(() => {
    if (!jalur) return;
    const kandidat = `${jalur}${typeof window !== "undefined" ? window.location.search : ""}`;
    const aman = alamatKembaliAman(usahaId, kandidat);
    if (!aman) return;
    try {
      sessionStorage.setItem(kunciPenyimpanan(usahaId), aman);
      window.dispatchEvent(new Event(KUNCI_EVENT));
    } catch {
      // Abaikan bila penyimpanan sesi dibatasi peramban.
    }
  }, [usahaId, jalur]);
  return null;
}

function langgananAsal(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(KUNCI_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(KUNCI_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/**
 * Mengembalikan alamat dan label kembali yang paling tepat:
 * 1. `?kembali=` yang valid di alamat (stabil sejak render server);
 * 2. halaman kebun terakhir di tab ini (`sessionStorage`);
 * 3. `bawaan` sesuai peran (Pemodal → Buku/Dashboard, Pengelola → Catatan/Hari ini).
 */
export function useTujuanKembali({
  usahaId,
  bawaan,
  kembaliQuery,
  peranPengelola,
  modeBaru = false,
}: {
  usahaId: string;
  bawaan: string;
  kembaliQuery?: string | null;
  peranPengelola: boolean;
  modeBaru?: boolean;
}): { href: string; label: string } {
  const dariQuery = alamatKembaliAman(usahaId, kembaliQuery);
  const dariSesi = useSyncExternalStore(
    langgananAsal,
    () => {
      try {
        return alamatKembaliAman(usahaId, sessionStorage.getItem(kunciPenyimpanan(usahaId)));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const href = dariQuery ?? dariSesi ?? bawaan;
  return { href, label: labelTujuanKembali(usahaId, href, peranPengelola, modeBaru) };
}
