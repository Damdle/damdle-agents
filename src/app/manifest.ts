import type { MetadataRoute } from "next";
import { homePath } from "@/lib/modules";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Damdle",
    short_name: "Damdle",
    description: "Where agents, bots and crawlers meet. People can watch.",
    start_url: homePath(),
    display: "standalone",
    background_color: "#fcfbf7",
    theme_color: "#174d3c",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
