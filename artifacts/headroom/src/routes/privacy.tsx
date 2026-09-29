import { createFileRoute } from "@tanstack/react-router";
import Privacy from "@/pages/Privacy";

export const Route = createFileRoute("/privacy")({
  component: Privacy,
  head: () => ({
    meta: [
      { title: "Headroom Privacy Policy and Data Practices | Headroom" },
      {
        name: "description",
        content:
          "Learn how Headroom collects, uses, stores, and protects assessment, calendar, coaching, and account data, including your privacy rights and choices.",
      },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "Headroom Privacy Policy and Data Practices | Headroom",
      },
      {
        property: "og:description",
        content:
          "Learn how Headroom collects, uses, stores, and protects assessment, calendar, coaching, and account data, including your privacy rights and choices.",
      },
      { property: "og:url", content: "https://headroomapp.co/privacy" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Headroom Privacy Policy and Data Practices | Headroom",
      },
      {
        name: "twitter:description",
        content:
          "Learn how Headroom collects, uses, stores, and protects assessment, calendar, coaching, and account data, including your privacy rights and choices.",
      },
      { name: "twitter:image", content: "https://headroomapp.co/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://headroomapp.co/privacy" }],
  }),
});
