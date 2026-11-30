import { createFileRoute, redirect } from "@tanstack/react-router";

/** German alias for the privacy policy. */
export const Route = createFileRoute("/datenschutz")({
  beforeLoad: () => {
    throw redirect({ to: "/legal/privacy" });
  },
});
