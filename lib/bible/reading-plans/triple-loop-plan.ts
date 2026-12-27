import {
  formatTripleLoopReadingLineVerbose,
  normalizeTripleLoopReadingState,
  tripleLoopTrackTitle,
  type TripleLoopReadingState,
} from "@/lib/bible/reading-plans/triple-loop-reading";
import { TRIPLE_LOOP_BOOK_CHAPTER_TOTALS, TRIPLE_LOOP_TRACK_CHAPTER_TOTALS } from "@/lib/bible/reading-plans/triple-loop-track-progress";
import type { ReadingPlanDay, ReadingPlanRange, ReadingPlanRegistryEntry } from "@/lib/bible/reading-plans/types";

export const TRIPLE_LOOP_PLAN_ID = "triple-loop";

/** 探索 · 读经计划思考文章（与本计划配套） */
export const TRIPLE_LOOP_EXPLORE_ARTICLE_SLUG = "article_1778108127353_fzymbc";

export const TRIPLE_LOOP_PLAN_DAY_COUNT = 1;

export function isTripleLoopPlanId(planId: string): boolean {
  return planId.trim() === TRIPLE_LOOP_PLAN_ID;
}

export function getTripleLoopRegistryEntry(): ReadingPlanRegistryEntry {
  return {
    planId: TRIPLE_LOOP_PLAN_ID,
    name: "轻松循环读经计划",
    abbreviation: "3-track",
    description: "每天新约一章、诗篇一篇、箴言一章、旧约一章，各自循环；不按日历补读。",
    sourceUrl: "selah:triple-loop",
    bundlePath: "",
    dayCount: TRIPLE_LOOP_PLAN_DAY_COUNT,
    maxReadingsPerDay: 4,
    listPriority: -20,
  };
}

/** 圣经首页今日读经展示顺序：新约 → 诗篇 → 箴言 → 旧约 */
type TripleLoopSlot = "nt" | "psalm" | "proverbs" | "ot";
const SLOTS: TripleLoopSlot[] = ["nt", "psalm", "proverbs", "ot"];

const SLOT_TITLE: Record<TripleLoopSlot, string> = {
  nt: tripleLoopTrackTitle("nt"),
  psalm: "诗篇",
  proverbs: "箴言",
  ot: tripleLoopTrackTitle("ot"),
};

export function buildTripleLoopReadingPlanDay(
  rawState?: Partial<TripleLoopReadingState> | null,
): ReadingPlanDay {
  const state = normalizeTripleLoopReadingState(rawState);
  const readings: ReadingPlanRange[] = SLOTS.map((slot) => {
    const ptr = slot === "psalm" ? state.wisdom : slot === "proverbs" ? state.proverbs : state[slot];
    const label = `${SLOT_TITLE[slot]}：${formatTripleLoopReadingLineVerbose(ptr.bookId, ptr.chapter)}`;
    return {
      bookId: ptr.bookId,
      startChapter: ptr.chapter,
      endChapter: ptr.chapter,
      label,
      planChapterTotal:
        slot === "psalm" || slot === "proverbs"
          ? TRIPLE_LOOP_BOOK_CHAPTER_TOTALS[ptr.bookId] ?? 1
          : TRIPLE_LOOP_TRACK_CHAPTER_TOTALS[slot],
    };
  });
  return { dayIndex: 0, readings };
}
