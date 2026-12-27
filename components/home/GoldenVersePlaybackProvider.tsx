"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useHomePrayerVerseFeedContext } from "@/components/home/HomePrayerVerseFeedContext";
import { useNatureGoldenVerseAudioControl } from "@/hooks/useNatureGoldenVerseAudioControl";

type GoldenVersePlaybackValue = Omit<
  ReturnType<typeof useNatureGoldenVerseAudioControl>,
  "audioRef" | "src"
>;

const GoldenVersePlaybackContext = createContext<GoldenVersePlaybackValue | null>(null);

export function useGoldenVersePlayback(): GoldenVersePlaybackValue {
  const ctx = useContext(GoldenVersePlaybackContext);
  if (!ctx) throw new Error("useGoldenVersePlayback must be used within GoldenVersePlaybackProvider");
  return ctx;
}

/** 壳外也会用到的组件（音乐页、地图舞台）：没有金句播放器时返回 null */
export function useOptionalGoldenVersePlayback(): GoldenVersePlaybackValue | null {
  return useContext(GoldenVersePlaybackContext);
}

/**
 * 首页金句朗读的播放器，挂在壳上、不跟首页一起卸载：开着朗读切到地图、读经、探索都接着放，
 * 回首页再点一下「朗读」停。以前 `<audio>` 在首页底区里，离开首页就被一起拆掉。
 */
export function GoldenVersePlaybackProvider({ children }: { children: ReactNode }) {
  const { verseKeys, activeIndex } = useHomePrayerVerseFeedContext();
  const {
    audioRef,
    src,
    active,
    audible,
    preparing,
    toggle,
    pauseVerseTransport,
    resumeVerseTransport,
    duckShellMusic,
  } = useNatureGoldenVerseAudioControl(verseKeys?.[activeIndex] ?? null);
  const value = useMemo(
    () => ({ active, audible, preparing, toggle, pauseVerseTransport, resumeVerseTransport, duckShellMusic }),
    [active, audible, preparing, toggle, pauseVerseTransport, resumeVerseTransport, duckShellMusic],
  );
  return (
    <GoldenVersePlaybackContext.Provider value={value}>
      {children}
      {/* data-keep-playing：两节之间停几秒时播放器是「放完」状态，靠它告诉静默更新别在这时重载页面 */}
      <audio
        ref={audioRef}
        src={src ?? undefined}
        data-keep-playing={active ? "1" : undefined}
        className="hidden"
        playsInline
        preload="metadata"
        aria-hidden
      />
    </GoldenVersePlaybackContext.Provider>
  );
}
