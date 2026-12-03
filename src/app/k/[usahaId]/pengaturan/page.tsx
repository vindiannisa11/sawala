import { redirect } from "next/navigation";

export default async function IndeksPengaturan({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  redirect(`/k/${usahaId}/pengaturan/kebun`);
}
