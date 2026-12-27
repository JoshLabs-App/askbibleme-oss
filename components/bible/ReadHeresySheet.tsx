"use client";

import { ReadCardSheetShell } from "@/components/bible/ReadCardSheetShell";
import { HeresyCardBody } from "@/components/bible/HeresyCard";
import { pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useHeresyData } from "@/lib/read/read-heresy-cards";

/** 读经页节末「异端辨识」图标点开的卡：外壳沿用神学辨正、人物地点卡那一套，内容是对照卡正文 */
export function ReadHeresySheet({
  ids,
  closeLabel,
  onClose,
}: {
  /** 本节命中的卡 id；null = 不显示 */
  ids: readonly string[] | null;
  closeLabel: string;
  onClose: () => void;
}) {
  const { locale } = useLocale();
  const data = useHeresyData(!!ids?.length);
  if (!ids?.length) return null;
  const title = pickGuideCopy("异端辨识", "Recognizing error", locale);
  const cards = data ? data.cards.filter((c) => ids.includes(c.id)) : [];
  return (
    <ReadCardSheetShell title={title} closeLabel={closeLabel} onClose={onClose}>
      {cards.map((c) => (
        <HeresyCardBody key={c.id} card={c} texts={data?.texts ?? null} />
      ))}
    </ReadCardSheetShell>
  );
}
