import { createVerseIconMarks } from "@/lib/read/read-verse-icon-marks";

/**
 * 读经页「异端辨识」小图标：经文出现在某张对照卡里时，在该节末尾放一个小图标，点开看卡。
 * 索引 data/heresy-card-index.json 由 tools/gen-heresy-cards.mjs 生成，单一来源。做法见 read-verse-icon-marks.ts。
 */
export const HERESY_MARK_PREFIX = "hx:";
/** 一章最多放几个图标 */
export const HERESY_MAX_MARKS_PER_CHAPTER = 4;

const marks = createVerseIconMarks({
  prefix: HERESY_MARK_PREFIX,
  cap: HERESY_MAX_MARKS_PER_CHAPTER,
  flag: "heresy",
  loadIndex: () => import("@/data/heresy-card-index.json"),
});

export const useHeresyRows = marks.useRows;
export const heresyIdsForVerse = marks.idsForVerse;
export const heresyMarkVerses = marks.markVerses;
export const heresyMarkFor = marks.markFor;
export const useHeresyVerseMarks = marks.useVerseMarks;
