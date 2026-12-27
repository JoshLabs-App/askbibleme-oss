import { useSyncExternalStore } from "react";
import { adjacentStoryChapter, storyAudioUrl, type StoryCatalog, type StoryChapter } from "./story-catalog";

/** 故事版听到哪、听过哪些（D-533）。只存本机；sec 听到第几秒，at 最后一次听的时间，done 听完过 */
export type StoryListen = { sec: number; at: number; done?: boolean };
export type StoryProgress = Readonly<Record<string, StoryListen>>;

const KEY = "askbible:story-progress:v1";
const EMPTY: StoryProgress = {};
/** 开头这几秒不算听过，再点就从头放 */
const MIN_RESUME_SEC = 10;
const DONE_RATIO = 0.95;

type Which = { book: string; chapter: number; teochew?: true };
/** 潮语讲古版和故事版各记各的 */
const keyOf = (item: Which) => `${item.book}-${item.chapter}${item.teochew ? "-teochew" : ""}`;

let cur: StoryProgress | null = null;
const listeners = new Set<() => void>();

export function parseStoryProgress(raw: unknown): StoryProgress {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY;
  const out: Record<string, StoryListen> = {};
  for (const [k, v] of Object.entries(raw as Record<string, Partial<StoryListen> | null>)) {
    if (!/^[1-3A-Z]{3}-\d{1,3}(-teochew)?$/.test(k) || !Number.isFinite(v?.sec) || !Number.isFinite(v?.at)) continue;
    out[k] = { sec: Math.max(0, v!.sec!), at: v!.at!, ...(v!.done ? { done: true } : {}) };
  }
  return out;
}

export function getStoryProgress(): StoryProgress {
  if (cur) return cur;
  if (typeof window === "undefined") return EMPTY;
  try {
    cur = parseStoryProgress(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    cur = EMPTY;
  }
  return cur;
}

/** 记一笔；听到 95% 算听完，位置归零，下次从头放 */
export function nextStoryListen(prev: StoryListen | undefined, sec: number, dur: number, at: number): StoryListen {
  const finished = dur > 0 && sec / dur >= DONE_RATIO;
  return { sec: finished ? 0 : Math.floor(sec), at, ...(finished || prev?.done ? { done: true } : {}) };
}

export function noteStoryListen(item: Which, sec: number, dur: number): void {
  const all = getStoryProgress();
  cur = { ...all, [keyOf(item)]: nextStoryListen(all[keyOf(item)], sec, dur, Date.now()) };
  try {
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {
    /* 存不下就只记在这次打开里 */
  }
  listeners.forEach((l) => l());
}

export function storyHeard(p: StoryProgress, item: Which): boolean {
  return Boolean(p[keyOf(item)]?.done);
}

/** 再点这一章该从第几秒放 */
export function storyResumeSec(p: StoryProgress, item: Which): number {
  const sec = p[keyOf(item)]?.sec ?? 0;
  return sec >= MIN_RESUME_SEC ? sec : 0;
}

/** 「接着听」是哪一章：上次没听完的那章；听完了就是书架顺序的下一章；全听到底了就是第一个没听过的 */
export function storyResumeTarget(catalog: StoryCatalog, p: StoryProgress): { item: StoryChapter; started: boolean } {
  let last: StoryChapter | null = null;
  for (const c of catalog.chapters) if (p[keyOf(c)] && (!last || p[keyOf(c)]!.at > p[keyOf(last)]!.at)) last = c;
  if (last) {
    const done = storyHeard(p, last) && storyResumeSec(p, last) === 0;
    if (!done) return { item: last, started: true };
    const next = adjacentStoryChapter(catalog, storyAudioUrl(last), 1);
    if (next && !storyHeard(p, next)) return { item: next, started: true };
  }
  return { item: catalog.chapters.find((c) => !storyHeard(p, c)) ?? catalog.chapters[0]!, started: Boolean(last) };
}

/** 点播放时先记下要跳到哪，等音频头信息到了由播放核取走 */
let pendingSeek: { file: string; sec: number } | null = null;
export function requestStorySeek(file: string, sec: number): void {
  pendingSeek = sec > 0 ? { file, sec } : null;
}
export function takeStorySeek(file: string): number {
  const sec = pendingSeek?.file === file ? pendingSeek.sec : 0;
  pendingSeek = null;
  return sec;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStoryProgress(): StoryProgress {
  return useSyncExternalStore(subscribe, getStoryProgress, () => EMPTY);
}
