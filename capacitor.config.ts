import type { CapacitorConfig } from "@capacitor/cli";
import { resolveNativeServer } from "./src/lib/motion-capture/native-origin";

const server = resolveNativeServer(
  process.env["CAPACITOR_SERVER_URL"],
  process.env["CAPACITOR_TRUSTED_DEV_ORIGIN"],
  process.env["CAPACITOR_RELEASE"] === "1",
);

const config: CapacitorConfig = {
  appId: "com.elcamoso.app",
  appName: "ELCAMOSO",
  // TanStack Start is SSR. The bundled shell gives Capacitor a valid offline
  // entry point; native app builds load the trusted deployment selected through
  // CAPACITOR_SERVER_URL until a dedicated static client build is introduced.
  webDir: "native-shell",
  ...(server ? { server } : {}),
  ios: {
    contentInset: "automatic",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
