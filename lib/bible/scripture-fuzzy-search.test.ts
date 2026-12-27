import { describe, expect, it } from "vitest";
import { buildFuzzyScriptureIndex } from "@/lib/bible/scripture-fuzzy-index";
import {
  isFuzzyScriptureQueryLongEnough,
  markFuzzyQueryInVerse,
  searchFuzzyScripture,
} from "@/lib/bible/scripture-fuzzy-search";
import { tokenizeForFuzzySearch } from "@/lib/bible/scripture-fuzzy-tokens";

// 小样本：几节和合本常被「记个大概」的经文，外加一些干扰节。
const ZH_BOOKS = {
  GEN: [["起初，神创造天地。", "地是空虚混沌，渊面黑暗；神的灵运行在水面上。"]],
  PSA: [
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    ["（大卫的诗）耶和华是我的牧者，我必不至缺乏。"],
  ],
  MAT: [
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [
      "耶稣吩咐完了十二个门徒，就离开那里，往各城去传道教训人。",
      "约翰在监里听见基督所做的事，就打发两个门徒去，",
      ...Array.from({ length: 25 }, (_, i) => `第${i + 3}节的经文内容。`),
      "凡劳苦担重担的人可以到我这里来，我就使你们得安息。",
    ],
  ],
  JHN: [
    [],
    [],
    [
      ...Array.from({ length: 15 }, (_, i) => `尼哥底母的问答第${i + 1}节。`),
      "神爱世人，甚至将他的独生子赐给他们，叫一切信他的，不至灭亡，反得永生。",
    ],
  ],
  "1CO": [
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [
      "我若能说万人的方言，并天使的话语，",
      "我若有先知讲道之能",
      "我若将所有的周济穷人",
      "爱是恒久忍耐，又有恩慈；爱是不嫉妒；爱是不自夸，不张狂，",
    ],
  ],
  "1TH": [
    [],
    [],
    [],
    [],
    [
      ...Array.from({ length: 15 }, (_, i) => `帖撒罗尼迦第${i + 1}节。`),
      "要常常喜乐，",
      "不住的祷告，",
      "凡事谢恩；因为这是神在基督耶稣里向你们所定的旨意。",
    ],
  ],
};
const ORDER = ["GEN", "PSA", "MAT", "JHN", "1CO", "1TH"];

function top(query: string) {
  const index = buildFuzzyScriptureIndex(ZH_BOOKS, ORDER);
  const [first] = searchFuzzyScripture(index, query);
  return first ? `${first.bookId} ${first.chapter}:${first.verse}${first.verseEnd ? `-${first.verseEnd}` : ""}` : null;
}

describe("盲搜：只记得个大概也能找到", () => {
  it("字词有出入、少几个字", () => {
    expect(top("神爱世人甚至把儿子给")).toBe("JHN 3:16");
    expect(top("凡劳苦担重担")).toBe("MAT 11:28");
    expect(top("爱是恒久忍耐 恩慈")).toBe("1CO 13:4");
  });

  it("近音错字、上帝与神、耶和华与主", () => {
    expect(top("上帝爱世人")).toBe("JHN 3:16");
    expect(top("主是我的牧者")).toBe("PSA 23:1");
  });

  it("繁体输入找简体经文", () => {
    expect(top("神愛世人")).toBe("JHN 3:16");
  });

  it("跨几节连在一起记的句子给出连起来的范围", () => {
    expect(top("要常常喜乐不住地祷告凡事谢恩")).toBe("1TH 5:16-18");
  });

  it("毫不相干的查询不给结果", () => {
    expect(top("电脑手机互联网")).toBeNull();
  });

  it("高亮位置落在经文原文上", () => {
    const index = buildFuzzyScriptureIndex(ZH_BOOKS, ORDER);
    const [hit] = searchFuzzyScripture(index, "凡劳苦担重担");
    expect(hit?.marks.map(([s, e]) => hit.text.slice(s, e)).join("")).toBe("凡劳苦担重担");
  });

  it("已经一字不差列出的节不再重复", () => {
    const index = buildFuzzyScriptureIndex(ZH_BOOKS, ORDER);
    const found = searchFuzzyScripture(index, "凡劳苦担重担", { exclude: new Set(["MAT:11:28"]) });
    expect(found.some((h) => h.bookId === "MAT" && h.verse === 28)).toBe(false);
  });
});

describe("英文拼错也能找", () => {
  const EN = {
    PSA: [
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      ["The LORD is my shepherd; I shall not want."],
    ],
    PHP: [
      [],
      [],
      [],
      [
        "Rejoice in the Lord alway: and again I say, Rejoice.",
        "I can do all things through Christ which strengtheneth me.",
      ],
    ],
  };
  it("shepard → shepherd", () => {
    const index = buildFuzzyScriptureIndex(EN, ["PSA", "PHP"]);
    const [hit] = searchFuzzyScripture(index, "the lord is my shepard");
    expect(hit?.bookId).toBe("PSA");
  });
});

describe("查询长度门槛与切词", () => {
  it("一两个字不走盲搜", () => {
    expect(isFuzzyScriptureQueryLongEnough("神爱")).toBe(false);
    expect(isFuzzyScriptureQueryLongEnough("神爱世人")).toBe(true);
    expect(isFuzzyScriptureQueryLongEnough("love")).toBe(false);
    expect(isFuzzyScriptureQueryLongEnough("shepherd")).toBe(true);
  });

  it("繁简归一", () => {
    const simp = tokenizeForFuzzySearch("爱").map((t) => t.tok);
    const trad = tokenizeForFuzzySearch("愛").map((t) => t.tok);
    expect(trad).toEqual(simp);
  });
});

describe("章页：在一节里标出对上的字", () => {
  const text = "神爱世人，甚至将他的独生子赐给他们，叫一切信他的，不至灭亡，反得永生。";
  const marked = (q: string) =>
    markFuzzyQueryInVerse(text, q)
      .map(([s, e]) => text.slice(s, e))
      .join("|");

  it("记个大概：标出对上的那几段", () => {
    expect(marked("神爱世人甚至把儿子给")).toBe("神爱世人|甚至将|子|给");
  });

  it("太短或对不上就不标", () => {
    expect(marked("神爱")).toBe("");
    expect(marked("电脑手机互联网")).toBe("");
  });
});
