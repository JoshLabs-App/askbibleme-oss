import { useEffect, type RefObject } from "react";
import { parseStoryFile } from "@/lib/story-bible/story-catalog";
import { noteStoryListen, takeStorySeek } from "@/lib/story-bible/story-progress";

const SAVE_EVERY_MS = 5000;

/** 挂在全 App 那一个播放核上（D-533）：故事版在播时记下听到哪，起播时跳回上次的地方 */
export function useStoryListenTracker(audioRef: RefObject<HTMLAudioElement | null>) {
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    let savedAt = 0;
    const story = () => parseStoryFile(a.currentSrc || a.src || "");
    const save = () => {
      const item = story();
      if (!item || !(a.duration > 0) || a.currentTime <= 0) return;
      savedAt = Date.now();
      noteStoryListen(item, a.currentTime, a.duration);
    };
    const onMeta = () => {
      const item = story();
      const sec = item ? takeStorySeek(item.file) : 0;
      if (sec > 0 && sec < a.duration) a.currentTime = sec;
    };
    const onTime = () => {
      if (!a.paused && Date.now() - savedAt >= SAVE_EVERY_MS) save();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && !a.paused) save();
    };
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("pause", save);
    a.addEventListener("ended", save);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("pause", save);
      a.removeEventListener("ended", save);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [audioRef]);
}
