"use client";
/**
 * Bagian "Belum terkirim / Ditolak" di halaman Catatan (Tahap 2 §5, L4). Hanya draf akun dan kebun ini; draf akun lain
 * di HP yang sama hanya dihitung, isinya dan fotonya tidak ditampilkan (Kritik 26).
 *
 * - Belum terkirim: "Kirim sekarang" (meminta Antrean mengirim), "Buang".
 * - Ditolak: alasan dari server, "Perbaiki" (buka formulirnya dengan ?draf=), "Coba lagi", "Buang".
 */
import { buangDraf, ubahDraf } from "./gudang";
import { mintaKirim } from "./kirim";
import { useSemuaDraf } from "./pakai-draf";
import { alamatPerbaiki, hitungDraf, LABEL_JENIS_DRAF, type Draf } from "./rekaman";
import { useKonfirmasi } from "../konfirmasi";
import { ChipStatus, TautanTombol, Tombol } from "../dasar";

const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

export function DaftarDraf({ usahaId, penggunaId, judul = "Belum terkirim" }: { usahaId: string; penggunaId: string; judul?: string }) {
  const semua = useSemuaDraf();
  if (!semua) return null;
  const milik = semua.filter((d) => d.usaha_id === usahaId && d.pengguna_id === penggunaId);
  const { akunLain } = hitungDraf(semua, usahaId, penggunaId);
  if (!milik.length && !akunLain) return null;

  return (
    <section aria-label={judul} className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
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
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <ChipStatus nada={ditolak ? "kritis" : "perhatian"} label={ditolak ? "Ditolak" : d.status === "mengirim" ? "Mengirim" : "Belum terkirim"} />
        <span className="font-bold">
          {LABEL_JENIS_DRAF[d.jenis]}
          {d.foto.length > 0 && <span className="font-normal text-redup">, {d.foto.length} foto</span>}
        </span>
        <span className="ml-auto text-xs text-redup">{FORMAT_WAKTU.format(new Date(d.dibuat_pada))}</span>
      </div>
      {d.ringkasan && <p className="text-redup">{d.ringkasan}</p>}
      {d.galat && <p className={ditolak ? "font-semibold text-merah" : "text-redup"}>{ditolak ? `Alasan: ${d.galat}` : d.galat}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {ditolak && perbaiki && (
          <TautanTombol href={perbaiki} ukuran="padat">
            Perbaiki
          </TautanTombol>
        )}
        <Tombol
          type="button"
          ragam="kedua"
          ukuran="padat"
          onClick={() => {
            if (ditolak) ubahDraf(d.kunci, { status: "menunggu", galat: undefined }).then(mintaKirim, () => {});
            else mintaKirim();
          }}
        >
          {ditolak ? "Coba lagi" : "Kirim sekarang"}
        </Tombol>
        <button type="button" onClick={buang} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-merah underline underline-offset-2">
          Buang
        </button>
      </div>
      {konfirmasi.lembar}
    </li>
  );
}
