"use client";
import { Isian, Pesan, Pilih } from "@/ui/dasar";
import { FormAksi, type HasilAksi } from "@/ui/form-aksi";
import { KotakTautan } from "@/ui/salin";
import { LabelIsian } from "@/ui/galat-isian";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;
/** Kebun dan akun pengirim untuk kolom kiriman (kunci_kirim, usaha_draf, pengguna_draf). */
type Pengirim = { usahaId: string; penggunaId: string };

/**
 * Formulir undangan (§5.8). Tautan hanya ditampilkan sekali, dari hasil aksi, di bawah tombol. Satu undangan per kunci
 * kiriman (`pengirim`): kiriman ulang tidak membuat undangan kedua.
 */
export function FormUndang({ aksi, pengirim }: { aksi: Aksi; pengirim: Pengirim }) {
  return (
    <FormAksi
      aksi={aksi}
      pengirim={pengirim}
      tombol="Buat tautan undangan"
      labelProses="Membuat tautan…"
      rataKiri
      noValidate
      sesudahTombol={(hasil) =>
        hasil?.nilai?.tautan && (
          <div className="flex flex-col gap-2">
            <Pesan ragam="ok">Tautan undangan untuk {hasil.nilai.untuk ?? "anggota baru"} sudah dibuat. Berlaku 7 hari.</Pesan>
            <KotakTautan tautan={hasil.nilai.tautan} pesanWa={hasil.nilai.pesan_wa ?? "Undangan bergabung di Sawala."} />
          </div>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <LabelIsian nama="peran" judul="Peran" wajib bantuan="Pengelola mencatat kegiatan dan belanja. Pemodal punya akses penuh.">
          <Pilih name="peran" required defaultValue="pengelola">
            <option value="pengelola">Pengelola</option>
            <option value="pemodal">Pemodal</option>
          </Pilih>
        </LabelIsian>
        <LabelIsian nama="nama" judul="Nama (opsional)" bantuan="Mengisi awal formulir pendaftaran orang yang diundang.">
          <Isian name="nama" maxLength={80} autoComplete="off" />
        </LabelIsian>
      </div>
    </FormAksi>
  );
}

/** Tombol pembuat tautan atur ulang sandi untuk satu anggota; tautannya tampil sekali di bawah tombol. */
export function FormAturUlang({ aksi, penggunaId, nama, pengirim }: { aksi: Aksi; penggunaId: string; nama: string; pengirim: Pengirim }) {
  return (
    <FormAksi
      aksi={aksi}
      pengirim={pengirim}
      className="flex flex-col gap-2"
      tombol="Buat tautan atur ulang sandi"
      ragamTombol="kedua"
      ukuranTombol="padat"
      labelProses="Membuat tautan…"
      rataKiri
      sesudahTombol={(hasil) =>
        hasil?.nilai?.tautan && (
          <div className="flex flex-col gap-2">
            <Pesan ragam="ok">Tautan atur ulang sandi untuk {nama} sudah dibuat. Berlaku 1 hari.</Pesan>
            <KotakTautan tautan={hasil.nilai.tautan} pesanWa={hasil.nilai.pesan_wa ?? "Tautan atur ulang kata sandi Sawala."} />
          </div>
        )
      }
    >
      <input type="hidden" name="pengguna_id" value={penggunaId} />
    </FormAksi>
  );
}
