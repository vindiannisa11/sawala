import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HalamanSempit } from "@/ui/dasar";
import { penggunaKini, jalurLokal } from "../_server/sesi";
import { FormMasuk } from "./form";

export const metadata: Metadata = { title: "Masuk", referrer: "no-referrer" };

export default async function HalamanMasuk({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const lanjut = jalurLokal(sp.lanjut);
  if (await penggunaKini()) redirect(lanjut);
  return (
    <HalamanSempit judul="Masuk" keterangan="Pendaftaran hanya lewat undangan. Belum punya akun? Minta tautan undangan kepada Pemodal kebun. Pemodal baru: minta kepada admin situs.">
      <FormMasuk lanjut={lanjut} />
    </HalamanSempit>
  );
}
