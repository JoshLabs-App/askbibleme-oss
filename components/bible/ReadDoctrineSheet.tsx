"use client";

import Link from "next/link";
import { ReadCardSheetShell } from "@/components/bible/ReadCardSheetShell";
import { Mark } from "@/components/bible/ReadBookGuideSections-doctrine";
import { pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  DOCTRINE_QUESTIONS,
  OTHER_DEVIATIONS,
  STANCE_DEVIATIONS,
  STANCE_NAME,
  type Deviation,
  type DoctrineQuestion,
} from "@/lib/bible/book-guide/doctrine";

const DEVIATIONS: readonly Deviation[] = [...STANCE_DEVIATIONS, ...OTHER_DEVIATIONS];

function Entry({ id }: { id: string }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  const q: DoctrineQuestion | undefined = DOCTRINE_QUESTIONS.find((x) => x.id === id);
  const d = DEVIATIONS.find((x) => x.id === id);
  if (!q && !d) return null;
  const title = q ? q.q : d!.name;
  return (
    <section className="read-doctrine-entry">
      <h3 className="read-illust-sheet-heading">{tx(title.zh, title.en)}</h3>
      <p className="read-word-note-gist">{tx((q ?? d)!.said.zh, (q ?? d)!.said.en)}</p>
      {q ? (
        <p className="read-word-note-modern">
          <Mark kind="orthodox" />
          {tx(STANCE_NAME.orthodox.zh, STANCE_NAME.orthodox.en)}：{tx(q.cells.orthodox.zh, q.cells.orthodox.en)}
        </p>
      ) : (
        <>
          <p className="read-word-note-modern">
            <Mark kind="wrong" />
            {tx(d!.wrong.zh, d!.wrong.en)}
          </p>
          <p className="read-illust-sheet-meta">
            {tx("错在哪里", "Where it goes wrong")}：{tx(d!.flaw.zh, d!.flaw.en)}
          </p>
        </>
      )}
      <Link className="read-chapter-xref-sheet-link no-underline hover:no-underline" href={`/read/guide/doctrine#${id}`}>
        {tx("查看全部神学辨正", "See all of Sorting out doctrine")} ›
      </Link>
    </section>
  );
}

/** 读经页节末「神学辨正」图标点开的卡：外壳沿用词条注释卡、人物地点卡那一套，内容复用辨正页的文字 */
export function ReadDoctrineSheet({
  ids,
  closeLabel,
  onClose,
}: {
  /** 本节命中的条目 id；null = 不显示 */
  ids: readonly string[] | null;
  closeLabel: string;
  onClose: () => void;
}) {
  const { locale } = useLocale();
  if (!ids?.length) return null;
  const title = pickGuideCopy("神学辨正", "Sorting out doctrine", locale);
  return (
    <ReadCardSheetShell title={title} closeLabel={closeLabel} onClose={onClose}>
      {ids.map((id) => (
        <Entry key={id} id={id} />
      ))}
    </ReadCardSheetShell>
  );
}
