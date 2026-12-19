import type { Metadata } from "next";
import { Geist, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Tachyon — Live Speculative Patch Racer",
  description:
    "Five speculative patches race on four Fireworks ultra-fast open-weight models; every patch is tested in a real sandbox and the first verified green one wins, with closed-model escalation if all five fail.",
};

export const viewport = { themeColor: "#090b10", colorScheme: "dark" as const };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} min-h-screen antialiased`}>{children}</body>
    </html>
  );
}
