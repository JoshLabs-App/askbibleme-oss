import { afterEach, describe, expect, it, vi } from "vitest";
import { searchSermonsWeb } from "@/lib/read/search-sermons-web";

afterEach(() => vi.unstubAllGlobals());

describe("searchSermonsWeb", () => {
  it("把 url 映射为 u，补全缺省字段，并带上 q/limit/offset", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ total: 5, items: [{ k: "a", t: "标题", url: "https://x/a", audio: true, hl: [[0, 1]] }, { bad: 1 }] })));
    vi.stubGlobal("fetch", fetchMock);
    const r = await searchSermonsWeb("恩典");
    expect(r.total).toBe(5);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ k: "a", u: "https://x/a", s: "", sm: "", audio: true });
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("q=%E6%81%A9%E5%85%B8");
    expect(url).toContain("limit=20");
  });
  it("429 与其他错误给出可读提示", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    await expect(searchSermonsWeb("a")).rejects.toThrow("请求太频繁");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await expect(searchSermonsWeb("a")).rejects.toThrow("503");
  });
});
