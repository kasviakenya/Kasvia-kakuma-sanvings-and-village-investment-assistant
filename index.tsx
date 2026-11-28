import { createFileRoute } from "@tanstack/react-router";

import { KasviaApp } from "@/components/kasvia-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KASVIA — Savings Group Manager" },
      { name: "description", content: "Secure member, savings, loan and meeting records for community savings groups in Kenya." },
      { property: "og:title", content: "KASVIA — Savings Group Manager" },
      { property: "og:description", content: "Member, savings, loan and meeting records for community savings groups in Kenya." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Work+Sans:wght@400;500;600;700&display=swap" },
    ],
  }),
  component: KasviaApp,
});
