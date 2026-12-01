import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/planilha" });
  },
  head: () => ({
    meta: [
      { title: "SPAM MODELOS" },
      { name: "description", content: "Área privada de organização de contas por modelo." },
      { property: "og:title", content: "SPAM MODELOS" },
      { property: "og:description", content: "Área privada de organização de contas por modelo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
