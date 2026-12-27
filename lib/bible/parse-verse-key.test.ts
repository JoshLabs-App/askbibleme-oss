import { describe, expect, it } from "vitest";
import { parseVerseKey } from "./parse-verse-key";

describe("parseVerseKey", () => {
  it("reads single verses and same-chapter ranges", () => {
    expect(parseVerseKey("PRO.3.5")).toEqual({ bookId: "PRO", chapter: 3, verse: 5, verseEnd: 5 });
    expect(parseVerseKey("PRO.3.5-PRO.3.6")).toEqual({ bookId: "PRO", chapter: 3, verse: 5, verseEnd: 6 });
  });

  it("falls back to the first verse when the end is in another chapter", () => {
    expect(parseVerseKey("GEN.1.31-GEN.2.3")?.verseEnd).toBe(31);
  });
});
