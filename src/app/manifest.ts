import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AegisFi — Solana DeFi GuardVault & Rug-Shield",
    short_name: "AegisFi",
    description:
      "Voice-first Solana DeFi GuardVault & autonomous AI Rug-Shield protocol.",
    start_url: "/",
    display: "standalone",
    background_color: "#090B10",
    theme_color: "#090B10",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
