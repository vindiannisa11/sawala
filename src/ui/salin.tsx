"use client";
/** Kotak tautan dengan tombol Salin dan Kirim lewat WhatsApp (undangan dikirim lewat WA, §3.4). */
import { useState } from "react";

export function KotakTautan({ tautan, pesanWa }: { tautan: string; pesanWa: string }) {
  const [tersalin, setTersalin] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-garis bg-latar p-3">
      <code className="break-all text-sm">{tautan}</code>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="min-h-11 rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold"
          onClick={async () => {
            await navigator.clipboard.writeText(tautan);
            setTersalin(true);
          }}
        >
          {tersalin ? "Tersalin" : "Salin tautan"}
        </button>
        <a
          className="inline-flex min-h-11 items-center rounded-[10px] bg-hijau px-4 text-[15px] font-bold text-white"
          href={`https://wa.me/?text=${encodeURIComponent(`${pesanWa}\n${tautan}`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Kirim lewat WhatsApp
        </a>
      </div>
      <p className="text-xs text-redup">Tautan hanya bisa dipakai sekali. Simpan sekarang: tautan ini tidak ditampilkan lagi.</p>
    </div>
  );
}
