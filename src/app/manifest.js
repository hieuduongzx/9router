import { THEME_LIGHT } from "./landing/viewport";

export default function manifest() {
  return {
    name: "Router2k - Universal AI Gateway",
    short_name: "Router2k",
    description: "One endpoint for all your AI providers. Manage keys, monitor usage, and scale effortlessly.",
    start_url: "/",
    display: "standalone",
    background_color: THEME_LIGHT,
    theme_color: THEME_LIGHT,
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
