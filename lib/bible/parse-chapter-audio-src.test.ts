import { describe, expect, it } from "vitest";
import { tryParseCuvChapterAudioEffectiveSrc } from "./parse-cuv-chapter-audio-src";
import { resolveChapterAudioPlayableSrcSync } from "./read-chapter-audio";
import { scriptureBooks } from "./scripture-books";

describe("播放器认得出每个译本的每一章（认不出就不能暂停、不接下一章）", () => {
  it.each(["cuv-simp", "web-en", "kjv", "blm-es"])("%s 全部章节", (translationId) => {
    const bad: string[] = [];
    for (const b of scriptureBooks) {
      for (let chapter = 1; chapter <= b.chapters; chapter += 1) {
        const r = resolveChapterAudioPlayableSrcSync({ translationId, bookId: b.bookId, chapter });
        if (!r?.ok) continue;
        const p = tryParseCuvChapterAudioEffectiveSrc(r.src);
        const sameTranslation = translationId === "cuv-simp" || p?.audioTranslationId === translationId;
        if (p?.bookId !== b.bookId || p.chapter !== chapter || !sameTranslation) bad.push(r.src);
      }
    }
    expect(bad).toEqual([]);
  });

  it.each([
    ["John%205", "JHN", 5],
    ["1%20John%202", "1JN", 2],
    ["Jude%201", "JUD", 1],
    ["Psalms%20119", "PSA", 119],
    ["Song%20of%20Solomon%203", "SNG", 3],
  ])("ESV %s", (file, bookId, chapter) => {
    expect(tryParseCuvChapterAudioEffectiveSrc(`https://audio.esv.org/hw/${file}.mp3`)).toMatchObject({
      bookId,
      chapter,
      audioTranslationId: "esv",
    });
  });
});
