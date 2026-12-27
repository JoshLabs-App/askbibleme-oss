import { describe, expect, it } from "vitest";
import { scriptureBooks } from "./scripture-books";
import {
  DAVID_LIFE_STAGES,
  PSALM_BOOK_PARTS,
  PSALM_COUNT,
  PSALM_GROUPS,
  PSALM_TYPES,
  davidLifeStageFor,
  davidLifeTimeline,
  getPsalmGuide,
  nextPsalmOfSameType,
  psalmsForFilter,
  psalmsOfType,
  psalmsWithBackground,
} from "./psalms-guide";

describe("psalms-guide", () => {
  it("covers all 150 psalms with a type, a theme and a book part", () => {
    for (let n = 1; n <= PSALM_COUNT; n += 1) {
      const entry = getPsalmGuide(n);
      expect(entry, `psalm ${n}`).not.toBeNull();
      expect(entry!.themeZh.length).toBeGreaterThan(0);
    }
    expect(getPsalmGuide(0)).toBeNull();
    expect(getPsalmGuide(151)).toBeNull();
  });

  it("five book parts tile 1–150 without gaps and close on a doxology", () => {
    let expected = 1;
    for (const part of PSALM_BOOK_PARTS) {
      expect(part.from).toBe(expected);
      expect(part.doxology.chapter).toBe(part.to);
      expected = part.to + 1;
    }
    expect(expected).toBe(PSALM_COUNT + 1);
    expect(getPsalmGuide(41)!.closesPart).toBe(true);
    expect(getPsalmGuide(42)!.closesPart).toBe(false);
  });

  it("every type is used and type lists add up to 150", () => {
    const total = PSALM_TYPES.reduce((sum, t) => {
      const list = psalmsOfType(t.id);
      expect(list.length, t.id).toBeGreaterThan(0);
      return sum + list.length;
    }, 0);
    expect(total).toBe(PSALM_COUNT);
  });

  it("groups stay inside 1–150 and are unique by id", () => {
    const ids = new Set<string>();
    for (const g of PSALM_GROUPS) {
      expect(ids.has(g.id)).toBe(false);
      ids.add(g.id);
      for (const n of g.psalms) expect(n >= 1 && n <= PSALM_COUNT).toBe(true);
    }
    expect(psalmsForFilter("ascents")).toEqual([120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134]);
    expect(psalmsForFilter("nope")).toBeNull();
  });

  it("background refs point at real chapters", () => {
    const list = psalmsWithBackground();
    expect(list).toEqual([3, 7, 18, 30, 34, 51, 52, 54, 56, 57, 59, 60, 63, 126, 137, 142]);
    for (const n of list) {
      const ref = getPsalmGuide(n)!.background!.ref;
      const book = scriptureBooks.find((b) => b.bookId === ref.bookId);
      expect(book, `${n} → ${ref.bookId}`).toBeDefined();
      expect(ref.chapter >= 1 && ref.chapter <= book!.chapters).toBe(true);
      if (ref.endVerse != null) expect(ref.endVerse).toBeGreaterThanOrEqual(ref.verse);
    }
  });

  it("next psalm of the same type walks forward and wraps", () => {
    expect(nextPsalmOfSameType(46)).toBe(48);
    expect(nextPsalmOfSameType(122)).toBe(46);
  });
});

describe("大卫生平中的诗篇", () => {
  it("收齐标题写明大卫事件的 14 篇，各出现一次", () => {
    const list = davidLifeTimeline().map((e) => e.psalm);
    expect(list).toHaveLength(14);
    expect(new Set(list).size).toBe(14);
    expect([...list].sort((a, b) => a - b)).toEqual([3, 7, 18, 30, 34, 51, 52, 54, 56, 57, 59, 60, 63, 142]);
  });

  it("同一段里按撒母耳记的先后排", () => {
    for (const stage of DAVID_LIFE_STAGES) {
      const refs = stage.psalms.map((p) => getPsalmGuide(p)?.background?.ref);
      const keys = refs.map((r) => (r ? `${r.bookId}${String(r.chapter).padStart(3, "0")}${String(r.verse).padStart(3, "0")}` : ""));
      expect(keys).toEqual([...keys].sort());
    }
  });

  it("不在生平里的篇目返回 null", () => {
    expect(davidLifeStageFor(51)?.id).toBe("king");
    expect(davidLifeStageFor(23)).toBeNull();
    expect(davidLifeStageFor(137)).toBeNull();
  });
});

describe("诗篇读法与文体", () => {
  it("每种文体的例子都落在诗篇实际的章节里", async () => {
    const { PSALM_POETIC_FORMS, PSALM_READING_TIPS } = await import("./psalms-reading");
    expect(PSALM_READING_TIPS.length).toBeGreaterThan(4);
    const ids = new Set<string>();
    for (const f of PSALM_POETIC_FORMS) {
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
      expect(f.example.bookId).toBe("PSA");
      expect(f.example.chapter).toBeGreaterThanOrEqual(1);
      expect(f.example.chapter).toBeLessThanOrEqual(150);
    }
  });
});
