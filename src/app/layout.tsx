import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sawala", template: "%s · Sawala" },
  description: "Pembukuan usaha tani bagi hasil antara Pemodal dan Pengelola.",
};

export const viewport: Viewport = {
  themeColor: "#2E6B37",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
