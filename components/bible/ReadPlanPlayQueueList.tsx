"use client";

import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { IconPause, IconPlay } from "@/components/ui/MediaPlaybackIcons";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { shellTabMaterialIcon } from "@/lib/shell/shell-chrome-icons";

export type PlanPlayQueueItem = { bookId: string; chapter: number; title: string };

function pick(zh: string, en: string, locale: AppLocale): string {
  if (locale === "en") return en;
  if (locale === "zh-TW") return toZhTwText(zh);
  return zh;
}

/**
 * 今日同行「今日读经」列表：每行两个按钮各管各的（JOSHUA 2026-12-13）——
 * 播放键（点整行也一样）原地播这一章，不离开本页；圣经键打开这一章的经文。
 */
export function ReadPlanPlayQueueList({
  queue,
  activeIndex,
  playing,
  preparing,
  locale,
  onPlay,
  onPause,
  onRead,
}: {
  queue: PlanPlayQueueItem[];
  activeIndex: number;
  playing: boolean;
  preparing: boolean;
  locale: AppLocale;
  onPlay: (index: number) => void;
  onPause: () => void;
  onRead: (index: number) => void;
}) {
  return (
    <ul className="read-plan-play-screen__list space-y-1.5">
      {queue.map((item, index) => {
        const active = activeIndex === index;
        const rowPlaying = active && playing;
        const rowPreparing = active && preparing && !playing;
        const toggle = () => (rowPlaying ? onPause() : onPlay(index));
        const status = rowPlaying
          ? pick("正在播放", "Playing", locale)
          : rowPreparing
            ? pick("正在准备…", "Preparing…", locale)
            : null;
        return (
          <li key={`${item.bookId}:${item.chapter}:${index}`}>
            <div
              className={[
                "flex items-center gap-2 rounded-2xl border py-1.5 pl-3.5 pr-2 transition",
                active
                  ? "border-ab-amber-600/45 bg-[var(--ab-surface-elevated)] shadow-sm"
                  : "border-[var(--ab-line-card)] bg-[color-mix(in_srgb,var(--ab-surface-elevated)_80%,transparent)] hover:bg-[var(--ab-surface-elevated)]",
              ].join(" ")}
            >
              <button
                type="button"
                onClick={toggle}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left"
              >
                <span
                  className={[
                    "w-6 shrink-0 text-[12.5px] tabular-nums",
                    active
                      ? "font-bold text-[var(--ab-accent-ink)]"
                      : "text-[var(--ab-ink-tertiary)]",
                  ].join(" ")}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-[16px] font-semibold text-[var(--ab-ink)]">
                    {item.title}
                  </span>
                  {status ? (
                    <span className="block text-[12px] font-medium text-[var(--ab-accent-ink)]">{status}</span>
                  ) : null}
                </span>
              </button>

              <button
                type="button"
                aria-label={pick(`打开${item.title}经文`, `Read ${item.title}`, locale)}
                title={pick("看经文", "Read", locale)}
                onClick={() => onRead(index)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--ab-line-card)] bg-transparent text-[var(--ab-ink-tertiary)] transition hover:bg-[var(--ab-surface-sunken)] active:scale-95"
              >
                <ShellMaterialIcon name={shellTabMaterialIcon("read")} size={19} />
              </button>

              <button
                type="button"
                aria-label={
                  rowPlaying
                    ? pick(`暂停${item.title}`, `Pause ${item.title}`, locale)
                    : pick(`播放${item.title}`, `Play ${item.title}`, locale)
                }
                aria-pressed={rowPlaying}
                onClick={toggle}
                className={[
                  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:scale-95",
                  rowPlaying || rowPreparing
                    ? "border-[var(--ab-c-amber-800)] bg-[var(--ab-c-amber-800)] text-ab-paper-50"
                    : "border-[var(--ab-line-card)] bg-[var(--ab-surface-sunken)] text-[var(--ab-ink-secondary)] hover:bg-[var(--ab-surface-sunken)]",
                ].join(" ")}
              >
                {rowPlaying ? (
                  <IconPause className="h-4 w-4" />
                ) : rowPreparing ? (
                  <span
                    aria-hidden
                    className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                ) : (
                  <IconPlay className="h-4 w-4 translate-x-[0.5px]" />
                )}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
