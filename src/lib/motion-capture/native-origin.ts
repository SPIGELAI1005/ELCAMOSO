/** Native WebView loads privileged code: never trust arbitrary configured URLs.
 * Preview builds require an explicit exact HTTPS origin; release builds cannot
 * use that override. The packaged fallback does not claim capture capability. */
export function resolveNativeServer(
  url: string | undefined,
  trustedDevOrigin: string | undefined,
  release: boolean,
): { url: string; cleartext: false } | undefined {
  if (!url) {
    if (release) throw new Error("A native release needs the approved app origin");
    return undefined;
  }
  const parseOrigin = (value: string): string => {
    const parsed = new URL(value);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    )
      throw new Error("Use an exact HTTPS origin, without credentials, path or query");
    return parsed.origin;
  };
  const origin = parseOrigin(url);
  const production = origin === "https://www.elcamoso.com";
  const allowedPreview =
    !release && trustedDevOrigin !== undefined && origin === parseOrigin(trustedDevOrigin);
  if (!production && !allowedPreview) throw new Error("Native server origin is not approved");
  return { url: origin, cleartext: false };
}
