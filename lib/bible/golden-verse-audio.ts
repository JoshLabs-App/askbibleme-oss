import { endpointBase } from "@/lib/endpoints";
import { parseVerseKey } from "./parse-verse-key";

const GOLDEN_VERSE_AUDIO_SUBDIR = "golden-verses";
const GOLDEN_VERSE_WEBP_AUDIO_SUBDIR = "golden-verses-web-en";
const GOLDEN_VERSE_AUDIO_SUFFIX = "-32kbps.mp3";

export type GoldenVerseAudioTranslationId = "cuv-simp" | "web-en";

function buildGoldenVerseAudioFilename(verseKey: string): string | null {
  const loc = parseVerseKey(verseKey);
  if (!loc) return null;
  // 合并的几节是一个整段文件：PRO-3-5-6-32kbps.mp3（scripts/build-merged-golden-verse-audio.py）
  const verses = loc.verseEnd > loc.verse ? `${loc.verse}-${loc.verseEnd}` : `${loc.verse}`;
  return `${loc.bookId}-${loc.chapter}-${verses}${GOLDEN_VERSE_AUDIO_SUFFIX}`;
}

export function buildGoldenVerseAudioRelativePath(
  verseKey: string,
  translationId: GoldenVerseAudioTranslationId = "cuv-simp",
): string | null {
  const filename = buildGoldenVerseAudioFilename(verseKey);
  if (!filename) return null;
  const subdir =
    translationId === "web-en" ? GOLDEN_VERSE_WEBP_AUDIO_SUBDIR : GOLDEN_VERSE_AUDIO_SUBDIR;
  return `${subdir}/${filename}`;
}

/**
 * 与移动端共用的公开 R2 桶。域名走 `media` 角色的当前线路（防封换线，lib/endpoints），默认仍是 r2.dev。
 * `mediaBase` 由调用方传入（渲染里用 `useEndpointBase("media")`），不传就取当前线路。
 */
function goldenVerseAudioRemoteBaseUrl(mediaBase: string = endpointBase("media")): string {
  const fromEnv = process.env.NEXT_PUBLIC_GOLDEN_VERSE_AUDIO_BASE_URL?.trim();
  return (fromEnv || mediaBase).replace(/\/$/, "");
}

/**
 * 英文金句 2026-12-25 换了一批声音但沿用原文件名；地址带这个参数，浏览器与原生 App（iOS/Android 磁盘缓存按完整地址做键）
 * 就不会再用缓存里的旧录音。R2 忽略查询参数。以后再原名替换英文录音就把它改一下。
 */
const GOLDEN_VERSE_WEBEN_AUDIO_REV = "e2";

/** 直连 R2，不经过 askbible.me 存放/转发。 */
export function buildGoldenVerseAudioRemoteSrc(
  verseKey: string,
  translationId: GoldenVerseAudioTranslationId = "cuv-simp",
  mediaBase?: string,
): string | null {
  const relativePath = buildGoldenVerseAudioRelativePath(verseKey, translationId);
  if (!relativePath) return null;
  const rev = translationId === "web-en" ? `?v=${GOLDEN_VERSE_WEBEN_AUDIO_REV}` : "";
  return `${goldenVerseAudioRemoteBaseUrl(mediaBase)}/audio/${relativePath}${rev}`;
}
