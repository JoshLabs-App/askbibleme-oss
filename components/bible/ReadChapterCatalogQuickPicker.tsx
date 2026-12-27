"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildBibleCatalogSections } from "@/components/bible/read-bible-catalog-data";
import {
  openBibleCatalog,
  type BibleCatalogHandle,
  type BibleCatalogOptions,
} from "@/components/shared/bible-catalog/bible-catalog";
import { bibleCatalogLabels } from "@/components/shared/bible-catalog/bible-catalog-labels";
import "@/components/shared/bible-catalog/bible-catalog.css";
import "./read-bible-catalog-theme.css";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { readCompletedChapterKeySet, subscribeReadChapterCompletion } from "@/lib/read/read-chapter-completion";
import {
  getAppShellPortalRoot,
  isMobileModelActive,
  subscribeMobileModelChange,
} from "@/lib/shell/app-shell-portal-root";

type Props = {
  bookId: string;
  chapter: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: "books" | "chapters";
  /** 传入时就地切换章节而不跳转离开当前页面（如地图读经页） */
  onSelectChapter?: (bookId: string, chapter: number) => void;
};

/** 宽屏：同样的两栏，缩成居中小面板 */
const JUMP_CATALOG_WIDE_MEDIA = "(min-width: 768px)";

function useJumpCatalogWideLayout(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(JUMP_CATALOG_WIDE_MEDIA);
    const sync = () => setWide(!isMobileModelActive() && mq.matches);
    sync();
    mq.addEventListener("change", sync);
    const unsub = subscribeMobileModelChange(sync);
    return () => {
      mq.removeEventListener("change", sync);
      unsub();
    };
  }, []);
  return wide;
}

/** 本机已读章：bookId → 章号集合 */
function completedChaptersByBook(): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  for (const key of readCompletedChapterKeySet()) {
    const sep = key.indexOf(":");
    const ch = Number(key.slice(sep + 1));
    if (sep <= 0 || !Number.isInteger(ch) || ch < 1) continue;
    const id = key.slice(0, sep);
    out.set(id, (out.get(id) ?? new Set()).add(ch));
  }
  return out;
}

const EMPTY: ReadonlySet<number> = new Set();

/**
 * 圣经目录弹层在寻到里的接线：界面和操作全在共用组件 components/shared/bible-catalog（D-392），
 * 这里只给数据、已读进度、文案和「选了章去哪里」。
 */
export function ReadChapterCatalogQuickPicker({ bookId, chapter, open, onOpenChange, onSelectChapter }: Props) {
  const router = useRouter();
  const { locale } = useLocale();
  const wide = useJumpCatalogWideLayout();
  const handleRef = useRef<BibleCatalogHandle | null>(null);
  const sections = useMemo(() => (open ? buildBibleCatalogSections(locale) : null), [open, locale]);

  const close = useCallback(() => handleRef.current?.close(), []);

  const buildOptions = (): BibleCatalogOptions => {
    const completed = completedChaptersByBook();
    return {
      sections: sections ?? [],
      currentBookId: bookId,
      currentChapter: chapter,
      layout: wide ? "wide" : "narrow",
      labels: bibleCatalogLabels(locale),
      readChapters: (id) => completed.get(id) ?? EMPTY,
      panelClass: "read-bible-typography",
      onPick: (nextBookId, nextChapter) => {
        close();
        if (onSelectChapter) onSelectChapter(nextBookId, nextChapter);
        else router.push(`/read/${encodeURIComponent(nextBookId)}/${nextChapter}`);
      },
      onBack: () => {
        close();
        if (!onSelectChapter) router.push("/read");
      },
      onClosed: () => {
        handleRef.current = null;
        onOpenChange(false);
      },
    };
  };
  const buildRef = useRef(buildOptions);
  buildRef.current = buildOptions;

  useEffect(() => {
    if (!open) {
      close();
      return;
    }
    // 上一次还在播收起动画时又点开：直接清掉旧的
    handleRef.current?.destroy();
    handleRef.current = openBibleCatalog(getAppShellPortalRoot(), buildRef.current());
    const unsub = subscribeReadChapterCompletion(() => handleRef.current?.update(buildRef.current()));
    return unsub;
  }, [open, close]);

  // 打开期间换语言、转屏：就地重排
  const layoutKey = `${locale}|${wide}`;
  const lastKey = useRef(layoutKey);
  useEffect(() => {
    if (lastKey.current === layoutKey) return;
    lastKey.current = layoutKey;
    handleRef.current?.update(buildRef.current());
  }, [layoutKey]);

  useEffect(
    () => () => {
      handleRef.current?.destroy();
      handleRef.current = null;
    },
    [],
  );

  return null;
}
