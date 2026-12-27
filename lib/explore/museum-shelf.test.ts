import { describe, expect, it } from "vitest";
import { museumPageHref, parseMuseumShelf, rotateByDay } from "@/lib/explore/museum-shelf";

const row = { total: 2, items: [{ name: "大卫", sub: "3 件文物", image: "/museum-thumbs/people/david.webp", open: "person:1sam:david" }] };

describe("museum shelf", () => {
  it("缺一行、空行或图片不是站内路径就整块不用", () => {
    expect(parseMuseumShelf({ people: row, cards: row, scenes: row })).not.toBeNull();
    expect(parseMuseumShelf({ people: row, cards: row })).toBeNull();
    expect(parseMuseumShelf({ people: row, cards: row, scenes: { total: 0, items: [] } })).toBeNull();
    expect(parseMuseumShelf({ people: row, cards: row, scenes: { ...row, items: [{ ...row.items[0], image: "https://x.com/a.png" }] } })).toBeNull();
    expect(parseMuseumShelf(null)).toBeNull();
  });
  it("每天换一件打头，内容不增不减", () => {
    expect(rotateByDay([1, 2, 3], 4)).toEqual([2, 3, 1]);
    expect(rotateByDay([1, 2, 3], 3)).toEqual([1, 2, 3]);
    expect(rotateByDay([], 3)).toEqual([]);
  });
  it("打开方式编码进网址", () => {
    expect(museumPageHref("card:jerusalem:a b")).toBe("/explore/museum?open=card%3Ajerusalem%3Aa%20b");
    expect(museumPageHref()).toBe("/explore/museum");
  });
});
