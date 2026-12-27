import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  latestReleaseNote,
  markReleaseNoteSeen,
  readReleaseNotes,
  shouldShowReleaseNudge,
} from "./release-notes";

let store: Map<string, string>;

describe("release notes", () => {
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it("lists entries newest first with localized text", () => {
    const zh = readReleaseNotes("zh-CN");
    expect(zh.length).toBeGreaterThan(0);
    const ids = zh.map((e) => e.id);
    expect([...ids].sort().reverse()).toEqual(ids);
    expect(latestReleaseNote("zh-CN")?.id).toBe(ids[0]);
    expect(readReleaseNotes("en")[0]?.dateLabel).toMatch(/\d{4}$/);
  });

  it("stays quiet on a brand-new install and remembers it", () => {
    expect(shouldShowReleaseNudge()).toBe(false);
    expect(store.get("askbible-release-notes-seen-v1")).toBe(latestReleaseNote("zh-CN")?.id);
  });

  it("nudges an existing reader once per release", () => {
    store.set("askbible-read-last-v1", "{}");
    expect(shouldShowReleaseNudge()).toBe(true);
    markReleaseNoteSeen();
    expect(shouldShowReleaseNudge()).toBe(false);
  });

  it("nudges again when a newer entry ships", () => {
    store.set("askbible-release-notes-seen-v1", "2000-01-01");
    expect(shouldShowReleaseNudge()).toBe(true);
  });
});
