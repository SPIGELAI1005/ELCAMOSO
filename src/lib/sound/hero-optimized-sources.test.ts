import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  genreHeroImageSrc,
  heroOptimizedSources,
  HERO_IMAGE_HEIGHT,
  HERO_IMAGE_WIDTH,
  profileHeroImageSrc,
} from "@/lib/sound/profile-hero-image";

describe("hero optimized variants", () => {
  it("keeps Midnight Boost and other profile PNG URLs unchanged", () => {
    expect(profileHeroImageSrc("fusion-midnight-boost")).toBe("/hero/genres/darkrave.png");
    expect(genreHeroImageSrc("darkrave")).toBe("/hero/genres/darkrave.png");
    expect(profileHeroImageSrc("rocket-car")).toBe("/hero/sound-profiles/rocket-car.png");
    expect(profileHeroImageSrc("american-muscle-v8")).toBe(
      "/hero/sound-profiles/american-muscle-v8.png",
    );
  });

  it("derives versioned WebP/AVIF at the same 1672×941 size without replacing PNGs", () => {
    const midnight = heroOptimizedSources(profileHeroImageSrc("fusion-midnight-boost"));
    expect(midnight).toEqual({
      png: "/hero/genres/darkrave.png",
      webp: "/hero/opt/v1/genres/darkrave.webp",
      avif: "/hero/opt/v1/genres/darkrave.avif",
      width: HERO_IMAGE_WIDTH,
      height: HERO_IMAGE_HEIGHT,
    });
    expect(HERO_IMAGE_WIDTH).toBe(1672);
    expect(HERO_IMAGE_HEIGHT).toBe(941);
    expect(existsSync("public/hero/genres/darkrave.png")).toBe(true);
    expect(existsSync("public/hero/opt/v1/genres/darkrave.webp")).toBe(true);
    expect(existsSync("public/hero/opt/v1/genres/darkrave.avif")).toBe(true);
    const rocket = heroOptimizedSources(profileHeroImageSrc("rocket-car"));
    expect(rocket?.png).toBe("/hero/sound-profiles/rocket-car.png");
    expect(existsSync("public/hero/sound-profiles/rocket-car.png")).toBe(true);
    expect(existsSync(`public${rocket!.webp}`)).toBe(true);
    expect(existsSync(`public${rocket!.avif}`)).toBe(true);
  });
});
