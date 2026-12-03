import { redirect } from "next/navigation";
import { usahaSaya, bolehBuatUsaha } from "@/inti/akses";
import { db, wajibMasuk } from "./_server/sesi";
import { HalamanSempit, Kartu, TautanTombol, Chip } from "@/ui/dasar";
import Link from "next/link";
import { aksiKeluar } from "./masuk/aksi";

/** Beranda: pilih kebun. Bila hanya satu kebun, langsung dibuka. */
export default async function Beranda({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await wajibMasuk();
  const sp = await searchParams;
  const kebun = await usahaSaya(await db(), p);
  const bolehBuat = await bolehBuatUsaha(await db(), p);
  if (kebun.length === 1 && !bolehBuat && sp.pilih === undefined) redirect(`/k/${kebun[0].id}`);
  return (
    <HalamanSempit judul={`Halo, ${p.nama}`} keterangan={kebun.length ? "Pilih kebun yang ingin dibuka." : "Anda belum menjadi anggota kebun mana pun."}>
      <div className="flex flex-col gap-3">
        {kebun.map((k) => (
          <Link key={k.id} href={`/k/${k.id}`} className="block rounded-kartu border border-garis bg-kartu p-4 hover:border-hijau">
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-extrabold">{k.nama}</span>
              <Chip ragam={k.peran === "pemodal" ? "ok" : "info"}>{k.peran === "pemodal" ? "Pemodal" : "Pengelola"}</Chip>
            </div>
            {k.lokasi && <span className="text-sm text-redup">{k.lokasi}</span>}
          </Link>
        ))}
        {!kebun.length && !bolehBuat && (
          <Kartu>
            <p className="text-[15px]">Minta Pemodal kebun mengirim tautan undangan, lalu buka tautan itu dari HP ini.</p>
          </Kartu>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {bolehBuat && (
          <TautanTombol href="/kebun/baru" ragam="utama">
            Buat kebun baru
          </TautanTombol>
        )}
        <TautanTombol href="/akun">Akun saya</TautanTombol>
        {p.admin_situs && <TautanTombol href="/admin">Admin situs</TautanTombol>}
        <form action={aksiKeluar}>
          <button className="min-h-11 rounded-[10px] px-4 text-[15px] font-bold text-redup underline">Keluar</button>
        </form>
      </div>
    </HalamanSempit>
  );
}
