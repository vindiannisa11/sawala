import type { Metadata, Viewport } from "next";
import { DaftarSW } from "@/ui/pwa/daftar-sw";
import "@fontsource-variable/archivo";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sawala", template: "%s · Sawala" },
  description: "Pembukuan usaha tani bagi hasil antara Pemodal dan Pengelola.",
  // iOS: buka sebagai aplikasi dari layar utama (Tahap 2 §6.3). Manifest dan apple-icon ditambahkan otomatis.
  appleWebApp: { capable: true, title: "Sawala", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#17692A",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <DaftarSW />
      </body>
    </html>
  );
}
