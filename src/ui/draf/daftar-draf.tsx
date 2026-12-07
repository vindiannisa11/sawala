"use client";
/**
 * Bagian "Belum terkirim / Ditolak" di halaman Catatan (Tahap 2 §5, L4). Hanya draf akun dan kebun ini; draf akun lain
 * di HP yang sama hanya dihitung, isinya dan fotonya tidak ditampilkan (Kritik 26).
 *
 * - Belum terkirim: "Kirim sekarang" (meminta Antrean mengirim), "Buang".
 * - Ditolak: alasan dari server, "Perbaiki" (buka formulirnya dengan ?draf=), "Coba lagi", "Buang".
 */
import Link from "next/link";
import { buangDraf, ubahDraf } from "./gudang";
import { mintaKirim } from "./kirim";
import { useSemuaDraf } from "./pakai-draf";
import { alamatPerbaiki, hitungDraf, LABEL_JENIS_DRAF, type Draf } from "./rekaman";
import { useKonfirmasi } from "../konfirmasi";

const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

export function DaftarDraf({ usahaId, penggunaId, judul = "Belum terkirim" }: { usahaId: string; penggunaId: string; judul?: string }) {
  const semua = useSemuaDraf();
  if (!semua) return null;
  const milik = semua.filter((d) => d.usaha_id === usahaId && d.pengguna_id === penggunaId);
  const { akunLain } = hitungDraf(semua, usahaId, penggunaId);
  if (!milik.length && !akunLain) return null;

  return (
    <section aria-label={judul} className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-white p-4">
      <h2 className="text-base font-extrabold">
        {judul} <span className="font-semibold text-redup">({milik.length})</span>
      </h2>
      {milik.length > 0 && (
        <ul className="flex flex-col divide-y divide-garis">
          {milik.map((d) => (
            <BarisDraf key={d.kunci} d={d} turunan={milik.filter((x) => x.kunci_asal === d.kunci).length} />
          ))}
        </ul>
      )}
      {akunLain > 0 && <p className="text-sm text-redup">Ada {akunLain} draf milik akun lain di HP ini.</p>}
    </section>
  );
}

function BarisDraf({ d, turunan }: { d: Draf; turunan: number }) {
  const perbaiki = alamatPerbaiki(d);
  const ditolak = d.status === "ditolak";
  const konfirmasi = useKonfirmasi();
  const buang = () => {
    const lanjutan = turunan ? ` ${turunan} barang lain dari nota yang sama tetap dikirim sebagai nota sendiri.` : "";
    konfirmasi.minta({
      judul: `Buang catatan ${LABEL_JENIS_DRAF[d.jenis].toLowerCase()} dari HP?`,
      isi: "Isinya hilang dan tidak bisa dikembalikan." + lanjutan,
      tombol: "Ya, buang",
      labelProses: "Membuang…",
      onYa: () => {
        // Kritik 15: turunan nota dilepas dulu, lalu Antrean diminta mengirimnya.
        buangDraf(d.kunci)
          .then((n) => {
            if (n) mintaKirim();
          })
          .catch(() => {});
      },
    });
  };
  return (
    <li className="flex flex-col gap-1 py-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={`rounded-full border-2 border-rangka px-2.5 py-0.5 text-[13px] font-bold ${ditolak ? "bg-merah-muda text-merah" : "bg-kuning text-tinta"}`}>
          {ditolak ? "Ditolak" : d.status === "mengirim" ? "Mengirim" : "Belum terkirim"}
        </span>
        <span className="font-bold">{LABEL_JENIS_DRAF[d.jenis]}</span>
        {d.foto.length > 0 && <span className="text-redup">· {d.foto.length} foto</span>}
        <span className="ml-auto text-xs text-redup">{FORMAT_WAKTU.format(new Date(d.dibuat_pada))}</span>
      </div>
      {d.ringkasan && <p className="text-redup">{d.ringkasan}</p>}
      {d.galat && <p className={ditolak ? "font-semibold text-merah" : "text-redup"}>{ditolak ? `Alasan: ${d.galat}` : d.galat}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {ditolak && perbaiki && (
          <Link href={perbaiki} className="inline-flex min-h-11 items-center rounded-tombol border-2 border-rangka bg-hijau shadow-tombol px-4 font-bold text-white no-underline">
            Perbaiki
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            if (ditolak) ubahDraf(d.kunci, { status: "menunggu", galat: undefined }).then(mintaKirim, () => {});
            else mintaKirim();
          }}
          className="min-h-11 rounded-tombol border-2 border-rangka bg-white px-4 font-bold"
        >
          {ditolak ? "Coba lagi" : "Kirim sekarang"}
        </button>
        <button type="button" onClick={buang} className="min-h-11 rounded-xl px-3 font-semibold text-merah underline">
          Buang
        </button>
      </div>
      {konfirmasi.lembar}
    </li>
  );
}
