import { createFileRoute } from "@tanstack/react-router";
import Evolution from "@/pages/Evolution";

export const Route = createFileRoute("/evolution/")({
  component: Evolution,
  head: () => ({
    meta: [
      { title: "Behavioral OS Margin Intelligence for Teams | Headroom" },
      {
        name: "description",
        content:
          "See how Behavioral OS connects delivery effort, cognitive load, scope drift, and commercial data to reveal margin erosion, explain the cause, and guide action.",
      },
      {
        property: "og:title",
        content: "Behavioral OS Margin Intelligence for Teams | Headroom",
      },
      {
        property: "og:description",
        content:
          "See how Behavioral OS connects delivery effort, cognitive load, scope drift, and commercial data to reveal margin erosion, explain the cause, and guide action.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://headroomapp.co/evolution" },
      { property: "og:image", content: "https://headroomapp.co/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Behavioral OS Margin Intelligence for Teams | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "See how Behavioral OS connects delivery effort, cognitive load, scope drift, and commercial data to reveal margin erosion, explain the cause, and guide action.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://headroomapp.co/evolution" }],
  }),
});
