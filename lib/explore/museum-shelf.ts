import { useEffect, useState } from "react";

/** 「看到」公开的博物馆货架目录（几 KB）。内容、小图都以那边为准，这里不另存一份（D-526） */
export const MUSEUM_ORIGIN = "https://kd.askbible.me";

export type MuseumShelfItem = { name: string; sub: string; image: string; open: string };
export type MuseumShelfRow = { total: number; items: MuseumShelfItem[] };
export type MuseumShelfKind = "people" | "cards" | "scenes";
export type MuseumShelf = Record<MuseumShelfKind, MuseumShelfRow>;

export const MUSEUM_SHELF_KINDS: readonly MuseumShelfKind[] = ["people", "cards", "scenes"];

export function parseMuseumShelf(raw: unknown): MuseumShelf | null {
  const d = raw as Partial<MuseumShelf> | null;
  const ok = MUSEUM_SHELF_KINDS.every((k) => {
    const row = d?.[k];
    return (
      typeof row?.total === "number" &&
      Array.isArray(row.items) &&
      row.items.length > 0 &&
      row.items.every((it) => it?.name && typeof it.image === "string" && it.image.startsWith("/") && it.open)
    );
  });
  return ok ? (d as MuseumShelf) : null;
}

/** 每天从不同的一件排起，常来的人看到的第一件不重样 */
export function rotateByDay<T>(items: readonly T[], day: number): T[] {
  if (!items.length) return [];
  const at = ((day % items.length) + items.length) % items.length;
  return [...items.slice(at), ...items.slice(0, at)];
}

export function localDayNumber(now = new Date()): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

export function museumPageHref(open?: string): string {
  return open ? `/explore/museum?open=${encodeURIComponent(open)}` : "/explore/museum";
}

function readCache<T>(cacheKey: string, parse: (raw: unknown) => T | null): T | null {
  try {
    return parse(JSON.parse(localStorage.getItem(cacheKey) ?? "null"));
  } catch {
    return null;
  }
}

/** 取博物馆的一份公开目录：先用上次存的那份，再取新的；第一次打开又没网时返回 null。parse 要传模块级函数 */
export function useMuseumData<T>(
  path: string,
  cacheKey: string,
  parse: (raw: unknown) => T | null,
  enabled: boolean,
): T | null {
  const [data, setData] = useState<T | null>(() =>
    enabled && typeof window !== "undefined" ? readCache(cacheKey, parse) : null,
  );
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch(`${MUSEUM_ORIGIN}${path}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        const next = parse(raw);
        if (!next) return;
        try {
          localStorage.setItem(cacheKey, JSON.stringify(next));
        } catch {
          /* 存不下就每次现取 */
        }
        if (alive) setData(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled, path, cacheKey, parse]);
  return data;
}

/** 没取到时整块不显示 */
export function useMuseumShelf(enabled: boolean): MuseumShelf | null {
  return useMuseumData("/data/packs/archaeology/shelf.json", "askbible:museum-shelf:v1", parseMuseumShelf, enabled);
}
