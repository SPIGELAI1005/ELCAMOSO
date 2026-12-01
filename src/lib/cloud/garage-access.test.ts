import { afterEach, describe, expect, it } from "vitest";

import {
  loadGarageBoundToSession,
  syncGarageBoundToSession,
} from "@/lib/cloud/garage-access";
import { readCloud, resetCloudStore, upsertCloud, type CloudDocument } from "@/lib/cloud/store";

function doc(accountId: string, extra: Partial<CloudDocument> = {}): CloudDocument {
  return {
    accountId,
    updatedAt: 1,
    settings: { environmentId: `env-${accountId}` },
    ...extra,
  };
}

afterEach(() => {
  resetCloudStore();
});

describe("garage session bind", () => {
  it("ignores a client accountId and stores under the signed-in user", () => {
    const saved = syncGarageBoundToSession("user-a", doc("attacker", { settings: { environmentId: "mine" } }));
    expect(saved?.accountId).toBe("user-a");
    expect(saved?.settings.environmentId).toBe("mine");
    expect(readCloud("user-a")?.settings.environmentId).toBe("mine");
    expect(readCloud("attacker")).toBeNull();
  });

  it("loads only the signed-in user's garage, not a client-supplied id", () => {
    upsertCloud(doc("user-a", { settings: { environmentId: "a" } }));
    upsertCloud(doc("user-b", { settings: { environmentId: "b" } }));
    expect(loadGarageBoundToSession("user-a", "user-b")?.settings.environmentId).toBe("a");
    expect(loadGarageBoundToSession("user-b", "user-a")?.settings.environmentId).toBe("b");
  });

  it("is a safe no-op for unauthenticated callers", () => {
    upsertCloud(doc("user-a", { settings: { environmentId: "a" } }));
    expect(loadGarageBoundToSession(null, "user-a")).toBeNull();
    expect(loadGarageBoundToSession(undefined, "user-a")).toBeNull();
    expect(syncGarageBoundToSession(null, doc("user-a", { settings: { environmentId: "hacked" } }))).toBeNull();
    expect(readCloud("user-a")?.settings.environmentId).toBe("a");
  });
});
