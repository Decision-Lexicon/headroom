import { createFileRoute } from "@tanstack/react-router";
import Admin from "@/pages/Admin";

export const Route = createFileRoute("/admin")({
  component: Admin,
  head: () => ({
    meta: [
      { title: "Headroom Internal Admin Dashboard | Headroom" },
      {
        name: "description",
        content:
          "Internal Headroom workspace for reviewing assessment completions, user activity, and operational account data.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Headroom Internal Admin Dashboard | Headroom",
      },
      {
        property: "og:description",
        content:
          "Internal Headroom workspace for reviewing assessment completions, user activity, and operational account data.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Headroom Internal Admin Dashboard | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Internal Headroom workspace for reviewing assessment completions, user activity, and operational account data.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
  }),
});
