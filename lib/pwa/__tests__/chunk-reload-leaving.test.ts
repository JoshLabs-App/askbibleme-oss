import { describe, expect, it, vi } from "vitest";
import { isLeavingPage, noteLeavingPage, tryAutoChunkReload } from "@/kernel/src/updater/silent-updater";

// 离开本页时被掐断的分包 / 样式不触发自动重载（2026-12-13 发布前检查「跳页撞车」根因）
describe("tryAutoChunkReload while leaving the page", () => {
  it("does not reload or count an attempt within 5s after leaving", () => {
    const store = new Map<string, string>();
    const reload = vi.fn();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      location: { reload },
    });
    try {
      expect(isLeavingPage()).toBe(false);
      noteLeavingPage();
      expect(isLeavingPage()).toBe(true);
      expect(tryAutoChunkReload()).toBe(false);
      expect(reload).not.toHaveBeenCalled();
      expect(store.size).toBe(0);
      expect(isLeavingPage(Date.now() + 6_000)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
