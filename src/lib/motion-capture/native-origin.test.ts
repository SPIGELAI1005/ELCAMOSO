import { describe, expect, it } from "vitest";
import { resolveNativeServer } from "./native-origin";

describe("native privileged origin", () => {
  it("allows the bundled fallback for development only", () => {
    expect(resolveNativeServer(undefined, undefined, false)).toBeUndefined();
    expect(() => resolveNativeServer(undefined, undefined, true)).toThrow();
  });
  it("allows only the canonical production origin for release", () => {
    expect(resolveNativeServer("https://www.elcamoso.com/", undefined, true)).toEqual({
      url: "https://www.elcamoso.com",
      cleartext: false,
    });
    expect(() =>
      resolveNativeServer("https://preview.example", "https://preview.example", true),
    ).toThrow();
  });
  it("requires an exact explicit origin for preview builds", () => {
    expect(
      resolveNativeServer("https://preview.example", "https://preview.example", false),
    ).toEqual({ url: "https://preview.example", cleartext: false });
    expect(() =>
      resolveNativeServer("https://different.example", "https://preview.example", false),
    ).toThrow();
  });
  it.each([
    "http://www.elcamoso.com",
    "https://www.elcamoso.com.evil.example",
    "https://www.elcamoso.com:8443",
    "https://user:secret@www.elcamoso.com",
    "https://www.elcamoso.com/drive",
    "https://www.elcamoso.com/?token=x",
    "https://www.elcamoso.com/#x",
  ])("rejects unsafe or noncanonical origin %s", (url) => {
    expect(() => resolveNativeServer(url, undefined, false)).toThrow();
  });
});
