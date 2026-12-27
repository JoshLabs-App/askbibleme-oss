import { describe, expect, it } from "vitest";
import data from "@/data/theology-courses/JHN-hints.json";
import {
  groupPointsBySource,
  hasTheologyHints,
  hintsAfterVerse,
  loadTheologyHints,
  MAX_HINTS_PER_CHAPTER,
  MAX_POINTS_PER_CHAPTER,
  theologyNotesFor,
  type TheologyHintsBook,
} from "./theology-hints";

const book = data as unknown as TheologyHintsBook;

const CHAPTERS: Record<string, number> = { GEN: 50, EXO: 40, RUT: 4, "1SA": 31, ISA: 66, JON: 4, DAN: 12, HAG: 2, JHN: 21, ACT: 28, ROM: 16, "1CO": 16, GAL: 6, "1TH": 5, "2TH": 3, HEB: 13, JAS: 5, "1PE": 5, "2PE": 3, REV: 22 };
/** 课里没有讲到、所以没有章末要点的章 */
const NO_POINTS: Record<string, number[]> = {
  GEN: [10],
  EXO: [5, 13, 18, 35, 36, 37, 38, 39],
  "1SA": [22, 27, 29, 31],
  ISA: [15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26, 27, 29, 30, 31, 32, 33, 34, 35, 46, 47, 51, 54, 55, 56, 57, 61, 62, 63, 64],
  ACT: [6, 19, 20, 22, 23, 24, 25, 27], ROM: [9, 10, 12, 13, 14, 15, 16],
};

describe("读法提示和本章要点：每一卷", () => {
  for (const [id, last] of Object.entries(CHAPTERS)) {
    it(`${id}：每章都有且不多，写明出处，话短，统一写「神」`, async () => {
      const b = await loadTheologyHints(id);
      expect(b.book).toBe(id);
      for (let c = 1; c <= last; c++) {
        const n = theologyNotesFor(b, c);
        expect(n.hints.length, `第 ${c} 章提示`).toBeGreaterThan(0);
        expect(n.hints.length, `第 ${c} 章提示`).toBeLessThanOrEqual(MAX_HINTS_PER_CHAPTER);
        expect(n.points.length > 0, `第 ${c} 章要点`).toBe(!NO_POINTS[id]?.includes(c));
        expect(n.points.length, `第 ${c} 章要点`).toBeLessThanOrEqual(MAX_POINTS_PER_CHAPTER);
      }
      const points = Object.values(b.points).flat();
      for (const k of new Set([...b.hints.map((h) => h.src), ...points.map((p) => p.src)])) {
        expect(b.sources[k]?.page, k).toMatch(/^https:\/\/sx\.askbible\.me\/\?embed=1#\/c\/\d+\/L\d+$/);
      }
      for (const h of b.hints) expect(h.text.length, h.text).toBeLessThanOrEqual(80);
      for (const p of points) expect(p.text.length, p.text).toBeLessThanOrEqual(45);
      for (const p of points) if (p.contested) expect(p.contested.topic && p.contested.note).toBeTruthy();
      expect(JSON.stringify(b)).not.toMatch(/上帝|遇见/);
    });
  }
});

describe("读法提示和本章要点：约翰福音", () => {
  it("有争议的要点带话题和说明", () => {
    const contested = Object.entries(book.points).flatMap(([c, ps]) => ps.filter((p) => p.contested).map((p) => `${c}:${p.contested?.topic}`));
    expect(contested).toEqual(["6:圣餐", "6:拣选、救恩会不会失去", "20:这里的「受圣灵」"]);
  });
  it("提示放在所在段落的后面", () => {
    const { hints } = theologyNotesFor(book, 3);
    const endOf = new Map([[2, 8], [15, 15]]);
    expect(hintsAfterVerse(hints, endOf, 8).map((h) => h.v)).toEqual([2]);
    expect(hintsAfterVerse(hints, endOf, 2)).toEqual([]);
  });
  it("同一课的要点归在一起", () => {
    expect(groupPointsBySource(theologyNotesFor(book, 1).points).map((g) => [g.src, g.points.length])).toEqual([["c26-l1", 1], ["c26-l2", 2]]);
  });
  it("只有写好的书卷才有", () => {
    expect(hasTheologyHints("jhn")).toBe(true);
    expect(hasTheologyHints("EZK")).toBe(false);
    expect(hasTheologyHints("toString")).toBe(false);
  });
});
