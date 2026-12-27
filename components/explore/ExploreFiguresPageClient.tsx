"use client";

import "@/components/figures/figure-parchment.css";
import { useMemo } from "react";
import { LegacyFiguresTimeline } from "@/components/legacy/LegacyFiguresTimeline";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { mergeMuseumPeople, useMuseumPeople } from "@/lib/explore/figure-museum";
import { useLegacyFiguresTimelineRefresh } from "@/hooks/useLegacyFiguresTimelineRefresh";
import type { LegacyFigureTimelineBookRow } from "@/lib/legacy-figures-timeline-types";

type Props = {
  initialBookRows: LegacyFigureTimelineBookRow[];
};

/** 语言自取而非由页面传入，使 /explore/figures 无需读请求、可静态生成。 */
export function ExploreFiguresPageClient({ initialBookRows }: Props) {
  const { locale } = useLocale();
  const bookRows = useLegacyFiguresTimelineRefresh(initialBookRows);
  const people = useMuseumPeople();
  const merged = useMemo(() => mergeMuseumPeople(bookRows, people, locale !== "en"), [bookRows, people, locale]);
  return <LegacyFiguresTimeline bookRows={merged} locale={locale} />;
}
