import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "all ai",
    short_name: "all ai",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f4f2",
    theme_color: "#f1f4f2",
    icons: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
}
