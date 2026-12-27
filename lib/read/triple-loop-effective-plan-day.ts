import {
  normalizeTripleLoopReadingState,
  tripleLoopTrackAheadDays,
  type TripleLoopReadingState,
  type TripleLoopTrack,
} from "@/lib/bible/reading-plans/triple-loop-reading";
import { getReadingPlanDaySinceEpoch } from "@/lib/read/reading-plan-epoch";

/**
 * 存档指针整体比日历超前几天（另一台设备「读下一天」后指针先同步过来、prefs 还没到时用）。
 * 取各轨超前天数的最小值；按循环取模算，跨过循环尾也对。
 * 箴言按日期排，不参与；书不在该轨里的（旧版存档的智慧书指针）跳过。
 */
export function inferTripleLoopAheadDays(
  raw: Partial<TripleLoopReadingState> | null | undefined,
  now = new Date(),
): number {
  const state = normalizeTripleLoopReadingState(raw);
  const calendarDay = getReadingPlanDaySinceEpoch(now);
  const tracks: TripleLoopTrack[] = ["ot", "nt", "wisdom"];
  let min: number | null = null;
  for (const track of tracks) {
    const pointer = raw?.[track] ? state[track] : null;
    if (!pointer) continue;
    if (track === "wisdom" && raw?.wisdom?.bookId !== "PSA") continue;
    const ahead = tripleLoopTrackAheadDays(track, pointer, calendarDay);
    if (ahead == null) return 0;
    min = min == null ? ahead : Math.min(min, ahead);
  }
  return min ?? 0;
}
