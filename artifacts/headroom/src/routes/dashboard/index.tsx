import { createFileRoute } from "@tanstack/react-router";
import Dashboard from "@/pages/Dashboard";

export const Route = createFileRoute("/dashboard/")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Your Headroom Cognitive Load Dashboard | Headroom" },
      {
        name: "description",
        content:
          "Review your cognitive load, assessment history, calendar insights, and burnout patterns in your Headroom dashboard, and plan a healthier, more focused week.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Your Headroom Cognitive Load Dashboard | Headroom",
      },
      {
        property: "og:description",
        content:
          "Review your cognitive load, assessment history, calendar insights, and burnout patterns in your Headroom dashboard, and plan a healthier, more focused week.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Your Headroom Cognitive Load Dashboard | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Review your cognitive load, assessment history, calendar insights, and burnout patterns in your Headroom dashboard, and plan a healthier, more focused week.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
  }),
});
