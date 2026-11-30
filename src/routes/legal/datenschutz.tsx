import { createFileRoute, redirect } from "@tanstack/react-router";

/** German alias nested under /legal. */
export const Route = createFileRoute("/legal/datenschutz")({
  beforeLoad: () => {
    throw redirect({ to: "/legal/privacy" });
  },
});
