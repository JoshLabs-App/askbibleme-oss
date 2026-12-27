import { NarrowParchmentChrome } from "@/components/shell/NarrowParchmentChrome";
import { StaticParchmentPageFooter } from "@/components/shell/StaticParchmentPageFooter";
import { ASKBIBLE_PRODUCT_NAME } from "@/lib/askbible-product-name";
import legalCopy from "./legal-copy.json";

type Lang = "zh" | "en";
type Text = Record<Lang, string>;
type Section = { title: Text; paragraphs?: Text[]; items?: Text[]; after?: Text; contact?: boolean };
type LegalDoc = { title: Text; intro: Text; sections: Section[] };
export type LegalDocId = "privacy" | "terms";

const LINK = "underline decoration-ab-umber-700/[0.25] underline-offset-4 transition hover:text-ink";

function LegalBody({ doc, lang }: { doc: LegalDoc; lang: Lang }) {
  return (
    <div id={lang} lang={lang === "zh" ? "zh-CN" : "en"} className="scroll-mt-8">
      <h2 className="font-serif text-[1.35rem] font-medium tracking-[0.02em] text-ink">{doc.title[lang]}</h2>
      <p className="mt-4 text-[15px] leading-[1.75] text-ink/[0.78]">{doc.intro[lang]}</p>
      <div className="mt-8 space-y-10">
        {doc.sections.map((section) => (
          <section key={section.title[lang]}>
            <h3 className="font-serif text-[1.15rem] font-medium tracking-[0.02em] text-ink">{section.title[lang]}</h3>
            <div className="mt-3 space-y-3 text-[15px] leading-[1.75] text-ink/[0.78]">
              {section.paragraphs?.map((p) => (
                <p key={p[lang]}>
                  {p[lang]}
                  {section.contact ? (
                    <>
                      {" "}
                      <a className={LINK} href={`mailto:${legalCopy.email}`}>
                        {legalCopy.email}
                      </a>
                    </>
                  ) : null}
                </p>
              ))}
              {section.items ? (
                <ul className="list-disc space-y-2 pl-5 marker:text-ink/[0.35]">
                  {section.items.map((item) => (
                    <li key={item[lang]}>{item[lang]}</li>
                  ))}
                </ul>
              ) : null}
              {section.after ? <p>{section.after[lang]}</p> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** 隐私政策 / 使用条款；文案与总站静态页同源：legal-copy.json */
export default function PrivacyPage({ docId = "privacy" }: { docId?: LegalDocId }) {
  const doc: LegalDoc = legalCopy.docs[docId];
  return (
    <NarrowParchmentChrome>
      <div className="narrow-parchment-root select-text">
        <header className="border-b border-[var(--ab-border)] pb-8 text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink/[0.55]">
            {doc.title.en} · {doc.title.zh}
          </p>
          <h1 className="ab-doc-title mt-3">{ASKBIBLE_PRODUCT_NAME}</h1>
          <p className="mt-4 text-[14px] leading-relaxed text-ink/[0.68]">
            更新日期 · Last updated: {legalCopy.updated}
          </p>
          <nav aria-label="Language sections" className="mt-6 flex flex-wrap justify-center gap-4 text-[14px] text-ink/[0.62]">
            <a href="#zh" className={LINK}>
              中文
            </a>
            <a href="#en" className={LINK}>
              English
            </a>
          </nav>
        </header>
        <article className="mt-10 space-y-14">
          <LegalBody doc={doc} lang="zh" />
          <hr className="border-[var(--ab-border)]" />
          <LegalBody doc={doc} lang="en" />
        </article>
        <StaticParchmentPageFooter />
      </div>
    </NarrowParchmentChrome>
  );
}
