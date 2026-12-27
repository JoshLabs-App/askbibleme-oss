import { describe, expect, it } from "vitest";
import {
  formatScriptureSelectionClipboard,
  formatSelectedVerseNumbers,
  formatSelectedVersesReference,
} from "./format-scripture-selection-clipboard";

describe("formatSelectedVerseNumbers", () => {
  it("连续节压成区间，不连续用分隔符", () => {
    expect(
      formatSelectedVerseNumbers([
        { verse: 19, text: "c" },
        { verse: 16, text: "a" },
        { verse: 17, text: "b" },
      ]),
    ).toBe("16-17, 19");
  });

  it("合并节并入区间", () => {
    expect(
      formatSelectedVerseNumbers(
        [
          { verse: 1, verseEnd: 2, text: "a" },
          { verse: 3, text: "b" },
          { verse: 5, text: "c" },
        ],
        "，",
      ),
    ).toBe("1-3，5");
  });
});

describe("formatScriptureSelectionClipboard", () => {
  it("单节：出处一行 + 经文", () => {
    expect(
      formatScriptureSelectionClipboard({
        bookName: "约翰福音",
        chapter: 3,
        rows: [{ verse: 16, text: " 神爱世人 " }],
        translationName: "和合本",
        cjk: true,
      }),
    ).toBe("约翰福音 3:16（和合本）\n神爱世人");
  });

  it("多节：每行带节号", () => {
    expect(
      formatScriptureSelectionClipboard({
        bookName: "John",
        chapter: 3,
        rows: [
          { verse: 17, text: "For God sent not" },
          { verse: 16, text: "For God so loved" },
        ],
        translationName: "KJV",
      }),
    ).toBe("John 3:16-17 (KJV)\n16 For God so loved\n17 For God sent not");
  });

  it("出处", () => {
    expect(
      formatSelectedVersesReference({ bookName: "诗篇", chapter: 23, rows: [{ verse: 1, text: "x" }] }),
    ).toBe("诗篇 23:1");
  });

  it("没有经文时返回空串", () => {
    expect(formatScriptureSelectionClipboard({ bookName: "a", chapter: 1, rows: [] })).toBe("");
  });
});
