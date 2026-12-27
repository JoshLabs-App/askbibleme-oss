import { describe, expect, it } from "vitest";
import { splitByLinks } from "@/lib/read/read-chapter-context";

describe("splitByLinks", () => {
  it("按词切开，只在第一次出现处可点", () => {
    const parts = splitByLinks("彼得到了该撒利亚，彼得说话", [
      ["彼得", "p:peter"],
      ["该撒利亚", "s:ap_caesarea"],
    ]);
    expect(parts.map((p) => p.text).join("")).toBe("彼得到了该撒利亚，彼得说话");
    expect(parts.filter((p) => p.id).map((p) => p.id)).toEqual(["p:peter", "s:ap_caesarea"]);
  });
  it("文字里找不到的词忽略，重叠的跳过", () => {
    const parts = splitByLinks("耶路撒冷城", [
      ["撒冷", "x"],
      ["耶路撒冷", "s:jer"],
      ["不存在", "y"],
    ]);
    expect(parts.filter((p) => p.id).map((p) => p.id)).toEqual(["s:jer"]);
  });
});
