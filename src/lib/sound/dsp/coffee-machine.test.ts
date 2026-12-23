import { describe, expect, it } from "vitest";
import { createCoffeeMachineModel } from "./coffee-machine";
import { getProfile, SOUND_PROFILES } from "@/lib/sound/profiles";
import { getStrategy } from "@/lib/sound/realism/strategies";
import { profileHeroImageSrc } from "@/lib/sound/profile-hero-image";

describe("Coffee Machine", () => {
  it("is a unique continuous profile with a dedicated renderer and hero", () => {
    const p = getProfile("coffee-machine");
    expect(p.id).toBe("coffee-machine");
    expect(p.drivetrainMode).toBe("continuous");
    expect(SOUND_PROFILES.filter((x) => x.id === p.id)).toHaveLength(1);
    expect(getStrategy(p.id)?.id).toBe(p.id);
    expect(profileHeroImageSrc(p.id)).toBe("/hero/sound-profiles/coffee-machine.png");
  });
  it("is quiet at idle and separates cruise from load", () => {
    const m = createCoffeeMachineModel();
    const idle = m.step(0, 0, 0, 0, 1 / 60);
    expect(idle.pump).toBe(0);
    expect(idle.grinder).toBe(0);
    const run = (k: number, load: number, a: number) => {
      let f = idle;
      for (let i = 0; i < 600; i++) f = m.step(k, load, a, 0, 1/60);
      return f;
    };
    const cruise = run(65, .25, 0);
    const pull = run(65, .9, 2.8);
    expect(pull.grinder).toBeGreaterThan(cruise.grinder * 3);
    expect(pull.pumpHz).toBeGreaterThan(cruise.pumpHz);
    let release = 0;
    for (let i = 0; i < 180; i++) release = Math.max(release, m.step(55, 0, -2, .6, 1/60).steam);
    expect(release).toBeGreaterThan(0.005);
    for (let i = 0; i < 600; i++) m.step(0, 0, 0, 0, 1/60);
    expect(m.step(0, 0, 0, 0, 1/60).steam).toBeLessThan(.001);
  });
});
