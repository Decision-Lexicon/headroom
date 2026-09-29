import { createFileRoute } from "@tanstack/react-router";
import EvolutionDemo from "@/pages/EvolutionDemo";

export const Route = createFileRoute("/evolution/demo")({
  component: EvolutionDemo,
  head: () => ({
    meta: [
      { title: "Behavioral OS Margin Recovery Action Demo | Headroom" },
      {
        name: "description",
        content:
          "Explore a live Behavioral OS scenario that turns delivery signals into an ordered action plan, with modeled recovery and capacity checks for enterprise teams.",
      },
      {
        property: "og:title",
        content: "Behavioral OS Margin Recovery Action Demo | Headroom",
      },
      {
        property: "og:description",
        content:
          "Explore a live Behavioral OS scenario that turns delivery signals into an ordered action plan, with modeled recovery and capacity checks for enterprise teams.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://headroomapp.co/evolution/demo" },
      { property: "og:image", content: "https://headroomapp.co/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Behavioral OS Margin Recovery Action Demo | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Explore a live Behavioral OS scenario that turns delivery signals into an ordered action plan, with modeled recovery and capacity checks for enterprise teams.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://headroomapp.co/evolution/demo" }],
  }),
});
