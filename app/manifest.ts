import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "all ai",
    short_name: "all ai",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#0f111a",
    theme_color: "#0f111a",
    icons: [192, 512].map((n) => ({
      src: `/icon-${n}.png`,
      sizes: `${n}x${n}`,
      type: "image/png",
    })),
  };
}
