import {
  normalizeTripleLoopReadingState,
  pickFurtherTripleLoopPointer,
  type TripleLoopReadingState,
  type TripleLoopTrack,
} from "@/lib/bible/reading-plans/triple-loop-reading";
import { normalizeTripleLoopChaptersReadKeys } from "@/lib/bible/reading-plans/triple-loop-chapters-read";

export function mergeTripleLoopReadingState(a: unknown, b: unknown): TripleLoopReadingState {
  const left = normalizeTripleLoopReadingState(
    a && typeof a === "object" ? (a as Partial<TripleLoopReadingState>) : null,
  );
  const right = normalizeTripleLoopReadingState(
    b && typeof b === "object" ? (b as Partial<TripleLoopReadingState>) : null,
  );
  const keysLeft = normalizeTripleLoopChaptersReadKeys(left.chaptersReadKeys);
  const keysRight = normalizeTripleLoopChaptersReadKeys(right.chaptersReadKeys);
  const mergedKeys = {
    ot: [...new Set([...keysLeft.ot, ...keysRight.ot])].sort(),
    nt: [...new Set([...keysLeft.nt, ...keysRight.nt])].sort(),
    wisdom: [...new Set([...keysLeft.wisdom, ...keysRight.wisdom])].sort(),
  };
  const tracks: TripleLoopTrack[] = ["ot", "nt", "wisdom"];
  const mergedPointers = Object.fromEntries(
    tracks.map((track) => [track, pickFurtherTripleLoopPointer(track, left[track], right[track])]),
  ) as Pick<TripleLoopReadingState, TripleLoopTrack>;
  const startedAt =
    left.startedAt && right.startedAt
      ? left.startedAt <= right.startedAt
        ? left.startedAt
        : right.startedAt
      : left.startedAt ?? right.startedAt;
  // 箴言按日期算，存的只是缓存；哪边带了就留哪边。
  const proverbs =
    (b && typeof b === "object" && (b as Partial<TripleLoopReadingState>).proverbs) ? right.proverbs : left.proverbs;
  return normalizeTripleLoopReadingState({
    ...mergedPointers,
    proverbs,
    chaptersReadKeys: mergedKeys,
    startedAt,
  });
}
