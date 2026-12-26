import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "all ai",
    short_name: "all ai",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#121212",
    theme_color: "#121212",
    icons: [192, 512].map((n) => ({
      src: `/icon-${n}.png`,
      sizes: `${n}x${n}`,
      type: "image/png",
    })),
  };
}
