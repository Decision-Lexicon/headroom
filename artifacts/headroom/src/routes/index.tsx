import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";
import Evolution from "@/pages/Evolution";

export const Route = createFileRoute("/")({
  loader: () => {
    const hostname = window.location.hostname;
    return { behavos: hostname.split(".")[0]?.toLowerCase() === "behavos" };
  },
  component: HomeRoute,
  head: () => ({
    meta: [
      { title: "Headroom Cognitive Load and Burnout Insights | Headroom" },
      {
        name: "description",
        content:
          "Understand cognitive load, work patterns, and burnout risk with Headroom. Turn calendar signals and assessment data into practical steps for a healthier week.",
      },
      {
        property: "og:title",
        content: "Headroom Cognitive Load and Burnout Insights | Headroom",
      },
      {
        property: "og:description",
        content:
          "Understand cognitive load, work patterns, and burnout risk with Headroom. Turn calendar signals and assessment data into practical steps for a healthier week.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://headroomapp.co/" },
      { property: "og:image", content: "https://headroomapp.co/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Headroom Cognitive Load and Burnout Insights | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Understand cognitive load, work patterns, and burnout risk with Headroom. Turn calendar signals and assessment data into practical steps for a healthier week.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://headroomapp.co/" }],
  }),
});

function HomeRoute() {
  const { behavos } = Route.useLoaderData();
  return behavos ? <Evolution /> : <Index />;
}
