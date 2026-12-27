"use client";

import { createFuzzyScriptureIndexBuilder, type FuzzyScriptureIndex } from "@/lib/bible/scripture-fuzzy-index";
import { isFuzzyScriptureQueryLongEnough, searchFuzzyScripture } from "@/lib/bible/scripture-fuzzy-search";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import {
  hitsFromRows,
  isVerseInScriptureSearchScope,
  normalizeScriptureSearchQuery,
  type ScriptureSearchChapterRef,
  type ScriptureSearchHit,
  type ScriptureSearchScope,
} from "@/lib/bible/scripture-search";
import { loadScriptureSearchIndexBooks, resolveScriptureSearchDataId } from "@/lib/read/search-scripture-verses-web";

/**
 * 「盲搜」网页层：一字不差的结果太少时，再按「记个大概」去找相近的经文（JOSHUA 2026-12-13
 * 「我想要搜索能够盲搜，就是用户记住的是大概，也可以搜出来」）。
 *
 * - 模糊索引从整本紧凑索引（`/scripture/_search/{id}.json`）建，网页进搜索页时已经预热；
 *   原生壳里本地 SQLite 只做一字不差，模糊这一层联网时照样经 native-api-shim 取同一份索引。
 * - 建索引按卷分片、空闲时做，不卡输入；有人正在等结果时不再等空闲，一片接一片做完。
 */

/** 一字不差的结果少于这么多条时，才补「相近的经文」。 */
export const SCRIPTURE_FUZZY_TRIGGER_TOTAL = 20;
const SCRIPTURE_FUZZY_LIMIT = 30;
const MAX_CACHED_FUZZY_INDEXES = 2;
const BUILD_SLICE_MS = 12;

const fuzzyIndexCache = new Map<string, FuzzyScriptureIndex>();
const fuzzyIndexInFlight = new Map<
  string,
  { promise: Promise<FuzzyScriptureIndex | null>; urgent: { value: boolean } }
>();

function orderedBookIds(): string[] {
  return [...scriptureBooks].sort((a, b) => a.bookNumber - b.bookNumber).map((b) => b.bookId);
}

function waitForIdle(urgent: { value: boolean }): Promise<void> {
  return new Promise((resolve) => {
    const w = typeof window !== "undefined" ? (window as Window & typeof globalThis) : null;
    if (!urgent.value && w && typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(() => resolve(), { timeout: 400 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function putFuzzyIndex(dataId: string, index: FuzzyScriptureIndex): void {
  fuzzyIndexCache.delete(dataId);
  if (fuzzyIndexCache.size >= MAX_CACHED_FUZZY_INDEXES) {
    const oldest = fuzzyIndexCache.keys().next().value;
    if (oldest !== undefined) fuzzyIndexCache.delete(oldest);
  }
  fuzzyIndexCache.set(dataId, index);
}

function ensureFuzzyIndex(translationId: string, urgentNow: boolean): Promise<FuzzyScriptureIndex | null> {
  const dataId = resolveScriptureSearchDataId(translationId);
  if (!dataId) return Promise.resolve(null);
  const cached = fuzzyIndexCache.get(dataId);
  if (cached) return Promise.resolve(cached);
  const existing = fuzzyIndexInFlight.get(dataId);
  if (existing) {
    if (urgentNow) existing.urgent.value = true;
    return existing.promise;
  }

  const urgent = { value: urgentNow };
  const promise = (async (): Promise<FuzzyScriptureIndex | null> => {
    const books = await loadScriptureSearchIndexBooks(translationId);
    if (!books) return null;
    const builder = createFuzzyScriptureIndexBuilder(books, orderedBookIds());
    let more = true;
    while (more) {
      const t0 = Date.now();
      while (more && Date.now() - t0 < BUILD_SLICE_MS) more = builder.step();
      if (more) await waitForIdle(urgent);
    }
    const index = builder.finish();
    putFuzzyIndex(dataId, index);
    return index;
  })()
    .catch(() => null)
    .finally(() => {
      fuzzyIndexInFlight.delete(dataId);
    });

  fuzzyIndexInFlight.set(dataId, { promise, urgent });
  return promise;
}

/** 进搜索页时在空闲里先把模糊索引建好（只在网页端；原生壳等真用到再联网取）。 */
export function warmScriptureFuzzyIndex(translationId: string): void {
  if (typeof window === "undefined") return;
  void ensureFuzzyIndex(translationId, false);
}

export function __resetScriptureFuzzyWebCacheForTests(): void {
  fuzzyIndexCache.clear();
  fuzzyIndexInFlight.clear();
}

/** 一字不差的条数够多、或查询太短（一两个字）时不补相近的。 */
export function shouldSearchScriptureFuzzy(query: string, exactTotal: number): boolean {
  return (
    exactTotal < SCRIPTURE_FUZZY_TRIGGER_TOTAL && isFuzzyScriptureQueryLongEnough(normalizeScriptureSearchQuery(query))
  );
}

/**
 * 相近的经文（按像的程度从高到低），不含已经一字不差列出的节。
 * 取不到索引（离线、译本没有静态索引）时返回空数组。
 */
export async function searchScriptureFuzzyWeb(
  translationId: string,
  query: string,
  scope: ScriptureSearchScope,
  chapterRef: ScriptureSearchChapterRef | null | undefined,
  exactHits: ScriptureSearchHit[],
): Promise<ScriptureSearchHit[]> {
  const q = normalizeScriptureSearchQuery(query);
  if (!isFuzzyScriptureQueryLongEnough(q)) return [];
  if (scope === "chapter" && (!chapterRef?.bookId || !Number.isInteger(chapterRef.chapter))) return [];
  const index = await ensureFuzzyIndex(translationId, true);
  if (!index) return [];

  const exclude = new Set(exactHits.map((h) => `${h.bookId}:${h.chapter}:${h.verse}`));
  const found = searchFuzzyScripture(index, q, {
    limit: SCRIPTURE_FUZZY_LIMIT,
    exclude,
    filter:
      scope === "all"
        ? undefined
        : (bookId, chapter) => isVerseInScriptureSearchScope(bookId, chapter, scope, chapterRef),
  });

  const hits: ScriptureSearchHit[] = [];
  for (const f of found) {
    const [base] = hitsFromRows([{ book_id: f.bookId, chapter: f.chapter, verse: f.verse, text: f.text }]);
    if (!base) continue;
    hits.push({
      ...base,
      /** hitsFromRows 会 trim，高亮位置要对着原文，所以用原文。 */
      text: f.text,
      fuzzy: true,
      marks: f.marks,
      ...(f.verseEnd ? { verseEnd: f.verseEnd } : {}),
    });
  }
  return hits;
}
