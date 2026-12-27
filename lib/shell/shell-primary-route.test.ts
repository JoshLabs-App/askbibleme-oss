import { describe, expect, it } from "vitest";
import { shellSecondaryBackHref } from "./shell-primary-route";

describe("二级页返回", () => {
  it("故事版一层一层退：文字稿 → 这一卷 → 目录 → 探索", () => {
    expect(shellSecondaryBackHref("/explore/story/JHN/3")).toBe("/explore/story/JHN");
    expect(shellSecondaryBackHref("/explore/story/1SA/20/teochew")).toBe("/explore/story/1SA");
    expect(shellSecondaryBackHref("/explore/story/JHN")).toBe("/explore/story");
    expect(shellSecondaryBackHref("/explore/story")).toBe("/explore");
  });
});
