import { describe, expect, it } from "vitest";
import {
  adjacentStoryChapter,
  findStoryChapter,
  groupStoryByBook,
  parseStoryAudioSrc,
  parseStoryCatalog,
  storyAudioUrl,
  storyParagraphAt,
  storyScriptPath,
} from "./story-catalog";

const raw = {
  chapters: [
    { book: "JHN", chapter: 13, title: "洗脚", sec: 700, file: "JHN-13-0123abcd.m4a" },
    { book: "JHN", chapter: 12, title: "一粒麦子", sec: 724, file: "JHN-12-89abcdef.m4a" },
    { book: "1SA", chapter: 20, title: "三支箭", sec: 697, file: "1SA-20-00000000.m4a" },
  ],
};

describe("故事版清单", () => {
  const catalog = parseStoryCatalog(raw)!;

  it("坏条目丢掉，全坏就当没有", () => {
    expect(parseStoryCatalog({ chapters: [...raw.chapters, { book: "JHN", chapter: 3, title: "x", sec: 1, file: "JHN-4-0123abcd.m4a" }] })?.chapters).toHaveLength(3);
    expect(parseStoryCatalog({ chapters: [{ book: "JHN" }] })).toBeNull();
    expect(parseStoryCatalog(null)).toBeNull();
  });

  it("播放地址能认回是哪一章", () => {
    const src = storyAudioUrl(findStoryChapter(catalog, "JHN", 12)!);
    expect(parseStoryAudioSrc(src)).toEqual({ book: "JHN", chapter: 12, file: "JHN-12-89abcdef.m4a" });
    expect(parseStoryAudioSrc("https://media.askbible.me/music/x.mp3")).toBeNull();
  });

  it("按书架顺序一直接下去，全部放完才停", () => {
    const src12 = storyAudioUrl(findStoryChapter(catalog, "JHN", 12)!);
    const src13 = storyAudioUrl(findStoryChapter(catalog, "JHN", 13)!);
    expect(adjacentStoryChapter(catalog, src12, 1)?.chapter).toBe(13);
    expect(adjacentStoryChapter(catalog, src12, -1)).toBeNull();
    // 一卷完了接下一卷
    expect(adjacentStoryChapter(catalog, src13, 1)?.book).toBe("1SA");
    expect(adjacentStoryChapter(catalog, storyAudioUrl(findStoryChapter(catalog, "1SA", 20)!), 1)).toBeNull();
  });

  it("书卷按清单顺序，章按先后", () => {
    const groups = groupStoryByBook(catalog);
    expect(groups.map((g) => g.book)).toEqual(["JHN", "1SA"]);
    expect(groups[0]!.chapters.map((c) => c.chapter)).toEqual([12, 13]);
    expect(groups[0]!.total).toBe(21);
  });

  it("潮语讲古版单放一列，不混进普通话", () => {
    const both = parseStoryCatalog({ ...raw, teochew: [{ book: "1SA", chapter: 20, title: "潮语另写的标题", sec: 548, file: "1SA-20-teochew-0123abcd.m4a" }, raw.chapters[0]] })!;
    expect(both.chapters).toHaveLength(3);
    expect(both.teochew).toHaveLength(1);
    const item = findStoryChapter(both, "1SA", 20, true)!;
    expect(storyScriptPath(item)).toBe("/explore/story/1SA/20/teochew");
    expect(parseStoryAudioSrc(storyAudioUrl(item))).toEqual({ book: "1SA", chapter: 20, file: item.file, teochew: true });
    expect(findStoryChapter(both, "JHN", 12, true)).toBeNull();
    // 同一份故事版两个语言：潮语标题跟普通话那章一样
    expect(item.title).toBe(findStoryChapter(both, "1SA", 20)!.title);
    expect(findStoryChapter(catalog, "1SA", 20, true)).toBeNull();
    // 潮语放完不跳去普通话
    expect(adjacentStoryChapter(both, storyAudioUrl({ ...item, book: "JHN", chapter: 12, file: "JHN-12-teochew-0123abcd.m4a" }), 1)).toBeNull();
  });

  it("播到哪一秒就标哪一段", () => {
    const script = { title: "x", parts: [{ h: "一", p: [[0.5, "甲"], [10, "乙"]] as [number, string][] }, { h: "", p: [[20, "丙"]] as [number, string][] }] };
    expect([0, 5, 9.8, 15, 99].map((t) => storyParagraphAt(script, t))).toEqual([-1, 0.5, 10, 10, 20]);
  });
});
