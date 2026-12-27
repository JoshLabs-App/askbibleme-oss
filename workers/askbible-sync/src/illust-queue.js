// 插图纠错的归拢规则：同步服务的审核列表和本机流水线（illust-corrections.mjs）共用这一份。不引用别的文件，好单独拷走。

/** 把纠错按图归拢，再并上审核状态。done = 已保留 / 已处理完，不再列出 */
export function buildIllustQueue(corrections, reviews) {
  const state = new Map(reviews.map((r) => [r.id, JSON.parse(r.payload_json)]));
  const byKey = new Map();
  for (const row of corrections) {
    const p = JSON.parse(row.payload_json);
    const key = `${p.illust_id}|${p.illust_img}`;
    let item = byKey.get(key);
    if (!item) {
      item = { key, illustId: p.illust_id, img: p.illust_img, title: p.illust_title, bookId: p.book_id, chapter: p.chapter, lastAt: 0, count: 0, reasons: {}, messages: [], hide: false, who: new Set() };
      byKey.set(key, item);
    }
    item.count += 1;
    if (p.hide) item.hide = true;
    item.who.add(p.device || p.src || row.created_at);
    item.lastAt = Math.max(item.lastAt, Number(row.created_at));
    if (p.reason) item.reasons[p.reason] = (item.reasons[p.reason] || 0) + 1;
    if (p.message && item.messages.length < 10) item.messages.push(p.message);
  }
  const out = [];
  for (const item of byKey.values()) {
    const s = state.get(`illust:${item.key}`) || {};
    // 保留之后又有人报，重新放回待审
    const reopened = s.verdict === "keep" && item.lastAt > Number(s.decidedAt || 0);
    const verdict = reopened ? null : s.verdict || null;
    if (verdict === "keep" || s.applied === "done") continue;
    // hidden：读者点了「不恰当」、全站暂时撤下的生成图；后台点了保留才放回
    const hidden = item.hide && s.verdict !== "keep";
    const { who, hide: _hide, ...rest } = item;
    out.push({ ...rest, sources: who.size, hidden, ai: s.ai || null, verdict, applied: verdict ? s.applied || null : null });
  }
  // 被隐藏的排最前，初审和管理员都先看它们
  return out.sort((a, b) => Number(b.hidden) - Number(a.hidden) || b.count - a.count || b.lastAt - a.lastAt);
}
