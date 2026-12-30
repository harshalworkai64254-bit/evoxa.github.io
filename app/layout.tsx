import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Evoxa · Daily 7",
  description: "Precision nominalization & conceptual synthesis training.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#060B19] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
