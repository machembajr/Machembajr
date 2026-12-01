import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Msaidizi – Tender assistant",
    short_name: "Msaidizi",
    description: "Tender assistant for small construction firms in Tanzania",
    start_url: "/app",
    display: "standalone",
    background_color: "#f5f7f6",
    theme_color: "#0d6e4f",
    icons: [
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
