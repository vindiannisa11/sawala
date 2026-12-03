import { redirect } from "next/navigation";

export default async function IndeksDaftar({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  redirect(`/k/${usahaId}/pengaturan/daftar/kategori`);
}
