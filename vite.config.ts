// Hosted TanStack Start Vite preset already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, nitro: { ... } }) if needed.
// npm package id remains @lovable.dev/vite-tanstack-config (Lovable-origin preset).
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { NitroConfig } from "nitro/types";
import { driveRelayWsPlugin } from "./src/lib/drive-relay/vite-ws-plugin";

// The preset forwards the Nitro configuration but its declared options are
// narrower than Nitro's own type. Validate the additional options against Nitro.
const nitroConfig = {
  // Default target is Cloudflare; Vercel serves our SSR routes.
  preset: "vercel",
  // Keep the renderer's original Node module and WASM binary layout.
  traceDeps: ["satori*", "harfbuzzjs*", "@resvg/resvg-wasm*"],
} satisfies NitroConfig;

export default defineConfig({
  nitro: nitroConfig,
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
  },
  vite: {
    plugins: [driveRelayWsPlugin()],
    resolve: {
      dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-router",
        "@tanstack/react-query",
      ],
    },
    server: {
      // Dedicated local URL. Avoid 8080 (often taken by other stacks) and hopping 8081+.
      port: 5173,
      strictPort: true,
      // Keep HMR on the same origin as the page (avoids failed websocket + stale modules).
      host: "localhost",
    },
  },
});
