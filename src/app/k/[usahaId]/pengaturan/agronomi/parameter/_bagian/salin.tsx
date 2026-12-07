/**
 * Kartu "Salin dari musim lain atau templat" (Parameter tanam dan Fase; rancangan Tahap 5 §6.2). Komponen server: isi
 * lembar (pilihan sumber dari DTO + musim tujuan tersembunyi) dirender di sini, pulau `LembarAksi` hanya membuka lembar
 * dan mengirim. Kartu tampil hanya bila musim tujuan masih kosong dan tidak terkunci (`SalinDto` bukan null).
 *
 * Pulau `LembarAksi` SELALU dipasang di posisi yang sama (halaman merender komponen ini untuk setiap musim yang tidak
 * terkunci): sesudah Salin berhasil, `salin` menjadi null karena musim sudah berisi, tetapi pesan hasil dan peringatan
 * "Periksa lagi: …" tetap tampil. Pembungkus memakai `contents` saat kartu tidak ditampilkan.
 */
import { PilihanTombol } from "@/ui/pilihan";
import type { AksiLembar } from "../../../../buku/_lembar/form-lembar";
import { LembarAksi } from "./lembar-aksi";
import type { SalinDto } from "./jenis";

export function KartuSalin({
  salin,
  aksi,
  usahaId,
  penggunaId,
  musimId,
  judul,
  keterangan,
  catatan,
}: {
  salin: SalinDto;
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  musimId: string;
  judul: string;
  keterangan: string;
  /** Kalimat di lembar tentang apa yang disalin. */
  catatan: string;
}) {
  return (
    <section className={salin ? "flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5" : "contents"} aria-label={salin ? judul : undefined}>
      {salin && (
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>
          <p className="text-sm text-redup">{keterangan}</p>
        </div>
      )}
      <div className={salin ? "flex flex-col items-start gap-2" : "contents"}>
        <LembarAksi
          key={`salin-${musimId}`}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          tombolBuka="Salin dari…"
          gayaBuka="kedua"
          sembunyiTombol={!salin}
          judul={judul}
          tombol="Salin"
        >
          <input type="hidden" name="ke_siklus_id" value={musimId} />
          <p className="text-base text-redup">{catatan}</p>
          <PilihanTombol
            name="sumber"
            judul="Sumber"
            wajib
            awal={salin?.bawaan ?? null}
            opsi={(salin?.sumber ?? []).map((s) => ({ nilai: s.nilai, label: s.label, keterangan: s.keterangan ?? undefined }))}
          />
        </LembarAksi>
      </div>
    </section>
  );
}
