import { describe, expect, it } from "vitest";
import cuv from "@/data/bible/uploads/cuv-simp.json";
import index from "@/data/read-word-notes.json";
import cardFile from "@/data/read-word-note-cards.json";
import type { ReadIllustrationTextMark } from "@/lib/read/read-illustrations";
import { resolveWordNoteMarks, type ReadWordNotesIndex, type ReadWordNoteCardFile } from "@/lib/read/read-word-notes";

const idx = index as unknown as ReadWordNotesIndex;
const cards = (cardFile as unknown as ReadWordNoteCardFile).cards;
const books = (cuv as unknown as { books: Record<string, Record<string, Record<string, string>>> }).books;

const JHN_12_5 = "说：「这香膏为甚么不卖三十两银子周济穷人呢？」";

describe("resolveWordNoteMarks", () => {
  const tiny: ReadWordNotesIndex = { v: 1, list: ["m-liang"], books: { JHN: { 12: [[5, 0, "三十两银子", 0]] } } };
  it("把词条落到字上，id 带 wn: 前缀", () => {
    const marks = resolveWordNoteMarks(JHN_12_5, 5, tiny.books.JHN![12]!, tiny, null, (s) => s);
    expect(marks).toHaveLength(1);
    expect(JHN_12_5.slice(marks![0]!.start, marks![0]!.end)).toBe("三十两银子");
    expect(marks![0]).toMatchObject({ id: "wn:m-liang", note: true });
  });
  it("和已有标记（人名地名）重叠就不标", () => {
    const existing: ReadIllustrationTextMark[] = [{ id: "p:x", start: 8, end: 12, thumb: "", label: "x" }];
    const marks = resolveWordNoteMarks(JHN_12_5, 5, tiny.books.JHN![12]!, tiny, existing, (s) => s);
    expect(marks).toHaveLength(1);
    expect(marks![0]!.id).toBe("p:x");
  });
  it("繁体用转换兜底", () => {
    const tw = "說：「這香膏為甚麼不賣三十兩銀子周濟窮人呢？」";
    const toTw = (s: string) => s.replace("两", "兩").replace("银", "銀");
    const marks = resolveWordNoteMarks(tw, 5, tiny.books.JHN![12]!, tiny, null, toTw);
    expect(marks).toHaveLength(1);
  });
});

describe("词条数据（data/read-word-notes*.json）", () => {
  it("每个索引行的字真的在那一节里，每条都有卡片", () => {
    let n = 0;
    for (const [book, chapters] of Object.entries(idx.books)) {
      for (const [ch, rows] of Object.entries(chapters)) {
        for (const [v, w, token, occ] of rows) {
          const text = books[book]?.[ch]?.[String(v)];
          expect(text, `${book} ${ch}:${v}`).toBeTruthy();
          let seen = -1;
          for (let p = text!.indexOf(token); p >= 0; p = text!.indexOf(token, p + 1)) seen += 1;
          expect(seen >= occ, `${book} ${ch}:${v} ${token}`).toBe(true);
          expect(cards[idx.list[w]!], idx.list[w]).toBeTruthy();
          n += 1;
        }
      }
    }
    expect(n).toBeGreaterThan(2000);
  });
  it("每张卡：一句话 + 现代理解 80 字内，有依据和出处，出处经文存在", () => {
    for (const [id, c] of Object.entries(cards)) {
      expect(c.g.length + c.m.length, id).toBeLessThanOrEqual(80);
      expect(c.b.length, id).toBeGreaterThan(0);
      expect(c.r.length, id).toBeGreaterThan(0);
      for (const ref of c.r) {
        const [b, ch, v] = ref.split(".");
        expect(books[b!]?.[ch!]?.[v!], `${id} ${ref}`).toBeTruthy();
      }
      if (c.i) {
        expect(c.i.credit && c.i.source && c.i.cap, `${id} 配图缺来源`).toBeTruthy();
        expect(["实拍照片", "考古资料", "模型 / 复制品照片"]).toContain(c.i.kind);
      }
    }
  });
});
