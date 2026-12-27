/**
 * 章末「听到讲道」实时数据（D-538）：听到每次发布后把按章分好的讲道传到 td-media（听到 scripts/sync-askbible-companion.mjs），
 * 这里盖到本站自带的分片上，寻到不用发版。取不到就返回 null，调用方照旧给自带分片。
 * 只换 td（讲道）一栏，查到题目等仍以本站为准。
 */
const LIVE_ORIGIN = "https://td-media.askbible.me/companion/td/";
const ROUTE = /^\/read\/companion\/([0-9A-Z]{3})\.json$/;
const TTL = 300;

export async function liveCompanionResponse(request, env, url) {
  const book = request.method === "GET" ? ROUTE.exec(url.pathname)?.[1] : null;
  if (!book) return null;
  try {
    const [assetRes, liveRes] = await Promise.all([
      // 不带原请求的 If-None-Match：要拿到正文才能合并
      env.ASSETS.fetch(new Request(`${url.origin}${url.pathname}`)),
      fetch(`${LIVE_ORIGIN}${book}.json`, { signal: AbortSignal.timeout(2000), cf: { cacheEverything: true, cacheTtl: TTL } }),
    ]);
    if (!assetRes.ok || !liveRes.ok) return null;
    const [base, live] = await Promise.all([assetRes.json(), liveRes.json()]);
    for (const [ch, td] of Object.entries(live)) if (base[ch] && (td?.ls?.length || td?.tx?.length)) base[ch].td = td;
    const body = `${JSON.stringify(base)}\n`;
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(body)));
    const etag = `W/"${[...hash].map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": `public, max-age=${TTL}, s-maxage=${TTL}, stale-while-revalidate=86400`,
      ETag: etag,
    };
    const same = (request.headers.get("if-none-match") || "").includes(etag);
    return new Response(same ? null : body, { status: same ? 304 : 200, headers });
  } catch {
    return null;
  }
}
