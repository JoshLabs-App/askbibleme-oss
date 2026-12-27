"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScriptureSearchField } from "@/components/bible/ScriptureSearchField";
import { CompanionTextSermons } from "@/components/bible/ReadChapterCompanion-textsermons";
import type { SermonSearchHit } from "@/lib/read/search-sermons-web";
import { useSermonSearch } from "@/components/bible/use-sermon-search";
import { ScriptureSearchHighlightedText } from "@/components/bible/ScriptureSearchHighlightedText";
import { renderSfVectorGlyph } from "@/components/shell/sf-vector-glyphs";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { parseScriptureReference } from "@/lib/bible/scripture-reference-parser";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import {
  SCRIPTURE_SEARCH_MIN_LEN,
  type ScriptureSearchChapterRef,
  type ScriptureSearchHit,
  type ScriptureSearchScope,
} from "@/lib/bible/scripture-search";
import { readLastReadPosition } from "@/lib/read/read-last-position";
import {
  getScriptureSearchScope,
  writeScriptureSearchScope,
} from "@/lib/read/scripture-search-scope-prefs";
import {
  pushScriptureRecentSearch,
  readScriptureRecentSearches,
} from "@/lib/read/scripture-recent-searches";
import { resolveReadChapterPrimaryTranslationId } from "@/lib/read/read-bible-translation-prefs";
import {
  isScriptureSearchIndexWarm,
  preloadScriptureSearchWeb,
  searchScriptureVersesWeb,
} from "@/lib/read/search-scripture-verses-web";
import {
  searchScriptureFuzzyWeb,
  shouldSearchScriptureFuzzy,
  warmScriptureFuzzyIndex,
} from "@/lib/read/search-scripture-fuzzy-web";

const SCOPE_OPTIONS: { key: ScriptureSearchScope; labelKey: string }[] = [
  { key: "all", labelKey: "pages.read.scriptureSearchScopeAll" },
  { key: "old", labelKey: "pages.read.scriptureSearchScopeOld" },
  { key: "new", labelKey: "pages.read.scriptureSearchScopeNew" },
  { key: "chapter", labelKey: "pages.read.scriptureSearchScopeChapter" },
];

function parseChapterRefFromParams(
  bookIdRaw: string | null,
  chapterRaw: string | null,
): ScriptureSearchChapterRef | null {
  const bookId = String(bookIdRaw ?? "").trim();
  const chapter = Number(chapterRaw);
  if (!bookId || !Number.isInteger(chapter) || chapter < 1) return null;
  return { bookId, chapter };
}

type ResultsListProps = {
  results: ScriptureSearchHit[];
  committedQuery: string;
  locale: AppLocale;
  onSelectHit: (term: string) => void;
};

/** 独立 memo 列表：打字时输入态 query 变化不会触发 500 条命中重排与重复正则切词。 */
const ScriptureSearchResultsList = memo(function ScriptureSearchResultsList({
  results,
  committedQuery,
  locale,
  onSelectHit,
}: ResultsListProps) {
  const encodedQ = committedQuery ? `&q=${encodeURIComponent(committedQuery)}` : "";
  return (
    <ul className="read-scripture-search-results">
      {results.map((hit) => {
        const displayBook = getScriptureBookDisplayName(hit.bookId, locale) || hit.bookName;
        // 跨节结果带上 to，章页把那几节一起高亮；q 一律带上，章页找不到原词时会标出对上的字
        const linkTo = hit.verseEnd ? `&to=${hit.verseEnd}` : "";
        return (
          <li key={`${hit.bookId}:${hit.chapter}:${hit.verse}-${hit.verseEnd ?? ""}`}>
            <Link
              href={`/read/${encodeURIComponent(hit.bookId)}/${hit.chapter}?verse=${hit.verse}${linkTo}${encodedQ}`}
              className="read-scripture-search-hit"
              onClick={() => onSelectHit(committedQuery)}
            >
              <span className="read-scripture-search-hit-ref">
                {displayBook} {hit.chapter}:{hit.verse}
                {hit.verseEnd ? `-${hit.verseEnd}` : ""}
              </span>
              <span className="read-scripture-search-hit-text">
                <ScriptureSearchHighlightedText text={hit.text} query={committedQuery} marks={hit.marks} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
});

type Props = {
  /** 宽屏章页内嵌搜索：无 URL 查询时注入当前章。 */
  routeChapterRef?: ScriptureSearchChapterRef | null;
};

export function ReadScriptureSearchClient({ routeChapterRef: routeChapterRefProp = null }: Props = {}) {
  const { t, locale } = useLocale();
  const searchParams = useSearchParams();
  const routeChapterRefFromUrl = useMemo(
    () => parseChapterRefFromParams(searchParams.get("bookId"), searchParams.get("chapter")),
    [searchParams],
  );
  const routeChapterRef = routeChapterRefFromUrl ?? routeChapterRefProp ?? null;
  const { translation, translationCatalog, translationCatalogReady } = useReadBibleTranslationSettings();
  const searchTranslationId = useMemo(() => {
    if (!translationCatalogReady || translationCatalog.length === 0) {
      return translation.primaryTranslationId;
    }
    return resolveReadChapterPrimaryTranslationId(
      translation,
      {
        translations: translationCatalog,
        defaultTranslationId: translationCatalog[0]?.id ?? translation.primaryTranslationId,
      },
      locale,
    );
  }, [locale, translation, translationCatalog, translationCatalogReady]);
  const [scope, setScopeState] = useState<ScriptureSearchScope>(() => getScriptureSearchScope());
  const [chapterRef, setChapterRef] = useState<ScriptureSearchChapterRef | null>(routeChapterRef);
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  // 「讲道」是和范围并排的一档：选中后结果区改查听到讲道资源库，不动经文搜索的范围记忆
  const [sermonMode, setSermonMode] = useState(() => searchParams.get("scope") === "sermon");
  const sermon = useSermonSearch(query, sermonMode);
  const [committedQuery, setCommittedQuery] = useState("");
  const [results, setResults] = useState<ScriptureSearchHit[]>([]);
  const [total, setTotal] = useState(0);
  const [fuzzyResults, setFuzzyResults] = useState<ScriptureSearchHit[]>([]);
  const [fuzzyLoading, setFuzzyLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 首帧就读出来：挂载后再补会在输入框下面多插一行，把整页往下顶一下
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readScriptureRecentSearches().terms);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const searchSeqRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setScope = useCallback((next: ScriptureSearchScope) => {
    setScopeState(next);
    writeScriptureSearchScope(next);
  }, []);

  const pushRecentSearch = useCallback((raw: string) => {
    const record = pushScriptureRecentSearch(raw);
    setRecentSearches(record.terms);
  }, []);

  // 换了搜索词或范围：结果区回到顶上，免得停在上一批结果的半中间
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [committedQuery, scope]);

  useEffect(() => {
    preloadScriptureSearchWeb(searchTranslationId);
    warmScriptureFuzzyIndex(searchTranslationId);
  }, [searchTranslationId]);

  useEffect(() => {
    if (routeChapterRef) {
      setChapterRef(routeChapterRef);
      return;
    }
    const pos = readLastReadPosition();
    if (pos) {
      setChapterRef((prev) => prev ?? { bookId: pos.bookId, chapter: pos.chapter });
    }
  }, [routeChapterRef]);

  const runSearch = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      const seq = ++searchSeqRef.current;
      if (!q) {
        setResults([]);
        setTotal(0);
        setFuzzyResults([]);
        setFuzzyLoading(false);
        setCommittedQuery("");
        setSearched(false);
        setLoading(false);
        setError(null);
        return;
      }
      if (q.length < SCRIPTURE_SEARCH_MIN_LEN) {
        setLoading(false);
        return;
      }
      if (scope === "chapter" && !chapterRef) {
        setResults([]);
        setTotal(0);
        setFuzzyResults([]);
        setFuzzyLoading(false);
        setCommittedQuery(q);
        setSearched(true);
        setLoading(false);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const found = await searchScriptureVersesWeb(
          searchTranslationId,
          q,
          scope,
          scope === "chapter" ? chapterRef : null,
        );
        if (seq !== searchSeqRef.current) return;
        setCommittedQuery(q);
        setResults(found.hits);
        setTotal(found.total);
        setSearched(true);
        // 不在这里记最近搜索：边输边搜会把每个半截词都存下来（Josh 2026-09-26）。点进经文才记
        if (shouldSearchScriptureFuzzy(q, found.total)) {
          // 盲搜：一字不差的先出来，相近的随后补上（JOSHUA 2026-12-13）
          setFuzzyResults([]);
          setFuzzyLoading(true);
          setLoading(false);
          const near = await searchScriptureFuzzyWeb(
            searchTranslationId,
            q,
            scope,
            scope === "chapter" ? chapterRef : null,
            found.hits,
          ).catch(() => [] as ScriptureSearchHit[]);
          if (seq !== searchSeqRef.current) return;
          setFuzzyResults(near);
          setFuzzyLoading(false);
        } else {
          setFuzzyResults([]);
          setFuzzyLoading(false);
        }
      } catch (e) {
        if (seq !== searchSeqRef.current) return;
        setCommittedQuery(q);
        setResults([]);
        setTotal(0);
        setFuzzyResults([]);
        setFuzzyLoading(false);
        setSearched(true);
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (seq === searchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [chapterRef, searchTranslationId, scope],
  );

  useEffect(() => {
    const q = query.trim();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!q) {
      searchSeqRef.current += 1;
      setResults([]);
      setTotal(0);
      setFuzzyResults([]);
      setFuzzyLoading(false);
      setCommittedQuery("");
      setSearched(false);
      setLoading(false);
      setError(null);
      return;
    }
    const delayMs = isScriptureSearchIndexWarm(searchTranslationId) ? 90 : 180;
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void runSearch(q);
    }, delayMs);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [query, scope, chapterRef, searchTranslationId, runSearch]);

  const parsedRef = useMemo(() => parseScriptureReference(query), [query]);

  const hint =
    !parsedRef && query.trim().length > 0 && query.trim().length < SCRIPTURE_SEARCH_MIN_LEN
      ? t("pages.read.scriptureSearchMinHint")
      : scope === "chapter" && !chapterRef
        ? t("pages.read.scriptureSearchNoChapterHint")
        : null;

  const placeholderText = sermonMode
    ? locale === "en"
      ? "Search sermons"
      : locale === "zh-TW"
        ? "搜尋講道"
        : "搜索讲道"
    : locale === "en"
      ? "Search verses, or jump e.g. John 3:16…"
      : locale === "zh-TW"
        ? toZhTwText("搜索经文，或输入如 约 3:16 直达…")
        : "搜索经文，或输入如 约 3:16 直达…";

  // 一次只出一条；有结果时「共 N 处」一直留着，等新结果到了再换，不在「搜索中」和计数之间来回闪
  const statusLine = error ? (
    <p className="read-scripture-search-error">{error}</p>
  ) : hint ? (
    <p className="read-scripture-search-hint">{hint}</p>
  ) : results.length > 0 ? (
    <p className="read-scripture-search-count">
      {t("pages.read.scriptureSearchCount", { count: String(total) })}
      {total > results.length ? (
        <>
          <br />
          {t("pages.read.scriptureSearchTruncated", { limit: String(results.length) })}
        </>
      ) : null}
    </p>
  ) : loading ? (
    <p className="read-scripture-search-status">{t("pages.read.scriptureSearchLoading")}</p>
  ) : fuzzyLoading ? (
    <p className="read-scripture-search-status">{t("pages.read.scriptureSearchFuzzyLoading")}</p>
  ) : searched && fuzzyResults.length === 0 ? (
    <p className="read-scripture-search-empty">{t("pages.read.scriptureSearchEmpty")}</p>
  ) : null;

  return (
    <div className="read-scripture-search">
      {/* 上半截固定：标题、输入框、范围、最近搜索都不随结果变；会变的全在下面的结果区里（JOSHUA 2026-12-19「搜索时整页一直在动」） */}
      <div className="read-scripture-search-head">
      <h1 className="read-scripture-search-title">{t("pages.read.scriptureSearchTitle")}</h1>
      <p className="read-scripture-search-lead">{t(sermonMode ? "pages.read.sermonSearchLead" : "pages.read.scriptureSearchLead")}</p>

      <ScriptureSearchField
        value={query}
        onChange={setQuery}
        placeholder={placeholderText}
        clearLabel={locale === "en" ? "Clear search" : "清除输入"}
        autoFocus={searchParams.get("scope") === "sermon"}
        onEnter={() => {
          if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
          }
          void runSearch(query);
        }}
      />

      <div
        className="read-scripture-search-scope"
        role="tablist"
        aria-label={t("pages.read.scriptureSearchScopeAria")}
        data-shell-swipe-nav-exclude
      >
        {SCOPE_OPTIONS.map((opt) => {
          const active = !sermonMode && scope === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={active ? "read-scripture-search-scope-btn is-active" : "read-scripture-search-scope-btn"}
              onClick={() => {
                setSermonMode(false);
                setScope(opt.key);
              }}
            >
              {t(opt.labelKey)}
            </button>
          );
        })}
        <button
          type="button"
          role="tab"
          aria-selected={sermonMode}
          className={sermonMode ? "read-scripture-search-scope-btn is-active" : "read-scripture-search-scope-btn"}
          onClick={() => setSermonMode(true)}
        >
          {t("pages.read.scriptureSearchScopeSermon")}
        </button>
      </div>

      {recentSearches.length > 0 ? (
        <section
          className="read-scripture-search-recent"
          aria-label={t("pages.read.scriptureSearchRecentAria")}
          data-shell-swipe-nav-exclude
        >
          <p className="read-scripture-search-recent-title">{t("pages.read.scriptureSearchRecentTitle")}</p>
          <div className="read-scripture-search-recent-list" data-shell-swipe-nav-exclude>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                className="read-scripture-search-recent-chip"
                onClick={() => {
                  if (debounceTimerRef.current) {
                    clearTimeout(debounceTimerRef.current);
                    debounceTimerRef.current = null;
                  }
                  setQuery(term);
                  void runSearch(term);
                }}
              >
                {term}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      </div>

      <div className="read-scripture-search-body" ref={bodyRef}>
      {sermonMode ? (
        <>
          <div className="read-scripture-search-status-slot" aria-live="polite">
            {sermon.error ? (
              <p className="read-scripture-search-error">{sermon.error}</p>
            ) : sermon.items.length > 0 ? (
              <p className="read-scripture-search-count">
                {t("pages.read.sermonSearchCount", { count: String(sermon.total) })}
                {sermon.total > sermon.items.length ? (
                  <>
                    <br />
                    {t("pages.read.scriptureSearchTruncated", { limit: String(sermon.items.length) })}
                  </>
                ) : null}
              </p>
            ) : sermon.loading ? (
              <p className="read-scripture-search-status">{t("pages.read.sermonSearchLoading")}</p>
            ) : sermon.searched ? (
              <p className="read-scripture-search-empty">{t("pages.read.sermonSearchEmpty")}</p>
            ) : null}
          </div>
          <CompanionTextSermons
            items={sermon.items}
            total={sermon.total}
            afterAudio={false}
            groupLabel={null}
            isAudio={(x) => Boolean((x as SermonSearchHit).audio)}
            renderTitle={(x) => {
              const hl = (x as SermonSearchHit).hl;
              return hl && hl.length > 0 ? <ScriptureSearchHighlightedText text={x.t} query="" marks={hl} /> : x.t;
            }}
            onOpen={(x) => {
              const href = x.u || `https://td.askbible.me/?tx=${encodeURIComponent(x.k)}&from=askbible`;
              window.open(href, "_blank", "noopener,noreferrer");
            }}
          />
        </>
      ) : null}
      {!sermonMode && parsedRef ? (
        <Link
          href={`/read/${encodeURIComponent(parsedRef.book.bookId)}/${parsedRef.chapter}${
            parsedRef.verse != null ? `?verse=${parsedRef.verse}` : ""
          }`}
          onClick={() => pushRecentSearch(query)}
          className="read-scripture-search-jump flex items-center justify-between gap-3 rounded-2xl border border-ab-amber-600/40 bg-ab-paper-50 px-4 py-3 no-underline shadow-sm transition hover:border-ab-amber-600/70 dark:border-ab-amber-300/40 dark:bg-ab-bark-850"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-wider text-[var(--ab-c-amber-800)] dark:text-[var(--ab-c-amber-300)]">
              {locale === "en"
                ? "DIRECT SCRIPTURE JUMP"
                : locale === "zh-TW"
                  ? toZhTwText("书卷章节直达")
                  : "书卷章节直达"}
            </div>
            <div className="mt-0.5 font-serif text-[16px] font-bold text-[var(--ab-c-bark-800)] dark:text-[var(--ab-c-cream-200)]">
              {getScriptureBookDisplayName(parsedRef.book.bookId, locale)} {parsedRef.chapter}
              {parsedRef.verse != null ? `:${parsedRef.verse}` : ""}
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--ab-c-amber-800)] px-3 py-1 text-[12px] font-semibold text-ab-paper-50 dark:bg-[var(--ab-c-amber-300)] dark:text-ab-ink-900">
            <span>{locale === "en" ? "Open" : "直达"}</span>
            {renderSfVectorGlyph("chevron-right", 13)}
          </span>
        </Link>
      ) : null}


      {/* 状态行固定占一行：提示 / 搜索中 / 没找到 / 共 N 处轮流用这一格，结果列表不被顶上顶下 */}
      {sermonMode ? null : (
      <div className="read-scripture-search-status-slot" aria-live="polite">
        {statusLine}
      </div>
      )}

      <ScriptureSearchResultsList
        results={sermonMode ? [] : results}
        committedQuery={committedQuery}
        locale={locale}
        onSelectHit={pushRecentSearch}
      />

      {!sermonMode && fuzzyResults.length > 0 ? (
        <section className="read-scripture-search-fuzzy" aria-label={t("pages.read.scriptureSearchFuzzyTitle")}>
          <p className="read-scripture-search-fuzzy-title">{t("pages.read.scriptureSearchFuzzyTitle")}</p>
          {results.length === 0 ? (
            <p className="read-scripture-search-fuzzy-lead">{t("pages.read.scriptureSearchFuzzyLead")}</p>
          ) : null}
          <ScriptureSearchResultsList
            results={fuzzyResults}
            committedQuery={committedQuery}
            locale={locale}
            onSelectHit={pushRecentSearch}
          />
        </section>
      ) : null}
      </div>
    </div>
  );
}
