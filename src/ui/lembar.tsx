"use client";
/**
 * Lembar bawah (bottom sheet) di atas <dialog> asli: fokus terkurung, Escape dan ketuk latar menutup.
 *
 * Anatomi tiga bagian (DESIGN-SYSTEM §6.1): kepala tetap (judul + tombol ×), badan bergulir (satu-satunya wadah
 * `overflow-y-auto`), kaki tetap (ringkasan dampak atau pesan, lalu baris tombol). Kaki diisi lewat prop `kaki` atau
 * lewat `<KakiLembar>` dari mana pun di dalam badan (portal ke slot kaki), sehingga formulir di badan tetap bisa menaruh
 * tombol kirimnya di kaki. Tombol kirim di kaki berada di LUAR <form> secara DOM: wajib memakai atribut `form={id}`
 * (`FormLembar` dan `FormTL` sudah mengurusnya).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** `undefined` = tidak di dalam Lembar (KakiLembar dirender di tempat); `null` = slot kaki belum terpasang. */
const KonteksKaki = createContext<HTMLElement | null | undefined>(undefined);

export function Lembar({
  buka,
  onTutup,
  judul,
  kaki,
  fokusAwal,
  children,
}: {
  buka: boolean;
  onTutup: () => void;
  judul: ReactNode;
  /** Isi kaki tetap (baris tombol). Bisa juga diisi dari badan lewat `<KakiLembar>`. */
  kaki?: ReactNode;
  /** Elemen yang menerima fokus sesudah lembar dibuka (mis. `Batal` di lembar konfirmasi, §6.2). Bawaan: tombol ×. */
  fokusAwal?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [slotKaki, setSlotKaki] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    // Dibuka sesudah slot kaki terpasang, agar isi kaki sudah diportal saat lembar tampil. Catatan fokus: `autoFocus`
    // React dijalankan saat elemen dipasang, yaitu sebelum showModal() di efek ini; pada lembar yang dipasang dalam
    // keadaan tertutup, focus() itu tidak berefek dan fokus awal tetap jatuh ke tombol ×. `autoFocus` hanya berlaku
    // untuk isi yang dipasang ketika lembar sudah terbuka. Karena itu fokus awal yang diminta (`fokusAwal`, mis. `Batal`
    // di lembar konfirmasi §6.2) dipindah di sini, tepat sesudah showModal().
    if (buka && !d.open && slotKaki) {
      d.showModal();
      fokusAwal?.current?.focus();
    }
    if (!buka && d.open) d.close();
  }, [buka, slotKaki, fokusAwal]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        // React meneruskan `cancel` ke induk di pohon komponen: lembar konfirmasi di dalam lembar lain (`LembarHapus` di
        // `LembarBaris`) tidak boleh ikut menutup lembar induknya saat Escape.
        e.stopPropagation();
        onTutup();
      }}
      onClick={(e) => {
        // Ketuk di luar isi (latar) menutup lembar.
        if (e.target === ref.current) onTutup();
      }}
      className="m-0 mt-auto w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-md print:hidden"
    >
      <div className="flex max-h-[85dvh] flex-col rounded-t-kartu border-2 border-rangka bg-kartu pb-[env(safe-area-inset-bottom)] sm:rounded-kartu">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <h2 className="text-xl font-extrabold leading-tight">{judul}</h2>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl font-bold text-tinta hover:bg-latar">
            ×
          </button>
        </div>
        <KonteksKaki.Provider value={slotKaki}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
        </KonteksKaki.Provider>
        <div ref={setSlotKaki} className="flex flex-col gap-2 border-t border-garis bg-kartu px-5 pt-3 pb-5 empty:hidden">
          {kaki}
        </div>
      </div>
    </dialog>
  );
}

/**
 * Isi kaki lembar dari dalam badan. Di dalam `Lembar` dipindah (portal) ke slot kaki tetap; di luar `Lembar` (atau
 * sebelum slot terpasang, termasuk render server) dirender di tempat.
 */
export function KakiLembar({ children }: { children: ReactNode }) {
  const slot = useContext(KonteksKaki);
  if (slot) return createPortal(children, slot);
  return <>{children}</>;
}
