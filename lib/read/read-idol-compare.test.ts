import { describe, expect, it } from "vitest";
import { IDOL_COMPARE_ROWS, idolCompareAnchor, splitIdolRefs } from "@/lib/read/read-idol-compare";

describe("read-idol-compare", () => {
  it("17 行，三章有锚点", () => {
    expect(IDOL_COMPARE_ROWS).toHaveLength(17);
    expect(idolCompareAnchor("exo", 20)).toBe(6);
    expect(idolCompareAnchor("ISA", 44)).toBe(20);
    expect(idolCompareAnchor("ACT", 17)).toBe(29);
    expect(idolCompareAnchor("ACT", 16)).toBeNull();
  });
  it("引用拆链接，后面的章节沿用前一个书卷", () => {
    const hrefs = splitIdolRefs("（太6:10；26:39）").filter((p) => p.href).map((p) => p.href);
    expect(hrefs).toEqual(["/read/MAT/6?verse=10", "/read/MAT/26?verse=39"]);
    expect(splitIdolRefs("（约一4:19）").find((p) => p.href)?.href).toBe("/read/1JN/4?verse=19");
  });
});
