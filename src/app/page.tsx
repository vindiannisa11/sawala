import { redirect } from "next/navigation";
import { usahaSaya, bolehBuatUsaha, tampilkanPengenal } from "@/inti/akses";
import { db, wajibMasuk } from "./_server/sesi";
import { HalamanSempit, Kartu, TautanTombol, Tombol, Chip } from "@/ui/dasar";
import { IkonPanah } from "@/ui/ikon";
import Link from "next/link";
import { aksiKeluar } from "./masuk/aksi";
import { KartuAkunSiap, PENANDA_AKUN_BARU } from "./kebun/baru/akun-siap";

/**
 * Beranda: pilih kebun. Bila hanya satu kebun, langsung dibuka, kecuali sesudah mendaftar lewat undangan (`?akun=baru`,
 * kritik ux S-3): kartu "Akun siap" tampil dulu.
 */
export default async function Beranda({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await wajibMasuk();
  const sp = await searchParams;
  const akunBaru = sp.akun === PENANDA_AKUN_BARU;
  const kebun = await usahaSaya(await db(), p);
  const bolehBuat = await bolehBuatUsaha(await db(), p);
  if (kebun.length === 1 && !bolehBuat && sp.pilih === undefined && !akunBaru) redirect(`/k/${kebun[0].id}`);
  const keterangan = kebun.length
    ? "Pilih kebun yang ingin dibuka."
    : bolehBuat
      ? "Mulai dengan membuat kebun pertama Anda."
      : "Anda belum menjadi anggota kebun mana pun.";
  return (
    <HalamanSempit judul={`Halo, ${p.nama}`} keterangan={keterangan}>
      {akunBaru && <KartuAkunSiap pengenal={tampilkanPengenal(p.pengenal_masuk)} />}
      {kebun.length > 0 && (
        <Kartu>
          {/* Baris tautan (§4.6): seluruh baris membuka kebun, diakhiri IkonPanah. */}
          <ul className="flex flex-col divide-y divide-garis">
            {kebun.map((k) => (
              <li key={k.id}>
                <Link href={`/k/${k.id}`} className="flex min-h-14 items-center gap-3 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:px-2">
                  <span className="flex min-w-0 grow flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 break-words text-base font-extrabold leading-tight">{k.nama}</span>
                      <Chip ragam={k.peran === "pemodal" ? "ok" : "info"}>{k.peran === "pemodal" ? "Pemodal" : "Pengelola"}</Chip>
                    </span>
                    {k.lokasi && <span className="text-sm text-redup">{k.lokasi}</span>}
                  </span>
                  <IkonPanah />
                </Link>
              </li>
            ))}
          </ul>
        </Kartu>
      )}
      {!kebun.length && !bolehBuat && (
        <Kartu>
          <p className="text-base">Minta Pemodal kebun mengirim tautan undangan, lalu buka tautan itu dari peramban di perangkat ini.</p>
        </Kartu>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {bolehBuat && (
          <TautanTombol href="/kebun/baru" ragam="utama">
            {kebun.length ? "Buat kebun baru" : "Buat kebun pertama"}
          </TautanTombol>
        )}
        <TautanTombol href="/akun">Akun saya</TautanTombol>
        {p.admin_situs && <TautanTombol href="/admin">Admin situs</TautanTombol>}
        <form action={aksiKeluar}>
          <Tombol ragam="teks" className="min-w-11 px-0 sm:px-2">
            Keluar
          </Tombol>
        </form>
      </div>
    </HalamanSempit>
  );
}
