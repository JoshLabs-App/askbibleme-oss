import { areMediaAudioUrlsEquivalent } from "@/lib/media/web-audio-fast-start";
import type { MusicCompanionStore } from "./types";

const SHELL_PLAYBACK_STORAGE_KEY = "selah-shell-playback-v1";
const SCRIPTURE_AUDIO_REPEAT_MODE_STORAGE_KEY = "selah-scripture-audio-repeat-mode-v1";

type ShellPlaybackPersistedV1 = {
  v: 1;
  src: string;
  timeSec: number;
  wasPlaying: boolean;
  /** 写入时刻（毫秒）；旧记录没有 */
  savedAt?: number;
};

/**
 * 页面被重载时音乐还在放、且最后一次记下「在放」离现在不超过这么久，才当成「被打断」原地接着放。
 * 播放中每 2.5 秒记一次，重载通常在几秒内完成；超过这个时间就是用户自己隔了一阵再打开，照冷启动规矩换一首、不自动放。
 */
export const SHELL_PLAYBACK_RESUME_AFTER_RELOAD_MS = 3 * 60 * 1000;

/**
 * 冷启动时判断：上一个页面是不是在放音乐时被重载掉的（安卓壳切后台换热更包重建网页、网页进程崩溃重建、分包失效自动重载等）。
 * 是就返回要接着放的曲目和秒数；否则 null，照常换一首不自动放。
 */
export function pickShellPlaybackResumeAfterReload(
  record: ShellPlaybackPersistedV1 | null,
  store: MusicCompanionStore | null,
  now: number,
): { src: string; timeSec: number } | null {
  if (!record || !store || !record.wasPlaying) return null;
  const savedAt = record.savedAt;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  const age = now - savedAt;
  if (age < 0 || age > SHELL_PLAYBACK_RESUME_AFTER_RELOAD_MS) return null;
  const src = record.src.trim();
  if (!src || src.startsWith("blob:") || !isTrackSrcInStore(store, src)) return null;
  return { src, timeSec: Math.max(0, record.timeSec) };
}

export type ScriptureAudioRepeatMode = "off" | "chapter" | "book";

function urlsEqual(a: string, b: string): boolean {
  return areMediaAudioUrlsEquivalent(a, b);
}

function isTrackSrcInStore(store: MusicCompanionStore, src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  return store.audioTracks.some((t) => {
    const u = t.src?.trim() ?? "";
    return u && urlsEqual(u, s);
  });
}

/** 离线时允许恢复已持久化的 URL（依赖 SW / HTTP 缓存中的音频）。 */
export function shouldRestoreShellPlaybackSrc(store: MusicCompanionStore | null, src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  if (store && isTrackSrcInStore(store, s)) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return false;
}

export function readShellPlaybackPersisted(): ShellPlaybackPersistedV1 | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SHELL_PLAYBACK_STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<ShellPlaybackPersistedV1>;
    if (o.v !== 1 || typeof o.src !== "string" || !o.src.trim()) return null;
    const timeSec = typeof o.timeSec === "number" && Number.isFinite(o.timeSec) ? Math.max(0, o.timeSec) : 0;
    return {
      v: 1,
      src: o.src.trim(),
      timeSec,
      wasPlaying: Boolean(o.wasPlaying),
      savedAt: typeof o.savedAt === "number" && Number.isFinite(o.savedAt) ? o.savedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeShellPlaybackPersisted(payload: ShellPlaybackPersistedV1): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SHELL_PLAYBACK_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}

export function clearShellPlaybackPersisted(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SHELL_PLAYBACK_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

function isScriptureAudioRepeatMode(value: unknown): value is ScriptureAudioRepeatMode {
  return value === "off" || value === "chapter" || value === "book";
}

export function readScriptureAudioRepeatModePersisted(): ScriptureAudioRepeatMode {
  if (typeof window === "undefined") return "off";
  try {
    const raw = window.localStorage.getItem(SCRIPTURE_AUDIO_REPEAT_MODE_STORAGE_KEY);
    if (isScriptureAudioRepeatMode(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "off";
}

export function writeScriptureAudioRepeatModePersisted(mode: ScriptureAudioRepeatMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCRIPTURE_AUDIO_REPEAT_MODE_STORAGE_KEY, mode);
  } catch {
    /* quota / private mode */
  }
}

export { urlsEqual as shellPlaybackUrlsEqual };
