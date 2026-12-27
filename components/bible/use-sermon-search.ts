"use client";

import { useEffect, useRef, useState } from "react";
import { searchSermonsWeb, type SermonSearchHit } from "@/lib/read/search-sermons-web";

export type SermonSearchState = {
  items: SermonSearchHit[];
  total: number;
  loading: boolean;
  searched: boolean;
  error: string | null;
};

const IDLE: SermonSearchState = { items: [], total: 0, loading: false, searched: false, error: null };
const DEBOUNCE_MS = 250;

/** 边输入边搜：防抖 250ms，新输入会取消还在飞的旧请求，旧结果不会盖掉新结果。 */
export function useSermonSearch(query: string, enabled: boolean): SermonSearchState {
  const [state, setState] = useState<SermonSearchState>(IDLE);
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    ctrlRef.current?.abort();
    const q = query.trim();
    if (!enabled || !q) {
      setState(IDLE);
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const timer = setTimeout(() => {
      searchSermonsWeb(q, { signal: ctrl.signal })
        .then((r) => {
          if (ctrl.signal.aborted) return;
          setState({ items: r.items, total: r.total, loading: false, searched: true, error: null });
        })
        .catch((e: unknown) => {
          if (ctrl.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
          setState({ items: [], total: 0, loading: false, searched: true, error: e instanceof Error ? e.message : String(e) });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, enabled]);

  return state;
}
