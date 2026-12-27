"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";
import { copyPlainText } from "@/lib/read/copy-plain-text";
import {
  loadPrayerIndex,
  loadPrayerPack,
  prayerIdsForVerses,
  prayerRefHref,
  type PackBible,
  type PackPrayer,
  type PackTheme,
  type PrayerPack,
} from "@/lib/prayers/prayer-pack";
import { togglePrayerFav, usePrayerFavs, usePrayerWhoMap } from "@/lib/prayers/prayer-prefs";
import { prayerRefSuffix, renderPrayerText } from "@/lib/prayers/prayer-text";
import { PrayerBibleItem } from "./PrayerBibleItem";
import "./prayer.css";

/** 选中的经节在祷告库里有没有对应的祷告：有就返回条目 id（读经选择栏据此决定要不要出「祷告」按钮）。没有就空数组，不现场生成 */
export function useVersePrayerIds(bookId: string, chapter: number, verses: number[], enabled: boolean): string[] {
  const [ids, setIds] = useState<string[]>([]);
  const key = verses.join(",");
  useEffect(() => {
    if (!enabled || verses.length === 0) {
      setIds([]);
      return;
    }
    let alive = true;
    void loadPrayerIndex()
      .then((idx) => alive && setIds(prayerIdsForVerses(idx, bookId, chapter, verses)))
      .catch(() => alive && setIds([]));
    return () => {
      alive = false;
    };
    // verses 用 key 稳定依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, chapter, key, enabled]);
  return ids;
}

type Props = { open: boolean; ids: string[]; reference: string; onClose: () => void };

/** 读经页「用这段经祷告」：借用串珠弹层的外壳，列出祷告库里挂在这几节上的祷告；改写祷告用该主题里填过的名字 */
export function ReadVersePrayerSheet({ open, ids, reference, onClose }: Props) {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const [pack, setPack] = useState<PrayerPack | null>(null);
  const [entered, setEntered] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [note, setNote] = useState("");
  const whoMap = usePrayerWhoMap();
  const favs = usePrayerFavs();

  useEffect(() => setPortalReady(true), []);
  useEffect(() => {
    if (!open) {
      setEntered(false);
      return;
    }
    let alive = true;
    void loadPrayerPack().then((p) => alive && setPack(p), () => {});
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const target = portalReady ? getAppShellPortalRoot() ?? document.body : null;
  if (!open || !target) return null;

  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote(""), 2200);
  };
  const bookName = (bookId: string) => getScriptureBookDisplayName(bookId, locale);
  const rows = pack ? ids.map((id) => pack.prayers.find((p) => p.id === id)).filter((p): p is PackPrayer => Boolean(p)) : [];
  const bibleRows = pack ? ids.map((id) => pack.bible.find((p) => p.id === id)).filter((p): p is PackBible => Boolean(p)) : [];
  const themeOf = (p: PackPrayer): PackTheme | undefined => pack?.themes.find((t) => t.id === p.themeIds[0]);
  const lineOf = (p: PackPrayer) => {
    const t = themeOf(p);
    const who = whoMap[p.themeIds[0] ?? ""];
    const text = t ? renderPrayerText(p.text, { mode: t.pronounMode, name: who?.name, pronoun: who?.pronoun, defaultName: t.defaultName }) : p.text;
    const refs = p.refs.map(([b, c, vs, ve]) => ({ bookId: b, chapter: c, verseStart: vs, verseEnd: ve }));
    return zh(`${text}${prayerRefSuffix(refs, bookName)}`);
  };

  return createPortal(
    <div
      className={["read-chapter-xref-sheet-backdrop", entered ? "read-chapter-xref-sheet-backdrop--open" : ""].filter(Boolean).join(" ")}
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="read-verse-prayer-title"
        className={["read-chapter-xref-sheet", entered ? "read-chapter-xref-sheet--open" : ""].filter(Boolean).join(" ")}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="read-chapter-xref-sheet-header">
          <h2 id="read-verse-prayer-title" className="read-chapter-xref-sheet-title">
            {zh(`用这段经祷告 · ${reference}`)}
          </h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {zh("关闭")}
          </button>
        </header>
        <div className="read-chapter-xref-sheet-scroll prayer-page">
          {!pack ? <p className="prayer-note" role="status">{zh("正在取祷告…")}</p> : null}
          {pack && !rows.length && !bibleRows.length ? <p className="prayer-note">{zh("这几节暂时没有祷告。")}</p> : null}
          <ul className="prayer-list">
            {rows.map((p) => {
              const saved = favs.includes(p.id);
              return (
                <li key={p.id} className="prayer-item">
                  <p className="prayer-text">{lineOf(p)}</p>
                  <div className="prayer-actions">
                    <button type="button" aria-pressed={saved} onClick={() => togglePrayerFav(p.id)}>{zh(saved ? "已收藏" : "收藏")}</button>
                    <button type="button" onClick={() => void copyPlainText(lineOf(p)).then((ok) => flash(zh(ok ? "已复制" : "复制失败，请重试")))}>{zh("复制")}</button>
                  </div>
                  <p className="prayer-ref">
                    <Link href={`/explore/prayer/${p.themeIds[0]}`} onClick={onClose}>{zh(`更多：${themeOf(p)?.titleZh ?? "祷告"}`)}</Link>
                    {" · "}
                    <Link href={prayerRefHref(p.refs[0])} onClick={onClose}>{zh("读上下文")}</Link>
                  </p>
                </li>
              );
            })}
            {bibleRows.map((b) => (
              <PrayerBibleItem key={b.id} item={b} onNote={flash} />
            ))}
          </ul>
          <p className="prayer-foot">{zh("名字在祷告页填；这里会用你填过的名字。")}</p>
          <p className="prayer-toast" role="status" aria-live="polite">{note}</p>
        </div>
      </div>
    </div>,
    target,
  );
}
