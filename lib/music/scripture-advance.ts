import { indexInReadingPlanQueue, type ReadingPlanChapterRef } from "@/lib/read/reading-plan-chapter-queue";
import { isPlanPlayScreenPath } from "@/lib/read/read-plan-play-route";

type ChapterRef = { bookId: string; chapter: number };

export function isPanoramaRoutePath(p: string): boolean {
  const clean = (p.replace(/\/$/, "") || "/").replace(/^\/+/, "/");
  return clean === "/panorama" || clean.startsWith("/panorama/") || clean === "/journey";
}

/**
 * 一章放完自动接下一章时，页面怎么跟：
 * - 正看着刚放完的这一章：翻到下一章；
 * - 地图页：通知地图换章；
 * - 其它页面（首页、探索、今日同行、正在看别的章）：只换声音，不把人拽走。
 */
export function scriptureAdvanceFollow(pathname: string, ended: ChapterRef): "navigate" | "panorama" | "stay" {
  if (isPanoramaRoutePath(pathname)) return "panorama";
  if (isPlanPlayScreenPath(pathname)) return "stay";
  const m = pathname.match(/^\/(?:(?:zh-TW|en)\/)?read\/([A-Za-z0-9]{2,8})\/(\d+)\/?$/);
  return m && m[1]!.toUpperCase() === ended.bookId && Number(m[2]) === ended.chapter ? "navigate" : "stay";
}

/**
 * 今日计划连播时按「上一章 / 下一章」：沿计划队列走，不跳到计划外的下一章。
 * 返回 undefined = 不在队列里，按圣经顺序走；null = 已是队列第一章，不动。
 */
export function neighborInPlanQueue(
  queue: readonly ReadingPlanChapterRef[] | null | undefined,
  current: ChapterRef,
  dir: 1 | -1,
): ChapterRef | null | undefined {
  if (!queue || queue.length <= 1) return undefined;
  const idx = indexInReadingPlanQueue(queue, current.bookId, current.chapter);
  if (idx < 0) return undefined;
  if (dir === 1) return queue[(idx + 1) % queue.length] ?? null;
  return idx > 0 ? (queue[idx - 1] ?? null) : null;
}
