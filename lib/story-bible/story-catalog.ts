import { useEffect, useSyncExternalStore } from "react";
import { endpointBase } from "@/lib/endpoints";
import { scriptureBooks } from "@/lib/bible/scripture-books";

/**
 * 故事版圣经（D-528）：一章一条的讲述 / 朗读音频。清单和音频都在媒体库 `story-bible/`，
 * 录好一章只要上传就能听到，不用发版。上传脚本 `tools/story-bible/publish.mjs`。
 */
const DIR = "story-bible";
const CACHE_KEY = "askbible:story-catalog:v1";
const STALE_MS = 10 * 60_000;

/** text：这一章文字稿的文件名，老清单里没有；teochew：潮语讲古版（D-535），文件名里带 teochew */
export type StoryChapter = { book: string; chapter: number; title: string; sec: number; file: string; text?: string; teochew?: true };
/** 文字稿：p 里每段是 [在音频里的开始秒数, 文字, 普通话对照（只有潮语版有）] */
export type StoryScript = { title: string; parts: { h: string; bible?: boolean; p: [number, string, string?][] }[] };
/** 一份故事版、两种语言：teochew 是同一批章的潮语录音，单放一列只为老版本 App 只认 chapters，不会把潮语当成普通话 */
export type StoryCatalog = { chapters: StoryChapter[]; teochew?: StoryChapter[] };

const FILE_RE = /^([1-3A-Z]{3})-(\d{1,3})-(teochew-)?[0-9a-f]{8}\.m4a$/;

function parseChapters(list: unknown, teochew: boolean): StoryChapter[] {
  if (!Array.isArray(list)) return [];
  const good = list.filter((c): c is StoryChapter => {
    const m = typeof c?.file === "string" ? FILE_RE.exec(c.file) : null;
    return Boolean(
      m &&
        m[1] === c.book &&
        Number(m[2]) === c.chapter &&
        Boolean(m[3]) === teochew &&
        typeof c.title === "string" &&
        Number(c.sec) > 0,
    );
  });
  return teochew ? good.map((c) => ({ ...c, teochew: true })) : good;
}

export function parseStoryCatalog(raw: unknown): StoryCatalog | null {
  const doc = raw as { chapters?: unknown; teochew?: unknown } | null;
  const chapters = parseChapters(doc?.chapters, false);
  // 潮语版标题一律用普通话那一章的，两种语言是同一章
  const titleOf = new Map(chapters.map((c) => [`${c.book}-${c.chapter}`, c.title]));
  const teochew = parseChapters(doc?.teochew, true).map((c) => ({ ...c, title: titleOf.get(`${c.book}-${c.chapter}`) ?? c.title }));
  return chapters.length ? { chapters, ...(teochew.length ? { teochew } : {}) } : null;
}

/** 这一版叫什么，界面上到处用同一个名字：同一份故事版，分普通话和潮语 */
export function storyVersionName(item: { teochew?: true }): string {
  return item.teochew ? "故事版（潮语）" : "故事版";
}

/** 只说语言，用在同一章两种录音之间切换的地方 */
export function storyLangName(item: { teochew?: true }): string {
  return item.teochew ? "潮语" : "普通话";
}

/** 「第 12 章」；诗篇说「第 3 篇」 */
export function storyChapterLabel(item: { book: string; chapter: number }): string {
  return `第 ${item.chapter} ${item.book === "PSA" ? "篇" : "章"}`;
}

export function storyAudioUrl(item: StoryChapter): string {
  return `${endpointBase("media").replace(/\/+$/, "")}/${DIR}/${item.file}`;
}

export function storyScriptPath(item: { book: string; chapter: number; teochew?: true }): string {
  return `/explore/story/${item.book}/${item.chapter}${item.teochew ? "/teochew" : ""}`;
}

export function storyBookPath(book: string): string {
  return `/explore/story/${book}`;
}

export async function fetchStoryScript(text: string): Promise<StoryScript> {
  const r = await fetch(`${endpointBase("media").replace(/\/+$/, "")}/${DIR}/${text}`);
  if (!r.ok) throw new Error(`story script ${r.status}`);
  const got = (await r.json()) as StoryScript;
  if (!Array.isArray(got?.parts)) throw new Error("story script shape");
  return got;
}

/** 播到第几秒，对应文字稿里哪一段（段的开始秒数）；还没开口返回 -1 */
export function storyParagraphAt(script: StoryScript, sec: number): number {
  let at = -1;
  for (const part of script.parts) for (const [start] of part.p) if (start <= sec + 0.3) at = start;
  return at;
}

/** 读经语音选了故事版时的播放地址（D-534）：同一个文件，尾巴上的记号让播放核按读经走（连播、计划、倍速都照旧） */
const READ_MARK = "#read";
export function storyVoiceUrl(item: StoryChapter): string {
  return storyAudioUrl(item) + READ_MARK;
}

type StorySrc = { book: string; chapter: number; file: string; teochew?: true };

/** 读经里用故事版语音播的那一章；探索页单独听的不算 */
export function parseStoryVoiceSrc(src: string): StorySrc | null {
  return src.endsWith(READ_MARK) ? parseStoryFile(src) : null;
}

/** 探索页单独听的故事版；读经语音播的不算 */
export function parseStoryAudioSrc(src: string): StorySrc | null {
  return src.endsWith(READ_MARK) ? null : parseStoryFile(src);
}

/** 从播放地址认出是哪一章故事版，不管从哪里点开的；换过媒体域名也认得 */
export function parseStoryFile(src: string): StorySrc | null {
  const file = /\/story-bible\/([^/?#]+)/.exec(src)?.[1] ?? "";
  const m = FILE_RE.exec(file);
  return m ? { book: m[1]!, chapter: Number(m[2]), file, ...(m[3] ? { teochew: true as const } : {}) } : null;
}

export function findStoryChapter(catalog: StoryCatalog | null, book: string, chapter: number, teochew = false): StoryChapter | null {
  return (teochew ? catalog?.teochew : catalog?.chapters)?.find((c) => c.book === book && c.chapter === chapter) ?? null;
}

/** 连着听（JOSHUA 2026-12-17「一直播下去」）：同一种语言里按书架顺序接下一章已录好的，缺章跳过、一卷完了接下一卷，全部放完才停 */
export function adjacentStoryChapter(catalog: StoryCatalog | null, src: string, step: 1 | -1): StoryChapter | null {
  const cur = parseStoryAudioSrc(src);
  if (!cur || !catalog) return null;
  const order = [...new Set(catalog.chapters.map((c) => c.book))];
  const rank = (b: string) => (order.includes(b) ? order.indexOf(b) : order.length);
  const list = [...((cur.teochew ? catalog.teochew : catalog.chapters) ?? [])].sort((a, b) => rank(a.book) - rank(b.book) || a.chapter - b.chapter);
  const i = list.findIndex((c) => c.book === cur.book && c.chapter === cur.chapter);
  return i < 0 ? null : (list[i + step] ?? null);
}

export type StoryBookGroup = { book: string; bookName: string; total: number; chapters: StoryChapter[] };

/** 书卷顺序以清单为准（四福音在前），每卷里按章排 */
export function groupStoryByBook(catalog: StoryCatalog | null): StoryBookGroup[] {
  const groups = new Map<string, StoryBookGroup>();
  for (const c of catalog?.chapters ?? []) {
    const meta = scriptureBooks.find((b) => b.bookId === c.book);
    if (!meta) continue;
    const g = groups.get(c.book) ?? { book: c.book, bookName: meta.bookName, total: meta.chapters, chapters: [] };
    g.chapters.push(c);
    groups.set(c.book, g);
  }
  for (const g of groups.values()) g.chapters.sort((a, b) => a.chapter - b.chapter);
  return [...groups.values()];
}

let current: StoryCatalog | null = null;
let cacheRead = false;
let fetchedAt = 0;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function getStoryCatalog(): StoryCatalog | null {
  if (!current && !cacheRead && typeof window !== "undefined") {
    cacheRead = true;
    try {
      current = parseStoryCatalog(JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null"));
    } catch {
      /* 存的那份坏了就等联网取 */
    }
  }
  return current;
}

/** 先用本机存的那份，超过十分钟再取新的 */
export function refreshStoryCatalog(): Promise<void> {
  if (pending) return pending;
  if (Date.now() - fetchedAt < STALE_MS) return Promise.resolve();
  pending = fetch(`${endpointBase("media").replace(/\/+$/, "")}/${DIR}/index.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((raw) => {
      const next = parseStoryCatalog(raw);
      if (!next) return;
      fetchedAt = Date.now();
      current = next;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        /* 存不下就每次现取 */
      }
      listeners.forEach((l) => l());
    })
    .catch(() => undefined)
    .finally(() => {
      pending = null;
    });
  return pending;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 只有中文内容，英文界面传 false：不取也不显示 */
export function useStoryCatalog(enabled: boolean): StoryCatalog | null {
  const catalog = useSyncExternalStore(subscribe, getStoryCatalog, () => null);
  useEffect(() => {
    if (enabled) void refreshStoryCatalog();
  }, [enabled]);
  return enabled ? catalog : null;
}
