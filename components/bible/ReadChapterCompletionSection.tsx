"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ShellMaterialCommunityIcon } from "@/components/shell/ShellMaterialCommunityIcon";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { noteChapterOpened } from "@/lib/achievements/achievement-store-web";
import {
  isReadChapterCompleted,
  markReadChapterCompleted,
} from "@/lib/read/read-chapter-completion";
import { markTodayReadingChapterVisit } from "@/lib/read/today-reading-done";

type Props = {
  bookId: string;
  chapter: number;
};

export function ReadChapterCompletionSection({ bookId, chapter }: Props) {
  const { locale } = useLocale();
  const { playing, effectiveSrc, getPlaybackProgress, subscribePlaybackProgress } = useMusicShellPlayback();
  const [completed, setCompleted] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const markedRef = useRef(false);
  const scrollIntentRef = useRef(false);

  useEffect(() => {
    markedRef.current = false;
    scrollIntentRef.current = false;
    setCompleted(isReadChapterCompleted(bookId, chapter));
    if (isReadChapterCompleted(bookId, chapter)) markedRef.current = true;
    // 成就账本：翻开一章（读没读完都算，用来发「初次翻开」和当天首次打开的 XP）
    noteChapterOpened(bookId, chapter);
  }, [bookId, chapter]);

  const markChapterDone = useCallback(() => {
    if (markedRef.current) return;
    markedRef.current = true;
    setCompleted(true);
    markReadChapterCompleted(bookId, chapter);
    void markTodayReadingChapterVisit(bookId, chapter);
  }, [bookId, chapter]);

  useEffect(() => {
    if (completed) return;

    const onScroll = () => {
      const el = sentinelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (window.scrollY > 12) scrollIntentRef.current = true;
      if (!scrollIntentRef.current) return;
      if (rect.top <= window.innerHeight + 48) {
        markChapterDone();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [completed, markChapterDone]);

  useEffect(() => {
    if (completed || !playing) return;
    const parsed = tryParseCuvChapterAudioEffectiveSrc(effectiveSrc);
    if (!parsed || parsed.bookId !== bookId || parsed.chapter !== chapter) return;
    const checkDone = (sec: number, dur: number) => {
      if (dur > 0 && sec >= Math.max(0, dur - 1.2)) {
        markChapterDone();
      }
    };
    const initial = getPlaybackProgress();
    checkDone(initial.currentSec, initial.durationSec);
    return subscribePlaybackProgress((progress) => checkDone(progress.currentSec, progress.durationSec));
  }, [completed, playing, effectiveSrc, bookId, chapter, markChapterDone, getPlaybackProgress, subscribePlaybackProgress]);

  const isEnglish = locale === "en";
  const completedLabel = isEnglish ? "Completed" : locale === "zh-TW" ? toZhTwText("已完成读经") : "已完成读经";

  return (
    <div className="read-chapter-completion-section">
      {completed ? (
        <div className="mx-auto mt-8 flex max-w-[360px] items-center justify-center gap-2 text-[var(--ab-status-ok)]">
          <span aria-hidden className="inline-flex">
            <ShellMaterialCommunityIcon name="check-circle" size={20} color="currentColor" />
          </span>
          <span className="text-[15px] font-semibold tracking-[0.02em]">{completedLabel}</span>
        </div>
      ) : null}
      <div ref={sentinelRef} className="pointer-events-none h-px w-full" aria-hidden />
    </div>
  );
}
