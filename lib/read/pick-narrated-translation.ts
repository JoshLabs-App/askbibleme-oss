import type { BibleTranslationMeta } from "@/lib/bible/translations-types";
import { translationSupportsChapterAudio } from "@/lib/bible/read-chapter-audio";

/**
 * 当前译本没有朗读时，推荐换成哪一个有朗读的译本（朗读和正文必须同一译本，所以是「换译本」不是借音轨）。
 * 同文种优先：繁体中文 → 和合本繁体，简体中文 → 和合本简体，其它语言 → 目录里同语言第一个有朗读的，都没有再给和合本简体。
 * 目录里找不到合适的就返回 null，只提示、不给按钮。
 */
export function pickNarratedTranslationFor(
  currentId: string,
  catalog: readonly Pick<BibleTranslationMeta, "id" | "language">[],
): string | null {
  const narrated = catalog.filter((t) => translationSupportsChapterAudio(t.id));
  if (narrated.length === 0) return null;
  const has = (id: string) => narrated.some((t) => t.id === id);
  const lang = (catalog.find((t) => t.id === currentId)?.language ?? "").toLowerCase();
  const base = lang.split("-")[0] ?? "";
  if (base === "zh") {
    if (/hant|tw|hk/.test(lang) && has("cuv-trad")) return "cuv-trad";
  } else if (base) {
    const same = narrated.find((t) => (t.language.toLowerCase().split("-")[0] ?? "") === base);
    if (same) return same.id;
  }
  if (has("cuv-simp")) return "cuv-simp";
  return narrated[0]?.id ?? null;
}
