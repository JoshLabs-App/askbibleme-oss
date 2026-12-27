import { createVerseIconMarks } from "@/lib/read/read-verse-icon-marks";

/**
 * 读经页「神学辨正」小图标：读到辨正页用过的经文时，在该节末尾放一个小图标，点开看对应条目。
 * 索引 data/doctrine-verse-index.json 由 tools/gen-doctrine-verses.mjs 从辨正页数据（lib/bible/book-guide/doctrine.ts）生成，单一来源，不手抄。
 * 做法见 read-verse-icon-marks.ts。
 */
export const DOCTRINE_MARK_PREFIX = "dx:";
/** 一章最多放几个图标，多了只留最靠前的 */
export const DOCTRINE_MAX_MARKS_PER_CHAPTER = 4;

export type DoctrineIndexRow = [start: number, end: number, id: string];

const marks = createVerseIconMarks({
  prefix: DOCTRINE_MARK_PREFIX,
  cap: DOCTRINE_MAX_MARKS_PER_CHAPTER,
  flag: "doctrine",
  loadIndex: () => import("@/data/doctrine-verse-index.json"),
});

export const useDoctrineRows = marks.useRows;
export const doctrineIdsForVerse = marks.idsForVerse;
export const doctrineMarkVerses = marks.markVerses;
export const doctrineMarkFor = marks.markFor;
export const useDoctrineVerseMarks = marks.useVerseMarks;
