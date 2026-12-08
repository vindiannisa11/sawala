/**
 * Dashboard › Angka utama (RANCANGAN §7.3; ATURAN §16.1; rancangan Tahap 3 §4.2, §4.3; kritik ux W-1).
 * Komponen server; hanya menerima bagian DTO `kartu` dan `ubin`.
 *
 * - Ubin KA-1..KA-8 yang lolos gerbang, ditambah dua ubin prototipe: "Belanja pribadi minggu ini" (DO-10 minggu
 *   hariIni) dan "Entri belum diperiksa" (Pemodal saja).
 * - Setiap ubin dengan `href` menjadi tautan ke datanya (§3.6). Meter 6 px opsional (KA-3, KA-6, jatah); nada meter
 *   selalu dibarengi teks keterangan, jadi warna bukan satu-satunya pembawa arti.
 * - Ubin "Dana perlu disiapkan" (DN-6, bila `kebutuhan` lolos gerbang N) menggantikan kartu besar yang dulu mengulang
 *   angka ini (§3.3 butir 1, gap A1). Aturan ux W-7 sama dengan kartu DN: kebun tanpa rencana dan tanpa hutang membaca
 *   `TEKS_KEBUTUHAN_KOSONG`. Ubin ini dan KA-6 (Sisa dana operasional) tampil paling depan sebagai angka keputusan.
 * - Grid 2 kolom di HP, 3 di `md`, 5 di `xl`; di laptop bagian ini selebar penuh di atas dua kolom (ux W-1).
 */
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { DtoDashboard, KartuDash, UbinTambahan } from "@/inti/tampil/dashboard/jenis";
import { TEKS_KEBUTUHAN_KOSONG, kebutuhanBelumBisaDihitung, nadaJatah } from "@/inti/tampil/dashboard/teks";
import { jangkar } from "@/inti/tampil/dashboard/tujuan";
import { teksPersen } from "@/inti/tampil/teks-umum";
import { Ubin } from "@/ui/ubin";

function teksJatah(j: UbinTambahan["jatah"]): string {
  if (j.per_minggu == null) return "Jatah mingguan belum diatur";
  const bagian = [j.rasio != null ? `${teksPersen(j.rasio)} dari jatah ${formatRupiah(j.per_minggu)}` : `jatah ${formatRupiah(j.per_minggu)}`];
  if (j.status_label) bagian.push(j.status_label.toLowerCase());
  return bagian.join(", ");
}

function teksKebutuhan(k: NonNullable<DtoDashboard["kebutuhan"]>): string {
  if (k.perlu > 0) return "untuk 30 hari ke depan, sesudah dikurangi sisa dana operasional";
  if (kebutuhanBelumBisaDihitung({ perlu_disiapkan: k.perlu, ada_rencana: k.ada_rencana, ada_hutang: k.ada_hutang })) return TEKS_KEBUTUHAN_KOSONG;
  return "sisa dana operasional menutup kebutuhan 30 hari";
}

/** Ubin keputusan lebih dulu: KA-6 di depan, sisanya dalam urutan KA. */
function urutKartu(kartu: KartuDash[]): KartuDash[] {
  return [...kartu.filter((k) => k.kode === "KA-6"), ...kartu.filter((k) => k.kode !== "KA-6")];
}

export function AngkaUtama({ kartu, ubin, kebutuhan = null }: { kartu: KartuDash[]; ubin: UbinTambahan; kebutuhan?: DtoDashboard["kebutuhan"] }) {
  const j = ubin.jatah;
  const b = ubin.belum_diperiksa;
  return (
    <section aria-labelledby="judul-angka-utama" className="flex min-w-0 flex-col gap-2.5">
      <h2 id="judul-angka-utama" className="text-lg font-extrabold leading-tight">
        Angka utama
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
        {kebutuhan && (
          <li className="min-w-0">
            <Ubin judul="Dana perlu disiapkan" nilai={formatRupiah(Math.max(0, kebutuhan.perlu))} keterangan={teksKebutuhan(kebutuhan)} href={jangkar("kebutuhan")} />
          </li>
        )}
        {urutKartu(kartu).map((k) => (
          <li key={k.kode} className="min-w-0">
            <Ubin
              judul={k.judul}
              nilai={formatRupiah(k.nilai)}
              keterangan={k.keterangan}
              meter={k.meter ? { ...k.meter, label: `${k.judul}: ${k.keterangan}` } : null}
              href={k.href}
            />
          </li>
        ))}
        <li className="min-w-0">
          <Ubin
            judul="Belanja pribadi minggu ini"
            nilai={formatRupiah(j.pribadi)}
            keterangan={teksJatah(j)}
            meter={j.rasio != null ? { rasio: j.rasio, nada: nadaJatah(j.status), label: `Belanja pribadi ${teksPersen(j.rasio)} dari jatah mingguan` } : null}
            href={jangkar("dana-operasional")}
          />
        </li>
        {b && (
          <li className="min-w-0">
            <Ubin
              judul="Entri belum diperiksa"
              nilai={formatAngka(b.banyak, 0)}
              keterangan={b.banyak > 0 ? `transaksi dari Pengelola, ${formatRupiah(b.total)}` : "semua entri Pengelola sudah diperiksa"}
              href={b.href}
            />
          </li>
        )}
      </ul>
    </section>
  );
}
