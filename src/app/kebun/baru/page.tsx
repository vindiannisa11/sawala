import type { Metadata } from "next";
import { bolehBuatUsaha } from "@/inti/akses";
import { ambilModul } from "@/inti/kontrak/modul";
import { db, wajibMasuk } from "../../_server/sesi";
import { HalamanSempit, Kartu, TautanTombol } from "@/ui/dasar";
import { FormKebunBaru } from "./form";

export const metadata: Metadata = { title: "Buat kebun" };

export default async function HalamanKebunBaru() {
  const p = await wajibMasuk("/kebun/baru");
  if (!(await bolehBuatUsaha(await db(), p))) {
    return (
      <HalamanSempit judul="Buat kebun">
        <Kartu judul="Akun Anda belum bisa membuat kebun">
          <p className="text-[15px]">
            Kebun baru dibuat oleh Pemodal. Akun bisa membuat kebun bila didaftarkan lewat undangan Pemodal dari admin situs, atau bila sudah
            menjadi Pemodal di kebun lain.
          </p>
          <p className="text-[15px]">Bila Anda Pengelola, minta Pemodal kebun mengundang Anda ke kebunnya.</p>
          <div>
            <TautanTombol href="/?pilih">Kembali</TautanTombol>
          </div>
        </Kartu>
      </HalamanSempit>
    );
  }
  const modul = ambilModul("tanaman");
  const pilihan = (modul?.isiAwal ?? []).map((i) => ({ kode: i.kode, nama: i.nama, keterangan: i.keterangan }));
  return (
    <HalamanSempit judul="Buat kebun" keterangan="Anda menjadi Pemodal kebun ini. Lahan, musim, dan anggota diatur sesudahnya.">
      <FormKebunBaru pilihan={pilihan} />
      <div>
        <TautanTombol href="/?pilih">Batal</TautanTombol>
      </div>
    </HalamanSempit>
  );
}
