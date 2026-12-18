import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Tachyon — Live Speculative Patch Racer",
  description:
    "5 parallel AI patches race against a real test sandbox on Fireworks ultra-fast open models; the first verified green patch wins, with closed-model escalation.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${jetbrainsMono.variable} min-h-screen antialiased`}>{children}</body>
    </html>
  );
}
