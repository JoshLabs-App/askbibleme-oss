import { describe, expect, it } from "vitest";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { STORY_ERAS, storyBookParts, storyEraOf } from "./story-eras";

describe("故事版时代分段", () => {
  it("66 卷每一章恰好归一段", () => {
    const bad: string[] = [];
    let n = 0;
    for (const b of scriptureBooks)
      for (let c = 1; c <= b.chapters; c++) {
        n += 1;
        const hits = STORY_ERAS.flatMap((e) => e.ranges).filter((x) => x.book === b.bookId && c >= x.from && c <= x.to).length;
        if (hits !== 1) bad.push(`${b.bookId} ${c} ×${hits}`);
      }
    expect(bad).toEqual([]);
    expect(n).toBe(1189);
    expect(STORY_ERAS.flatMap((e) => e.ranges).reduce((s, x) => s + x.to - x.from + 1, 0)).toBe(1189);
  });

  it("先摆的几章都在自己那一段里", () => {
    for (const e of STORY_ERAS) for (const [b, c] of e.picks) expect(storyEraOf(b, c)?.id, `${b} ${c}`).toBe(e.id);
  });

  it("长书分段首尾相接，盖满全书", () => {
    for (const b of scriptureBooks) {
      const parts = storyBookParts(b.bookId, b.chapters);
      expect(parts[0]!.from).toBe(1);
      expect(parts.at(-1)!.to).toBe(b.chapters);
      parts.slice(1).forEach((p, i) => expect(p.from).toBe(parts[i]!.to + 1));
    }
  });
});
