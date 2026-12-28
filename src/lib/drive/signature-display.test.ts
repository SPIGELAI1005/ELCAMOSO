import { describe, expect, it } from "vitest";
import { IDLE_STATE } from "./model";
import {
  isNewYearSignatureEdition,
  signatureCopy,
  signatureDriveId,
  signatureFlow,
} from "./signature-display";

describe("New Year signature display", () => {
  it("scopes the instruments to these two exact sound profiles only", () => {
    expect(signatureDriveId("time-machine")).toBe("time-machine");
    expect(signatureDriveId("zen-drive")).toBe("zen-drive");
    expect(signatureDriveId("time-machine-eras")).toBe("time-machine");
    for (const id of [
      "racing-v10",
      "american-muscle-v8",
      "rocket-car",
      "rain-drive",
      "steam-train",
      "space-ship",
    ])
      expect(signatureDriveId(id)).toBeNull();
  });
  it("expires the decorative New Year edition automatically", () => {
    expect(isNewYearSignatureEdition(Date.parse("2026-12-27T23:59:59+01:00"))).toBe(false);
    expect(isNewYearSignatureEdition(Date.parse("2026-12-31T23:59:59+01:00"))).toBe(true);
    expect(isNewYearSignatureEdition(Date.parse("2027-01-01T10:00:00+01:00"))).toBe(true);
    expect(isNewYearSignatureEdition(Date.parse("2027-01-04T00:00:00+01:00"))).toBe(false);
  });
  it("does not claim stillness or motion when speed is stale/unavailable", () => {
    for (const availability of ["stale", "unavailable"] as const) {
      expect(
        signatureFlow("zen-drive", "en", { ...IDLE_STATE, speed: 30, load: 1 }, availability),
      ).toEqual({ label: "Atmosphere", value: "Ambient", response: 0 });
    }
  });
  it("shows descriptive character without gear or speed incentives", () => {
    expect(signatureFlow("time-machine", "en", IDLE_STATE, "live").value).toBe("Resting");
    expect(
      signatureFlow("time-machine", "en", { ...IDLE_STATE, speed: 25, acceleration: 1 }, "live")
        .value,
    ).toBe("Flux shifting");
    expect(
      signatureFlow("zen-drive", "en", { ...IDLE_STATE, speed: 35, load: 0.4 }, "estimate").value,
    ).toBe("Gentle flow");
    expect(
      signatureFlow("zen-drive", "en", { ...IDLE_STATE, speed: 100, load: 5 }, "live").response,
    ).toBe(1);
    expect(
      signatureFlow("zen-drive", "en", { ...IDLE_STATE, load: Number.NaN }, "live").response,
    ).toBe(0);
  });
  it("provides localized labels", () => {
    expect(signatureCopy("zen-drive", "de").subtitle).toBe("Stiller Horizont");
    expect(signatureCopy("time-machine", "ro").subtitle).toBe("Cronograf temporal");
  });
});
