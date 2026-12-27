import { describe, expect, it } from "vitest";
import { bumpShellPlayIntent, currentShellPlayIntent, shellPlayIntentChanged } from "./shell-play-intent";

describe("shell play intent", () => {
  it("一次开播在暂停后作废", () => {
    const start = bumpShellPlayIntent();
    expect(shellPlayIntentChanged(start)).toBe(false);
    bumpShellPlayIntent();
    expect(shellPlayIntentChanged(start)).toBe(true);
  });

  it("没人动时号不变", () => {
    const seen = currentShellPlayIntent();
    expect(shellPlayIntentChanged(seen)).toBe(false);
  });
});
