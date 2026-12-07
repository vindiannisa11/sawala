"use client";
/**
 * Lembar Kirim dana operasional (alur S12; prototipe Dashboard "Kirim dana operasional"). Keping jumlah dihitung dari
 * data (alur U-31) dan pratinjau "Sesudah dicatat" memakai rumus DO yang sama dengan mesin hitung (`pratinjauKirim`).
 * Hanya menerima potongan DTO (`SaranKirim[]`, `DasarPratinjau`), tidak pernah hasil hitung.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianRupiah } from "@/ui/angka";
import { Isian, Label, Tombol } from "@/ui/dasar";
import { BarisNilai } from "@/ui/rincian";
import { BelumAda } from "@/ui/tabel";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatRupiah } from "@/inti/angka";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
import { pratinjauKirim, type DasarPratinjau, type SaranKirim } from "@/inti/tampil/dana";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";

export function LembarKirimDana({
  aksi,
  usahaId,
  penggunaId,
  saran,
  pratinjau,
  ringkas,
  tombolBuka = "Kirim dana operasional",
  jumlahAwal,
  ragamBuka = "utama",
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  saran: SaranKirim[];
  pratinjau: DasarPratinjau;
  /** Kalimat keadaan sekarang ("Sekarang sisa …, cukup … hari"). */
  ringkas: string;
  tombolBuka?: string;
  /** Jumlah terpilih saat lembar dibuka (mis. tombol "Kirim talangan + 7 hari"). */
  jumlahAwal?: number;
  ragamBuka?: "utama" | "kedua";
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [jumlah, setJumlah] = useState<number | null>(jumlahAwal ?? null);
  const [versi, setVersi] = useState(0);
  const [tanggal, setTanggal] = useState(pratinjau.hariIni);
  const [pesan, setPesan] = useState<string | null>(null);

  const pilih = (n: number) => {
    setJumlah(n);
    setVersi((v) => v + 1);
  };
  const p = pratinjauKirim(pratinjau, jumlah ?? 0, tanggal || pratinjau.hariIni);
  // Satu pembulat "cukup N hari" untuk semua layar (rancangan Tahap 3 D-10); null bila laju 0.
  const cukup = teksCukupHari(p.cukup_hari, p.laju_per_hari);

  return (
    <>
      <Tombol
        type="button"
        ragam={ragamBuka}
        onClick={() => {
          putar();
          setPesan(null);
          setJumlah(jumlahAwal ?? null);
          setTanggal(pratinjau.hariIni);
          setVersi((v) => v + 1);
          setBuka(true);
        }}
      >
        {tombolBuka}
      </Tombol>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul="Kirim dana operasional">
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={jumlah && jumlah > 0 ? `Simpan kiriman ${formatRupiah(jumlah)}` : "Simpan kiriman"}
          onOk={(x) => {
            setBuka(false);
            setPesan(x);
          }}
        >
          <p className="text-sm text-redup">{ringkas}</p>
          {saran.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-base font-bold">Pilih jumlah</legend>
              {saran.map((s) => {
                const dipilih = jumlah === s.nilai;
                return (
                  // Kartu radio (§4.3 butir 6): terpilih `bg-hijau-muda` dan tanda centang, tanpa bayangan.
                  <button
                    key={s.kode}
                    type="button"
                    aria-pressed={dipilih}
                    onClick={() => pilih(s.nilai)}
                    className={`flex min-h-14 items-center justify-between gap-3 rounded-tombol border-2 border-rangka px-4 py-3 text-left ${dipilih ? "bg-hijau-muda" : "bg-white hover:bg-latar"}`}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="text-base font-bold">
                        {dipilih && <span aria-hidden="true">✓ </span>}
                        {s.label}
                      </span>
                      <span className="text-[13px] text-redup">{s.keterangan}</span>
                    </span>
                    <span className="num shrink-0 whitespace-nowrap text-base font-extrabold">{formatRupiah(s.nilai)}</span>
                  </button>
                );
              })}
            </fieldset>
          )}
          <IsianRupiah
            key={versi}
            name="jumlah"
            judul="Jumlah dikirim"
            awal={jumlah != null ? String(jumlah) : ""}
            placeholder="Atau ketik jumlah lain"
            besar
            wajib
            onNilai={setJumlah}
          />
          <Label judul="Tanggal" wajib>
            <Isian type="date" name="tanggal" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <Label judul="Uraian" bantuan="Misalnya: transfer BRI">
            <Isian name="uraian" maxLength={200} autoComplete="off" />
          </Label>
          <Label judul="Catatan">
            <Isian name="catatan" maxLength={500} autoComplete="off" />
          </Label>
          <div aria-live="polite" className="flex flex-col rounded-xl border border-garis bg-latar p-3">
            <span className="text-xs font-bold uppercase tracking-wide text-redup">Sesudah dicatat</span>
            <BarisNilai label="Sisa dana operasional" nilai={formatRupiah(p.sisa_bersih)} />
            <BarisNilai label="Cukup kira-kira" nilai={cukup != null ? `${cukup} hari` : <BelumAda />} />
            {p.talangan > 0 && <BarisNilai label="Talangan Pengelola" nilai={formatRupiah(p.talangan)} />}
            <BarisNilai label="Status" nilai={p.status_label} />
          </div>
          <p className="text-[13px] text-redup">Kiriman dipakai berurutan dari yang terlama (DO-4). Pengelola melihat sisa baru di layar Hari ini.</p>
        </FormLembar>
      </Lembar>
    </>
  );
}
