import { createFileRoute } from "@tanstack/react-router";
import Reviewer from "@/pages/Reviewer";

export const Route = createFileRoute("/reviewer")({
  component: Reviewer,
  head: () => ({
    meta: [
      { title: "Headroom Reviewer Calendar Access | Headroom" },
      {
        name: "description",
        content:
          "Reviewer access for testing Headroom calendar insights and the Google Calendar connection flow without creating an account or entering payment details.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Headroom Reviewer Calendar Access | Headroom",
      },
      {
        property: "og:description",
        content:
          "Reviewer access for testing Headroom calendar insights and the Google Calendar connection flow without creating an account or entering payment details.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Headroom Reviewer Calendar Access | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Reviewer access for testing Headroom calendar insights and the Google Calendar connection flow without creating an account or entering payment details.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
  }),
});
