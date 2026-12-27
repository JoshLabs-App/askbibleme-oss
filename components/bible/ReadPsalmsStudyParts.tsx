"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  formatPsalmRefLabel,
  pickPsalmCopy,
  psalmNumberLabel,
  psalmRefHref,
  psalmTypeStyle,
} from "@/components/bible/ReadPsalmsGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useReadChapterHref } from "@/hooks/useReadChapterHref";
import { DAVID_LIFE_STAGES, davidLifeTimeline, getPsalmGuide } from "@/lib/bible/psalms-guide";
import { PSALM_POETIC_FORMS, PSALM_READING_TIPS } from "@/lib/bible/psalms-reading";

/** 总览页里可直接跳到的三段 */
export const PSALMS_SECTION_IDS = { read: "read", forms: "forms", david: "david" } as const;

function useHashTarget(): string {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(window.location.hash.replace(/^#/, ""));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash);
    if (!el) return;
    const t = window.setTimeout(() => el.scrollIntoView({ block: "start" }), 120);
    return () => window.clearTimeout(t);
  }, [hash]);
  return hash;
}

/** 「怎样读诗篇」与「诗的文体形式」：折叠段，带 #read / #forms 进来时自动展开 */
export function ReadPsalmsHowToRead() {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickPsalmCopy(zh, en, locale);
  const hash = useHashTarget();

  return (
    <div className="psalms-study">
      <details
        id={PSALMS_SECTION_IDS.read}
        className="psalms-study-block"
        open={hash === PSALMS_SECTION_IDS.read || undefined}
      >
        <summary className="psalms-study-summary">{tx("怎样读诗篇", "How to read a psalm")}</summary>
        <ol className="psalms-study-tips">
          {PSALM_READING_TIPS.map((tip) => (
            <li key={tip.en}>{tx(tip.zh, tip.en)}</li>
          ))}
        </ol>
      </details>
      <details
        id={PSALMS_SECTION_IDS.forms}
        className="psalms-study-block"
        open={hash === PSALMS_SECTION_IDS.forms || undefined}
      >
        <summary className="psalms-study-summary">{tx("诗的文体形式", "Poetic forms")}</summary>
        <p className="psalms-study-lead">
          {tx(
            "希伯来诗不靠押韵，靠的是句子和句子之间的呼应。认得这几种写法，读起来就有层次。",
            "Hebrew poetry rhymes ideas, not sounds. Knowing these forms helps you hear the layers.",
          )}
        </p>
        <dl className="psalms-study-forms">
          {PSALM_POETIC_FORMS.map((f) => (
            <div key={f.id} className="psalms-study-form">
              <dt>{tx(f.zh, f.en)}</dt>
              <dd>
                {tx(f.aboutZh, f.aboutEn)}
                <Link className="psalms-study-ref" href={psalmRefHref(f.example)}>
                  {tx("例：", "e.g. ")}
                  {formatPsalmRefLabel(f.example, locale)} ›
                </Link>
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

/** 「大卫生平中的诗篇」：标题写明事件的 14 篇，按生平先后排，可读诗也可跳历史经文 */
export function ReadPsalmsDavidTimeline() {
  const { locale } = useLocale();
  const tx = (zh: string, en: string) => pickPsalmCopy(zh, en, locale);
  const chapterHref = useReadChapterHref();
  useHashTarget();
  const timeline = davidLifeTimeline();

  return (
    <section id={PSALMS_SECTION_IDS.david} className="psalms-david" aria-labelledby="psalms-david-title">
      <h2 id="psalms-david-title" className="psalms-overview-part-title">
        {tx("大卫生平中的诗篇", "Psalms from David's life")}
      </h2>
      <p className="psalms-overview-part-note">
        {tx(
          "这 14 篇的标题写明了大卫当时的处境。按他一生的先后读，再对照撒母耳记，诗里的呼求和感恩就有了具体的场景。",
          "These 14 titles name the moment in David's life. Read them in order beside 1–2 Samuel to see the scene behind each prayer.",
        )}
      </p>
      {DAVID_LIFE_STAGES.map((stage) => (
        <div key={stage.id} className="psalms-david-stage">
          <h3 className="psalms-david-stage-title">
            {tx(stage.zh, stage.en)}
            <span className="psalms-overview-part-range">{tx(stage.spanZh, stage.spanEn)}</span>
          </h3>
          <ol className="psalms-david-list">
            {timeline
              .filter((e) => e.stage.id === stage.id)
              .map(({ psalm, background }) => {
                const entry = getPsalmGuide(psalm);
                return (
                  <li key={psalm} className="psalms-david-item" style={entry ? psalmTypeStyle(entry.type) : undefined}>
                    <Link href={chapterHref("PSA", psalm)} className="psalms-david-psalm tabular-nums">
                      {psalmNumberLabel(psalm, locale)}
                    </Link>
                    <span className="psalms-david-text">
                      {tx(background.zh, background.en)}
                      {background.noteZh ? (
                        <span className="psalm-guide-bg-note">（{tx(background.noteZh, background.noteEn ?? "")}）</span>
                      ) : null}
                    </span>
                    <Link href={psalmRefHref(background.ref)} className="psalms-david-ref">
                      {formatPsalmRefLabel(background.ref, locale)} ›
                    </Link>
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </section>
  );
}
