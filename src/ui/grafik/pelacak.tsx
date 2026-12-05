"use client";
/**
 * Lapisan hover dan keyboard untuk grafik mingguan (rancangan Tahap 3 D-20; catatan-grafik §2 "Tooltip",
 * "Keyboard dan pembaca layar"). Satu-satunya island grafik.
 *
 * - Plot server-rendered masuk sebagai `children` (tidak ikut dibundel). Props hanya teks yang SUDAH diformat:
 *   tidak pernah DTO mentah, hasil mesin, atau Penonton.
 * - Sasaran hover = seluruh pita minggu (`floor(x / lebar × n)` terhadap `[data-plot]` pertama), bukan piksel batang.
 *   Ketukan sentuh memilih pita yang diketuk (pointerdown) dan tooltip tetap terbuka sampai ketuk di luar (blur);
 *   minggu terakhir dibuka otomatis hanya bila fokus datang dari keyboard.
 *   Pita aktif diberi latar `--color-latar` di setiap `[data-plot]`; plot `data-plot="garis"` mendapat crosshair
 *   hairline tinta.
 * - Satu tooltip memuat semua seri minggu itu: nilai di depan (tebal), nama seri di belakang (redup), kunci berupa
 *   garis pendek warna seri. Teks disisipkan sebagai teks React biasa.
 * - Satu tab stop (`role="group"`, `aria-roledescription="grafik"`, `aria-label` = kalimat ringkasan). Panah
 *   kiri/kanan, Home, End memindah minggu aktif; Escape menutup; isi tooltip juga ditulis ke `aria-live="polite"`.
 * - Tooltip tidak pernah satu-satunya jalan: semua nilai ada di tabel.
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

export type KunciTooltip = "seri-1" | "seri-2" | "tinta";
export type BarisTooltip = { nilai: string; nama: string; kunci: KunciTooltip | null };
export type IsiTooltip = { judul: string; baris: BarisTooltip[] };

const KELAS_KUNCI: Record<KunciTooltip, string> = { "seri-1": "bg-seri-1", "seri-2": "bg-seri-2", tinta: "bg-tinta" };
const LEBAR_TOOLTIP = 224;
const JARAK = 8;

type Kotak = { kiri: number; atas: number; lebar: number; tinggi: number; garis: boolean };
type Aktif = { indeks: number; kotak: Kotak[]; lebarWadah: number };

/**
 * Indeks pita minggu di bawah titik `x` (piksel layar) pada plot selebar `lebar` mulai `kiri`; null bila di luar plot
 * atau plot belum punya lebar.
 */
export function indeksPita(x: number, kiri: number, lebar: number, n: number): number | null {
  if (!(lebar > 0) || !(n > 0)) return null;
  const i = Math.floor(((x - kiri) / lebar) * n);
  return i >= 0 && i < n ? i : null;
}

export function PelacakMinggu({ label, minggu, children }: { label: string; minggu: readonly IsiTooltip[]; children: ReactNode }) {
  const wadah = useRef<HTMLDivElement>(null);
  /** Fokus berikutnya datang dari tekan/ketuk (pointerdown), bukan keyboard: onFocus tidak boleh mengganti pilihan. */
  const dariPointer = useRef(false);
  const [aktif, setAktif] = useState<Aktif | null>(null);
  const n = minggu.length;

  function ukur(indeks: number): Aktif | null {
    const el = wadah.current;
    if (!el || !n) return null;
    const r = el.getBoundingClientRect();
    const kotak = Array.from(el.querySelectorAll<HTMLElement>("[data-plot]")).map((p) => {
      const q = p.getBoundingClientRect();
      return { kiri: q.left - r.left, atas: q.top - r.top, lebar: q.width, tinggi: q.height, garis: p.dataset.plot === "garis" };
    });
    if (!kotak.length || !(kotak[0].lebar > 0)) return null;
    return { indeks: Math.min(n - 1, Math.max(0, indeks)), kotak, lebarWadah: r.width };
  }

  /** Indeks pita di bawah pointer; undefined bila plot belum bisa diukur, null bila di luar plot. */
  function indeksDari(clientX: number): number | null | undefined {
    const plot = wadah.current?.querySelector<HTMLElement>("[data-plot]");
    if (!plot || !n) return undefined;
    const q = plot.getBoundingClientRect();
    if (!(q.width > 0)) return undefined;
    return indeksPita(clientX, q.left, q.width, n);
  }

  function geser(e: PointerEvent<HTMLDivElement>) {
    const i = indeksDari(e.clientX);
    if (i === undefined) return;
    if (i === null) {
      if (aktif) setAktif(null);
      return;
    }
    if (aktif?.indeks !== i) setAktif(ukur(i));
  }

  // Ketukan sentuh biasa tidak memicu pointermove: pita dipilih saat ditekan. Fokus dari mousedown kompatibilitas
  // yang menyusul tidak boleh menggantinya dengan minggu terakhir.
  function tekan(e: PointerEvent<HTMLDivElement>) {
    dariPointer.current = true;
    const i = indeksDari(e.clientX);
    if (i === undefined) return;
    setAktif(i === null ? null : ukur(i));
  }

  function tombol(e: KeyboardEvent<HTMLDivElement>) {
    if (!n) return;
    const kini = aktif?.indeks ?? n - 1;
    let baru: number;
    switch (e.key) {
      case "ArrowLeft":
        baru = aktif ? kini - 1 : kini;
        break;
      case "ArrowRight":
        baru = aktif ? kini + 1 : kini;
        break;
      case "Home":
        baru = 0;
        break;
      case "End":
        baru = n - 1;
        break;
      case "Escape":
        if (aktif) {
          e.preventDefault();
          setAktif(null);
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    setAktif(ukur(baru));
  }

  const isi = aktif ? minggu[aktif.indeks] : null;
  const pertama = aktif?.kotak[0];
  let kiriTooltip = 0;
  let lebarTooltip = LEBAR_TOOLTIP;
  if (aktif && pertama) {
    const pita = pertama.lebar / n;
    const tengah = pertama.kiri + (aktif.indeks + 0.5) * pita;
    lebarTooltip = Math.min(LEBAR_TOOLTIP, aktif.lebarWadah);
    // Tooltip di sisi berlawanan dari pita aktif, lalu dijepit ke dalam wadah.
    const usul = tengah < aktif.lebarWadah / 2 ? tengah + pita / 2 + JARAK : tengah - pita / 2 - JARAK - lebarTooltip;
    kiriTooltip = Math.max(0, Math.min(usul, aktif.lebarWadah - lebarTooltip));
  }

  return (
    <div
      ref={wadah}
      role="group"
      aria-roledescription="grafik"
      aria-label={label}
      tabIndex={n ? 0 : undefined}
      className="relative rounded-md"
      onPointerDown={tekan}
      onPointerCancel={() => {
        // Geser untuk menggulir: pointerdown lalu pointercancel, tanpa fokus maupun blur. Tutup tooltip yang dibuka
        // pointerdown agar tidak tertinggal terbuka sementara halaman digulir.
        dariPointer.current = false;
        setAktif(null);
      }}
      onPointerMove={geser}
      onPointerLeave={(e) => {
        // Sentuh/pena: pointerleave datang tepat sesudah pointerup. Tooltip tetap terbuka; ditutup lewat blur
        // (ketuk di luar grafik) atau Escape.
        if (e.pointerType === "mouse") setAktif(null);
      }}
      onFocus={(e) => {
        const pointer = dariPointer.current;
        dariPointer.current = false;
        // Minggu terakhir dibuka hanya untuk fokus dari keyboard (Tab).
        if (!pointer && e.target === e.currentTarget && !aktif) setAktif(ukur(n - 1));
      }}
      onBlur={() => {
        dariPointer.current = false;
        setAktif(null);
      }}
      onKeyDown={tombol}
    >
      {aktif &&
        aktif.kotak.map((k, j) => (
          <div
            key={`pita-${j}`}
            aria-hidden="true"
            className="pointer-events-none absolute bg-latar print:hidden"
            style={{ left: k.kiri + (aktif.indeks * k.lebar) / n, top: k.atas, width: k.lebar / n, height: k.tinggi }}
          />
        ))}
      <div className="relative">{children}</div>
      {aktif &&
        aktif.kotak
          .filter((k) => k.garis)
          .map((k, j) => (
            <div
              key={`silang-${j}`}
              aria-hidden="true"
              data-tanda=""
              className="pointer-events-none absolute w-px bg-tinta print:hidden"
              style={{ left: k.kiri + ((aktif.indeks + 0.5) * k.lebar) / n, top: k.atas, height: k.tinggi }}
            />
          ))}
      {isi && pertama && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 flex flex-col gap-1 rounded-[10px] border border-garis bg-kartu px-3 py-2 text-xs shadow-sm print:hidden"
          style={{ top: pertama.atas, left: kiriTooltip, width: lebarTooltip }}
        >
          <p className="font-semibold text-redup">{isi.judul}</p>
          <ul className="flex flex-col gap-0.5">
            {isi.baris.map((b, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {b.kunci ? <span className={`h-0.5 w-3 shrink-0 rounded-full ${KELAS_KUNCI[b.kunci]}`} /> : <span className="w-3 shrink-0" />}
                <span className="num font-extrabold text-tinta">{b.nilai}</span>
                <span className="text-redup">{b.nama}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {isi ? [isi.judul, ...isi.baris.map((b) => `${b.nama}: ${b.nilai}`)].join(". ") : ""}
      </p>
    </div>
  );
}
