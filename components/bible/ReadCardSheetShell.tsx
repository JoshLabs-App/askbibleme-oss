"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";

/** 读经页节末小图标点开的弹层外壳（神学辨正、异端辨识共用）：沿用词条注释卡、人物地点卡那一套 */
export function ReadCardSheetShell({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return createPortal(
    <div className="read-chapter-xref-sheet-backdrop read-chapter-xref-sheet-backdrop--open" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="read-chapter-xref-sheet read-chapter-xref-sheet--open read-illust-sheet read-word-note-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="read-chapter-xref-sheet-header">
          <h2 className="read-chapter-xref-sheet-title">{title}</h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {closeLabel}
          </button>
        </header>
        <div className="read-chapter-xref-sheet-scroll">{children}</div>
      </div>
    </div>,
    getAppShellPortalRoot() ?? document.body,
  );
}
