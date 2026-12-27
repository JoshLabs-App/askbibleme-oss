import { useEffect, useRef, type RefObject } from "react";
import { tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { audioUrlEquals } from "@/lib/music/shell-playback-types";
import { flushTodayPlanScriptureResume } from "@/lib/read/flush-today-plan-scripture-resume";
import { readPlanFlowActive } from "@/lib/read/plan-flow-session";

const FLUSH_INTERVAL_MS = 4000;

type Args = {
  audioRef: RefObject<HTMLAudioElement | null>;
  playing: boolean;
  effectiveSrc: string;
};

/**
 * 今日 planFlow 经文：定期与切后台时持久化播放位置（对齐 App）。
 * 秒数直接问播放器：界面上的秒数在后台会停住，刚换章时还是上一章的。
 */
export function useTodayPlanScriptureResumePersistence({ audioRef, playing, effectiveSrc }: Args): void {
  const effectiveSrcRef = useRef(effectiveSrc);
  effectiveSrcRef.current = effectiveSrc;

  useEffect(() => {
    const flush = () => {
      const a = audioRef.current;
      const src = effectiveSrcRef.current.trim();
      if (!a || !readPlanFlowActive() || !audioUrlEquals(a, src)) return;
      const parsed = tryParseCuvChapterAudioEffectiveSrc(src);
      // 还没拿到时长 = 续播点还没跳过去，这时写会把它盖成 0
      if (!parsed || !(a.duration > 0)) return;
      flushTodayPlanScriptureResume({
        bookId: parsed.bookId,
        chapter: parsed.chapter,
        positionSec: a.currentTime,
        durationSec: a.duration,
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (playing) flush();
    const timer = playing ? setInterval(flush, FLUSH_INTERVAL_MS) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
    };
  }, [audioRef, effectiveSrc, playing]);
}
