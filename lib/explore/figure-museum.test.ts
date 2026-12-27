import { describe, expect, it } from "vitest";
import {
  MUSEUM_FIGURE_SLUG,
  mergeMuseumPeople,
  museumPersonBookId,
  museumPersonOfFigure,
  parseMuseumPeople,
  shelfPersonHref,
  type MuseumPerson,
} from "@/lib/explore/figure-museum";
import { readLegacyFiguresTimelineBookRows } from "@/lib/read-legacy-figures-timeline";

const rows = readLegacyFiguresTimelineBookRows();
const namesIn = (bookId: string) => rows.find((r) => r.bookId === bookId)!.figures.map((f) => f.displayNameZh);
const person = (id: string, nameZh: string, key: string): MuseumPerson => ({ id, nameZh, keys: [key], cards: [] });
const people = [person("david", "大卫", "1sam:david"), person("newcomer", "新来的人", "1kgs:newcomer"), person("joseph_nazareth", "拿撒勒人约瑟", "matt:joseph_gospel")];

describe("圣经人物库合并", () => {
  it("对照表里的每个人本仓都真有，且一人只对一页", () => {
    const slugs = new Set(rows.flatMap((r) => r.figures.map((f) => f.slug)));
    expect(Object.values(MUSEUM_FIGURE_SLUG).filter((s) => !slugs.has(s))).toEqual([]);
    expect(new Set(Object.values(MUSEUM_FIGURE_SLUG)).size).toBe(Object.keys(MUSEUM_FIGURE_SLUG).length);
  });
  it("两边都有的只出现一次并带头像；只有博物馆有的补进首次出现的书卷", () => {
    const merged = mergeMuseumPeople(rows, people, true);
    const book = (id: string) => merged.find((r) => r.bookId === id)!.figures;
    expect(book("1SA").filter((f) => f.displayNameZh === "大卫")).toHaveLength(1);
    expect(book("1SA").find((f) => f.displayNameZh === "大卫")!.portrait).toMatch(/people\/david\.webp$/);
    expect(book("1KI").find((f) => f.displayNameZh === "新来的人")!.museumHref).toBe("/explore/museum?open=person%3A1kgs%3Anewcomer");
    expect(book("MAT").find((f) => f.displayNameZh === "福音·约瑟")!.portrait).toBeTruthy();
    expect(book("GEN").find((f) => f.displayNameZh === "创世·约瑟")!.portrait).toBeUndefined();
  });
  it("英文界面不补中文人物；没取到博物馆数据时原样", () => {
    const count = (r: { figures: unknown[] }[]) => r.reduce((n, x) => n + x.figures.length, 0);
    expect(count(mergeMuseumPeople(rows, people, false))).toBe(count(rows));
    expect(count(mergeMuseumPeople(rows, null, true))).toBe(count(rows));
  });
  it("书卷编号、查人、货架跳转", () => {
    expect([person("a", "a", "2chr:a"), person("a", "a", "gen:a"), person("a", "a", "acts:a")].map(museumPersonBookId)).toEqual(["2CH", "GEN", "ACT"]);
    expect(museumPersonOfFigure(people, "david")?.id).toBe("david");
    const tile = (id: string) => ({ name: "", sub: "", image: `/museum-thumbs/people/${id}.webp`, open: `person:x:${id}` });
    expect(shelfPersonHref(tile("david"))).toBe("/explore/figures/david");
    expect(shelfPersonHref(tile("newcomer"))).toBe("/explore/museum?open=person%3Ax%3Anewcomer");
    expect(parseMuseumPeople({ people: [{ id: "../x" }] })).toBeNull();
  });
  it("书卷简称不误认：书≠约书亚记，传≠传道书，引旧约不算在旧约出现", () => {
    expect(namesIn("JOS")).toEqual(["约书亚", "喇合", "迦勒"]);
    expect(namesIn("ECC")).toEqual(["所罗门"]);
    expect(namesIn("ISA")).toEqual(["以赛亚", "亚哈斯", "舍伯那", "西拿基立", "希西家"]);
  });
});
