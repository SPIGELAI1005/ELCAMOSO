import type { DriveState } from "@/lib/drive/model";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (x: number) => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};

export function hasSteadyCoyoteCruise(state: DriveState, rpm: number, previousGear: number) {
  const acceleration = state.accelerationEstimated ?? state.acceleration;
  const braking = Math.max(state.regen, state.powertrain?.diagnostics?.braking ?? 0);
  return (
    state.speed > 15 / 3.6 &&
    rpm > 975 &&
    Math.abs(acceleration) < 0.4 &&
    state.throttle < 0.55 &&
    braking < 0.14 &&
    !state.isShifting &&
    !state.powertrain?.shifting &&
    state.gear === previousGear
  );
}

/** Two slow, different periods create timbre motion without a regular pulse or RPM wobble. */
export function coyoteCruiseTexture(steadySeconds: number, rpm: number, time: number) {
  const blend = smoothstep((steadySeconds - 1.7) / 1.7);
  const sway =
    Math.sin(time * 0.73 + 0.9 * Math.sin(time * 0.21)) * 0.65 + Math.sin(time * 1.37 + 0.4) * 0.35;
  // At higher revs the real cruise engine should still be the main thing you hear.
  const rpmTrim = 1 - 0.45 * smoothstep((rpm - 2400) / 1800);
  return {
    idleGain: blend * rpmTrim * (0.155 + 0.045 * sway),
    loadMix: blend * (0.055 + 0.042 * sway),
  };
}
