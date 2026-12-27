"use client";

import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import Link from "next/link";
import { useEffect, useState } from "react";
import { guideBookName, pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import {
  DOCTRINE_NOTE,
  DOCTRINE_QUESTIONS,
  DOCTRINE_TESTS,
  type Deviation,
  OTHER_DEVIATIONS,
  STANCE_DEVIATIONS,
  STANCE_NAME,
  STANCE_ORDER,
  type StanceId,
  type VerseKey,
} from "@/lib/bible/book-guide/doctrine";
import { ref, refHref } from "@/lib/bible/book-guide/ref";

/** /read/guide/doctrine：神学辨正（文案 lib/bible/book-guide/doctrine.ts，经文原文 data/doctrine-verses.json 由 tools/gen-doctrine-verses.mjs 取自和合本）。 */

type VerseTexts = Record<string, { cn: string; tw: string; en: string }>;

function useVerseTexts(): VerseTexts | null {
  const [texts, setTexts] = useState<VerseTexts | null>(null);
  useEffect(() => {
    let live = true;
    void import("@/data/doctrine-verses.json").then((m) => {
      if (live) setTexts((m.default ?? m) as VerseTexts);
    });
    return () => {
      live = false;
    };
  }, []);
  return texts;
}

function parseKey(k: VerseKey) {
  const m = /^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/.exec(k);
  if (!m) return null;
  return ref(m[1], +m[2], +m[3], m[4] ? +m[4] : undefined);
}

function Verses({ keys, texts }: { keys: readonly VerseKey[]; texts: VerseTexts | null }) {
  const { locale } = useLocale();
  return (
    <>
      {keys.map((k) => {
        const r = parseKey(k);
        if (!r) return null;
        const t = texts?.[k];
        const body = t ? (locale === "en" ? t.en : locale === "zh-TW" ? t.tw : t.cn) : "";
        const nums = k.split(" ")[1];
        return (
          <blockquote key={k} className="book-guide-quote">
            {body}
            <Link className="book-guide-parallel-ref book-guide-quote-ref" href={refHref(r)}>
              {guideBookName(r.bookId, locale)} {nums}
            </Link>
          </blockquote>
        );
      })}
    </>
  );
}

/** 行内图标：错误 = 叉，纯正 = 对勾；带文字标签（读屏、长按提示），不只靠颜色 */
export function Mark({ kind }: { kind: "wrong" | "orthodox" }) {
  const { locale } = useLocale();
  const label = kind === "wrong" ? pickGuideCopy("错误", "Wrong", locale) : pickGuideCopy("纯正", "Sound", locale);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="book-guide-doctrine-mark"
      data-kind={kind}
    >
      <ShellMaterialIcon name={kind === "wrong" ? "close" : "check-circle"} size={14} color="currentColor" />
    </span>
  );
}

function Label({ children }: { children: string }) {
  return <p className="book-guide-doctrine-label">{children}</p>;
}

function DeviationCard({ d, texts }: { d: Deviation; texts: VerseTexts | null }) {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <div id={d.id} className="book-guide-topic">
      <h3 className="book-guide-topic-title">{tx(d.name.zh, d.name.en)}</h3>
      <Verses keys={d.refs} texts={texts} />
      <Label>{tx("这些经文说", "What these verses say")}</Label>
      <p className="book-guide-section-about">{tx(d.said.zh, d.said.en)}</p>
      <div className="book-guide-doctrine-wrong">
        <p className="book-guide-doctrine-wrong-text">
          <Mark kind="wrong" />
          {tx(d.wrong.zh, d.wrong.en)}
        </p>
      </div>
      <Label>{tx("错在哪里", "Where it goes wrong")}</Label>
      <p className="book-guide-section-about">{tx(d.flaw.zh, d.flaw.en)}</p>
      <DisputeFlag surface="doctrine" k={d.id} />
    </div>
  );
}

/** 页首一句图例 */
function Legend() {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <p className="book-guide-doctrine-legend">
      <Mark kind="orthodox" />
      {tx("纯正的说法", "sound teaching")}
      <span aria-hidden> · </span>
      <Mark kind="wrong" />
      {tx("错误、偏离圣经的说法", "error, a departure from Scripture")}
    </p>
  );
}

export function GuideDoctrine() {
  const { locale } = useLocale();
  const texts = useVerseTexts();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      <Legend />
      <section className="book-guide-section" id="compare">
        <h2 className="book-guide-section-title">{tx("六个问题，五种说法", "Six questions, five answers")}</h2>
        <p className="book-guide-section-about">{tx(DOCTRINE_NOTE.zh, DOCTRINE_NOTE.en)}</p>
        <DisputeFlag surface="doctrine" k="note" />
        {DOCTRINE_QUESTIONS.map((q) => (
          <div key={q.id} id={q.id} className="book-guide-topic">
            <h3 className="book-guide-topic-title">{tx(q.q.zh, q.q.en)}</h3>
            <Verses keys={q.refs} texts={texts} />
            <Label>{tx("这些经文说", "What these verses say")}</Label>
            <p className="book-guide-section-about">{tx(q.said.zh, q.said.en)}</p>
            <dl className="book-guide-doctrine">
              {STANCE_ORDER.map((s: StanceId) => (
                <div key={s} className="book-guide-doctrine-row" data-stance={s}>
                  <dt>
                    <Mark kind={s === "orthodox" ? "orthodox" : "wrong"} />
                    {tx(STANCE_NAME[s].zh, STANCE_NAME[s].en)}
                  </dt>
                  <dd>{tx(q.cells[s].zh, q.cells[s].en)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>

      <section className="book-guide-section" id="stances">
        <h2 className="book-guide-section-title">{tx("四种常见的偏差，对照经文", "Four common errors, set against Scripture")}</h2>
        {STANCE_DEVIATIONS.map((d) => (
          <DeviationCard key={d.id} d={d} texts={texts} />
        ))}
      </section>

      <section className="book-guide-section" id="others">
        <h2 className="book-guide-section-title">{tx("其他常见的偏差", "Other common deviations")}</h2>
        {OTHER_DEVIATIONS.map((d) => (
          <DeviationCard key={d.id} d={d} texts={texts} />
        ))}
      </section>

      <section className="book-guide-section" id="tests">
        <h2 className="book-guide-section-title">{tx("五个检验问题", "Five questions to test any teaching")}</h2>
        <ol className="book-guide-tip-list">
          {DOCTRINE_TESTS.map((t) => (
            <li key={t.zh}>{tx(t.zh, t.en)}</li>
          ))}
        </ol>
      </section>
    </>
  );
}
