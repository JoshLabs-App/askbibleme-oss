import { describe, expect, it } from "vitest";
import data from "@/data/theology-courses/JHN.json";
import { isCompanionSermonAudio } from "./companion-modules-prefs";
import { chapterSpanZh, hasTheologyCourses, loadTheologyBook, theologyAsSermon, theologyLessonsFor, type TheologyBook } from "./theology-courses";

const book = data as unknown as TheologyBook;

describe("伴读神学课：约翰福音", () => {
  it("21 章每章都有课", () => {
    for (let c = 1; c <= 21; c++) expect(theologyLessonsFor(book, c).length, `第 ${c} 章`).toBeGreaterThan(0);
  });
  it("第 5 章先出专讲课，复习课排后面", () => {
    expect(theologyLessonsFor(book, 5).map((l) => l.key)).toEqual(["c26-l3", "c26-l9"]);
  });
  it("第 3、4 章由基督生平那门课来讲", () => {
    expect(theologyLessonsFor(book, 3).map((l) => l.key)).toEqual(["c25-l3"]);
    expect(theologyLessonsFor(book, 4).map((l) => l.key)).toEqual(["c25-l3"]);
  });
  it("每课字段齐，地址只指向神学课网站，正文统一写「神」", () => {
    for (const l of book.lessons) {
      expect(l.audio).toMatch(/^https:\/\/sx\.askbible\.me\/audio\/studio\/c\d\d-l\d+\/lecture\.mp3$/);
      expect(l.page).toMatch(/^https:\/\/sx\.askbible\.me\/\?embed=1#\/c\/\d+\/L\d+$/);
      expect(l.points.length).toBeGreaterThan(0);
      expect(l.minutes).toBeGreaterThan(5);
    }
    expect(JSON.stringify(book)).not.toContain("上帝");
  });
  it("有争议的课带话题、立场和说明", () => {
    const contested = book.lessons.filter((l) => l.contested);
    expect(contested.map((l) => l.key)).toEqual(["c26-l4", "c25-l8"]);
    for (const l of contested) for (const c of l.contested ?? []) expect(c.topic && c.stance && c.note).toBeTruthy();
  });
  it("章数写法", () => {
    expect(chapterSpanZh([5])).toBe("第 5 章");
    expect(chapterSpanZh([2, 5])).toBe("第 2、5 章");
    expect(chapterSpanZh([1, 13, 14, 15, 20])).toBe("第 1、13–15、20 章");
  });
  it("讲解按人声处理，重新打开页面后也认得", () => {
    expect(isCompanionSermonAudio(theologyAsSermon(book.lessons[0]).u)).toBe(true);
  });
  it("只有接好课的书卷才出这一格", () => {
    expect(hasTheologyCourses("JHN")).toBe(true);
    expect(hasTheologyCourses("jhn")).toBe(true);
    expect(hasTheologyCourses("EZK")).toBe(false);
    expect(hasTheologyCourses("toString")).toBe(false);
  });
});

describe("伴读神学课：别的书卷", () => {
  const chapters: Record<string, number> = { GEN: 50, EXO: 40, RUT: 4, ISA: 66, JON: 4, DAN: 12, HAG: 2, "1CO": 16, GAL: 6, "1TH": 5, "2TH": 3, HEB: 13, JAS: 5, "1PE": 5, "2PE": 3, REV: 22 };
  it("每章都有课，字段齐，正文统一写「神」", async () => {
    for (const [id, n] of Object.entries(chapters)) {
      const b = await loadTheologyBook(id);
      expect(b.book).toBe(id);
      for (let c = 1; c <= n; c++) expect(theologyLessonsFor(b, c).length, `${id} 第 ${c} 章`).toBeGreaterThan(0);
      for (const l of b.lessons) {
        expect(l.audio).toMatch(/^https:\/\/sx\.askbible\.me\/audio\/studio\/c\d\d-l\d+\/lecture\.mp3$/);
        expect(l.points.length).toBeGreaterThan(0);
      }
      expect(JSON.stringify(b)).not.toContain("上帝");
    }
  });
  it("课没有讲满全卷的书卷，记清楚哪些章没有专讲的课（页面写一句「还没有」）", async () => {
    const gaps: Record<string, [number, number[]]> = { "1SA": [31, [22, 27, 29, 31]], ACT: [28, [6, 12, 19, 20, 22, 23, 24, 25, 26, 27]], ROM: [16, [10, 12, 13, 14, 16]] };
    for (const [id, [last, none]] of Object.entries(gaps)) {
      const b = await loadTheologyBook(id);
      const empty = Array.from({ length: last }, (_, i) => i + 1).filter((c) => !theologyLessonsFor(b, c).length);
      expect(empty, id).toEqual(none);
      expect(JSON.stringify(b)).not.toContain("上帝");
    }
  });
});
