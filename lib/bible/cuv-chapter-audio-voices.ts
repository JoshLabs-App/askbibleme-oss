import { scriptureBooks, testamentForBookNumber } from "@/lib/bible/scripture-books";

export type CuvChapterAudioVoiceId = "mandarin" | "teochew-nt" | "story" | "teochew-story";
/** 录一章有一章的讲述语音：故事版、潮语讲古版（D-535） */
type StoryVoiceId = "story" | "teochew-story";
/** 整本（或整卷）录齐的语音；讲述语音没录的章回退到其中一种 */
type RecordedVoiceId = Exclude<CuvChapterAudioVoiceId, StoryVoiceId>;

export function isStoryVoiceId(v: string | undefined): v is StoryVoiceId {
  return v === "story" || v === "teochew-story";
}

const CUV_CHAPTER_AUDIO_VOICE_STORAGE_KEY = "selah-cuv-chapter-audio-voice-v1";
/** 选故事版之前用的语音：没录的章就放它 */
const STORY_FALLBACK_VOICE_STORAGE_KEY = "askbible:story-fallback-voice:v1";

type CuvChapterAudioVoice = {
  id: CuvChapterAudioVoiceId;
  labelKey: string;
  /** mandarin: full Bible audio when hosted; teochew-nt: NT only; story: 录一章有一章，缺章回退 */
  scope: "all" | "new-testament";
};

export const CUV_CHAPTER_AUDIO_VOICES: CuvChapterAudioVoice[] = [
  { id: "mandarin", labelKey: "pages.read.chapterAudioVoiceMandarin", scope: "all" },
  { id: "teochew-nt", labelKey: "pages.read.chapterAudioVoiceTeochewNt", scope: "new-testament" },
  { id: "story", labelKey: "pages.read.chapterAudioVoiceStory", scope: "all" },
  { id: "teochew-story", labelKey: "pages.read.chapterAudioVoiceTeochewStory", scope: "all" },
];

export function isCuvChapterAudioVoiceId(v: string): v is CuvChapterAudioVoiceId {
  return v === "mandarin" || v === "teochew-nt" || isStoryVoiceId(v);
}

export function readStoredCuvChapterAudioVoice(): CuvChapterAudioVoiceId {
  if (typeof window === "undefined") return "mandarin";
  try {
    const raw = localStorage.getItem(CUV_CHAPTER_AUDIO_VOICE_STORAGE_KEY)?.trim();
    if (raw && isCuvChapterAudioVoiceId(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "mandarin";
}

export function writeStoredCuvChapterAudioVoice(voiceId: CuvChapterAudioVoiceId): void {
  if (typeof window === "undefined") return;
  const before = readStoredCuvChapterAudioVoice();
  const recorded = isStoryVoiceId(voiceId) ? before : voiceId;
  try {
    if (!isStoryVoiceId(recorded)) localStorage.setItem(STORY_FALLBACK_VOICE_STORAGE_KEY, recorded);
    localStorage.setItem(CUV_CHAPTER_AUDIO_VOICE_STORAGE_KEY, voiceId);
  } catch {
    /* ignore */
  }
}

/** 故事版没录的章放哪种语音：选故事版之前用的那种 */
export function readStoryFallbackVoice(): RecordedVoiceId {
  if (typeof window === "undefined") return "mandarin";
  try {
    return localStorage.getItem(STORY_FALLBACK_VOICE_STORAGE_KEY) === "teochew-nt" ? "teochew-nt" : "mandarin";
  } catch {
    return "mandarin";
  }
}

/**
 * 连着听时下一章用哪种语音。选了故事版，正放着的可能是回退的语音，下一章仍要先找故事版；
 * 中途改掉故事版，下一章就不再接故事版。
 */
export function voiceForNextChapter(playing: CuvChapterAudioVoiceId): CuvChapterAudioVoiceId {
  const preferred = readStoredCuvChapterAudioVoice();
  return isStoryVoiceId(preferred) || isStoryVoiceId(playing) ? preferred : playing;
}

export function voiceSupportsBook(voiceId: CuvChapterAudioVoiceId, bookId: string): boolean {
  if (voiceId !== "teochew-nt") return true;
  const meta = scriptureBooks.find((b) => b.bookId === bookId);
  if (!meta) return false;
  return testamentForBookNumber(meta.bookNumber) === "new";
}

export function effectiveVoiceForBook(
  preferred: CuvChapterAudioVoiceId,
  bookId: string,
): CuvChapterAudioVoiceId {
  if (voiceSupportsBook(preferred, bookId)) return preferred;
  return "mandarin";
}
