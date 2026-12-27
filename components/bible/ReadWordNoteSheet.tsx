"use client";

import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useSheetCardFile } from "@/lib/read/read-lazy-shared";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ReadIllustrationKindTag } from "@/components/bible/ReadIllustration";
import { formatScriptureXrefLabel } from "@/lib/bible/format-scripture-xref-label";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";
import type { ReadIllustrationKind } from "@/lib/read/read-illustrations";
import { loadWordNoteCardFile, type ReadWordNoteCardFile } from "@/lib/read/read-word-notes";

type Text = (s: string) => string;

const IMAGE_KIND: Record<string, ReadIllustrationKind> = { 实拍照片: "photo", 考古资料: "arch", "模型 / 复制品照片": "model" };

function parseRef(ref: string) {
  const [bookId, chapter, verse] = ref.split(".");
  return { bookId: bookId!, chapter: Number(chapter), verseStart: Number(verse), verseEnd: Number(verse) };
}

/**
 * 词条注释卡：点正文里带点线的词弹出。外壳、标题、类别标签、出处链接沿用串珠弹层、人物地点卡那一套，
 * 不另做样式。内容见 docs/WORD-NOTES-PLAN.md：一句话、现代怎么理解、依据、出处与相关经文（可点），
 * 配图只收实拍、考古、模型 / 复制品照片，必带来源。
 */
export function ReadWordNoteSheet({
  id,
  zh,
  closeLabel,
  onClose,
  onOpenNote,
  canOpenCard,
  onOpenCard,
}: {
  /** 词条 id，如 m-liang（不带 wn: 前缀） */
  id: string | null;
  zh: Text;
  closeLabel: string;
  onClose: () => void;
  /** 点相关词条：换成另一张词条卡 */
  onOpenNote: (id: string) => void;
  /** 本章有没有这张人物 / 地点卡（有才显示入口） */
  canOpenCard: (id: string) => boolean;
  onOpenCard: (id: string) => void;
}) {
  const { locale } = useLocale();
  const file = useSheetCardFile<ReadWordNoteCardFile>(id, loadWordNoteCardFile, onClose);

  const card = id && file ? (file.cards[id] ?? null) : null;
  if (!id || !file || !card) return null;

  const title = card.e ? `${card.t}（${card.e}）` : card.t;
  const related = (card.s ?? []).filter((s) => (file.cards[s] ? true : canOpenCard(s)));
  const img = card.i;

  return createPortal(
    <div className="read-chapter-xref-sheet-backdrop read-chapter-xref-sheet-backdrop--open" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={zh(title)}
        className="read-chapter-xref-sheet read-chapter-xref-sheet--open read-illust-sheet read-word-note-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="read-chapter-xref-sheet-header">
          <h2 className="read-chapter-xref-sheet-title">{zh(title)}</h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {zh(closeLabel)}
          </button>
        </header>
        <div className="read-chapter-xref-sheet-scroll">
          <p className="read-illust-sheet-meta">{zh(card.c)}</p>
          {img ? (
            <figure className="read-word-note-figure">
              <img className="read-illust-sheet-img" src={img.src} alt={zh(img.cap)} loading="lazy" />
              <figcaption className="read-illust-sheet-meta">
                <ReadIllustrationKindTag kind={IMAGE_KIND[img.kind] ?? "photo"} zh={zh} /> {zh(img.cap)}
                <br />
                {zh("出处")}：{img.credit}　
                <a href={img.source} target="_blank" rel="noopener noreferrer">
                  {zh("原图页面")}
                </a>
              </figcaption>
            </figure>
          ) : null}
          <p className="read-word-note-gist">{zh(card.g)}</p>
          <h3 className="read-illust-sheet-heading">{zh("现代怎么理解")}</h3>
          <p className="read-word-note-modern">{zh(card.m)}</p>
          <DisputeFlag surface="word" k={id ?? ""} />
          <p className="read-illust-sheet-meta">
            {`${zh("依据")}：${card.b.map(zh).join("、")}`}
          </p>
          {card.r.length ? (
            <>
              <h3 className="read-illust-sheet-heading">{zh("出处与相关经文")}</h3>
              <ul className="read-chapter-xref-sheet-list">
                {card.r.map((ref) => {
                  const r = parseRef(ref);
                  return (
                    <li key={ref}>
                      <Link
                        href={`/read/${encodeURIComponent(r.bookId)}/${r.chapter}?verse=${r.verseStart}`}
                        className="read-chapter-xref-sheet-link no-underline hover:no-underline"
                        onClick={onClose}
                      >
                        {formatScriptureXrefLabel(r, locale)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
          {related.length ? (
            <>
              <h3 className="read-illust-sheet-heading">{zh("相关")}</h3>
              <p className="read-orig-word-renderings">
                {related.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="read-orig-word-rendering"
                    onClick={() => (file.cards[s] ? onOpenNote(s) : onOpenCard(s))}
                  >
                    {file.cards[s] ? zh(file.cards[s]!.t) : zh(s.startsWith("s:") ? "地点卡" : "人物卡")}
                  </button>
                ))}
              </p>
            </>
          ) : null}
          <p className="read-illust-sheet-meta">{zh(file.credit)}</p>
        </div>
      </div>
    </div>,
    getAppShellPortalRoot() ?? document.body,
  );
}
