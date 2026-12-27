import type { CuvChapterAudioVoiceId } from "@/lib/bible/cuv-chapter-audio-voices";
import { voiceSupportsBook } from "@/lib/bible/cuv-chapter-audio-voices";
import { endpointBase } from "@/lib/endpoints";

type TeochewNtAudioManifestEntry = {
  bookId: string;
  chapter: number;
  tstsccSlug: string;
  remotePath: string;
  remoteUrl: string;
  localFilename: string;
};

type ManifestShape = {
  version: number;
  attribution: string;
  entries: TeochewNtAudioManifestEntry[];
};

/** 清单 64KB，只在选了潮语时才按需加载，不进开场外壳代码（D-304）。 */
let byKeyPromise: Promise<Map<string, TeochewNtAudioManifestEntry>> | null = null;
function loadByKey(): Promise<Map<string, TeochewNtAudioManifestEntry>> {
  byKeyPromise ??= import("@/data/bible/teochew-nt-audio-manifest.json").then((mod) => {
    const m = new Map<string, TeochewNtAudioManifestEntry>();
    for (const e of ((mod.default ?? mod) as ManifestShape).entries) m.set(`${e.bookId}:${e.chapter}`, e);
    return m;
  });
  return byKeyPromise;
}

async function getTeochewNtManifestEntry(
  bookId: string,
  chapter: number,
): Promise<TeochewNtAudioManifestEntry | null> {
  const id = String(bookId || "").trim().toUpperCase();
  if (!id || !Number.isInteger(chapter) || chapter < 1) return null;
  return (await loadByKey()).get(`${id}:${chapter}`) ?? null;
}

export async function resolveTeochewNtChapterAudioPlayableSrc(args: {
  bookId: string;
  chapter: number;
  toAbsolute?: (relPath: string) => string;
}): Promise<{ ok: true; src: string } | { ok: false }> {
  void args.toAbsolute;
  if (!voiceSupportsBook("teochew-nt", args.bookId)) return { ok: false };

  const entry = await getTeochewNtManifestEntry(args.bookId, args.chapter);
  if (!entry) return { ok: false };

  /** 唯一音源是众生命堂 TSTSCC，只有 http，https 网页放不了，从网关转一道（D-536，workers/askbible-edge/src/teochew-audio-relay.js）。 */
  const path = entry.remotePath?.trim() ?? "";
  return path ? { ok: true, src: `${endpointBase("site")}/api/audio/teochew/${path}` } : { ok: false };
}

export function teochewNtVoiceActive(voiceId: CuvChapterAudioVoiceId): boolean {
  return voiceId === "teochew-nt";
}
