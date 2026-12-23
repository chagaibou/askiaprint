import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AskiaPrint",
    short_name: "AskiaPrint",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f5f7",
    theme_color: "#1d4ed8",
    icons: [{ src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
