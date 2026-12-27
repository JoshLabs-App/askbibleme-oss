"use client";

import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { pickNarratedTranslationFor } from "@/lib/read/pick-narrated-translation";

function labelOf(tr: { labelZh: string; labelEn: string } | undefined, id: string, locale: AppLocale): string {
  if (!tr) return id;
  if (locale === "en") return tr.labelEn;
  if (locale === "zh-TW") return toZhTwText(tr.labelZh);
  return tr.labelZh;
}

/**
 * 播放坞顶上一行：当前译本没有朗读时说清楚，并给一键换成有朗读的同语言译本。
 * 以前这种情况播放坞直接不出、今日同行点播放没反应，看着像坏了（JOSHUA 2026-12-21「媒体栏出错」）。
 * 朗读与正文同一译本的规矩不变，所以是换译本，不借别的译本的音轨。
 */
export function ScriptureNoAudioNotice() {
  const { locale } = useLocale();
  const { translation, translationCatalog, chapterAudioTranslationId, setPrimaryTranslationId } =
    useReadBibleTranslationSettings();
  const currentId = (translation?.primaryTranslationId || chapterAudioTranslationId || "").trim();
  const current = translationCatalog.find((t) => t.id === currentId);
  const targetId = pickNarratedTranslationFor(currentId, translationCatalog);
  const target = targetId ? translationCatalog.find((t) => t.id === targetId) : undefined;
  const currentLabel = labelOf(current, currentId, locale);
  const targetLabel = targetId ? labelOf(target, targetId, locale) : "";

  const message =
    locale === "en"
      ? `${currentLabel} has no audio`
      : locale === "zh-TW"
        ? toZhTwText(`「${currentLabel}」没有朗读`)
        : `「${currentLabel}」没有朗读`;
  const action =
    locale === "en"
      ? `Listen in ${targetLabel}`
      : locale === "zh-TW"
        ? toZhTwText(`换成${targetLabel}听`)
        : `换成${targetLabel}听`;

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 px-1 pb-1 pt-0.5 text-[12.5px] text-[var(--ab-ink-secondary)]"
    >
      <span className="min-w-0 truncate">{message}</span>
      {targetId ? (
        <button
          type="button"
          className="shrink-0 rounded-full border-0 bg-[var(--ab-c-amber-800)] px-3 py-1 text-[12px] font-semibold text-[var(--ab-c-paper-50)] transition active:scale-[0.97]"
          onClick={() => setPrimaryTranslationId(targetId)}
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}
