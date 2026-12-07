"use client";
/**
 * Kotak tautan dengan Bagikan, Salin, dan Kirim lewat WhatsApp (undangan dikirim lewat WA, RANCANGAN §3.4; rancangan
 * Tahap 6 D-11; catatan-akun §2.6).
 *
 * - "Bagikan…" (`navigator.share`, lembar bagikan Android: WA, Telegram, SMS) hanya bila peramban mendukungnya. Deteksi
 *   lewat `useSyncExternalStore` dengan cuplikan server `false`, sehingga render server dan hidrasi pertama sama.
 * - Salin: `navigator.clipboard` tidak ada di http LAN dan sering ditolak di WebView. Gagal → teks tautan dipilih di
 *   isian baca-saja dan petunjuk "Tekan lama tautan untuk menyalin". Tidak pernah melempar.
 * - WhatsApp (wa.me) tetap ada sebagai cadangan.
 */
import { useRef, useState, useSyncExternalStore, type Ref } from "react";
import { gayaTombol } from "./dasar";

/** Bagian `navigator` yang dipakai (disempitkan agar bisa diuji tanpa peramban). */
export type NavigatorTautan = {
  share?: (data: { text?: string; url?: string; title?: string }) => Promise<void>;
  clipboard?: { writeText?: (teks: string) => Promise<void> };
};

export function bisaBagikan(nav: NavigatorTautan | undefined | null): boolean {
  return typeof nav?.share === "function";
}

/** Menyalin tautan; "gagal" bila clipboard tidak ada atau menolak. Tidak pernah melempar. */
export async function salinAman(nav: NavigatorTautan | undefined | null, teks: string): Promise<"tersalin" | "gagal"> {
  try {
    if (typeof nav?.clipboard?.writeText !== "function") return "gagal";
    await nav.clipboard.writeText(teks);
    return "tersalin";
  } catch {
    return "gagal";
  }
}

/** Membuka lembar bagikan; pengguna yang membatalkan (AbortError) bukan galat. Tidak pernah melempar. */
export async function bagikanAman(nav: NavigatorTautan | undefined | null, data: { text: string; url: string }): Promise<"terbagi" | "batal" | "gagal"> {
  try {
    if (typeof nav?.share !== "function") return "gagal";
    await nav.share(data);
    return "terbagi";
  } catch (e) {
    return e instanceof Error && e.name === "AbortError" ? "batal" : "gagal";
  }
}

const tanpaLangganan = () => () => {};

export function KotakTautan({ tautan, pesanWa }: { tautan: string; pesanWa: string }) {
  const bisa = useSyncExternalStore(
    tanpaLangganan,
    () => bisaBagikan(typeof navigator === "undefined" ? null : (navigator as unknown as NavigatorTautan)),
    () => false,
  );
  const [salin, setSalin] = useState<"belum" | "tersalin" | "gagal">("belum");
  const isian = useRef<HTMLInputElement>(null);
  const nav = () => (typeof navigator === "undefined" ? null : (navigator as unknown as NavigatorTautan));
  return (
    <IsiKotakTautan
      tautan={tautan}
      pesanWa={pesanWa}
      bisaBagikan={bisa}
      salin={salin}
      isianRef={isian}
      onSalin={async () => {
        const r = await salinAman(nav(), tautan);
        setSalin(r);
        if (r === "gagal") {
          isian.current?.focus();
          isian.current?.select();
        }
      }}
      onBagikan={async () => {
        const r = await bagikanAman(nav(), { text: pesanWa, url: tautan });
        if (r === "gagal") setSalin("gagal");
      }}
    />
  );
}

/** Tampilan kotak (murni; diuji `uji/tampil/salin.test.ts`). */
export function IsiKotakTautan({
  tautan,
  pesanWa,
  bisaBagikan,
  salin,
  isianRef,
  onSalin,
  onBagikan,
}: {
  tautan: string;
  pesanWa: string;
  bisaBagikan: boolean;
  salin: "belum" | "tersalin" | "gagal";
  isianRef?: Ref<HTMLInputElement>;
  onSalin?: () => void;
  onBagikan?: () => void;
}) {
  // Kotak sisipan (Prinsip 2); tombol lewat `gayaTombol` padat (§4.2): satu aksi utama, yaitu kirim lewat WhatsApp.
  const tombol = gayaTombol({ ragam: "kedua", ukuran: "padat" });
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-garis bg-latar p-3">
      <input
        ref={isianRef}
        readOnly
        value={tautan}
        aria-label="Tautan"
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-xl border-2 border-rangka bg-white px-2.5 py-2 font-mono text-sm"
      />
      <div className="flex flex-wrap gap-2">
        {bisaBagikan && (
          <button type="button" className={tombol} onClick={onBagikan}>
            Bagikan…
          </button>
        )}
        <button type="button" className={tombol} onClick={onSalin}>
          {salin === "tersalin" ? "Tersalin" : "Salin tautan"}
        </button>
        <a
          className={gayaTombol({ ragam: "utama", ukuran: "padat" })}
          href={`https://wa.me/?text=${encodeURIComponent(`${pesanWa}\n${tautan}`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Kirim lewat WhatsApp
        </a>
      </div>
      {salin === "gagal" && (
        <p role="status" className="text-sm font-semibold text-oker-teks">
          Tidak bisa menyalin otomatis. Tekan lama tautan di atas untuk menyalin.
        </p>
      )}
      <p className="text-xs text-redup">Tautan hanya bisa dipakai sekali. Simpan sekarang: tautan ini tidak ditampilkan lagi.</p>
    </div>
  );
}
