import { describe, expect, it } from "vitest";
import { parsePrayerFavs, parsePrayerWhoMap } from "./prayer-prefs";
import { buildCopyAll, prayerRefLabel, prayerRefSuffix, renderPrayerText, renderedTextProblems } from "./prayer-text";

describe("renderPrayerText", () => {
  const t = "求你使{名}存怜悯的心，并保守{他}的心怀意念。";
  it("名字栏空着读成他/她，选了他或她就换", () => {
    expect(renderPrayerText(t, { mode: "gender" })).toBe("求你使他/她存怜悯的心，并保守他/她的心怀意念。");
    expect(renderPrayerText(t, { mode: "gender", pronoun: "she" })).toBe("求你使她存怜悯的心，并保守她的心怀意念。");
  });
  it("填了名字：名字用在{名}，代词用在{他}", () => {
    expect(renderPrayerText(t, { mode: "gender", name: "小明", pronoun: "he" })).toBe("求你使小明存怜悯的心，并保守他的心怀意念。");
  });
  it("病中主题选「自己」读成我", () => {
    expect(renderPrayerText(t, { mode: "person", pronoun: "self", name: "小明" })).toBe("求你使我存怜悯的心，并保守我的心怀意念。");
  });
  it("群体主题用称呼，空着读默认称呼", () => {
    expect(renderPrayerText("求你使{名}同心。", { mode: "noun", defaultName: "我们一家" })).toBe("求你使我们一家同心。");
    expect(renderPrayerText("求你使{名}同心。", { mode: "noun", defaultName: "我们一家", name: "张家" })).toBe("求你使张家同心。");
  });
  it("渲染后没有残留与错位", () => {
    expect(renderedTextProblems("求你使他/她存心。")).toEqual([]);
    expect(renderedTextProblems("求你使{名}存心。")).toContain("残留占位符");
    expect(renderedTextProblems("求你使他他存心。")).toContain("代词重复或错位");
  });
});

describe("出处标签", () => {
  it("单节、多节、句末写法", () => {
    const r = { bookId: "PHP", chapter: 1, verseStart: 9, verseEnd: 10 };
    expect(prayerRefLabel(r, "腓立比书")).toBe("腓立比书 1:9-10");
    expect(prayerRefLabel({ ...r, verseEnd: 9 }, "腓立比书")).toBe("腓立比书 1:9");
    expect(prayerRefSuffix([r], () => "腓立比书")).toBe("（参 腓立比书 1:9-10）");
  });
});

describe("本机偏好解析", () => {
  it("坏数据不崩，名字最长 20 字", () => {
    expect(parsePrayerWhoMap(null)).toEqual({});
    expect(parsePrayerWhoMap({ marriage: { name: "a".repeat(30), pronoun: "she" }, "Bad Key": { name: "x" } })).toEqual({
      marriage: { name: "a".repeat(20), pronoun: "she" },
    });
    expect(parsePrayerFavs(["pr-peace-01", "x", 3])).toEqual(["pr-peace-01"]);
  });
});

describe("复制整页", () => {
  it("主题名、主题经文、逐条、结尾与署名", () => {
    const out = buildCopyAll({ title: "平安", keyVerseLine: "经文（约翰福音 14:27）", lines: ["1. 甲", "2. 乙"], brand: "—— 寻到 AskBible" });
    expect(out).toBe("平安\n经文（约翰福音 14:27）\n\n1. 甲\n2. 乙\n\n—— 寻到 AskBible");
  });
});
