import { createFileRoute, redirect } from "@tanstack/react-router";
import { createSeoHeadFromPath } from "@/lib/seo";

/** Legacy onboarding links use the same parked setup; never select simulated Drive motion. */
export const Route = createFileRoute("/onboarding")({
  beforeLoad: () => {
    throw redirect({ to: "/drive", search: { setup: true } });
  },
  head: () => createSeoHeadFromPath("/onboarding"),
});
