"use client";

import { createPortal } from "react-dom";
import { useSheetCardFile } from "@/lib/read/read-lazy-shared";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";
import {
  loadOriginalWordCardFile,
  type ReadOrigWordCard,
  type ReadOrigWordCardFile,
} from "@/lib/read/read-original-words";

type Text = (s: string) => string;

/**
 * 原文参考词卡：点正文里带点线的词弹出。
 * 内容全部自动生成：原文词形与转写（STEP Bible）、中文词义（信望愛原文字典）、
 * 和合本译词统计（按信望愛原文编号数据自动统计）。外壳沿用串珠弹层那一套。
 */
export function ReadOriginalWordSheet({
  id,
  zh,
  closeLabel,
  onClose,
}: {
  /** 词卡 id，如 G25 / H2617（不带 ow: 前缀） */
  id: string | null;
  zh: Text;
  closeLabel: string;
  onClose: () => void;
}) {
  const file = useSheetCardFile<ReadOrigWordCardFile>(id, loadOriginalWordCardFile, onClose);

  const card: ReadOrigWordCard | null = id && file ? (file.cards[id] ?? null) : null;
  if (!id || !file || !card) return null;

  const title = [card.t, card.s].filter(Boolean).join(" · ");

  return createPortal(
    <div className="read-chapter-xref-sheet-backdrop read-chapter-xref-sheet-backdrop--open" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={zh(title)}
        className="read-chapter-xref-sheet read-chapter-xref-sheet--open read-illust-sheet read-orig-word-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="read-chapter-xref-sheet-header">
          <h2 className="read-chapter-xref-sheet-title">{zh(title)}</h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {zh(closeLabel)}
          </button>
        </header>
        <div className="read-chapter-xref-sheet-scroll">
          <p className="read-orig-word-original" lang={card.s.startsWith("H") ? "he" : "grc"}>
            {card.w}
          </p>
          <p className="read-illust-sheet-meta">
            {[
              card.t ? zh(card.t) : "",
              card.p ? zh(card.p) : "",
              `${zh("Strong")} ${card.s}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {card.d?.length ? (
            <>
              <h3 className="read-illust-sheet-heading">{zh("词义")}</h3>
              <ul className="read-orig-word-defs">
                {card.d.map((def) => (
                  <li key={def}>{zh(def)}</li>
                ))}
              </ul>
            </>
          ) : null}
          {card.g ? <p className="read-illust-sheet-meta">{`${zh("英文简释")}：${zh(card.g)}（STEP Bible）`}</p> : null}
          {card.r.length ? (
            <>
              <h3 className="read-illust-sheet-heading">{zh("和合本里译成的词")}</h3>
              <p className="read-orig-word-renderings">
                {card.r.map((row) => {
                  const [word, count] = splitRendering(row);
                  return (
                    <span key={row} className="read-orig-word-rendering">
                      {zh(word)}
                      <span className="read-orig-word-count">{count}</span>
                    </span>
                  );
                })}
              </p>
              <p className="read-illust-sheet-meta">{zh("同一个原文词，和合本译成了上面这些不同的词。")}</p>
            </>
          ) : null}
          <p className="read-illust-sheet-meta">{zh(file.credit)}</p>
          <p className="read-illust-sheet-meta">{zh("内容由公开数据自动生成，未人工校订，仅供查考参考。")}</p>
        </div>
      </div>
    </div>,
    getAppShellPortalRoot() ?? document.body,
  );
}

function splitRendering(row: string): [string, string] {
  const i = row.lastIndexOf(" ");
  if (i < 0) return [row, ""];
  return [row.slice(0, i), row.slice(i + 1)];
}
