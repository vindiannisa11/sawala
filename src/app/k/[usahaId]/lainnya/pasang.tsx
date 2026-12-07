"use client";
/**
 * Petunjuk "Pasang di layar utama" (rancangan Tahap 2 §5, §6.3). Tidak tampil bila Sawala sudah dibuka sebagai
 * aplikasi terpasang (display-mode standalone, atau navigator.standalone di iOS). iOS tidak punya tombol pasang
 * otomatis, jadi langkahnya ditulis; peramban lain biasanya menawarkan "Pasang aplikasi" di menunya.
 * Catatan: tawaran pasang hanya muncul di HTTPS atau localhost, tidak lewat alamat jaringan lokal http.
 */
import { useSyncExternalStore } from "react";
import { IkonBuka } from "@/ui/ikon";

type Keadaan = "server" | "terpasang" | "ios" | "lain";

function bacaKeadaan(): Keadaan {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true) return "terpasang";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "lain";
}

function langganan(ubah: () => void): () => void {
  const mq = window.matchMedia?.("(display-mode: standalone)");
  mq?.addEventListener?.("change", ubah);
  return () => mq?.removeEventListener?.("change", ubah);
}

export function PetunjukPasang() {
  const keadaan = useSyncExternalStore<Keadaan>(langganan, bacaKeadaan, () => "server");
  if (keadaan === "server" || keadaan === "terpasang") return null;
  return (
    <details className="group rounded-kartu border-2 border-rangka bg-kartu px-4 sm:px-5">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-lg font-extrabold [&::-webkit-details-marker]:hidden">
        <span>Pasang Sawala di layar utama</span>
        <IkonBuka />
      </summary>
      <div className="flex flex-col gap-2 pb-4 text-base leading-snug">
        {keadaan === "ios" ? (
          <ol className="ml-5 list-decimal">
            <li>Buka Sawala di Safari.</li>
            <li>Ketuk tombol Bagikan (kotak dengan panah ke atas).</li>
            <li>Pilih &ldquo;Tambah ke Layar Utama&rdquo;, lalu ketuk Tambah.</li>
          </ol>
        ) : (
          <ol className="ml-5 list-decimal">
            <li>Buka menu peramban (titik tiga di pojok).</li>
            <li>Pilih &ldquo;Pasang aplikasi&rdquo; atau &ldquo;Tambahkan ke layar utama&rdquo;.</li>
          </ol>
        )}
        <p className="text-sm text-redup">Sesudah dipasang, Sawala terbuka seperti aplikasi biasa. Catatan yang belum terkirim tetap tersimpan di HP.</p>
      </div>
    </details>
  );
}
