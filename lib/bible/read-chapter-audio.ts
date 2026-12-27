import {
  resolveCuvChapterAudioPlayableSrc,
  resolveCuvChapterAudioPlayableSrcSync,
  translationSupportsCuvChapterAudio,
} from "@/lib/bible/cuv-chapter-audio";
import { isStoryVoiceId, readStoryFallbackVoice, type CuvChapterAudioVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { findStoryChapter, getStoryCatalog, refreshStoryCatalog, storyVoiceUrl } from "@/lib/story-bible/story-catalog";
import {
  resolveYouVersionChapterAudioPlayableSrc,
  translationHasVerifiedYouVersionChapterAudio,
} from "@/lib/bible/youversion-chapter-audio";
import {
  buildExternalWebChapterAudioUrl,
  resolveWebChapterAudioPlayableSrc,
  translationUsesWebChapterAudio,
} from "@/lib/bible/web-chapter-audio";
import {
  resolveEsvChapterAudioPlayableSrc,
  translationUsesEsvChapterAudio,
} from "@/lib/bible/esv-chapter-audio";

/** 中文译本都能选故事版语音（D-534） */
export function translationSupportsStoryVoice(translationId: string): boolean {
  return /^cuv|(^|-)zh(-|$)/.test(String(translationId || "").trim().toLowerCase());
}

/** 传了 voiceId 就把故事版也算上：没有自己朗读的中文译本，选了故事版也能听 */
export function translationSupportsChapterAudio(translationId: string, voiceId?: CuvChapterAudioVoiceId): boolean {
  return (
    (isStoryVoiceId(voiceId) && translationSupportsStoryVoice(translationId)) ||
    translationSupportsCuvChapterAudio(translationId) ||
    translationUsesWebChapterAudio(translationId) ||
    translationUsesEsvChapterAudio(translationId) ||
    translationHasVerifiedYouVersionChapterAudio(translationId)
  );
}

type ChapterAudioArgs = {
  translationId: string;
  bookName: string;
  bookId: string;
  chapter: number;
  voiceId?: CuvChapterAudioVoiceId;
};

/** 故事版没录这一章：换成选故事版之前的语音；译本自己没有朗读就放和合本 */
function storyFallbackArgs<T extends Omit<ChapterAudioArgs, "bookName">>(args: T): T {
  return {
    ...args,
    translationId: translationSupportsChapterAudio(args.translationId) ? args.translationId : "cuv-simp",
    voiceId: readStoryFallbackVoice(),
  };
}

const wantsStory = (args: Omit<ChapterAudioArgs, "bookName">) =>
  isStoryVoiceId(args.voiceId) && translationSupportsStoryVoice(args.translationId);

/**
 * 同步解析直连音源（和合本普通话 / WEB / KJV / BLM-ES），供点击播放时在用户手势同步帧内
 * 立即设置 `<audio src>` 并 `play()`，避免等待异步 Promise 微任务与网络接口而拖慢首响。
 * 需要走代理的译本（如 ESV / 潮州话）返回 `null`，回退异步 `resolveChapterAudioPlayableSrc`。
 */
export function resolveChapterAudioPlayableSrcSync(args: {
  translationId: string;
  bookId: string;
  chapter: number;
  voiceId?: CuvChapterAudioVoiceId;
}): { ok: true; src: string } | { ok: false } | null {
  if (wantsStory(args)) {
    const catalog = getStoryCatalog();
    if (!catalog) return null;
    const story = findStoryChapter(catalog, args.bookId, args.chapter, args.voiceId === "teochew-story");
    if (story) return { ok: true, src: storyVoiceUrl(story) };
    return resolveChapterAudioPlayableSrcSync(storyFallbackArgs(args));
  }
  if (translationUsesWebChapterAudio(args.translationId)) {
    const src = buildExternalWebChapterAudioUrl(args.bookId, args.chapter, args.translationId);
    return src ? { ok: true, src } : { ok: false };
  }
  if (
    translationUsesEsvChapterAudio(args.translationId) ||
    translationHasVerifiedYouVersionChapterAudio(args.translationId)
  ) {
    return null;
  }
  if (translationSupportsCuvChapterAudio(args.translationId)) {
    return resolveCuvChapterAudioPlayableSrcSync({
      bookId: args.bookId,
      chapter: args.chapter,
      voiceId: args.voiceId,
    });
  }
  return { ok: false };
}

export async function resolveChapterAudioPlayableSrc(
  args: ChapterAudioArgs,
): Promise<{ ok: true; src: string } | { ok: false }> {
  if (wantsStory(args)) {
    // 第一次用还没有清单：等它取回来；取不到就当没录，照样有声音
    if (!getStoryCatalog()) await refreshStoryCatalog();
    const story = findStoryChapter(getStoryCatalog(), args.bookId, args.chapter, args.voiceId === "teochew-story");
    if (story) return { ok: true, src: storyVoiceUrl(story) };
    return resolveChapterAudioPlayableSrc(storyFallbackArgs(args));
  }
  if (translationUsesWebChapterAudio(args.translationId)) {
    return resolveWebChapterAudioPlayableSrc({
      bookId: args.bookId,
      chapter: args.chapter,
      translationId: args.translationId,
    });
  }
  if (translationUsesEsvChapterAudio(args.translationId)) {
    return resolveEsvChapterAudioPlayableSrc({
      bookId: args.bookId,
      chapter: args.chapter,
    });
  }
  if (translationHasVerifiedYouVersionChapterAudio(args.translationId)) {
    return resolveYouVersionChapterAudioPlayableSrc({
      translationId: args.translationId,
      bookId: args.bookId,
      chapter: args.chapter,
    });
  }
  if (translationSupportsCuvChapterAudio(args.translationId)) {
    return resolveCuvChapterAudioPlayableSrc({
      bookName: args.bookName,
      bookId: args.bookId,
      chapter: args.chapter,
      voiceId: args.voiceId,
    });
  }
  return { ok: false };
}
