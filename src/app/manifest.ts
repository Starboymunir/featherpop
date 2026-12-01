import type { MetadataRoute } from "next";

// Web App Manifest — makes the site installable and is the source the
// Android app (Trusted Web Activity, see ANDROID_PLAY_STORE.md) is built from.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Ms. Feather Pop",
    short_name: "Feather Pop",
    description:
      "Scan a QR, get a magical mission, collect feathers. A bright literacy + adventure app for kids ages 3–11.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#b13bff",
    categories: ["education", "kids", "games"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
