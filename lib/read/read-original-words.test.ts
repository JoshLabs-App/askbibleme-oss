import { describe, expect, it } from "vitest";
import type { ReadIllustrationTextMark } from "@/lib/read/read-illustrations";
import {
  mergeWithOriginalWordMarks,
  resolveOriginalWordMarks,
  type ReadOrigWordsIndex,
} from "@/lib/read/read-original-words";

/** 结构仿 data/read-orig-words.json：G25=你爱/爱，G5368=我爱（约 21:15 的样例） */
const index: ReadOrigWordsIndex = {
  v: 1,
  origin: "https://bible.fhl.net",
  list: ["G25", "G4102", "G5368"],
  tokens: {
    G25: ["你爱", "爱"],
    G4102: ["信"],
    G5368: ["我爱"],
  },
  books: {
    JHN: {
      21: [
        [15, 0, 0, 0],
        [15, 2, 0, 0],
      ],
    },
  },
};

const JOHN_21_15 = "他们吃完了早饭，耶稣对西门彼得说：「约翰的儿子西门，你爱我比这些更深么？」彼得说：「主啊，是的，你知道我爱你。」";

describe("resolveOriginalWordMarks", () => {
  it("同一节两个不同的原文词都能落到各自的中文字上", () => {
    const rows = index.books.JHN[21]!;
    const marks = resolveOriginalWordMarks(JOHN_21_15, 15, rows, index, null, (s) => s);
    expect(marks).toHaveLength(2);
    const texts = marks!.map((m) => JOHN_21_15.slice(m.start, m.end));
    expect(texts).toEqual(["你爱", "我爱"]);
    expect(marks!.every((m) => m.orig && m.id.startsWith("ow:"))).toBe(true);
    expect(marks![0]!.id).toBe("ow:G25");
    expect(marks![1]!.id).toBe("ow:G5368");
  });

  it("出现序不够或找不到词时不标", () => {
    const marks = resolveOriginalWordMarks("没有这些词的正文", 15, [[15, 1, 0, 0]], index, null, (s) => s);
    expect(marks).toBeNull();
    const missingOcc = resolveOriginalWordMarks(JOHN_21_15, 15, [[15, 1, 0, 5]], index, null, (s) => s);
    expect(missingOcc).toBeNull();
  });

  it("「并于上节」的合并节行不落标", () => {
    const marks = resolveOriginalWordMarks("正文属于别的节", 16, [[16, 1, 0, 0]], index, null, (s) => s);
    expect(marks).toBeNull();
  });

  it("繁体正文按繁体写法找词", () => {
    const withTrad: ReadOrigWordsIndex = {
      ...index,
      tokensT: { G4102: ["信"] },
    };
    const marks = resolveOriginalWordMarks("寫信給那因信作我真兒子的", 15, [[15, 1, 0, 0]], withTrad, null, (s) => `${s}繁`);
    expect(marks![0]!.start).toBe(1);
  });
});

describe("mergeWithOriginalWordMarks", () => {
  const personMark: ReadIllustrationTextMark = { id: "peter", start: 0, end: 2, thumb: "", label: "彼得" };

  it("原文词标记不压过已有标记：重叠的丢弃，其余按位置排好", () => {
    const orig = [
      { id: "ow:G25", start: 1, end: 3, thumb: "", label: "G25", orig: true as const },
      { id: "ow:G5368", start: 4, end: 6, thumb: "", label: "G5368", orig: true as const },
    ];
    const merged = mergeWithOriginalWordMarks([personMark], orig);
    expect(merged!.map((m) => m.id)).toEqual(["peter", "ow:G5368"]);
  });

  it("没有已有标记时原样返回", () => {
    const orig = [{ id: "ow:G25", start: 0, end: 2, thumb: "", label: "G25", orig: true as const }];
    expect(mergeWithOriginalWordMarks(null, orig)).toEqual(orig);
    expect(mergeWithOriginalWordMarks([], orig)).toEqual(orig);
  });
});
