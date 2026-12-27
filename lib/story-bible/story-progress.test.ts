import { describe, expect, it } from "vitest";
import { parseStoryCatalog } from "./story-catalog";
import { nextStoryListen, parseStoryProgress, requestStorySeek, storyResumeSec, storyResumeTarget, takeStorySeek } from "./story-progress";

const ch = (book: string, chapter: number) => ({ book, chapter, title: "t", sec: 600, file: `${book}-${chapter}-0123abcd.m4a` });
const catalog = parseStoryCatalog({ chapters: [ch("JHN", 1), ch("JHN", 2), ch("JHN", 12), ch("PHM", 1)] })!;
const at = (p: Parameters<typeof storyResumeTarget>[1]) => {
  const { item, started } = storyResumeTarget(catalog, p);
  return `${item.book} ${item.chapter} ${started}`;
};

describe("故事版听到哪", () => {
  it("听到 95% 算听完并归零；重听不抹掉听过", () => {
    expect(nextStoryListen(undefined, 100.7, 600, 5)).toEqual({ sec: 100, at: 5 });
    expect(nextStoryListen(undefined, 580, 600, 5)).toEqual({ sec: 0, at: 5, done: true });
    expect(nextStoryListen({ sec: 0, at: 1, done: true }, 50, 600, 5)).toEqual({ sec: 50, at: 5, done: true });
  });

  it("接着听：没听完的、下一章、第一个没听过的", () => {
    expect(at({})).toBe("JHN 1 false");
    expect(at({ "JHN-1": { sec: 0, at: 1, done: true }, "PHM-1": { sec: 99, at: 2 } })).toBe("PHM 1 true");
    expect(at({ "JHN-1": { sec: 0, at: 1, done: true } })).toBe("JHN 2 true");
    expect(at({ "JHN-12": { sec: 0, at: 3, done: true } })).toBe("PHM 1 true");
    expect(at({ "PHM-1": { sec: 0, at: 3, done: true } })).toBe("JHN 1 true");
  });

  it("开头十秒内不算，坏记录丢掉", () => {
    expect(storyResumeSec({ "JHN-1": { sec: 9, at: 1 } }, ch("JHN", 1))).toBe(0);
    expect(storyResumeSec({ "JHN-1": { sec: 40, at: 1 } }, ch("JHN", 1))).toBe(40);
    expect(parseStoryProgress({ x: { sec: 1, at: 1 }, "JHN-1": { sec: "a", at: 1 }, "JHN-2": { sec: 3, at: 4 } })).toEqual({ "JHN-2": { sec: 3, at: 4 } });
  });

  it("要跳的秒数只给点的那一章，取一次就没了", () => {
    requestStorySeek("a.m4a", 30);
    expect(takeStorySeek("b.m4a")).toBe(0);
    requestStorySeek("a.m4a", 30);
    expect(takeStorySeek("a.m4a")).toBe(30);
    expect(takeStorySeek("a.m4a")).toBe(0);
  });
});
