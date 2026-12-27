import { describe, expect, it } from "vitest";
import { layoutChapterIllustrations, resolveVerseTextMarks, type ReadIllustrationData } from "@/lib/read/read-illustrations";

const item = (plate: boolean) => ({ type: "card" as const, kind: "photo" as const, title: "t", caption: "c", note: "", img: "/a.webp", thumb: "/t.webp", rel: [], ...(plate ? { plate: [800, 450] as [number, number] } : {}) });
const genExtra = (): ReadIllustrationData["items"][string] => ({ type: "extra", kind: "recon", title: "g", caption: "g", note: "", img: "/gen.webp", thumb: "/gen-t.webp", rel: [], gen: true, plate: [1280, 720] });
const data: ReadIllustrationData = {
  version: 1,
  origin: "https://kd.example",
  items: { a: item(true), b: item(true), c: item(false), d: item(true), e: item(true), f: item(true) },
  chapters: {},
};
/** 每 4 节一段 */
const endOf = (verse: number) => Math.ceil(verse / 4) * 4;

describe("读经插图排版", () => {
  it("整幅图每段最多一张、每章最多三张，其余变成小标记", () => {
    const layout = layoutChapterIllustrations(data, [["a", 1], ["b", 2], ["c", 5], ["d", 6], ["e", 9], ["f", 13]], endOf);
    expect([...layout.platesAfterVerse]).toEqual([[4, "a"], [8, "d"], [12, "e"]]);
    expect([...layout.marksByVerse.keys()]).toEqual([2, 5, 13]);
    expect(layout.marksByVerse.get(2)![0]!.thumb).toBe("https://kd.example/t.webp");
  });
  it("整幅水彩图和已有图撞在同一段时，挪到下一个空段落，不挤掉已有图也不变标记", () => {
    const clashing: ReadIllustrationData = {
      ...data,
      items: { ...data.items, a: item(true), g: genExtra(), b: item(true) },
    };
    /* 每节都是一段；a 和 g 同在第 1 节，b 在第 5 节 */
    const layout = layoutChapterIllustrations(clashing, [["a", 1], ["g", 1], ["b", 5]], (v) => v);
    expect([...layout.platesAfterVerse]).toEqual([[1, "a"], [2, "g"], [5, "b"]]);
    expect([...layout.marksByVerse.keys()]).toEqual([]);
  });
  it("同一节 2 张以上博物馆图合成一个轮播，节旁不再有小标记；只有 1 张的照旧", () => {
    const layout = layoutChapterIllustrations(data, [["a", 1], ["c", 1], ["b", 1], ["d", 5]], endOf);
    expect([...layout.carouselsAfterVerse]).toEqual([[4, ["a", "c", "b"]]]);
    expect(layout.platesAfterVerse.get(4)).toBe("a");
    expect(layout.platesAfterVerse.get(8)).toBe("d");
    expect(layout.marksByVerse.size).toBe(0);
  });
  it("找得到词就标在词上；子串陷阱不标；没有词的放节末；简体找不到再按繁体找", () => {
    const mark = (id: string, anchor: string | null) => ({ id, anchor, thumb: "", label: id });
    expect(resolveVerseTextMarks("耶罗波安的儿子病了", [mark("p", "(?<!耶)罗波安")], (s) => s)).toBeNull();
    expect(resolveVerseTextMarks("罗波安作犹大王", [mark("p", "(?<!耶)罗波安"), mark("c", null)], (s) => s)).toEqual([
      { id: "p", start: 0, end: 3, thumb: "", label: "p" },
      { id: "c", start: 7, end: 7, thumb: "", label: "c" },
    ]);
    expect(resolveVerseTextMarks("亞伯拉罕年紀老邁", [mark("p", "亚伯拉罕")], () => "亞伯拉罕")![0]).toMatchObject({ start: 0, end: 4 });
  });
});

describe("人名每次出现都能点", () => {
  it("第一次出现带小头像，之后的只留淡底线；跨节记得谁出现过；子串陷阱不标", async () => {
    const { addPersonTextMarks } = await import("@/lib/read/read-illustrations");
    const people = [{ id: "p:a", pattern: "(?<!约)拿单", thumb: "t.webp", label: "拿单" }];
    const seen = new Set<string>();
    const first = addPersonTextMarks("拿单对约拿单说，拿单", null, people, seen, (s) => s)!;
    expect(first.map((m) => [m.start, m.thumb, Boolean(m.quiet)])).toEqual([[0, "t.webp", false], [8, "", true]]);
    const next = addPersonTextMarks("先知拿单来了", null, people, seen, (s) => s)!;
    expect(next[0]).toMatchObject({ start: 2, end: 4, thumb: "", quiet: true });
    expect(addPersonTextMarks("没有人名", null, people, seen, (s) => s)).toBeNull();
  });
});

describe("地名和人名一起标", () => {
  it("地名带 place 标记；同一个地方第二次出现不带小图；人名在前的先占位", async () => {
    const { addPersonTextMarks } = await import("@/lib/read/read-illustrations");
    const list = [
      { id: "p:paul", pattern: "保罗", thumb: "p.webp", label: "保罗" },
      { id: "s:ap_philippi", pattern: "(?<!该撒利亚)腓立比", thumb: "s.webp", label: "腓立比", place: true },
    ];
    const marks = addPersonTextMarks("保罗到了腓立比，腓立比是头一个城；该撒利亚腓立比不算", null, list, new Set(), (s) => s)!;
    expect(marks.map((m) => [m.id, m.start, Boolean(m.place), Boolean(m.quiet)])).toEqual([
      ["p:paul", 0, false, false],
      ["s:ap_philippi", 4, true, false],
      ["s:ap_philippi", 8, true, true],
    ]);
  });
});

describe("路线小图的海岸线", () => {
  it("差值解回经纬度，并带外框", async () => {
    const { unpackCoast } = await import("./read-illustrations");
    const [line] = unpackCoast({ q: 500, lines: [[17500, 16000, 500, -250, -1000, 500]] });
    expect(line!.pts).toEqual([
      [35, 32],
      [36, 31.5],
      [34, 32.5],
    ]);
    expect(line!.box).toEqual([34, 31.5, 36, 32.5]);
  });

  it("数据只在圣经地域内，体积不超过 75KB，不带国界和现代名称", async () => {
    const file = (await import("@/data/read-illustration-coast.json")).default as { source: string; q: number; lines: number[][]; rivers: number[][] };
    expect(file.rivers.length).toBeGreaterThan(3);
    expect(file.source).toMatch(/Natural Earth/);
    expect(JSON.stringify(file).length).toBeLessThan(75_000);
    expect(JSON.stringify(file)).not.toMatch(/Jordan|Nile|Euphrates|Tigris/);
    const { unpackCoast } = await import("./read-illustrations");
    for (const line of unpackCoast(file)) {
      expect(line.box[0]).toBeGreaterThan(0);
      expect(line.box[2]).toBeLessThan(62);
      expect(line.box[1]).toBeGreaterThan(5);
      expect(line.box[3]).toBeLessThan(52);
    }
  });
});
