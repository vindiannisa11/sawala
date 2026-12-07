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
import { Chip, ChipStatus, GAYA_RAGAM_PESAN, Pesan, TeksGalat, TombolIkon, gayaTombol } from "@/ui/dasar";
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
  tombol,
  tampilPesan,
  selesai,
}: Dasar & {
  ids: string[];
  nilai: boolean;
  isiTombol: (sedang: boolean) => ReactNode;
  /**
   * Rupa tombol kirim: tombol teks (`gaya` dari `gayaTombol`) atau tombol centang bulat per baris lewat `TombolIkon`
   * dengan keadaan `ditekan` (`aria-pressed`, §4.2 tombol ikon bulat).
   */
  tombol: { gaya: string } | { ditekan: boolean; label: string };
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
      {"ditekan" in tombol ? (
        <TombolIkon type="submit" disabled={sedang} aria-busy={sedang} aria-label={tombol.label} ditekan={tombol.ditekan}>
          {isiTombol(sedang)}
        </TombolIkon>
      ) : (
        <button type="submit" disabled={sedang} aria-busy={sedang} className={`disabled:cursor-not-allowed disabled:opacity-60 ${tombol.gaya}`}>
          {isiTombol(sedang)}
        </button>
      )}
      {jawab?.galat && (
        <span role="alert" className="max-w-56 text-right">
          <TeksGalat>{jawab.galat}</TeksGalat>
        </span>
      )}
      {tampilPesan && jawab?.ok && jawab.pesan && !sedang && <Pesan ragam="ok">{jawab.pesan}</Pesan>}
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

/** Keping baris: sumber dana sebagai `Chip`, kelengkapan sebagai status (`ChipStatus`, §4.4). */
function Keping({ k }: { k: EntriDash["keping"][number] }) {
  return k === "kas_pemodal" ? <Chip ragam="info">Kas Pemodal</Chip> : <ChipStatus nada="perhatian" label="Belum lengkap" />;
}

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
        <span className="text-xs leading-snug text-redup">{e.rinci}</span>
        <span className="text-xs font-semibold leading-snug text-redup">oleh {e.oleh}</span>
        {e.keping.length > 0 && (
          <span className="flex flex-wrap gap-1 pt-0.5">
            {e.keping.map((k) => (
              <Keping key={k} k={k} />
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
        selesai={e.diperiksa ? undefined : (ids) => ditandai({ ids, label: nama })}
        tombol={{ ditekan: e.diperiksa, label: `Sudah diperiksa: ${nama}` }}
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
        <ChipStatus nada={entri.banyak > 0 ? "perhatian" : "ok"} label={entri.banyak > 0 ? `${formatAngka(entri.banyak, 0)} belum diperiksa` : "Semua diperiksa"} />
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
        // Rupa `Pesan ok` (§4.4); bukan `Pesan` karena berisi formulir Batalkan.
        <div className={`flex items-center justify-between gap-2 rounded-xl border-2 border-rangka pl-3.5 pr-1 text-base font-semibold ${GAYA_RAGAM_PESAN.ok}`}>
          <p role="status" className="min-w-0">
            {tertanda.label} ditandai sudah diperiksa.
          </p>
          <FormTanda
            key={tertanda.ids.join(",")}
            usahaId={usahaId}
            penggunaId={penggunaId}
            ids={tertanda.ids}
            nilai={false}
            selesai={hapusTertanda}
            tombol={{ gaya: gayaTombol({ ragam: "teks", className: "shrink-0 px-2" }) }}
            isiTombol={(sedang) => (sedang ? "Membatalkan…" : "Batalkan")}
          />
        </div>
      )}

      {semuaTampilSudah && entri.banyak === 0 && (
        <Pesan ragam="ok">Semua entri sudah diperiksa. Ketuk tanda centang untuk membatalkan.</Pesan>
      )}

      {belum.length > 0 && (
        <FormTanda
          usahaId={usahaId}
          penggunaId={penggunaId}
          ids={belum.map((e) => e.id)}
          nilai
          selesai={(ids) => setTertanda({ ids, label: `${ids.length} entri` })}
          tombol={{ gaya: gayaTombol({ ragam: "kedua", ukuran: "padat", className: "w-full" }) }}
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
