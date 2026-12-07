import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Swing Ledger",
    short_name: "Swing Ledger",
    description:
      "Swing trading journal with round-trip broker sync, deterministic R-multiple & ADR risk math, and AI exit execution.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0d10",
    theme_color: "#0b0d10",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
