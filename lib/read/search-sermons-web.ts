import type { CompanionTingdaoTextSermon } from "@/lib/read/companion-modules-prefs";

/**
 * 听到讲道资源库公共搜索（6000+ 篇）的网页客户端。
 * 接口由听到资源库 Worker 提供（听到站点代理，CORS 全开、每 IP 每分钟 240 次、结果缓存 60 秒）。
 * GET /api/library/suggest?q=&limit=&offset=&type=all|audio|text → { q,total,took_ms,items:[{k,t,s,d,b,sm,audio,url,src,tp,hl}] }
 * SERMON_SEARCH_LIVE 为 false 时走本地假数据（开发用）。
 */
export const SERMON_SEARCH_LIVE = true;
export const SERMON_SEARCH_ENDPOINT = "https://td.askbible.me/api/library/suggest";
export const SERMON_SEARCH_LIMIT = 20;

export type SermonSearchHit = CompanionTingdaoTextSermon & {
  audio?: boolean;
  /** 原文链接 */
  src?: string;
  /** 主题 */
  tp?: string[];
  /** 标题高亮区间 [起,止) */
  hl?: [number, number][];
};

export type SermonSearchResult = { total: number; items: SermonSearchHit[] };

const MOCK_SERMONS: SermonSearchHit[] = [
  { k: "m1", t: "罗马书 8 章：在基督里不再定罪", s: "示例讲员", d: "2020-03-01", b: "罗 8:1", sm: "因信称义的人在基督里不再被定罪，圣灵使人得生命。", u: "", audio: true },
  { k: "m2", t: "登山宝训：虚心的人有福了", s: "示例讲员", d: "2019-06-12", b: "太 5:3", sm: "天国的子民从承认自己的贫乏开始。", u: "" },
  { k: "m3", t: "以弗所书 2 章：本乎恩也因着信", s: "示例讲员", d: "2021-09-05", b: "弗 2:8", sm: "救恩是神白白的恩赐，不是出于行为。", u: "", audio: true },
  { k: "m4", t: "诗篇 23 篇：耶和华是我的牧者", s: "示例讲员", d: "2018-01-21", b: "诗 23", sm: "牧者的看顾在幽谷里也不离开。", u: "" },
];

function mockSearch(q: string, limit: number, offset: number): SermonSearchResult {
  const needle = q.toLowerCase();
  const chars = Array.from(needle);
  const hits = MOCK_SERMONS.filter((x) => {
    const hay = `${x.t}${x.s}${x.b}${x.sm}`.toLowerCase();
    return hay.includes(needle) || (chars.length >= 2 && chars.filter((c) => hay.includes(c)).length >= chars.length - 1);
  });
  return { total: hits.length, items: hits.slice(offset, offset + limit) };
}

function normalize(raw: unknown): SermonSearchResult {
  const o = (raw ?? {}) as { total?: unknown; items?: unknown };
  const items = Array.isArray(o.items)
    ? (o.items as (SermonSearchHit & { url?: string })[])
        .filter((x) => x && typeof x.k === "string" && typeof x.t === "string")
        .map((x) => ({ ...x, s: x.s ?? "", b: x.b ?? "", sm: x.sm ?? "", u: x.u ?? x.url ?? "" }))
    : [];
  return { total: typeof o.total === "number" ? o.total : items.length, items };
}

/** 调用方用 AbortSignal 取消旧请求；被取消时抛 AbortError。 */
export async function searchSermonsWeb(
  q: string,
  opts: { signal?: AbortSignal; limit?: number; offset?: number } = {},
): Promise<SermonSearchResult> {
  const limit = opts.limit ?? SERMON_SEARCH_LIMIT;
  const offset = opts.offset ?? 0;
  if (!SERMON_SEARCH_LIVE) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 250);
      opts.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new DOMException("aborted", "AbortError"));
      });
    });
    return mockSearch(q, limit, offset);
  }
  const url = `${SERMON_SEARCH_ENDPOINT}?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}&type=all`;
  const res = await fetch(url, { signal: opts.signal, headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(res.status === 429 ? "请求太频繁，请稍后再试" : `讲道搜索暂时不可用（${res.status}）`);
  return normalize(await res.json());
}
