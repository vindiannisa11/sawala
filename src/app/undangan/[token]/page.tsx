import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { infoUndanganUntuk, tampilkanPengenal, SANDI_MIN, type InfoUndangan } from "@/inti/akses";
import { db, penggunaKini } from "../../_server/sesi";
import { HalamanSempit, Kartu, TautanTombol, Tombol } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { aksiGabung, aksiKeluarKeUndangan, aksiTerimaPemodalAkunAda } from "./aksi";
import { FormDaftar } from "./form";
import { tokenSah, labelPeran } from "../token";
import { pesanTautanTidakSah } from "../pesan-tautan";

// Token ada di alamat halaman: jangan pernah dikirim lewat header Referer.
export const metadata: Metadata = { title: "Undangan", referrer: "no-referrer" };

/** Kartu tautan tidak berlaku per `kode` (rancangan Tahap 6 D-11). Tanpa nama kebun (kritik aman AB-17). */
function TautanTidakBerlaku({ info, jenis }: { info: Extract<InfoUndangan, { sah: false }>; jenis: "undangan" | "atur_ulang" }) {
  const m = pesanTautanTidakSah(info.kode, info.alasan, jenis);
  return (
    <HalamanSempit judul={m.judul}>
      <Kartu>
        <p className="text-[15px]">{m.isi}</p>
        <p className="text-sm text-redup">{m.saran}</p>
        {m.tombolMasuk && (
          <div>
            <TautanTombol href="/masuk">Ke halaman Masuk</TautanTombol>
          </div>
        )}
      </Kartu>
    </HalamanSempit>
  );
}

export default async function HalamanUndangan({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await penggunaKini();
  const info: InfoUndangan = tokenSah(token) ? await infoUndanganUntuk(await db(), token, p) : { sah: false, alasan: "Tautan tidak dikenal.", kode: "tidak_dikenal" };

  if (!info.sah) {
    // Pengguna mengetuk lagi tautan yang sudah ia pakai (catatan-akun §2.7): langsung ke tujuannya.
    if (info.dipakai_oleh_anda) {
      if (info.jenis === "pemodal_baru") redirect("/kebun/baru");
      if (info.jenis === "anggota_usaha" && info.usaha_id) redirect(`/k/${encodeURIComponent(info.usaha_id)}`);
      redirect("/?pilih");
    }
    return <TautanTidakBerlaku info={info} jenis="undangan" />;
  }

  if (info.jenis === "atur_ulang_sandi") redirect(`/atur-ulang/${token}`);

  const kebun = info.usaha_nama ?? "kebun";
  const peran = labelPeran(info.peran);

  const formKeluar = (teksTombol: string) => (
    <form action={aksiKeluarKeUndangan}>
      <input type="hidden" name="token" value={token} />
      <button className="min-h-11 rounded-[10px] px-1 text-[15px] font-bold text-redup underline">{teksTombol}</button>
    </form>
  );

  if (p && info.jenis === "anggota_usaha") {
    return (
      <HalamanSempit judul={`Bergabung ke ${kebun} sebagai ${peran}`}>
        <Kartu>
          <p className="text-[15px]">
            Anda sedang masuk sebagai <strong>{p.nama}</strong> ({tampilkanPengenal(p.pengenal_masuk)}).
          </p>
          <FormAksi aksi={aksiGabung} tombol={`Gabung sebagai ${peran}`}>
            <input type="hidden" name="token" value={token} />
          </FormAksi>
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-redup">
            <span>Bukan Anda?</span>
            {formKeluar("Keluar")}
          </div>
        </Kartu>
      </HalamanSempit>
    );
  }

  if (p && info.jenis === "pemodal_baru") {
    // Akun yang sudah ada boleh menerima undangan Pemodal baru tanpa akun kedua (rancangan Tahap 6 D-11 *(pemilik)*).
    return (
      <HalamanSempit judul="Undangan membuat kebun" keterangan="Anda diundang menjadi Pemodal dan membuat kebun sendiri di Sawala.">
        <Kartu>
          <p className="text-[15px]">
            Anda sedang masuk sebagai <strong>{p.nama}</strong> ({tampilkanPengenal(p.pengenal_masuk)}).
          </p>
          <FormAksi aksi={aksiTerimaPemodalAkunAda} tombol="Pakai akun ini dan buat kebun">
            <input type="hidden" name="token" value={token} />
          </FormAksi>
          <p className="text-sm text-redup">Keanggotaan Anda di kebun lain tidak berubah.</p>
        </Kartu>
        <Kartu judul="Tautan ini untuk orang lain?">
          <p className="text-[15px]">Keluar dulu, lalu buka tautan ini lagi atau berikan kepada orangnya untuk membuat akun baru.</p>
          <form action={aksiKeluarKeUndangan}>
            <input type="hidden" name="token" value={token} />
            <Tombol ragam="kedua">Keluar dan buat akun baru</Tombol>
          </form>
          <Link href="/?pilih" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau underline">
            Kembali ke beranda
          </Link>
        </Kartu>
      </HalamanSempit>
    );
  }

  const pemodalBaru = info.jenis === "pemodal_baru";
  return (
    <HalamanSempit
      judul={pemodalBaru ? "Buat akun Pemodal" : `Bergabung ke ${kebun}`}
      keterangan={
        pemodalBaru
          ? "Anda diundang memakai Sawala. Setelah akun dibuat, Anda bisa langsung membuat kebun."
          : `Anda diundang sebagai ${peran}. Buat akun untuk mulai.`
      }
    >
      <FormDaftar token={token} namaUsulan={info.nama_usulan ?? ""} sandiMin={SANDI_MIN} tombol={pemodalBaru ? "Buat akun" : "Buat akun dan gabung"} />
      <p className="text-sm">
        <Link href={`/masuk?lanjut=${encodeURIComponent(`/undangan/${token}`)}`} className="inline-flex min-h-11 items-center font-bold text-hijau underline">
          Sudah punya akun? Masuk dulu
        </Link>
      </p>
    </HalamanSempit>
  );
}
