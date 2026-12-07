"use client";
import type { ReactNode } from "react";
import { KepalaSubHalaman } from "@/ui/dasar";
import { useTujuanKembali } from "@/ui/jejak-asal";

export function KepalaCatatan({
  usahaId,
  kembaliBawaan,
  kembaliQuery,
  peranPengelola,
  judul,
  keterangan,
  aksi,
}: {
  usahaId: string;
  kembaliBawaan: string;
  kembaliQuery?: string | null;
  peranPengelola: boolean;
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
}) {
  const tujuan = useTujuanKembali({ usahaId, bawaan: kembaliBawaan, kembaliQuery, peranPengelola });
  return <KepalaSubHalaman kembali={tujuan.href} labelKembali={tujuan.label} judul={judul} keterangan={keterangan} aksi={aksi} />;
}
