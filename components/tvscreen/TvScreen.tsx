"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTvAudioPlayer, tvBeacon as beacon } from "./tv-audio-player";
import { TvSceneBackground, useTvMotion } from "./TvSceneBackground";
import type { TvScene } from "./tv-scenes";
import { TvScriptureDisplay } from "./TvScriptureDisplay";
import { useHomePrayerVerseFeedContext, useHomeVerseDisplay } from "@/components/home/HomePrayerVerseFeedContext";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { buildGoldenVerseAudioRemoteSrc } from "@/lib/bible/golden-verse-audio";
import { parseVerseKey } from "@/lib/bible/parse-verse-key";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import type { AppLocale } from "@/lib/i18n/config";
import { resolveChapterAudioPlayableSrc, translationSupportsChapterAudio } from "@/lib/bible/read-chapter-audio";
import { parseCuvChapterVerseTimingsPayload, verseNumberAtChapterAudioTime } from "@/lib/bible/cuv-chapter-verse-timings";
import { LOCAL_SUBSTITUTE_TRANSLATION_IDS } from "@/lib/bible/local-substitute-translation-ids";
import { loadStaticChapterVersesClient } from "@/lib/read/read-chapter-client";

import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { resolveTodayReadingAudioStart } from "@/lib/read/today-reading-audio-start";
import { resolveTodayPlanScriptureStartTarget, writeTodayPlanScriptureResume } from "@/lib/read/today-plan-scripture-resume";
import { resolveLocalTodayReadingScopeKey } from "@/lib/read/today-reading-done";
import { useAskbibleUser } from "@/components/auth/AskbibleUserProvider";
import { scheduleMemberReadingSyncWeb } from "@/lib/member-reading-sync/client/run-member-reading-sync-web";
import { readLastReadPosition } from "@/lib/read/read-last-position";
import { shippedPublicMusicCompanionStore } from "@/lib/music-companion/shipped-store";
import { inferTrackAlbumFromCompanionTrack } from "@/lib/music/album-playback";
import { resolveDirectMediaAudioUrl, warmAudioMetadata } from "@/lib/media/web-audio-fast-start";
import { clearCachesAndReload } from "@/lib/dom/hard-reload";
import { useEndpointBase } from "@/lib/endpoints/use-endpoint-base";

/** 遥控器数字键 → 专辑。改这里，屏幕上的说明跟着变。 */
const ALBUM_KEYS: Record<string, { album: string; label: string }> = {
  "1": { album: "安静", label: "轻音乐" },
  "3": { album: "下午茶", label: "下午茶轻快" },
  "4": { album: "专注", label: "专注" },
  "6": { album: "睡眠", label: "睡眠" },
};
const LEGEND = ["1 轻音乐", "2 金句朗读", "3 下午茶轻快", "4 专注", "5 清缓存重载", "6 睡眠", "7 TovCore", "8 今日读经", "9 暂停/继续", "↑↓ 换一首", "← → 换场景", "0 切换场景"];
const LEGEND_EN = ["1 Quiet music", "2 Verse audio", "3 Afternoon tea", "4 Focus", "5 Clear cache & reload", "6 Sleep", "7 TovCore", "8 Today’s reading", "9 Pause / resume", "↑↓ Next track", "← → Next scene", "0 Change scene"];
const LEGEND_MS = 10_000;

type PlanChapter = { bookId: string; chapter: number };

/**
 * 挑一张专辑里的一首曲子，地址直连 R2 媒体域（`/music/uploads/*` 走主站会多一次 302 往返，实测多等约 0.5–1.2s）。
 */
function pickTrack(album: string, avoid?: string, mediaBase?: string): string | null {
  const tracks = (shippedPublicMusicCompanionStore.audioTracks ?? []).filter(
    (t) => inferTrackAlbumFromCompanionTrack(t) === album,
  );
  if (tracks.length === 0) return null;
  const candidates = tracks
    .map((t) => resolveDirectMediaAudioUrl(t.src, mediaBase))
    .filter((src) => Boolean(src) && src !== avoid);
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

type Translation = { id: string; labelZh: string; labelEn: string; language: string };
export function TvScreen({ videos, translations }: { videos: TvScene[]; translations: Translation[] }) {
  const { locale, setLocale } = useLocale();
  const [selectedVersion, setSelectedVersion] = useState("");
  const [fontStep, setFontStep] = useState(1);
  const [scriptureFont, setScriptureFont] = useState<"sans" | "serif">("sans");
  const [parchmentOn, setParchmentOn] = useState(false);
  useEffect(() => {
    try { setParchmentOn(localStorage.getItem("askbible-tv-parchment") === "1"); } catch { /* optional preference */ }
  }, []);
  const toggleParchment = () => {
    const next = !parchmentOn;
    setParchmentOn(next);
    try { localStorage.setItem("askbible-tv-parchment", next ? "1" : "0"); } catch { /* optional persistence */ }
  };
  const version = selectedVersion || (locale === "en" ? "web-en" : locale === "zh-TW" ? "cuv-trad" : "cuv-simp");
  const scale = [0.8, 1, 1.2, 1.4][fontStep];
  const copy = useCallback((zh: string, en: string) => locale === "en" ? en : locale === "zh-TW" ? toZhTwText(zh) : zh, [locale]);
  const noAudio = copy("此版本暂不支持朗读", "Audio is unavailable for this version");
  const goldenVersion = version === "cuv-simp" || version === "cuv-trad" ? "cuv-simp" : version === "web-en" ? "web-en" : null;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("askbible-tv-reading") || "{}");
      if (translations.some((t) => t.id === saved.version && (locale === "en" ? t.language.startsWith("en") : t.language.startsWith("zh")))) setSelectedVersion(saved.version);
      if ([0, 1, 2, 3].includes(saved.fontStep)) setFontStep(saved.fontStep);
      if (saved.font === "serif" || saved.font === "sans") setScriptureFont(saved.font);
    } catch { /* storage may be unavailable on TV */ }
  }, [translations, locale]);
  const saveSettings = (nextVersion: string, nextSize: number, nextFont: "sans" | "serif" = scriptureFont) => {
    try { localStorage.setItem("askbible-tv-reading", JSON.stringify({ version: nextVersion, fontStep: nextSize, font: nextFont })); } catch { /* optional persistence */ }
  };
  const { user, bootstrapped, logout } = useAskbibleUser();
  const [planLoading, setPlanLoading] = useState(false);
  const planRequestRef = useRef(0);
  useEffect(() => () => { planRequestRef.current += 1; }, []);
  const resumeAtRef = useRef(0);
  const { entriesByLocale, verseKeys, activeIndex, verseAudioSequenceActive, setVerseAudioSequenceActive, advanceVerseAudioNow, advanceVerseNow } = useHomePrayerVerseFeedContext();
  useHomeVerseDisplay();
  const [sceneIdx, setSceneIdx] = useState(0);
  const [motionOn, setMotionOn] = useTvMotion();
  const [legendOn, setLegendOn] = useState(true);
  const [toast, setToast] = useState("");
  const verseSequenceRef = useRef(false);
  const versePausedRef = useRef(false);
  const verseSourceRef = useRef("");
  const stopVerseSequence = useCallback(() => {
    verseSequenceRef.current = false;
    versePausedRef.current = false;
    setVerseAudioSequenceActive(false);
  }, [setVerseAudioSequenceActive]);
  useEffect(() => () => setVerseAudioSequenceActive(false), [setVerseAudioSequenceActive]);
  const musicRef = useRef<HTMLAudioElement>(null);
  const verseAudioRef = useRef<HTMLAudioElement>(null);
  const albumRef = useRef("安静");
  /** 每张专辑记住当前这一首：重复按同一个数字键不再随机换歌，也不用重下 26MB。 */
  const albumTrackRef = useRef<Record<string, string>>({});
  /** 金句音频连续失败次数（这节没生成音频 / 网络抖动）。 */
  const verseFailRef = useRef(0);
  const legendTimerRef = useRef<number | null>(null);
  const planRef = useRef<{ chapters: PlanChapter[]; i: number } | null>(null);
  const planAudioRef = useRef<HTMLAudioElement>(null);
  const mediaBase = useEndpointBase("media");
  /** 混音通道念的金句没有 <audio> 事件，念完 / 没录音从这里报 */
  const verseEvents = useRef({ ended: () => {}, failed: (_code: number | null, _src: string) => {} });
  const [player] = useState(() => createTvAudioPlayer({
    music: () => musicRef.current,
    verse: () => verseAudioRef.current,
    plan: () => planAudioRef.current,
    onVerseEnded: () => verseEvents.current.ended(),
    onVerseMissing: (src) => verseEvents.current.failed(404, src),
  }));
  const { play: playAudio, pause: pauseAudio } = player;
  useEffect(() => {
    const id = window.setInterval(() => player.tick(), 2000);
    return () => window.clearInterval(id);
  }, [player]);
  useEffect(() => {
    planRequestRef.current += 1;
    pauseAudio(planAudioRef.current);
    planRef.current = null;
    setPlanView(null);
  }, [user?.id, pauseAudio]);

  // 今日读经：当前章的经文与朗读进度
  const [planView, setPlanView] = useState<{ title: string; verses: string[]; cur: number } | null>(null);
  const planTimingsRef = useRef<{ verse: number; start: number; end: number }[] | null>(null);
  const chapterCacheRef = useRef<Record<string, { verse: number; text: string }[]>>({});
  const loadChapter = useCallback(async (bookId: string, chapter: number) => {
    const key = `${version}:${bookId}:${chapter}`;
    if (chapterCacheRef.current[key]) return chapterCacheRef.current[key];
    const staticRows = await loadStaticChapterVersesClient(version, bookId, chapter);
    if (staticRows?.length) {
      chapterCacheRef.current[key] = staticRows;
      return staticRows;
    }
    const query = new URLSearchParams({ translationId: version, bookId, chapter: String(chapter) });
    const response = await fetch(`/api/read/chapter?${query}`);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.includes("application/json")) throw new Error("chapter unavailable");
    const body = await response.json();
    if (!body.ok || body.data.translationId !== version) throw new Error("chapter unavailable");
    const rows = body.data.verses as { verse: number; text: string }[];
    chapterCacheRef.current[key] = rows;
    return rows;
  }, [version]);
  const [translatedVerse, setTranslatedVerse] = useState<{ identity: string; text: string } | null>(null);
  const verseKey = verseKeys?.[activeIndex] || "";
  const canonicalVersion = LOCAL_SUBSTITUTE_TRANSLATION_IDS[version] ?? version;
  const usesPoolBuiltinText =
    canonicalVersion === "cuv-simp" || canonicalVersion === "cuv-trad" || canonicalVersion === "web-en";
  const verseIdentity = `${version}:${verseKey}`;
  useEffect(() => {
    if (usesPoolBuiltinText) return;
    let cancelled = false;
    const start = parseVerseKey(verseKey);
    if (!start) return;
    const end = parseVerseKey(verseKey.split("-")[1] || verseKey);
    void loadChapter(start.bookId, start.chapter).then((rows) => {
      const text = rows.filter((r) => r.verse >= start.verse && r.verse <= (end?.verse || start.verse)).map((r) => r.text).join(" ");
      if (!cancelled) setTranslatedVerse({ identity: verseIdentity, text: text || copy("此版本暂无这段经文", "This passage is unavailable in this version") });
    }).catch(() => { if (!cancelled) setTranslatedVerse({ identity: verseIdentity, text: copy("经文加载失败，请切换版本重试", "Could not load this passage. Please select a version again.") }); });
    return () => { cancelled = true; };
  }, [usesPoolBuiltinText, verseKey, verseIdentity, loadChapter, copy]);
  const resetReading = () => {
    planRequestRef.current += 1;
    pauseAudio(planAudioRef.current);
    planAudioRef.current?.removeAttribute("src");
    player.stopVerse();
    stopVerseSequence();
    planRef.current = null;
    planTimingsRef.current = null;
    resumeAtRef.current = 0;
    setPlanView(null);
    setPlanLoading(false);
    player.restoreMusic();
  };
  const changeVersion = (id: string) => { resetReading(); setSelectedVersion(id); saveSettings(id, fontStep); };
  const changeLanguage = (next: AppLocale) => {
    resetReading();
    setLocale(next);
    const id = next === "en" ? "web-en" : next === "zh-TW" ? "cuv-trad" : "cuv-simp";
    setSelectedVersion(id); saveSettings(id, fontStep);
  };

  const entries = entriesByLocale[locale] ?? entriesByLocale["zh-CN"] ?? [];
  const entry = entries.length ? entries[activeIndex % entries.length] : null;
  const verseText = usesPoolBuiltinText
    ? (entry?.lines?.join(" ") || copy("正在加载经文…", "Loading passage…"))
    : translatedVerse?.identity === verseIdentity
      ? translatedVerse.text
      : (entry?.lines?.join(" ") || copy("正在加载经文…", "Loading passage…"));
  const video = videos.length ? videos[((sceneIdx % videos.length) + videos.length) % videos.length] : null;

  const say = useCallback((t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(""), 3000);
  }, []);

  const showLegend = useCallback(() => {
    setLegendOn(true);
    if (legendTimerRef.current != null) window.clearTimeout(legendTimerRef.current);
    legendTimerRef.current = window.setTimeout(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused.closest("[data-tv-controls]")) focused.blur();
      setLegendOn(false);
    }, LEGEND_MS);
  }, []);

  /** 取这张专辑当前该播的那首：同一张专辑沿用上一首（已预热），换专辑才重新挑。 */
  const trackForAlbum = useCallback(
    (album: string, avoid?: string) => {
      if (!avoid) {
        const current = albumTrackRef.current[album];
        if (current) return current;
      }
      const src = pickTrack(album, avoid, mediaBase);
      if (src) albumTrackRef.current[album] = src;
      return src;
    },
    [mediaBase],
  );

  // 媒体线路换了，之前记住的曲子地址要作废重挑
  useEffect(() => {
    albumTrackRef.current = {};
  }, [mediaBase]);

  /**
   * 电视上按数字键要等专辑曲下载（每首 26MB，冷取实测 3.4 秒才出声）。
   * 页面加载后先把每张专辑的那首曲子预热上：当前专辑挂到播放元素上（起播实测 2ms），
   * 其余专辑用离屏 audio 预热首段。
   */
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (player.busy()) return; // 已经在放了（换媒体线路会再跑一次）
      const a = musicRef.current;
      for (const { album } of Object.values(ALBUM_KEYS)) {
        const src = trackForAlbum(album);
        if (!src) continue;
        if (album === albumRef.current && a && a.paused) {
          a.preload = "auto";
          a.src = src;
          a.load();
        } else {
          warmAudioMetadata(src);
        }
      }
    }, 600);
    return () => window.clearTimeout(id);
  }, [trackForAlbum, player]);

  /**
   * 金句音频预热：当前节与下一节。
   * 用现成的 `warmAudioMetadata`（离屏 audio + preload=metadata），实测预热后起播 2ms。
   * 12-18 黑匣子：老电视同时只放得了一路音频，换节时离屏预热会把正在放的音乐挤停（每 28 秒停一次）。
   * 所以有声音在放时不预热，金句两节之间的停顿也算在放。
   */
  useEffect(() => {
    if (!goldenVersion || !verseKeys?.length) return;
    if (verseSequenceRef.current || player.busy()) return;
    const curKey = verseKeys[activeIndex];
    if (curKey) {
      const cur = buildGoldenVerseAudioRemoteSrc(curKey, goldenVersion, mediaBase);
      if (cur) warmAudioMetadata(cur);
    }
    const nextKey = verseKeys[(activeIndex + 1) % verseKeys.length];
    if (nextKey) {
      const next = buildGoldenVerseAudioRemoteSrc(nextKey, goldenVersion, mediaBase);
      if (next) warmAudioMetadata(next);
    }
  }, [verseKeys, activeIndex, goldenVersion, mediaBase, player]);

  const playAlbum = useCallback(
    (album: string, label: string, avoid?: string) => {
      const a = musicRef.current;
      if (!a) return;
      const src = trackForAlbum(album, avoid);
      if (!src) {
        say(`${label}：没有曲目`);
        return;
      }
      stopVerseSequence();
      player.stopVerse();
      player.forgetYield();
      pauseAudio(planAudioRef.current);
      planRequestRef.current += 1;
      planRef.current = null;
      setPlanView(null);
      albumRef.current = album;
      a.volume = 1;
      if (a.getAttribute("src") !== src) {
        a.preload = "auto";
        a.src = src;
        a.load();
      }
      void playAudio(a).then(
        () => say(`正在播放：${label}`),
        (err) => {
          say("按遥控器任意键开始播放");
          beacon({ what: "music-play-rejected", name: err?.name, msg: String(err?.message ?? "").slice(0, 120), src });
        },
      );
    },
    [say, player, playAudio, pauseAudio, stopVerseSequence, trackForAlbum],
  );

  // 一首放完接同专辑的下一首
  const onMusicEnded = useCallback(() => {
    const a = musicRef.current;
    if (!a) return;
    const src = trackForAlbum(albumRef.current, a.getAttribute("src") ?? undefined);
    if (!src) return;
    a.src = src;
    void playAudio(a).catch(() => say("音乐播放失败"));
  }, [playAudio, say, trackForAlbum]);

  // 金句结束后推进共用经文池；轮播计时在连续朗读期间暂停。
  const onVerseAudioEnded = useCallback(() => {
    verseFailRef.current = 0;
    if (verseSequenceRef.current && !versePausedRef.current) advanceVerseAudioNow();
  }, [advanceVerseAudioNow]);

  const loadPlanChapterText = useCallback(async (bookId: string, chapter: number, title: string) => {
    const request = planRequestRef.current;
    const isCurrent = () => request === planRequestRef.current && planRef.current?.chapters[planRef.current.i]?.bookId === bookId && planRef.current?.chapters[planRef.current.i]?.chapter === chapter;
    planTimingsRef.current = null;
    setPlanView({ title, verses: [], cur: 0 });
    try {
      const rows = await loadChapter(bookId, chapter);
      const verses = Array.from({ length: Math.max(...rows.map((r) => r.verse)) }, (_, i) => rows.find((r) => r.verse === i + 1)?.text || "");
      if (!isCurrent()) return;
      setPlanView({ title, verses, cur: 0 });
      for (const u of (version === "cuv-simp" || version === "cuv-trad" ? [`/verse-timings/cuv-v20/${bookId}-${chapter}.json`] : [])) {
        try {
          const r = await fetch(u);
          if (!r.ok) continue;
          const timings = parseCuvChapterVerseTimingsPayload(await r.json());
          if (!isCurrent()) return;
          planTimingsRef.current = timings;
          break;
        } catch {
          /* 试下一个 */
        }
      }
    } catch {
      if (isCurrent()) say(copy("经文加载失败", "Could not load passage"));
    }
  }, [loadChapter, version, say, copy]);

  const planDbgRef = useRef(0);
  const onPlanTime = useCallback(() => {
    const a = planAudioRef.current;
    if (!a) return;
    const ch = planRef.current?.chapters[planRef.current.i];
    if (ch && a.getAttribute("src") && a.currentTime > 0) writeTodayPlanScriptureResume({ ...ch, scopeKey: resolveLocalTodayReadingScopeKey(), positionSec: a.currentTime });
    const nowMs = Date.now();
    if (nowMs - planDbgRef.current > 15000) {
      planDbgRef.current = nowMs;
      const st = planRef.current;
      beacon({
        what: "plan-sync",
        ch: st ? `${st.chapters[st.i]?.bookId}-${st.chapters[st.i]?.chapter}` : "",
        t: Math.round(a.currentTime * 10) / 10,
        dur: Math.round((a.duration || 0) * 10) / 10,
        timings: planTimingsRef.current ? planTimingsRef.current.length : 0,
      });
    }
    setPlanView((pv) => {
      if (!pv || pv.verses.length === 0) return pv;
      const t = a.currentTime;
      let cur = 0;
      const tm = planTimingsRef.current;
      // Only the timing track aligned to this recording can drive highlighting.
      if (!tm?.length || a.paused) return pv;
      cur = (verseNumberAtChapterAudioTime(t, tm) ?? 1) - 1;
      cur = Math.max(0, Math.min(pv.verses.length - 1, cur));
      return cur === pv.cur ? pv : { ...pv, cur };
    });
  }, []);

  // 旧电视的 timeupdate 触发很稀，读经时另用定时器每 0.3 秒对一次时间
  const planActive = planView !== null;
  const showParchment = planActive && parchmentOn;
  useEffect(() => {
    if (!planActive) return;
    const id = window.setInterval(onPlanTime, 300);
    return () => window.clearInterval(id);
  }, [planActive, onPlanTime]);

  const playPlanChapter = useCallback(
    async (i: number) => {
      const st = planRef.current;
      const a = planAudioRef.current;
      if (!st || !a) return;
      const ch = st.chapters[i];
      if (!ch) {
        planRef.current = null;
        setPlanView(null);
        say(copy("今日读经读完了", "Today’s reading is complete"));
        if (musicRef.current) void playAudio(musicRef.current).catch(() => {});
        return;
      }
      pauseAudio(a);
      a.removeAttribute("src");
      st.i = i;
      pauseAudio(musicRef.current);
      player.stopVerse();
      player.forgetYield();
      stopVerseSequence();
      const request = ++planRequestRef.current;
      const name = `${getScriptureBookDisplayName(ch.bookId, locale)} ${ch.chapter}`;
      void loadPlanChapterText(ch.bookId, ch.chapter, name);
      if (!translationSupportsChapterAudio(version)) { say(noAudio); return; }
      let result;
      try { result = await resolveChapterAudioPlayableSrc({ translationId: version, bookName: getScriptureBookDisplayName(ch.bookId, "zh-CN"), ...ch }); }
      catch { if (request === planRequestRef.current) say(copy("这一章音频暂不可用", "Audio is unavailable for this chapter")); return; }
      if (request !== planRequestRef.current) return;
      if (!result.ok) { say(copy("这一章音频暂不可用", "Audio is unavailable for this chapter")); return; }
      a.src = result.src;
      void playAudio(a).then(
        () => say(`${copy("今日读经", "Today’s reading")}: ${name} (${i + 1}/${st.chapters.length})`),
        () => say(copy("读经播放失败", "Could not play chapter audio")),
      );
    },
    [say, loadPlanChapterText, player, playAudio, pauseAudio, stopVerseSequence, version, locale, noAudio, copy],
  );

  const startPlan = useCallback(async () => {
    if (!bootstrapped) { say("正在读取登录状态"); return; }
    if (planLoading) return;
    if (planRef.current) { playPlanChapter(planRef.current.i); return; }
    const request = ++planRequestRef.current;
    setPlanLoading(true);
    try {
      if (user) {
        say("正在同步读经进度");
        const outcome = await scheduleMemberReadingSyncWeb();
        if (outcome !== "ok") { say("进度同步失败，请稍后重试"); return; }
      }
      const start = await resolveTodayReadingAudioStart();
      if (request !== planRequestRef.current) return;
      if (!start) { say("暂无今日读经计划"); return; }
      const resume = resolveTodayPlanScriptureStartTarget(start.queue);
      const last = readLastReadPosition();
      const target = resume && resume.startAtSec > 0 ? resume.target : last ?? resume?.target;
      const index = start.queue.findIndex((ch) => ch.bookId === target?.bookId && ch.chapter === target?.chapter);
      planRef.current = { chapters: start.queue, i: Math.max(0, index) };
      resumeAtRef.current = (version === "cuv-simp" || version === "cuv-trad") && resume && index >= 0 && resume.target.bookId === target?.bookId && resume.target.chapter === target?.chapter ? resume.startAtSec : 0;
      playPlanChapter(planRef.current.i);
    } catch { say("读经进度加载失败，请重试"); }
    finally { setPlanLoading(false); }
  }, [bootstrapped, user, planLoading, playPlanChapter, say, version]);

  const onPlanEnded = useCallback(() => {
    const st = planRef.current;
    if (!st?.chapters.length) return;
    resumeAtRef.current = 0;
    void playPlanChapter((st.i + 1) % st.chapters.length);
  }, [playPlanChapter]);

  const playVerseAudio = useCallback(() => {
    const key = verseKeys?.[activeIndex];
    const src = key && goldenVersion ? buildGoldenVerseAudioRemoteSrc(key, goldenVersion, mediaBase) : null;
    const v = verseAudioRef.current;
    if (!v || !src) {
      player.stopVerse();
      stopVerseSequence();
      player.restoreMusic();
      say(copy("此版本暂无金句音频", "Verse audio is unavailable for this version"));
      return;
    }
    verseSequenceRef.current = true;
    versePausedRef.current = false;
    verseSourceRef.current = src;
    setVerseAudioSequenceActive(true);
    planRequestRef.current += 1;
    pauseAudio(planAudioRef.current);
    planRef.current = null;
    setPlanView(null);
    // 音乐接着放、只压低；怎么让两路同时出声归 tv-audio-player 管
    void player.playVerse(src).catch((err: unknown) => {
      if (v.error) return; // 这节没有音频 / 加载失败归 onError 管：换下一节接着念，别在这里把整条朗读停掉
      if ((err as { name?: string } | null)?.name === "AbortError") return; // 没出声就被暂停（电视自己停的 / 紧接着换节）不算读不出来：不停朗读链，留给看门狗续播
      player.giveUp(v);
      stopVerseSequence();
      player.restoreMusic();
      say("朗读失败");
    });
  }, [activeIndex, goldenVersion, copy, say, verseKeys, player, playAudio, pauseAudio, setVerseAudioSequenceActive, stopVerseSequence, mediaBase]);

  useEffect(() => {
    if (!verseSequenceRef.current || versePausedRef.current) return;
    const key = verseKeys?.[activeIndex];
    const src = key && goldenVersion ? buildGoldenVerseAudioRemoteSrc(key, goldenVersion, mediaBase) : null;
    if (src !== verseSourceRef.current) playVerseAudio();
  }, [activeIndex, goldenVersion, verseKeys, playVerseAudio]);

  const reportAudio = useCallback(
    (which: string) => (e: React.SyntheticEvent<HTMLAudioElement>) => {
      const a = e.currentTarget;
      say(`${which}加载失败（错误 ${a.error?.code ?? "?"}）`);
      try {
        navigator.sendBeacon?.(
          "/api/tv-report",
          JSON.stringify({ tv: "audio", which, src: a.currentSrc || a.src, errCode: a.error?.code, errMsg: a.error?.message, networkState: a.networkState, ua: navigator.userAgent }),
        );
      } catch {
        /* ignore */
      }
    },
    [say],
  );

  const onVerseAudioPlaying = useCallback(() => {
    verseFailRef.current = 0;
  }, []);

  /**
   * 金句音频加载失败：700 节精选里有 9 节没生成过音频（R2 404），网络抖动也会报错。
   * 以前这里直接停掉整条朗读链，电视上表现为「点 2 没声音」；现在换下一节继续读，
   * 连续 3 节都失败才停（那一段音频基本整个不可用）。
   */
  const onVerseFailed = useCallback(
    (code: number | null, src: string) => {
      verseFailRef.current += 1;
      beacon({ what: "verse-audio-error", code, fails: verseFailRef.current, src: src.slice(-70) });
      if (verseFailRef.current >= 3) {
        player.stopVerse();
        stopVerseSequence();
        player.restoreMusic();
        say(copy("金句音频加载失败", "Verse audio failed to load"));
        return;
      }
      say(copy("这节没有音频，换一节", "No audio for this verse — skipping"));
      // 用「立刻换一节」，不等朗读的 5 秒句间停顿：这里本来就是读不出来
      void advanceVerseNow();
    },
    [advanceVerseNow, copy, player, say, stopVerseSequence],
  );
  verseEvents.current = { ended: onVerseAudioEnded, failed: onVerseFailed };

  const runAction = useCallback((k: string) => {
    showLegend();
    beacon({ what: "tv-key", k, vis: document.visibilityState });
    if (ALBUM_KEYS[k]) playAlbum(ALBUM_KEYS[k].album, ALBUM_KEYS[k].label);
    else if (k === "5") {
      player.stopVerse();
      for (const a of [musicRef.current, planAudioRef.current]) pauseAudio(a);
      say(copy("正在清缓存，重新载入…", "Clearing cache and reloading…"));
      void clearCachesAndReload();
    }
    else if (k === "7") window.location.assign("https://tovcore.com/radio?tv=1");
    else if (k === "2") playVerseAudio();
    else if (k === "8") void startPlan();
    else if (k === "9") {
      const m = musicRef.current;
      if (verseSequenceRef.current) {
        if (!versePausedRef.current) {
          versePausedRef.current = true;
          player.pauseVerse();
        } else {
          versePausedRef.current = false;
          const key = verseKeys?.[activeIndex];
          const src = key && goldenVersion ? buildGoldenVerseAudioRemoteSrc(key, goldenVersion, mediaBase) : null;
          if (src !== verseSourceRef.current) playVerseAudio();
          else {
            if (player.verseFinished()) advanceVerseAudioNow();
            void player.resumeVerse().catch(() => {});
          }
        }
        return;
      }
      const cur = [planAudioRef.current, verseAudioRef.current, m].find((x) => x && !x.paused) ?? (planRef.current ? planAudioRef.current : m);
      if (cur && !cur.paused) pauseAudio(cur);
      else if (cur?.getAttribute("src")) void playAudio(cur).catch(() => {});
      else playAlbum("安静", "轻音乐");
    } else if (k === "ArrowUp" || k === "ArrowDown") playAlbum(albumRef.current, "换一首", musicRef.current?.getAttribute("src") ?? undefined);
    else if (k === "0" || k === "ArrowRight") setSceneIdx((i) => i + 1);
    else if (k === "ArrowLeft") setSceneIdx((i) => i - 1);
  }, [showLegend, playAlbum, playVerseAudio, startPlan, player, playAudio, pauseAudio, copy, say, verseKeys, activeIndex, goldenVersion, advanceVerseAudioNow, mediaBase]);
  const live = useRef(runAction);
  live.current = runAction;
  useEffect(() => {
    showLegend();
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("[data-tv-scripture]")) { if (e.key.startsWith("Arrow")) return; }
      const interactive = (e.target as HTMLElement)?.closest("button, a, input, select, textarea");
      if (interactive?.tagName === "SELECT") return;
      if (interactive && (e.key === "Enter" || e.key === " ")) return;
      if (interactive && e.key.startsWith("Arrow")) {
        const controls = Array.from(document.querySelectorAll<HTMLElement>("[data-tv-controls] button, [data-tv-controls] a, [data-tv-controls] select"));
        const at = controls.indexOf(interactive as HTMLElement);
        controls[(at + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) + controls.length) % controls.length]?.focus();
        e.preventDefault(); return;
      }
      let k = e.key;
      if (!/^[0-9]$/.test(k) && e.keyCode >= 48 && e.keyCode <= 57) k = String(e.keyCode - 48);
      else if (!/^[0-9]$/.test(k) && e.keyCode >= 96 && e.keyCode <= 105) k = String(e.keyCode - 96);
      if (k === "Enter" || k === " ") k = "9";
      if (/^[0-9]$/.test(k) || k.startsWith("Arrow")) { e.preventDefault(); live.current(k); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (legendTimerRef.current != null) window.clearTimeout(legendTimerRef.current);
    };
  }, [showLegend]);

  const planPage = useMemo(() => {
    if (!planView) return { start: 0, end: 0 };
    let start = 0;
    while (start < planView.verses.length) {
      let end = start;
      let chars = 0;
      while (end < planView.verses.length && (end === start ||
        (end - start < 4 && chars + planView.verses[end].length <= 160 / (scale * scale)))) {
        chars += planView.verses[end].length;
        end += 1;
      }
      if (planView.cur < end) return { start, end };
      start = end;
    }
    return { start: 0, end: 0 };
  }, [planView, scale]);

  return (
    <div
      onPointerMove={showLegend}
      onClick={showLegend}
      onFocusCapture={showLegend}
      onKeyDownCapture={showLegend}
      onChangeCapture={showLegend}
      style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "linear-gradient(160deg, #3b6f8f 0%, #5b8a6a 55%, #b0884a 100%)", overflow: "hidden", color: "var(--ab-c-white)" }}
    >
      {!showParchment && video?.posterSrc ? (
        <TvSceneBackground stillSrc={video.posterSrc} presetId={video.fxPresetId} motion={motionOn} />
      ) : null}
      {showParchment ? (
        <div data-tv-parchment aria-hidden="true" style={{ position: "absolute", inset: 0, background: '#ecd9b9 url("/read/parchment-scroll-bg-wide.jpg") center / 100% 100% no-repeat' }} />
      ) : null}
      {entry ? (
        <TvScriptureDisplay
          label={copy("经文", "Passage")}
          text={verseText}
          passage={planView?.verses.length ? {
            verses: showParchment ? planView.verses : planView.verses.slice(planPage.start, planPage.end),
            start: showParchment ? 0 : planPage.start,
            current: planView.cur,
          } : undefined}
          controlsVisible={legendOn}
          parchment={showParchment}
          reference={planView?.verses.length
            ? showParchment ? planView.title : `${planView.title}:${planPage.start + 1}${planPage.end > planPage.start + 1 ? `–${planPage.end}` : ""}`
            : `${entry.ref} · ${translations.find((t) => t.id === version)?.[locale === "en" ? "labelEn" : "labelZh"] ?? ""}`}
          scale={scale}
          font={scriptureFont}
        />
      ) : null}
      <div style={{ position: "absolute", left: "3vw", bottom: "3vh", textShadow: showParchment ? "none" : "0 1px 6px rgba(0,0,0,0.8)" }}>
        {toast ? <p style={{ margin: "0 0 1vh", fontSize: "min(1.8vw, 2.8vh)", fontWeight: 600, color: showParchment ? "var(--ab-c-bark-700)" : "inherit" }}>{toast}</p> : null}
        {legendOn ? (
          <div data-tv-controls
            style={{
              margin: 0,
              padding: "1.6vh 2vw",
              width: "94vw",
              boxSizing: "border-box",
              fontSize: "min(1.3vw, 2.2vh)",
              background: showParchment ? "rgb(var(--ab-c-bark-850-rgb) / 0.88)" : "rgba(0,0,0,0.45)",
              borderRadius: 16,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1vh 1.6vw", marginBottom: "1.2vh" }}>
              <label>{copy("语言", "Language")} <select aria-label={copy("语言", "Language")} value={locale} onChange={(e) => changeLanguage(e.target.value as AppLocale)} style={{ color: "white", background: "var(--ab-c-bark-850)", font: "inherit" }}><option value="zh-CN">简体中文</option><option value="zh-TW">繁體中文</option><option value="en">English</option></select></label>
              <label>{copy("圣经版本", "Bible version")} <select aria-label={copy("圣经版本", "Bible version")} value={version} onChange={(e) => changeVersion(e.target.value)} style={{ color: "white", background: "var(--ab-c-bark-850)", font: "inherit", maxWidth: "36vw" }}>{translations.filter((t) => locale === "en" ? t.language.startsWith("en") : t.language.startsWith("zh")).map((t) => <option key={t.id} value={t.id}>{locale === "en" ? t.labelEn : locale === "zh-TW" ? toZhTwText(t.labelZh) : t.labelZh} · {translationSupportsChapterAudio(t.id) ? copy("可朗读", "Audio") : copy("不能朗读", "No audio")}</option>)}</select></label>
              <label>{copy("字号", "Text size")} <select aria-label={copy("字号", "Text size")} value={fontStep} onChange={(e) => { const step = Number(e.target.value); setFontStep(step); saveSettings(version, step); }} style={{ color: "white", background: "var(--ab-c-bark-850)", font: "inherit" }}>{[copy("小", "Small"), copy("标准", "Standard"), copy("大", "Large"), copy("特大", "Extra large")].map((label, i) => <option key={i} value={i}>{label}</option>)}</select></label>
              <label>{copy("字体", "Font")} <select aria-label={copy("字体", "Font")} value={scriptureFont} onChange={(e) => { const font = e.target.value === "serif" ? "serif" : "sans"; setScriptureFont(font); saveSettings(version, fontStep, font); }} style={{ color: "white", background: "var(--ab-c-bark-850)", font: "inherit" }}><option value="sans">{copy("默认", "Default")}</option><option value="serif">{copy("宋体", "Serif")}</option></select></label>
              <button
                type="button"
                aria-pressed={motionOn}
                onClick={() => setMotionOn(!motionOn)}
                style={{ color: "inherit", font: "inherit", border: "1px solid currentColor", borderRadius: 6, padding: "0.4vh 0.8vw", background: motionOn ? "rgb(var(--ab-c-white-rgb) / 0.2)" : "transparent", cursor: "pointer" }}
              >{motionOn ? copy("动效：开", "Motion: on") : copy("动效：关", "Motion: off")}</button>
              {planActive ? <button
                type="button"
                aria-pressed={parchmentOn}
                onClick={toggleParchment}
                style={{ color: "inherit", font: "inherit", border: "1px solid currentColor", borderRadius: 6, padding: "0.4vh 0.8vw", background: parchmentOn ? "rgb(var(--ab-c-white-rgb) / 0.2)" : "transparent", cursor: "pointer" }}
              >{copy("羊皮卷", "Parchment")}</button> : null}
              <span role="status" style={{ opacity: 0.8 }}>{!translationSupportsChapterAudio(version) ? noAudio : !goldenVersion ? copy("整章可朗读 · 金句暂无音频", "Chapter audio available · No verse audio") : copy("整章与金句均可朗读", "Chapter and verse audio available")}</span>
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", columnGap: "2.4vw", rowGap: "0.6vh" }}>
            {LEGEND.map((l, index) => (
              <li key={l}><button type="button" onClick={() => runAction(l.startsWith("↑") ? "ArrowUp" : l.startsWith("←") ? "ArrowRight" : l[0])} style={{ color: "inherit", background: "transparent", border: 0, font: "inherit", padding: "0.5vh 0", cursor: "pointer", textShadow: "inherit" }}>{l === "8 今日读经" && planLoading ? copy("8 同步进度中…", "8 Syncing…") : copy(l, LEGEND_EN[index])}</button></li>
            ))}
            </ul>
            {planView && !showParchment ? <div><button onClick={() => setPlanView((p) => p ? { ...p, cur: Math.max(0, planPage.start - 1) } : p)}>{copy("上一页经文", "Previous passage")}</button> <button onClick={() => setPlanView((p) => p ? { ...p, cur: Math.min(p.verses.length - 1, planPage.end) } : p)}>{copy("下一页经文", "Next passage")}</button></div> : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6vh 2.4vw", marginTop: "0.6vh", overflowWrap: "anywhere" }}>
            <span>{user ? <button type="button" onClick={() => void logout().catch(() => say("退出失败，请重试"))} style={{ color: "inherit", background: "transparent", border: 0, font: "inherit", cursor: "pointer" }}>已登录 · {user.name || "我的账号"}（退出）</button> : <a href="/login?next=/tv" style={{ color: "inherit" }}>{copy("登录", "Sign in")}</a>}</span>
            <a href="/tv-check.html" style={{ color: "inherit" }}>{copy("检查页", "Diagnostics")}</a>
            </div>
          </div>
        ) : null}
      </div>
      <audio ref={musicRef} onEnded={onMusicEnded} onError={reportAudio("音乐")} preload="none" />
      <audio ref={planAudioRef} onLoadedMetadata={(e) => { if (resumeAtRef.current > 0) { e.currentTarget.currentTime = resumeAtRef.current; resumeAtRef.current = 0; } }} onEnded={onPlanEnded} onTimeUpdate={onPlanTime} onPlaying={onPlanTime} onError={reportAudio("读经")} preload="none" />
      <audio ref={verseAudioRef} data-keep-playing={verseAudioSequenceActive ? "1" : undefined} onEnded={onVerseAudioEnded} onPlaying={onVerseAudioPlaying} onError={(e) => onVerseFailed(e.currentTarget.error?.code ?? null, e.currentTarget.currentSrc || e.currentTarget.src || "")} preload="none" />
    </div>
  );
}
