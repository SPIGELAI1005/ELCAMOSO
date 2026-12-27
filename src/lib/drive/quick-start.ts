/** Parked-only, one-shot checks. Never retain coordinates or motion samples. */
export type GpsCheck = "ready" | "weak" | "denied" | "timeout" | "unavailable";
export type MotionCheck = "ready" | "denied" | "unavailable" | "not-detected";

export function classifyGpsAccuracy(accuracy: number): GpsCheck {
  // Match the sensor fusion good/weak thresholds; unknown accuracy is not a verified fix.
  return !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 80
    ? "unavailable"
    : accuracy > 35
      ? "weak"
      : "ready";
}

export function checkParkedGps(geo: Geolocation | undefined, timeout = 12_000): Promise<GpsCheck> {
  return new Promise((resolve) => {
    if (!geo) {
      resolve("unavailable");
      return;
    }
    let done = false;
    const finish = (result: GpsCheck) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish("timeout"), timeout + 250);
    try {
      geo.getCurrentPosition(
        ({ coords }) => finish(classifyGpsAccuracy(coords.accuracy)),
        ({ code }) => finish(code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable"),
        { enableHighAccuracy: true, maximumAge: 0, timeout },
      );
    } catch {
      finish("unavailable");
    }
  });
}

export async function checkParkedMotion(
  requestPermission: () => Promise<boolean>,
  target: Window,
  timeout = 3500,
): Promise<MotionCheck> {
  if (!("DeviceMotionEvent" in target)) return "unavailable";
  try {
    if (!(await requestPermission())) return "denied";
  } catch {
    return "denied";
  }
  return new Promise((resolve) => {
    const finish = (result: MotionCheck) => {
      clearTimeout(timer);
      target.removeEventListener("devicemotion", onMotion);
      resolve(result);
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const readings = [event.accelerationIncludingGravity, event.acceleration];
      if (
        readings.some(
          (reading) =>
            reading &&
            [reading.x, reading.y, reading.z].some(
              (v) => typeof v === "number" && Number.isFinite(v),
            ),
        )
      )
        finish("ready");
    };
    const timer = setTimeout(() => finish("not-detected"), timeout);
    target.addEventListener("devicemotion", onMotion);
  });
}
