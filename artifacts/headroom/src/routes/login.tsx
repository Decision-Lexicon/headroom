import { createFileRoute } from "@tanstack/react-router";
import Login from "@/pages/Login";

export const Route = createFileRoute("/login")({
  component: Login,
  head: () => ({
    meta: [
      { title: "Sign In to Headroom for Workday Insights | Headroom" },
      {
        name: "description",
        content:
          "Sign in to Headroom to review your cognitive load profile, calendar insights, work patterns, and personalized AI coaching for a healthier, more focused week.",
      },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Sign In to Headroom for Workday Insights | Headroom",
      },
      {
        property: "og:description",
        content:
          "Sign in to Headroom to review your cognitive load profile, calendar insights, work patterns, and personalized AI coaching for a healthier, more focused week.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Sign In to Headroom for Workday Insights | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Sign in to Headroom to review your cognitive load profile, calendar insights, work patterns, and personalized AI coaching for a healthier, more focused week.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://headroomapp.co/login" }],
  }),
});
