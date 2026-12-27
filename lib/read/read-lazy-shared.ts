import { useEffect, useState } from "react";

/** 正文标记用：第 occ 次出现的位置；找不到返回 null */
export function nthOccurrence(text: string, token: string, occ: number): [number, number] | null {
  let seen = -1;
  for (let p = text.indexOf(token); p >= 0; p = text.indexOf(token, p + 1)) {
    seen += 1;
    if (seen === occ) return [p, p + token.length];
  }
  return null;
}

type ChapterIndex<R> = { books: Record<string, Record<number, readonly R[]> | undefined> };

/** 按需加载章节索引：开关开着、数据到了、这一章有行才返回；否则 null（数据缺失不挡打开） */
export function useLazyChapterRows<I extends ChapterIndex<R>, R>(
  cached: I | null,
  load: () => Promise<I>,
  bookId: string,
  chapter: number,
  enabled: boolean,
): { data: I; rows: readonly R[] } | null {
  const [data, setData] = useState<I | null>(cached);
  useEffect(() => {
    if (!enabled || data) return;
    let alive = true;
    load().then((d) => alive && setData(d), () => undefined);
    return () => {
      alive = false;
    };
  }, [enabled, data, load]);
  if (!enabled || !data) return null;
  const rows = data.books[bookId]?.[chapter];
  return rows?.length ? { data, rows } : null;
}

/** 点开弹层时再取卡片文件，并监听 Esc 关闭 */
export function useSheetCardFile<F>(id: string | null, load: () => Promise<F | null>, onClose: () => void): F | null {
  const [file, setFile] = useState<F | null>(null);
  useEffect(() => {
    if (!id || file) return;
    let alive = true;
    void load().then((f) => {
      if (alive) setFile(f);
    });
    return () => {
      alive = false;
    };
  }, [id, file, load]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, onClose]);
  return file;
}
