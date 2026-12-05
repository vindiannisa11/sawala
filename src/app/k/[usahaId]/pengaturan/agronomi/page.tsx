import { redirect } from "next/navigation";

/** `/pengaturan/agronomi` tanpa halaman → Parameter tanam (permintaan AG; pola indeks Daftar pilihan). */
export default async function IndeksAgronomi({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  redirect(`/k/${usahaId}/pengaturan/agronomi/parameter`);
}
