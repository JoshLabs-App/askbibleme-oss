"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { parseScriptureVerseParam } from "@/lib/bible/parse-scripture-verse-param";
import { normalizeScriptureSearchQuery } from "@/lib/bible/scripture-search";
import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { useMusicShellPlayback } from "@/components/music/MusicShellPlaybackContext";
import { useReadChapterFollowSentence } from "@/hooks/useReadChapterFollowSentence";
import { useNativeScripturePlayback } from "@/hooks/useShellScriptureNowPlaying";
import type { LoadedChapterVerse } from "@/lib/bible/loaded-chapter-verse";
import {
  buildVerseToPrimaryMap,
  collapseMergedChapterVerses,
  type DisplayChapterVerse,
} from "@/lib/bible/resolve-same-as-previous-verse";
import { resolveChapterAudioPlayableSrc, translationSupportsChapterAudio } from "@/lib/bible/read-chapter-audio";
import { shellPlaybackUrlsEqual } from "@/lib/music-companion/shell-playback-storage";
import { tryParseCuvChapterAudioEffectiveSrc } from "@/lib/bible/parse-cuv-chapter-audio-src";
import { isStoryVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { useReadChapterSearchFocus } from "@/hooks/useReadChapterSearchFocus";
import { useReadFollowAutoCenter } from "@/hooks/useReadFollowAutoCenter";
import { fetchStaticChapterSegments } from "@/lib/read/static-chapter-segments-client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ReadVerseBookmarkFeedback } from "@/components/bible/ReadVerseBookmarkFeedback";
import { useScriptureVerseBookmarks } from "@/components/bible/useScriptureVerseBookmarks";
import { formatScriptureVerseClipboard } from "@/lib/bible/format-scripture-verse-clipboard";
import { useReadBibleTranslationSettings, useReadBibleTypography } from "@/components/bible/ReadBibleTypographyProvider";
import { resolveChapterSegmentHeadingText } from "@/lib/bible/chapter-segment-display";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { useReadChapterSpreadLayout } from "@/hooks/useReadChapterSpreadLayout";
import { useReadChapterAudioPrefetch } from "@/hooks/useReadChapterAudioPrefetch";
import { useReadWideShellOptional } from "@/components/bible/ReadWideQuickPanels";
import { ReadChapterVerseXrefSheet } from "@/components/bible/ReadChapterVerseXrefSheet";
import type { ScriptureVerseXrefsSerialized } from "@/lib/bible/load-chapter-xrefs";
import { ReadChapterHighlightModeBar, DEFAULT_VERSE_TEXT_HIGHLIGHT_COLOR } from "@/components/bible/ReadChapterHighlightModeBar";
import { VerseShareCardModal, type VerseShareCardPayload } from "@/components/bible/VerseShareCardModal";
import { ReadVersePrayerSheet, useVersePrayerIds } from "@/components/prayer/ReadVersePrayerSheet";
import { ReadChapterVerseSelectionBar } from "@/components/bible/ReadChapterVerseSelectionBar";
import { useReadVerseSelection } from "@/components/bible/useReadVerseSelection";
import { copyPlainText } from "@/lib/read/copy-plain-text";
import { cloneHighlightMap, countHighlightedChars, type ChapterHighlightMap, type VerseHighlightMap } from "@/lib/read/read-verse-highlight-utils";
import { readChapterVerseTextHighlights, writeVerseTextHighlightIndices } from "@/lib/read/read-verse-text-highlights";
import { recordTodayReadingChapterFraction } from "@/lib/read/today-reading-chapter-fraction";
import type { ChapterSegment } from "@/lib/bible/load-chapter-segments";
import { ReadIllustrationPlate, ReadIllustrationSheet } from "@/components/bible/ReadIllustration";
import { READ_ROUTE_MAP_TITLE, ReadRouteMapBody, ReadRoutePlate, ReadRouteSheetBody } from "@/components/bible/ReadIllustrationRoute";
import { addPersonTextMarks, layoutChapterIllustrations, resolveVerseTextMarks, useChapterIllustrations, useChapterRoute, type ReadIllustrationTextMark } from "@/lib/read/read-illustrations";
import { mergeWithOriginalWordMarks, resolveOriginalWordMarks, useOriginalWords, type ReadOrigWordRow } from "@/lib/read/read-original-words";
import { ReadAfterVerse, useTheologyChapterNotes } from "@/components/bible/ReadAfterVerse";
import { ReadOriginalWordSheet } from "@/components/bible/ReadOriginalWordSheet";
import { ReadWordNoteSheet } from "@/components/bible/ReadWordNoteSheet";
import { ReadDoctrineSheet } from "@/components/bible/ReadDoctrineSheet";
import { ReadHeresySheet } from "@/components/bible/ReadHeresySheet";
import { HERESY_MARK_PREFIX, useHeresyVerseMarks } from "@/lib/read/read-heresy-marks";
import { DOCTRINE_MARK_PREFIX, useDoctrineVerseMarks } from "@/lib/read/read-doctrine-marks";
import { ReadChapterContextSlot } from "@/components/bible/ReadChapterContext";
import { useWordNoteMarks } from "@/lib/read/read-word-notes";
import { type Props, buildContrastByVerse, buildXrefsByVerse, ReadChapterInlineVerseChunk, ReadChapterVerseParagraph, verseHasSearchKeyword } from "@/components/bible/ReadChapterVerses-paragraph";
export function ReadChapterVersesClient({
  translationId,
  bookId,
  bookName,
  chapter,
  verses,
  segments = null,
  contrastVerses = null,
  contrasts = null,
  chapterXrefs = null,
  initialFocusVerse: initialFocusVerseProp = null,
  initialSearchQuery: initialSearchQueryProp = null,
}: Props) {
  const { t, locale } = useLocale();
  const isWideScreen = useReadChapterSpreadLayout();
  const wideShell = useReadWideShellOptional();
  const [xrefSheetVerse, setXrefSheetVerse] = useState<number | null>(null);
  const handleOpenXref = useCallback(
    (verse: number) => {
      if (isWideScreen && wideShell?.isWideChapter) {
        wideShell.openXrefVerse(verse);
        return;
      }
      setXrefSheetVerse(verse);
    },
    [isWideScreen, wideShell],
  );
  const searchParams = useSearchParams();
  const { chapterAudioTranslationId, contrastTranslationIds, translationCatalog } =
    useReadBibleTranslationSettings();
  const { typography } = useReadBibleTypography();
  const [resolvedSegments, setResolvedSegments] = useState<ChapterSegment[] | null>(segments ?? null);
  const { isBookmarked, toggle: toggleVerseBookmark } = useScriptureVerseBookmarks();
  const [highlightedVerseIndexes, setHighlightedVerseIndexes] = useState<ChapterHighlightMap>(
    () => new Map(),
  );
  const [highlightModeActive, setHighlightModeActive] = useState(false);
  const [highlightDraftMap, setHighlightDraftMap] = useState<ChapterHighlightMap | null>(null);
  const [activeHighlightColor, setActiveHighlightColor] = useState(DEFAULT_VERSE_TEXT_HIGHLIGHT_COLOR);
  const [shareCardPayload, setShareCardPayload] = useState<VerseShareCardPayload | null>(null);
  const highlightDraftMapRef = useRef<ChapterHighlightMap | null>(null);
  const highlightedVerseIndexesRef = useRef(highlightedVerseIndexes);
  highlightedVerseIndexesRef.current = highlightedVerseIndexes;
  const registerVerseEl = useCallback((index: number, node: HTMLElement | null) => {
    if (index >= 0) verseElRefs.current[index] = node;
  }, []);

  const activeHighlightMap = highlightModeActive
    ? (highlightDraftMap ?? highlightedVerseIndexes)
    : highlightedVerseIndexes;

  const focusVerseFromUrl = useMemo(() => {
    const fromQuery = parseScriptureVerseParam(searchParams.get("verse"));
    if (fromQuery != null) return fromQuery;
    if (typeof window === "undefined") return null;
    const m = window.location.hash.match(/^#v(\d+)$/i);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isInteger(n) && n >= 1 ? n : null;
  }, [searchParams]);

  /** 搜索跨节结果（帖前 5:16-18）：`?verse=16&to=18` 三节一起高亮。 */
  const focusVerseEndFromUrl = useMemo(() => parseScriptureVerseParam(searchParams.get("to")), [searchParams]);

  const searchQueryFromUrl = useMemo(() => {
    const fromProp = initialSearchQueryProp?.trim();
    if (fromProp) return normalizeScriptureSearchQuery(fromProp);
    return normalizeScriptureSearchQuery(searchParams.get("q") ?? "");
  }, [initialSearchQueryProp, searchParams]);

  const initialFocusVerse = initialFocusVerseProp ?? focusVerseFromUrl;
  const [bookmarkFeedback, setBookmarkFeedback] = useState<string | null>(null);
  const { effectiveVoiceId } = useCuvChapterAudioVoice();
  const { effectiveSrc, playing, getPlaybackProgress, subscribePlaybackProgress } = useMusicShellPlayback();
  const nativeScripture = useNativeScripturePlayback();
  const playVoice = effectiveVoiceId(bookId);
  const [resolvedChapterSrc, setResolvedChapterSrc] = useState<string | null>(null);
  const verseElRefs = useRef<(HTMLElement | null)[]>([]);
  const anchorKeyRef = useRef("");

  const anchorKey = `${bookId}:${chapter}`;
  if (anchorKeyRef.current !== anchorKey) {
    anchorKeyRef.current = anchorKey;
    verseElRefs.current = [];
    setHighlightModeActive(false);
    setHighlightDraftMap(null);
    highlightDraftMapRef.current = null;
  }

  useEffect(() => {
    setHighlightedVerseIndexes(
      readChapterVerseTextHighlights({ translationId, bookId, chapter }),
    );
  }, [translationId, bookId, chapter]);

  useEffect(() => {
    highlightDraftMapRef.current = highlightDraftMap;
  }, [highlightDraftMap]);

  useEffect(() => {
    const onOpenHighlight = () => {
      runOpenHighlightEditor();
    };
    window.addEventListener("askbible:read-open-highlight", onOpenHighlight as EventListener);
    return () => {
      window.removeEventListener("askbible:read-open-highlight", onOpenHighlight as EventListener);
    };
  }, []);

  useEffect(() => {
    setResolvedSegments(segments ?? null);
  }, [segments, anchorKey]);

  useEffect(() => {
    const mode = typography.chapterSegmentMode;
    if (mode === "default" && segments && segments.length > 0) {
      setResolvedSegments(segments);
      return;
    }
    let cancelled = false;
    void fetchStaticChapterSegments(bookId, chapter, mode)
      .then((next) => {
        if (cancelled) return;
        setResolvedSegments(next ?? segments ?? null);
      })
      .catch(() => {
        if (!cancelled) setResolvedSegments(segments ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [bookId, chapter, typography.chapterSegmentMode, segments, anchorKey]);

  const supported = translationSupportsChapterAudio(chapterAudioTranslationId, playVoice);

  useReadChapterAudioPrefetch({
    bookId,
    bookName,
    chapter,
    translationId: chapterAudioTranslationId,
  });

  useEffect(() => {
    if (!supported) {
      setResolvedChapterSrc(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const r = await resolveChapterAudioPlayableSrc({
        translationId: chapterAudioTranslationId,
        bookName,
        bookId,
        chapter,
        voiceId: playVoice,
      });
      if (cancelled) return;
      setResolvedChapterSrc(r.ok ? r.src : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [supported, chapterAudioTranslationId, bookName, bookId, chapter, playVoice]);

  const displayVerses = useMemo(() => collapseMergedChapterVerses(verses), [verses]);
  const verseToPrimary = useMemo(() => buildVerseToPrimaryMap(displayVerses), [displayVerses]);

  const contrastByVerse = useMemo(
    () => buildContrastByVerse(contrasts, contrastVerses, displayVerses),
    [contrasts, contrastVerses, displayVerses],
  );

  const xrefsByVerse = useMemo(
    () => buildXrefsByVerse(chapterXrefs, displayVerses),
    [chapterXrefs, displayVerses],
  );

  const xrefSheetBundle =
    xrefSheetVerse != null ? (xrefsByVerse?.get(xrefSheetVerse) ?? null) : null;

  const segmentMeta = useMemo(() => {
    const headingByVerse = new Map<number, string[]>();
    const paragraphStarts = new Set<number>();
    for (const row of resolvedSegments ?? []) {
      if (!Number.isInteger(row.verseStart) || row.verseStart == null) continue;
      if (row.type === "heading") {
        const text = resolveChapterSegmentHeadingText(row, locale, toZhTwText);
        if (text) {
          const bucket = headingByVerse.get(row.verseStart) ?? [];
          bucket.push(text);
          headingByVerse.set(row.verseStart, bucket);
        }
      }
      if (row.type === "paragraph" || row.type === "poetry") {
        paragraphStarts.add(row.verseStart);
      }
    }
    return { headingByVerse, paragraphStarts };
  }, [resolvedSegments, locale]);

  const useParagraphFlowLayout =
    typography.verseParagraphFlow && contrastTranslationIds.length === 0;
  const primaryIsCjk = useMemo(
    () => verses.some((v) => /[\u3400-\u9FFF]/.test(v.text)),
    [verses],
  );

  const paragraphGroups = useMemo(() => {
    if (!useParagraphFlowLayout) return [];
    const groups: Array<{ verses: DisplayChapterVerse<LoadedChapterVerse>[] }> = [];
    let current: DisplayChapterVerse<LoadedChapterVerse>[] = [];
    for (let i = 0; i < displayVerses.length; i += 1) {
      const verse = displayVerses[i]!;
      const isStart =
        i === 0 ||
        verse.coveredVerses.some(
          (cv) => segmentMeta.paragraphStarts.has(cv) || (segmentMeta.headingByVerse.get(cv)?.length ?? 0) > 0,
        );
      if (isStart && current.length > 0) {
        groups.push({ verses: current });
        current = [];
      }
      current.push(verse);
    }
    if (current.length > 0) groups.push({ verses: current });
    return groups;
  }, [useParagraphFlowLayout, displayVerses, segmentMeta.headingByVerse, segmentMeta.paragraphStarts]);

  /* 读经插图（D-544）：开关关着或这一章没有图时 illust 为 null，下面全部不渲染 */
  const zhText = useCallback((s: string) => (locale === "zh-TW" ? toZhTwText(s) : s), [locale]);
  const illust = useChapterIllustrations(bookId.toUpperCase(), chapter, typography.showIllustrations && locale !== "en");
  const illustRoute = useChapterRoute(illust?.data ?? null, bookId.toUpperCase(), chapter);
  const openIllustRoute = useCallback((map: boolean) => setOpenIllustId(map ? "route-map" : "route"), []);
  const [openIllustId, setOpenIllustId] = useState<string | null>(null);
  const closeIllust = useCallback(() => setOpenIllustId(null), []);
  useEffect(() => setOpenIllustId(null), [bookId, chapter]);
  /* 正文词标记点开：原文词进词卡弹层，其余进插图弹层 */
  const [openWordId, setOpenWordId] = useState<string | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  useEffect(() => { setOpenWordId(null); setOpenNoteId(null); }, [bookId, chapter]);
  const doctrine = useDoctrineVerseMarks(bookId, chapter, displayVerses, locale === "en" ? "Sorting out doctrine" : zhText("神学辨正"));
  const heresy = useHeresyVerseMarks(bookId, chapter, displayVerses, locale === "en" ? "Recognizing error" : zhText("异端辨识"));
  const openIllustOrWord = useCallback((id: string) => {
    if (id.startsWith("ow:")) setOpenWordId(id.slice(3));
    else if (id.startsWith("wn:")) setOpenNoteId(id.slice(3));
    else if (id.startsWith(DOCTRINE_MARK_PREFIX)) doctrine.open(id);
    else if (id.startsWith(HERESY_MARK_PREFIX)) heresy.open(id);
    else setOpenIllustId(id);
  }, [doctrine.open, heresy.open]);
  const paragraphEndOf = useMemo(() => {
    const endOf = new Map<number, number>();
    const closeGroup = (group: DisplayChapterVerse<LoadedChapterVerse>[]) => {
      const last = group[group.length - 1];
      if (!last) return;
      for (const v of group) for (const cv of v.coveredVerses) endOf.set(cv, last.verse);
    };
    if (useParagraphFlowLayout) {
      for (const group of paragraphGroups) closeGroup(group.verses);
    } else {
      const hasParagraphs = segmentMeta.paragraphStarts.size > 0;
      let current: DisplayChapterVerse<LoadedChapterVerse>[] = [];
      for (const v of displayVerses) {
        if (current.length > 0 && (!hasParagraphs || v.coveredVerses.some((cv) => segmentMeta.paragraphStarts.has(cv)))) {
          closeGroup(current);
          current = [];
        }
        current.push(v);
      }
      closeGroup(current);
    }
    return endOf;
  }, [useParagraphFlowLayout, paragraphGroups, displayVerses, segmentMeta.paragraphStarts]);
  const illustLayout = useMemo(() => {
    if (!illust) return null;
    const endOf = paragraphEndOf;
    const layout = layoutChapterIllustrations(illust.data, illust.entries, (verse) => endOf.get(verse) ?? null);
    const marks = new Map<number, ReadIllustrationTextMark[]>();
    const seenPeople = new Set<string>();
    const placeIds = new Set(illust.people.filter((p) => p.place).map((p) => p.id));
    for (const v of displayVerses) {
      /* 这一章按地名规则标的地点，不再另放一个同地点的旧标记（免得一个地方两个小图） */
      const raw = v.coveredVerses.flatMap((cv) => layout.marksByVerse.get(cv) ?? []).filter((m) => !(m.anchor && placeIds.has(m.id)));
      /* 繁体译本里人名写法不同：简体找不到再按繁体找，和界面语言无关 */
      const resolved = addPersonTextMarks(v.text, resolveVerseTextMarks(v.text, raw, toZhTwText), illust.people, seenPeople, toZhTwText);
      if (resolved) marks.set(v.verse, resolved);
    }
    /* 路线小图放在第一段行程讲完的那一段后面 */
    const routeAfter = illustRoute ? (endOf.get(illustRoute.legs[0]!.v[1]) ?? null) : null;
    return { plates: layout.platesAfterVerse, carousels: layout.carouselsAfterVerse, marks, routeAfter };
  }, [illust, illustRoute, paragraphEndOf, displayVerses]);

  /* 原文参考（仅和合本简繁译本）：常用词点开看原文，和插图标记共用一条渲染管线 */
  const isCuvTranslation = translationId.startsWith("cuv");
  const theologyNotes = useTheologyChapterNotes(bookId, chapter, isCuvTranslation && locale !== "en");
  const orig = useOriginalWords(bookId.toUpperCase(), chapter, typography.showOriginalWords && isCuvTranslation && locale !== "en");
  const origMarks = useMemo(() => {
    if (!orig) return null;
    const rowsByVerse = new Map<number, ReadOrigWordRow[]>();
    for (const row of orig.rows) {
      const list = rowsByVerse.get(row[0]);
      if (list) list.push(row);
      else rowsByVerse.set(row[0], [row]);
    }
    const m = new Map<number, ReadIllustrationTextMark[]>();
    for (const dv of displayVerses) {
      const rows = rowsByVerse.get(dv.verse);
      if (!rows?.length) continue;
      const marks = resolveOriginalWordMarks(dv.text, dv.verse, rows, orig.data, null, toZhTwText);
      if (marks?.length) m.set(dv.verse, marks);
    }
    return m;
  }, [orig, displayVerses]);
  /* 词条注释（仅和合本简繁译本）：优先级 人名地名 > 词条 > 原文词 */
  const noteMarks = useWordNoteMarks(bookId.toUpperCase(), chapter, typography.showWordNotes && isCuvTranslation && locale !== "en", displayVerses, toZhTwText);
  const verseMarks = useCallback(
    (verse: number): ReadIllustrationTextMark[] | null =>
      heresy.attach(verse, doctrine.attach(verse, mergeWithOriginalWordMarks(mergeWithOriginalWordMarks(illustLayout?.marks.get(verse) ?? null, noteMarks?.get(verse) ?? null), origMarks?.get(verse) ?? null))),
    [illustLayout, noteMarks, origMarks, doctrine.attach, heresy.attach],
  );

  const nativeMatchesThisChapter =
    supported && nativeScripture.isPlaying && nativeScripture.bookId === bookId.toUpperCase() && nativeScripture.chapter === chapter;
  /** 选了故事版但这一章没录时，放的是回退的语音，高亮要跟真正在放的那种 */
  const playingVoice = tryParseCuvChapterAudioEffectiveSrc(effectiveSrc)?.voiceId;
  const followVoice = playingVoice ?? (isStoryVoiceId(playVoice) ? "mandarin" : playVoice);
  const audioMatchesThisChapter = (() => {
    if (!supported) return false;
    if (nativeMatchesThisChapter) return true;
    if (!playing || !effectiveSrc.trim()) return false;
    const parsed = tryParseCuvChapterAudioEffectiveSrc(effectiveSrc.trim());
    if (parsed && parsed.bookId === bookId.toUpperCase() && parsed.chapter === chapter) return true;
    return Boolean(resolvedChapterSrc) && shellPlaybackUrlsEqual(resolvedChapterSrc!, effectiveSrc.trim());
  })();
  const follow = useReadChapterFollowSentence({
    enabled: audioMatchesThisChapter,
    translationId: chapterAudioTranslationId,
    voiceId: followVoice,
    bookId,
    chapter,
    verses: displayVerses,
    getPlaybackProgress: nativeMatchesThisChapter ? nativeScripture.getProgress : getPlaybackProgress,
    subscribePlaybackProgress: nativeMatchesThisChapter ? nativeScripture.subscribeProgress : subscribePlaybackProgress,
  });
  const activeVerseForChapter = follow.verse ?? (nativeMatchesThisChapter ? nativeScripture.verse : null);
  const activeIndex = useMemo(() => {
    if (activeVerseForChapter == null) return null;
    const targetVerse = verseToPrimary.get(activeVerseForChapter) ?? activeVerseForChapter;
    const i = displayVerses.findIndex((v) => v.verse === targetVerse);
    return i >= 0 ? i : null;
  }, [activeVerseForChapter, displayVerses, verseToPrimary]);

  // 跟读时正在读的那句自动滚到中间（D-378）；跟读期间章页播放坞常驻，按有坞留白
  const followKey = activeVerseForChapter == null ? null : `${activeVerseForChapter}:${follow.sentence?.start ?? -1}`;
  useReadFollowAutoCenter({ followKey, activeIndex, verseElRefs, audioDockVisible: true });

  useEffect(() => {
    void recordTodayReadingChapterFraction(bookId, chapter, 0.1);
  }, [bookId, chapter]);

  const searchFocusVerses = useReadChapterSearchFocus({
    anchorKey,
    initialFocusVerse,
    initialFocusVerseEnd: focusVerseEndFromUrl,
    displayVerses,
    verseToPrimary,
    verseElRefs,
    audioDockVisible: playing && audioMatchesThisChapter,
    followVerse: activeVerseForChapter,
  });

  const translationName = useMemo(() => {
    const row = translationCatalog.find((tr) => tr.id === translationId);
    if (!row) return translationId.toUpperCase();
    return locale === "en" ? row.labelEn : locale === "zh-TW" ? toZhTwText(row.labelZh) : row.labelZh;
  }, [locale, translationCatalog, translationId]);

  const selection = useReadVerseSelection({
    bookId,
    bookName,
    chapter,
    translationId,
    locale,
    displayVerses,
    translationName,
    isBookmarked,
    toggleBookmark: toggleVerseBookmark,
    highlightMap: highlightedVerseIndexes,
    onHighlightsChanged: (next, color) => {
      setHighlightedVerseIndexes(next);
      if (color) setActiveHighlightColor(color);
    },
    onShareCard: setShareCardPayload,
    onFeedback: setBookmarkFeedback,
  });
  const clearSelection = selection.clear;
  const [prayOpen, setPrayOpen] = useState(false);
  const prayerIds = useVersePrayerIds(bookId, chapter, selection.selected, locale !== "en" && selection.active);

  useEffect(() => {
    clearSelection();
  }, [bookId, chapter, clearSelection]);

  const onVerseDoubleClick = useCallback((v: DisplayChapterVerse<LoadedChapterVerse>) => {
    if (highlightModeActive || selection.active) return;
    void (async () => {
      const ref = {
        bookId,
        bookName,
        chapter,
        verse: v.verse,
        verseEnd: v.verseEnd,
        translationId,
        text: v.text,
      };
      const added = await toggleVerseBookmark(ref);
      if (added) await copyPlainText(formatScriptureVerseClipboard(ref)); // 剪贴板失败不阻断收藏
      setBookmarkFeedback(
        added ? t("pages.read.verseBookmarkSaved") : t("pages.read.verseBookmarkRemoved"),
      );
    })();
  }, [bookId, bookName, chapter, highlightModeActive, selection.active, t, toggleVerseBookmark, translationId]);

  // 长按 / 右键一节：开始选经文（已在选时加选或取消这一节）
  const startVerseSelection = selection.startOrToggle;
  const openVerseActionMenu = useCallback((v: DisplayChapterVerse<LoadedChapterVerse>) => {
    if (highlightModeActive) return;
    startVerseSelection(v.verse);
  }, [highlightModeActive, startVerseSelection]);


  const runOpenHighlightEditor = () => {
    const draft = cloneHighlightMap(highlightedVerseIndexes);
    setHighlightDraftMap(draft);
    highlightDraftMapRef.current = draft;
    setHighlightModeActive(true);
    clearSelection();
  };

  const toggleVerseHighlightUnit = useCallback((
    verse: number,
    start: number,
    end: number,
    color: string,
  ) => {
    if (!highlightModeActive) return;
    const base = cloneHighlightMap(highlightDraftMapRef.current ?? highlightedVerseIndexesRef.current);
    const next = new Map(base.get(verse) ?? []);
    let allSelected = true;
    for (let i = start; i < end; i += 1) {
      if (!next.has(i)) {
        allSelected = false;
        break;
      }
    }
    for (let i = start; i < end; i += 1) {
      if (allSelected) next.delete(i);
      else next.set(i, color);
    }
    if (next.size) base.set(verse, next);
    else base.delete(verse);
    highlightDraftMapRef.current = base;
    setHighlightDraftMap(base);
  }, [highlightModeActive]);

  const paintVerseHighlightUnit = useCallback((
    verse: number,
    start: number,
    end: number,
    mode: "add" | "remove",
    color: string,
  ) => {
    if (!highlightModeActive) return;
    const base = cloneHighlightMap(highlightDraftMapRef.current ?? highlightedVerseIndexesRef.current);
    const verseSet = new Map(base.get(verse) ?? []);
    for (let i = start; i < end; i += 1) {
      if (mode === "add") verseSet.set(i, color);
      else verseSet.delete(i);
    }
    if (verseSet.size) base.set(verse, verseSet);
    else base.delete(verse);
    highlightDraftMapRef.current = base;
    setHighlightDraftMap(base);
  }, [highlightModeActive]);

  const finishHighlightMode = () => {
    const latestDraft = highlightDraftMapRef.current ?? highlightDraftMap ?? highlightedVerseIndexes;
    const nextMap = cloneHighlightMap(latestDraft);
    const savedChars = countHighlightedChars(nextMap);
    setHighlightedVerseIndexes(nextMap);
    setHighlightModeActive(false);
    setHighlightDraftMap(null);
    highlightDraftMapRef.current = null;

    const allVerses = new Set<number>([...highlightedVerseIndexes.keys(), ...nextMap.keys()]);
    for (const verse of Array.from(allVerses).sort((a, b) => a - b)) {
      writeVerseTextHighlightIndices(
        { translationId, bookId, chapter, verse },
        nextMap.get(verse)?.entries() ?? [],
      );
    }

    const persisted = readChapterVerseTextHighlights({ translationId, bookId, chapter });
    const persistedCount = countHighlightedChars(persisted);
    if (persistedCount > 0 || savedChars === 0) setHighlightedVerseIndexes(persisted);
    else setHighlightedVerseIndexes(nextMap);

    setBookmarkFeedback(
      savedChars > 0 ? t("pages.read.verseHighlightSaved") : t("pages.read.verseHighlightCleared"),
    );
  };

  return (
    <div
      data-cjk-scripture={primaryIsCjk ? "1" : undefined}
      className={[
        "read-chapter-verses-root",
        highlightModeActive ? "read-chapter-verses-root--highlight-mode" : "",
        selection.active ? "read-chapter-verses-root--selecting" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ReadVerseBookmarkFeedback message={bookmarkFeedback} onClear={() => setBookmarkFeedback(null)} />
      <ReadChapterContextSlot
        bookId={bookId.toUpperCase()}
        chapter={chapter}
        enabled={isCuvTranslation && locale !== "en"}
        zh={zhText}
        canOpenCard={Boolean(illust)}
        onOpen={openIllustOrWord}
        onOpenRoute={illustRoute ? () => openIllustRoute(Boolean(illustRoute.shot)) : null}
      />
      {useParagraphFlowLayout
        ? paragraphGroups.map((group, groupIndex) => {
            const firstVerse = group.verses[0];
            if (!firstVerse) return null;
            const headings = firstVerse.coveredVerses.flatMap((cv) => segmentMeta.headingByVerse.get(cv) ?? []);
            const showParagraphBreak = groupIndex > 0;
            const showParagraphRule = showParagraphBreak && headings.length > 0;
            return (
              <Fragment key={`pg:${firstVerse.verse}`}>
                {showParagraphBreak ? (
                  showParagraphRule ? (
                    <div
                      className="read-chapter-paragraph-break read-chapter-paragraph-break--rule"
                      aria-hidden="true"
                    />
                  ) : (
                    <div className="read-chapter-paragraph-break" aria-hidden="true" />
                  )
                ) : null}
                {headings.map((title, headingIndex) => (
                  <h2
                    key={`${bookId}:${chapter}:${firstVerse.verse}:h:${headingIndex}`}
                    className="read-chapter-segment-heading"
                  >
                    {title}
                  </h2>
                ))}
                <p className="read-chapter-verse-paragraph-flow">
                  {group.verses.map((v) => {
                    const i = displayVerses.findIndex((row) => row.verse === v.verse);
                      const bm = isBookmarked({ translationId, bookId, chapter, verse: v.verse });
                      const isActive = !searchFocusVerses.has(v.verse) && !bm && activeIndex !== null && i === activeIndex;
                      return (
                      <ReadChapterInlineVerseChunk
                        key={`pv:${v.verse}`}
                        verse={v}
                        index={i}
                        onVerseRef={registerVerseEl}
                        translationId={translationId}
                        bookId={bookId}
                        chapter={chapter}
                        searchFocus={searchFocusVerses.has(v.verse) && !verseHasSearchKeyword(v.text, searchQueryFromUrl)}
                        searchKeyword={
                          searchFocusVerses.has(v.verse) && searchQueryFromUrl
                            ? searchQueryFromUrl
                            : null
                        }
                        bookmarked={bm}
                        active={isActive}
                        audioFollowRange={isActive && follow.verse === v.verse ? follow.sentence : null}
                        highlightModeActive={highlightModeActive}
                        highlightedIndexes={activeHighlightMap.get(v.verse) ?? null}
                        activeHighlightColor={activeHighlightColor}
                        xrefBundle={xrefsByVerse?.get(v.verse)}
                        selectionMode={selection.active}
                        selected={selection.selected.includes(v.verse)}
                        onToggleSelected={selection.toggle}
                        onToggleHighlightUnit={toggleVerseHighlightUnit}
                        onPaintHighlightUnit={paintVerseHighlightUnit}
                        onDoubleClick={onVerseDoubleClick}
                        onOpenActionMenu={openVerseActionMenu}
                        onOpenXref={handleOpenXref}
                        t={t}
                        enableLongPress={!isWideScreen}
                        illustMarks={verseMarks(v.verse)}
                        onOpenIllust={openIllustOrWord}
                      />
                    );
                  })}
                </p>
                {illust && illustLayout?.plates.has(group.verses[group.verses.length - 1]!.verse) ? (
                  <ReadIllustrationPlate
                    data={illust.data}
                    id={illustLayout.plates.get(group.verses[group.verses.length - 1]!.verse)!}
                    ids={illustLayout.carousels.get(group.verses[group.verses.length - 1]!.verse)}
                    bookId={bookId}
                    chapter={chapter}
                    zh={zhText}
                    onOpen={setOpenIllustId}
                  />
                ) : null}
                {illustRoute && illustLayout?.routeAfter === group.verses[group.verses.length - 1]!.verse ? (
                  <ReadRoutePlate route={illustRoute} zh={zhText} onOpen={openIllustRoute} />
                ) : null}
                <ReadAfterVerse bookId={bookId} chapter={chapter} after={group.verses[group.verses.length - 1]!.verse} last={groupIndex === paragraphGroups.length - 1} endOf={paragraphEndOf} notes={theologyNotes} zh={zhText} />
              </Fragment>
            );
          })
        : displayVerses.map((v, i) => {
          const bm = isBookmarked({ translationId, bookId, chapter, verse: v.verse });
          const isActive = !searchFocusVerses.has(v.verse) && !bm && activeIndex !== null && i === activeIndex;
          return (
            <Fragment key={`${bookId}:${chapter}:${v.verse}`}>
            <ReadChapterVerseParagraph
              verse={v}
              index={i}
              bookId={bookId}
              chapter={chapter}
              translationId={translationId}
              headings={v.coveredVerses.flatMap((cv) => segmentMeta.headingByVerse.get(cv) ?? [])}
              showParagraphBreak={i > 0 && v.coveredVerses.some((cv) => segmentMeta.paragraphStarts.has(cv))}
              searchFocus={searchFocusVerses.has(v.verse) && !verseHasSearchKeyword(v.text, searchQueryFromUrl)}
              searchKeyword={
                searchFocusVerses.has(v.verse) && searchQueryFromUrl ? searchQueryFromUrl : null
              }
              bookmarked={bm}
              active={isActive}
              audioFollowRange={isActive && follow.verse === v.verse ? follow.sentence : null}
              contrastLines={contrastByVerse?.get(v.verse) ?? null}
              xrefBundle={xrefsByVerse?.get(v.verse)}
              highlightModeActive={highlightModeActive}
              highlightedIndexes={activeHighlightMap.get(v.verse) ?? null}
              activeHighlightColor={activeHighlightColor}
              selectionMode={selection.active}
              selected={selection.selected.includes(v.verse)}
              onToggleSelected={selection.toggle}
              onToggleHighlightUnit={toggleVerseHighlightUnit}
              onPaintHighlightUnit={paintVerseHighlightUnit}
              onDoubleClick={onVerseDoubleClick}
              onOpenActionMenu={openVerseActionMenu}
              onOpenXref={handleOpenXref}
              onVerseRef={registerVerseEl}
              t={t}
              enableLongPress={!isWideScreen}
              illustMarks={verseMarks(v.verse)}
              onOpenIllust={openIllustOrWord}
            />
            {illust && illustLayout?.plates.has(v.verse) ? (
              <ReadIllustrationPlate data={illust.data} id={illustLayout.plates.get(v.verse)!} ids={illustLayout.carousels.get(v.verse)} bookId={bookId} chapter={chapter} zh={zhText} onOpen={setOpenIllustId} />
            ) : null}
            {illustRoute && illustLayout?.routeAfter === v.verse ? <ReadRoutePlate route={illustRoute} zh={zhText} onOpen={openIllustRoute} /> : null}
            <ReadAfterVerse bookId={bookId} chapter={chapter} after={v.verse} last={i === displayVerses.length - 1} endOf={paragraphEndOf} notes={theologyNotes} zh={zhText} />
            </Fragment>
          );
        })}
      {illust ? (
        <ReadIllustrationSheet
          data={illust.data}
          id={openIllustId}
          zh={zhText}
          closeLabel={t("pages.read.chapterJumpClose")}
          onOpen={setOpenIllustId}
          onClose={closeIllust}
          extra={
            openIllustId === "route-map" && illustRoute?.shot
              ? { title: READ_ROUTE_MAP_TITLE, body: <ReadRouteMapBody shot={illustRoute.shot} zh={zhText} />, full: true }
              : openIllustId === "route" && illustRoute
                ? { title: "本章行程", body: <ReadRouteSheetBody route={illustRoute} zh={zhText} /> }
                : null
          }
        />
      ) : null}
      <ReadWordNoteSheet
        id={openNoteId}
        zh={zhText}
        closeLabel={t("pages.read.chapterJumpClose")}
        onClose={() => setOpenNoteId(null)}
        onOpenNote={setOpenNoteId}
        canOpenCard={(cid) => Boolean(illust?.data.people?.[cid] || illust?.data.places?.[cid])}
        onOpenCard={(cid) => {
          setOpenNoteId(null);
          setOpenIllustId(cid);
        }}
      />
      <ReadDoctrineSheet {...doctrine.sheetProps} closeLabel={t("pages.read.chapterJumpClose")} />
      <ReadHeresySheet {...heresy.sheetProps} closeLabel={t("pages.read.chapterJumpClose")} />
      <ReadOriginalWordSheet id={openWordId} zh={zhText} closeLabel={t("pages.read.chapterJumpClose")} onClose={() => setOpenWordId(null)} />
      <VerseShareCardModal
        payload={shareCardPayload}
        onClose={() => setShareCardPayload(null)}
      />
      {highlightModeActive ? (
        <ReadChapterHighlightModeBar
          activeColor={activeHighlightColor}
          onColorChange={setActiveHighlightColor}
          onDone={finishHighlightMode}
        />
      ) : null}
      {selection.active && !highlightModeActive ? (
        <ReadChapterVerseSelectionBar
          count={selection.selected.length}
          reference={selection.reference}
          bookmarked={selection.allBookmarked}
          currentColor={selection.currentColor}
          onCopy={selection.copy}
          onShare={selection.share}
          onToggleBookmark={selection.toggleBookmarks}
          onPickColor={selection.paint}
          onShareCard={selection.openShareCard}
          onFineBrush={runOpenHighlightEditor}
          onPray={prayerIds.length ? () => setPrayOpen(true) : undefined}
          onCancel={selection.clear}
        />
      ) : null}
      <ReadVersePrayerSheet open={prayOpen && prayerIds.length > 0} ids={prayerIds} reference={selection.reference} onClose={() => setPrayOpen(false)} />
      <ReadChapterVerseXrefSheet
        open={!isWideScreen && xrefSheetVerse != null}
        onClose={() => setXrefSheetVerse(null)}
        translationId={translationId}
        bookName={bookName}
        chapter={chapter}
        verse={xrefSheetVerse ?? 0}
        bundle={xrefSheetBundle}
      />
    </div>
  );
}

