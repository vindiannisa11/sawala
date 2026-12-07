"use client";
/**
 * Dashboard › Entri baru dari Pengelola (RANCANGAN §7.3, §11 Tahap 3 "tanda sudah diperiksa"; rancangan Tahap 3 D-9,
 * §4.3; keputusan kritik: ux S-5, bocor S-3). Satu-satunya komponen klien Dashboard.
 *
 * - Props hanya bagian DTO `PanelEntri` plus `usahaId`/`penggunaId`; tidak ada konteks, `hasil`, atau `Penonton`.
 * - Paling banyak 5 baris (proyektor). Baris yang hari ini ditandai pengguna ini tetap tampil, dicoret dengan
 *   opasitas 60 %, dan bisa dibatalkan lewat tombol centang yang sama.
 * - Tombol centang bulat 44 px dengan `aria-pressed`; "Tandai semua sudah diperiksa" mengirim HANYA id yang tampil
 *   dan belum diperiksa, dalam satu kiriman (entri yang masuk sesudah halaman dirender tidak ikut tertanda).
 * - Tiap formulir memakai `useKunciKirim` sendiri yang DIPUTAR hanya bila hasilnya ok (pola `FormTanda`,
 *   `buku/transaksi/periksa.tsx:21-78`, disalin, bukan diimpor). Bila jawaban hilang di jaringan, kirim ulang memakai
 *   kunci yang sama, jadi tidak menandai ulang baris yang sudah dibatalkan (bocor S-3).
 * - Aksi: `aksiTandaiDiperiksa` Tahap 2 tanpa perubahan; server memeriksa `periksa_entri` lagi dan
 *   `revalidatePath` menyegarkan DTO.
 */
import Link from "next/link";
import { startTransition, useActionState, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { EntriDash, PanelEntri } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import type { HasilAksi } from "@/ui/form-aksi";
import { GAYA_TANDA, IkonTanda } from "@/ui/ikon";
import { aksiTandaiDiperiksa } from "../buku/transaksi/periksa-aksi";

const ID_ENTRI = "entri" satisfies JangkarDashboard;

type Dasar = { usahaId: string; penggunaId: string };

/** Formulir satu kiriman tanda diperiksa (salinan pola FormTanda). `isiTombol` menerima keadaan "sedang". */
function FormTanda({
  usahaId,
  penggunaId,
  ids,
  nilai,
  isiTombol,
  gaya,
  judulAria,
  tekan,
  tampilPesan,
  selesai,
}: Dasar & {
  ids: string[];
  nilai: boolean;
  isiTombol: (sedang: boolean) => ReactNode;
  gaya: string;
  judulAria?: string;
  /** `aria-pressed` untuk tombol centang per baris. */
  tekan?: boolean;
  tampilPesan?: boolean;
  /**
   * Dipanggil dengan id yang dikirim bila jawaban ok. Dipanggil di dalam aksi (bukan efek) karena baris yang baru
   * dicentang bisa ter-unmount pada commit yang sama dengan revalidasi, sehingga efeknya tidak pernah jalan.
   */
  selesai?: (ids: string[]) => void;
}) {
  const aksi = useCallback(
    async (s: HasilAksi, fd: FormData) => {
      const h = await aksiTandaiDiperiksa(usahaId, s, fd);
      if (h?.ok && !h.galat) selesai?.(fd.getAll("id").map(String));
      return h;
    },
    [usahaId, selesai],
  );
  const [jawab, kirim, sedang] = useActionState(aksi, null);
  const [kunci, putar] = useKunciKirim();
  const terakhir = useRef<HasilAksi>(null);
  useEffect(() => {
    if (jawab && jawab !== terakhir.current && jawab.ok && !jawab.galat) {
      terakhir.current = jawab;
      putar();
    }
  }, [jawab, putar]);
  return (
    <form
      className="flex flex-col items-end gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (sedang) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="id" value={id} readOnly />
      ))}
      <input type="hidden" name="nilai" value={nilai ? "1" : "0"} readOnly />
      <button
        type="submit"
        disabled={sedang}
        aria-busy={sedang}
        aria-label={judulAria}
        aria-pressed={tekan}
        className={`disabled:cursor-not-allowed disabled:opacity-60 ${gaya}`}
      >
        {isiTombol(sedang)}
      </button>
      {jawab?.galat && (
        <p role="alert" className="max-w-56 text-right text-[13px] font-semibold text-merah">
          {jawab.galat}
        </p>
      )}
      {tampilPesan && jawab?.ok && jawab.pesan && !sedang && (
        <p role="status" className="text-right text-[13px] font-semibold text-hijau-teks">
          {jawab.pesan}
        </p>
      )}
    </form>
  );
}

function IkonCentang() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

const LABEL_KEPING: Record<EntriDash["keping"][number], { teks: string; gaya: string }> = {
  kas_pemodal: { teks: "Kas Pemodal", gaya: "bg-info-muda text-info-teks" },
  belum_lengkap: { teks: "Belum lengkap", gaya: "bg-kuning text-tinta" },
};

/** Tanda terakhir yang bisa dibatalkan dari panel (baris yang dicentang bisa langsung tergeser oleh entri lain). */
type Tertanda = { ids: string[]; label: string };

function BarisEntri({ e, usahaId, penggunaId, ditandai }: Dasar & { e: EntriDash; ditandai: (t: Tertanda) => void }) {
  const nama = e.no_bukti ?? e.judul;
  const tanda = e.judul.toLowerCase().includes("jatah") ? ("PRB" as const) : ("BLJ" as const);
  return (
    <li className="flex items-start gap-3 border-t border-garis py-2.5 first:border-t-0">
      <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${GAYA_TANDA[tanda]} ${e.diperiksa ? "opacity-60" : ""}`}>
        <IkonTanda tanda={tanda} ukuran={20} />
      </span>
      <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${e.diperiksa ? "opacity-60" : ""}`}>
        <div className="flex items-baseline justify-between gap-2">
          <Link href={e.href} className={`-my-1.5 inline-flex min-h-11 min-w-0 items-center text-[15px] font-extrabold leading-snug text-tinta ${e.diperiksa ? "line-through" : "no-underline hover:underline"}`}>
            {e.judul}
          </Link>
          {e.nilai != null && <span className="num shrink-0 whitespace-nowrap text-[15px] font-extrabold leading-snug text-tinta">{formatRupiah(e.nilai)}</span>}
        </div>
        <span className="text-xs leading-snug text-redup">
          {e.rinci} · oleh {e.oleh}
        </span>
        {e.keping.length > 0 && (
          <span className="flex flex-wrap gap-1 pt-0.5">
            {e.keping.map((k) => (
              <span key={k} className={`inline-flex min-h-6 items-center rounded-full border-2 border-rangka px-2 text-xs font-extrabold ${LABEL_KEPING[k].gaya}`}>
                {LABEL_KEPING[k].teks}
              </span>
            ))}
          </span>
        )}
        {e.diperiksa && <span className="sr-only">Sudah diperiksa.</span>}
      </div>
      <FormTanda
        usahaId={usahaId}
        penggunaId={penggunaId}
        ids={[e.id]}
        nilai={!e.diperiksa}
        tekan={e.diperiksa}
        selesai={e.diperiksa ? undefined : (ids) => ditandai({ ids, label: nama })}
        judulAria={`Sudah diperiksa: ${nama}`}
        gaya={`inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 ${
          e.diperiksa ? "border-rangka bg-hijau text-white hover:bg-hijau-tua" : "border-rangka bg-white text-redup hover:bg-hijau-muda hover:text-hijau-teks"
        }`}
        isiTombol={(sedang) => (sedang ? <span className="size-3 animate-pulse rounded-full bg-current" aria-hidden="true" /> : <IkonCentang />)}
      />
    </li>
  );
}

export function PanelEntriBaru({ entri, usahaId, penggunaId }: Dasar & { entri: PanelEntri }) {
  const belum = entri.baris.filter((e) => !e.diperiksa);
  const semuaTampilSudah = entri.baris.length > 0 && belum.length === 0;
  // Baris belum diperiksa mengisi slot lebih dulu (muat.ts), jadi baris yang baru dicentang bisa hilang dari panel.
  // Tanda terakhir disimpan di klien agar salah ketuk tetap bisa dibatalkan dari sini.
  const [tertanda, setTertanda] = useState<Tertanda | null>(null);
  const hapusTertanda = useCallback(() => setTertanda(null), []);
  return (
    <section id={ID_ENTRI} aria-labelledby="judul-entri" className="flex min-w-0 scroll-mt-4 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="judul-entri" className="text-lg font-extrabold leading-tight">
          Entri baru dari Pengelola
        </h2>
        <span
          className={`inline-flex min-h-6 items-center rounded-full border-2 border-rangka px-2.5 text-[13px] font-extrabold ${
            entri.banyak > 0 ? "bg-kuning text-tinta" : "bg-hijau-muda text-hijau-teks"
          }`}
        >
          {entri.banyak > 0 ? `${formatAngka(entri.banyak, 0)} belum diperiksa` : "Semua diperiksa"}
        </span>
      </div>

      {entri.baris.length === 0 ? (
        <p className="text-sm text-redup">
          {entri.banyak > 0 ? "Entri yang belum diperiksa ada di Buku › Transaksi." : "Belum ada entri baru dari Pengelola."}
        </p>
      ) : (
        <ul className="flex flex-col">
          {entri.baris.map((e) => (
            <BarisEntri key={e.id} e={e} usahaId={usahaId} penggunaId={penggunaId} ditandai={setTertanda} />
          ))}
        </ul>
      )}

      {tertanda && (
        <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-rangka bg-hijau-muda pl-3 pr-1">
          <p role="status" className="min-w-0 text-sm font-semibold text-hijau-teks">
            {tertanda.label} ditandai sudah diperiksa.
          </p>
          <FormTanda
            key={tertanda.ids.join(",")}
            usahaId={usahaId}
            penggunaId={penggunaId}
            ids={tertanda.ids}
            nilai={false}
            selesai={hapusTertanda}
            gaya="inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-bold text-hijau-teks hover:underline"
            isiTombol={(sedang) => (sedang ? "Membatalkan…" : "Batalkan")}
          />
        </div>
      )}

      {semuaTampilSudah && entri.banyak === 0 && (
        <p role="status" className="rounded-xl border-2 border-rangka bg-hijau-muda px-3 py-2 text-sm font-semibold text-hijau-teks">
          Semua entri sudah diperiksa. Ketuk tanda centang untuk membatalkan.
        </p>
      )}

      {belum.length > 0 && (
        <FormTanda
          usahaId={usahaId}
          penggunaId={penggunaId}
          ids={belum.map((e) => e.id)}
          nilai
          selesai={(ids) => setTertanda({ ids, label: `${ids.length} entri` })}
          gaya="inline-flex min-h-12 w-full items-center justify-center rounded-[14px] border-2 border-rangka bg-hijau px-4 text-base font-bold text-white shadow-tombol transition-transform hover:bg-hijau-tua active:translate-y-[2px] active:shadow-none"
          isiTombol={(sedang) => (sedang ? "Menandai…" : belum.length > 1 ? `Tandai semua sudah diperiksa (${belum.length})` : "Tandai sudah diperiksa")}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-garis pt-2">
        <p className="text-[13px] text-redup">Entri yang diubah sesudah diperiksa muncul lagi di sini.</p>
        {entri.banyak > 0 && (
          <Link href={entri.href_semua} className="-my-1.5 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
            Lihat semua ({formatAngka(entri.banyak, 0)}) ›
          </Link>
        )}
      </div>
    </section>
  );
}
