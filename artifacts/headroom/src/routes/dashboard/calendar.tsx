import { createFileRoute } from "@tanstack/react-router";
import CalendarPage from "@/pages/CalendarPage";

export const Route = createFileRoute("/dashboard/calendar")({
  component: CalendarPage,
  head: () => ({
    meta: [
      { title: "Headroom Calendar Cognitive Load Analysis | Headroom" },
      {
        name: "description",
        content:
          "Connect your calendar to see cognitive load, work patterns, and burnout risk mapped across your schedule, with practical recommendations for the next 90 days.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Headroom Calendar Cognitive Load Analysis | Headroom",
      },
      {
        property: "og:description",
        content:
          "Connect your calendar to see cognitive load, work patterns, and burnout risk mapped across your schedule, with practical recommendations for the next 90 days.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Headroom Calendar Cognitive Load Analysis | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Connect your calendar to see cognitive load, work patterns, and burnout risk mapped across your schedule, with practical recommendations for the next 90 days.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
  }),
});
