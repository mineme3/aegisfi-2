import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AegisFi | Voice-First Solana GuardVault & AI Rug-Shield",
  description:
    "Autonomous Gemini + Firecrawl + ElevenLabs DeFi firewall backed by an on-chain Rust/Anchor GuardVault protocol on Solana Devnet.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AegisFi",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0F12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#0B0F12] text-[#F1F5F9] font-sans antialiased selection:bg-[#00C995]/25">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
