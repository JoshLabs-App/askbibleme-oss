import type { AppLocale } from "@/lib/i18n/config";
import type { HomeVerseEntry } from "@/lib/i18n/home-verses";
import type { HomeGoldenPackVerse } from "@/lib/home-prayer-pools/home-golden-pack";
import { normalizeVerseTextForHomeDisplay } from "@/lib/bible/normalize-verse-text-for-home-display";
import { parseVerseKey } from "@/lib/bible/parse-verse-key";
import { scriptureXrefSnippetKey } from "@/lib/bible/join-verse-range-text";
import type { VerseRef } from "@/lib/bible/verse-ref";

/** 各语言自带译本，正文就在金句包里 */
export const HOME_BUILTIN_TRANSLATION_BY_LOCALE: Record<AppLocale, string> = {
  "zh-CN": "cuv-simp",
  "zh-TW": "cuv-trad",
  en: "web-en",
};

type VerseBodyRow = {
  locales: Partial<Record<AppLocale, HomeVerseEntry>>;
  byTranslationId: Record<string, HomeVerseEntry>;
};

export type VerseBodyMap = Map<string, VerseBodyRow>;

/** 把一种语言的金句放进 `bodies`。 */
export function addPackVerses(bodies: VerseBodyMap, locale: AppLocale, verses: readonly HomeGoldenPackVerse[]): void {
  for (const [key, , ref, text] of verses) {
    const entry = { ref, lines: text.split("\n") };
    const row = bodies.get(key) ?? { locales: {}, byTranslationId: {} };
    row.locales[locale] = entry;
    row.byTranslationId[HOME_BUILTIN_TRANSLATION_BY_LOCALE[locale]] = entry;
    bodies.set(key, row);
  }
}

/** 用户另选的译本不在金句包里，补取正文；远端译本由同源 API 按章读取。 */
export async function ensureTranslationBodiesLoaded(
  verseKeys: string[],
  bodies: VerseBodyMap,
  translationId: string,
  locale: AppLocale,
): Promise<void> {
  const tid = translationId.trim();
  if (!tid) return;
  const refsByVerseKey = new Map<string, VerseRef>();
  for (const verseKey of verseKeys) {
    const row = bodies.get(verseKey);
    if (!row || row.byTranslationId[tid]?.lines?.length) continue;
    const parsed = parseVerseKey(verseKey);
    if (!parsed) continue;
    refsByVerseKey.set(verseKey, {
      bookId: parsed.bookId,
      chapter: parsed.chapter,
      verseStart: parsed.verse,
      verseEnd: parsed.verseEnd,
    });
  }
  if (refsByVerseKey.size === 0) return;
  try {
    // 优先直接从 /scripture/{tid}/{book}.json 静态分片按章补齐，不依赖服务端 API
    const remaining = new Map<string, VerseRef>();
    // 只有选了包里没有的译本才走到这里，读经取数代码到时再下载（D-517）
    const { loadStaticChapterVersesClient } = await import("@/lib/read/read-chapter-client");
    await Promise.all(
      [...refsByVerseKey.entries()].map(async ([verseKey, ref]) => {
        const rows = await loadStaticChapterVersesClient(tid, ref.bookId, ref.chapter);
        const picked = rows?.filter((r) => r.verse >= ref.verseStart && r.verse <= ref.verseEnd) ?? [];
        const text = picked.map((r) => r.text.trim()).filter(Boolean).join(locale === "en" ? " " : "");
        const row = bodies.get(verseKey);
        if (text && row) {
          row.byTranslationId = {
            ...row.byTranslationId,
            [tid]: {
              lines: [text],
              ref: row.locales[locale]?.ref ?? row.locales["zh-CN"]?.ref ?? row.locales.en?.ref ?? verseKey,
            },
          };
        } else {
          remaining.set(verseKey, ref);
        }
      }),
    );
    if (remaining.size === 0) return;

    const response = await fetch("/api/read/verse-snippets", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ translationId: tid, locale, refs: [...remaining.values()] }),
    });
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.includes("application/json")) return;
    const payload = (await response.json()) as { snippets?: Record<string, string> };
    for (const [verseKey, ref] of remaining) {
      const text = payload.snippets?.[scriptureXrefSnippetKey(ref)]?.trim();
      const row = bodies.get(verseKey);
      if (!text || !row) continue;
      row.byTranslationId = {
        ...row.byTranslationId,
        [tid]: {
          lines: [text],
          ref: row.locales[locale]?.ref ?? row.locales["zh-CN"]?.ref ?? row.locales.en?.ref ?? verseKey,
        },
      };
    }
  } catch {
    /* 保留经文池内的语言兜底，避免网络异常打断首页。 */
  }
}

function normalizeHomeVerseEntry(e: HomeVerseEntry): HomeVerseEntry {
  return {
    ref: normalizeVerseTextForHomeDisplay(e.ref) || e.ref.trim(),
    lines: e.lines.map((ln) => normalizeVerseTextForHomeDisplay(ln) || ln.trim()),
  };
}

/** 按键取出要显示的语言；没要的语言用第一个要的顶上，让各语言下标始终对齐。 */
export function buildEntriesByLocaleFromKeys(
  verseKeys: string[],
  bodies: VerseBodyMap,
  translationByLocale: Partial<Record<AppLocale, string>>,
): Record<AppLocale, HomeVerseEntry[]> | null {
  const wanted = Object.entries(translationByLocale) as [AppLocale, string][];
  const out: Partial<Record<AppLocale, HomeVerseEntry[]>> = {};
  for (const [locale, tid] of wanted) {
    const list: HomeVerseEntry[] = [];
    for (const key of verseKeys) {
      const row = bodies.get(key);
      const entry = row?.byTranslationId[tid] ?? row?.locales[locale];
      if (!entry?.lines.length) return null;
      list.push(normalizeHomeVerseEntry(entry));
    }
    out[locale] = list;
  }
  const first = out[wanted[0]![0]]!;
  return { "zh-CN": first, "zh-TW": first, en: first, ...out };
}
