import { createFileRoute } from "@tanstack/react-router";
import CoachPage from "@/pages/CoachPage";

export const Route = createFileRoute("/dashboard/coach")({
  component: CoachPage,
  head: () => ({
    meta: [
      { title: "Heady AI Workload Coach from Headroom | Headroom" },
      {
        name: "description",
        content:
          "Ask Heady about workload, cognitive load, work patterns, and burnout risk to get personalized guidance for planning a healthier and more productive week.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Heady AI Workload Coach from Headroom | Headroom",
      },
      {
        property: "og:description",
        content:
          "Ask Heady about workload, cognitive load, work patterns, and burnout risk to get personalized guidance for planning a healthier and more productive week.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Heady AI Workload Coach from Headroom | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Ask Heady about workload, cognitive load, work patterns, and burnout risk to get personalized guidance for planning a healthier and more productive week.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
  }),
});
