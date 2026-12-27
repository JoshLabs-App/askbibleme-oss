import { useEffect, useState } from "react";
import type { Copy, BibleRef } from "@/lib/bible/book-guide/ref";
import { ref } from "@/lib/bible/book-guide/ref";

/** 异端辨识对比卡：卡片文案 data/heresy-cards.json、经文原文 data/heresy-card-verses.json（都由 tools/gen-heresy-cards.mjs 生成/核对）。懒加载，不挡阅读。 */

export type HeresyVerse = { ref: string; note: Copy };
export type HeresyAnswer = { claim: Copy; ref: string; response: Copy };
export type HeresyCard = {
  id: string;
  title: Copy;
  question: Copy;
  verses: HeresyVerse[];
  claim: Copy;
  answers: HeresyAnswer[];
};
export type HeresyVerseTexts = Record<string, { cn: string; tw: string; en: string }>;
export type HeresyData = { cards: HeresyCard[]; texts: HeresyVerseTexts };

let cached: HeresyData | null = null;
let pending: Promise<HeresyData> | null = null;
export function loadHeresyData(): Promise<HeresyData> {
  pending ??= Promise.all([import("@/data/heresy-cards.json"), import("@/data/heresy-card-verses.json")]).then(
    ([c, t]) => (cached = { cards: (c.default ?? c).cards as unknown as HeresyCard[], texts: (t.default ?? t) as unknown as HeresyVerseTexts }),
  );
  return pending;
}

/** 卡片数据；没到时返回 null */
export function useHeresyData(enabled = true): HeresyData | null {
  const [data, setData] = useState<HeresyData | null>(cached);
  useEffect(() => {
    if (!enabled || cached) return;
    let live = true;
    void loadHeresyData().then((d) => live && setData(d), () => undefined);
    return () => {
      live = false;
    };
  }, [enabled]);
  return data;
}

/** 出处「约 1:1」形式（书卷代码 章:节 或 章:节-节）→ 经文位置 */
export function parseHeresyRef(k: string): BibleRef | null {
  const m = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/.exec(k);
  if (!m) return null;
  return ref(m[1], +m[2], +m[3], m[4] ? +m[4] : undefined);
}
