/**
 * Garis acuan horizontal selebar plot (komponen server; catatan-grafik §2, §3.1): padat 2 px tinta, tidak pernah
 * putus-putus. Label diratakan kanan di dalam plot (kritik ux S-9), di atas garis atau di bawahnya.
 */
export function GarisAcuan({ tinggi, label, posisiLabel = "atas" }: { tinggi: number; label?: string | null; posisiLabel?: "atas" | "bawah" }) {
  return (
    <>
      <div data-tanda="" className="absolute inset-x-0 h-0.5 translate-y-1/2 bg-tinta" style={{ bottom: `${tinggi}%` }} />
      {label && (
        <span
          className="absolute right-0 whitespace-nowrap text-xs font-bold leading-none text-tinta"
          style={posisiLabel === "atas" ? { bottom: `calc(${tinggi}% + 5px)` } : { top: `calc(${100 - tinggi}% + 5px)` }}
        >
          {label}
        </span>
      )}
    </>
  );
}
