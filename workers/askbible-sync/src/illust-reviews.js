// 插图纠错：收集校验、管理员待审列表、管理员决定（D-547）。
//
// 不新建表：读者的纠错和别的反馈一样进 feedback_items（kind=correction，scope=read_illustration）；
// 每张图一行审核状态也放同一张表（kind=illust_review，id=illust:<图编号>|<图片地址>），
// payload 由两边各写各的字段：本机初审写 ai，管理员写 verdict/decidedAt，流水线写 applied。
// 图重画后图片地址会变，等于一张新图，旧的审核状态不会带过来。

import { buildIllustQueue } from "./illust-queue.js";
import { authenticate } from "./shared.js";

export const ILLUST_REASONS = ["scripture", "drawing", "era", "other"];
const VERDICTS = ["keep", "redraw", "drop"];
const ID_RE = /^[a-z]{1,8}:[\w-]{1,80}$/;
const IMG_RE = /^(https:\/\/(media|kd)\.askbible\.me)?\/[\w\-./]{1,200}\.(webp|jpg|png)$/;
const MAX_ROWS = 2000;
const MAX_MESSAGE = 800;
/** 只有我们自己生成的插图才能被读者一点就全站隐藏：批量生成图 x:gen…、地点横幅图 s:…、4 张生成的博物馆卡片。实拍、博物馆图、考古图、路线图不在内 */
const GEN_CARD_IDS = new Set([
  "c:zerubbabel_return_temple",
  "c:sepphoris_synagogue_zodiac",
  "c:sinai_portable_bronze_altar",
  "c:cap_first_century_basalt_synagogue",
]);
export function isGeneratedIllustId(id) {
  return /^x:gen[-_]/.test(id) || /^s:[\w-]+$/.test(id) || GEN_CARD_IDS.has(id);
}
const HOUR = 3600 * 1000;
const MAX_NEW_PER_HOUR = 30;

/** 插图纠错入库前的校验；图片地址只收自家域名，审核页会直接显示它。不合格返回 null */
export function normalizeIllustCorrection(body) {
  const id = String(body.illust_id || "");
  const img = String(body.illust_img || "");
  const reason = ILLUST_REASONS.includes(body.reason) ? body.reason : null;
  const message = String(body.message || "").trim().slice(0, MAX_MESSAGE);
  if (!ID_RE.test(id) || (img && !IMG_RE.test(img)) || (!reason && !message)) return null;
  const chapter = Number(body.chapter);
  return {
    scope: "read_illustration",
    illust_id: id,
    illust_img: img,
    illust_title: String(body.illust_title || "").slice(0, 80),
    book_id: /^[A-Z0-9]{3}$/.test(String(body.book_id)) ? body.book_id : null,
    chapter: Number.isInteger(chapter) && chapter > 0 && chapter < 151 ? chapter : null,
    reason,
    message,
    // 读者点「不恰当」：只对生成图生效，且必须是自家生成图的编号，客户端随便传 hide 也不算
    hide: body.hide === true && isGeneratedIllustId(id),
    device: /^[\w-]{8,40}$/.test(String(body.device || "")) ? String(body.device) : null,
  };
}

async function sourceHash(request) {
  const raw = `${request.headers.get("CF-Connecting-IP") || ""}|${request.headers.get("User-Agent") || ""}`;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return [...new Uint8Array(buf)].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 存一条插图纠错。同一设备（没有设备号就按网络来源）对同一张图只算一次，再点只是补充说明；
 * 同一来源一小时最多新增 MAX_NEW_PER_HOUR 条。返回 { id } 或 { error, status }
 */
export async function saveIllustCorrection(env, request, illust) {
  const src = await sourceHash(request);
  const who = illust.device || src;
  const rows = await env.DB.prepare(
    `SELECT id, payload_json FROM feedback_items
     WHERE kind = 'correction' AND json_extract(payload_json, '$.scope') = 'read_illustration'
       AND json_extract(payload_json, '$.illust_id') = ? AND json_extract(payload_json, '$.illust_img') = ?`,
  ).bind(illust.illust_id, illust.illust_img).all();
  for (const row of rows.results) {
    const p = JSON.parse(row.payload_json);
    if ((p.device || p.src) !== who) continue;
    // 已经报过：只补说明，不增加票数
    if (illust.message && !p.message) {
      await env.DB.prepare("UPDATE feedback_items SET payload_json = ? WHERE id = ?")
        .bind(JSON.stringify({ ...p, message: illust.message }), row.id).run();
    }
    return { id: row.id, repeated: true };
  }
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM feedback_items
     WHERE kind = 'correction' AND created_at > ? AND json_extract(payload_json, '$.scope') = 'read_illustration'
       AND json_extract(payload_json, '$.src') = ?`,
  ).bind(Date.now() - HOUR, src).first();
  if (Number(recent?.n || 0) >= MAX_NEW_PER_HOUR) return { error: "点得太频繁，请稍后再试。", status: 429 };
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO feedback_items (id, kind, email, locale, payload_json, created_at) VALUES (?, 'correction', NULL, NULL, ?, ?)",
  ).bind(id, JSON.stringify({ ...illust, src }), Date.now()).run();
  return { id };
}

/** 所有读者当前该看不到的生成图：有人点了「不恰当」、后台还没放回也没处理完。公开接口，只给图的键，不含任何人的信息 */
async function hiddenKeys(env) {
  const corrections = await env.DB.prepare(
    `SELECT payload_json, created_at FROM feedback_items
     WHERE kind = 'correction' AND json_extract(payload_json, '$.scope') = 'read_illustration'
       AND json_extract(payload_json, '$.hide') = 1
     ORDER BY created_at DESC LIMIT ?`,
  ).bind(MAX_ROWS).all();
  if (!corrections.results.length) return [];
  const reviews = await env.DB.prepare(
    "SELECT id, payload_json FROM feedback_items WHERE kind = 'illust_review' ORDER BY created_at DESC LIMIT ?",
  ).bind(MAX_ROWS).all();
  const state = new Map(reviews.results.map((r) => [r.id, JSON.parse(r.payload_json)]));
  const out = new Set();
  for (const row of corrections.results) {
    const p = JSON.parse(row.payload_json);
    const key = `${p.illust_id}|${p.illust_img}`;
    const s = state.get(`illust:${key}`) || {};
    // 管理员点了「放回」（verdict=keep）才放出来，之后再有人点也不再隐藏；重画后图地址会变，旧地址不会再被用到；下架的一直隐藏到数据发布
    if (s.verdict === "keep") continue;
    out.add(key);
  }
  return [...out];
}

export async function handleIllustReviewRoutes(request, env, path, respond) {
  if (request.method === "GET" && path === "/v1/illust-hidden") {
    const hidden = await hiddenKeys(env);
    return respond({ ok: true, hidden }, 200, (h) => h.set("Cache-Control", "public, max-age=30"));
  }
  if (path !== "/v1/illust-reviews" && path !== "/v1/illust-reviews/decide") return null;
  const auth = await authenticate(request, env);
  if (!auth) return respond({ ok: false, code: "unauthorized", error: "未登录。" }, 401);
  if (Number(auth.userRow.is_admin || 0) !== 1) return respond({ ok: false, code: "forbidden", error: "仅管理员可用。" }, 403);

  if (request.method === "GET" && path === "/v1/illust-reviews") {
    const corrections = await env.DB.prepare(
      `SELECT payload_json, created_at FROM feedback_items
       WHERE kind = 'correction' AND json_extract(payload_json, '$.scope') = 'read_illustration'
       ORDER BY created_at DESC LIMIT ?`,
    ).bind(MAX_ROWS).all();
    const reviews = await env.DB.prepare(
      "SELECT id, payload_json FROM feedback_items WHERE kind = 'illust_review' ORDER BY created_at DESC LIMIT ?",
    ).bind(MAX_ROWS).all();
    return respond({ ok: true, items: buildIllustQueue(corrections.results, reviews.results) });
  }

  if (request.method === "POST" && path === "/v1/illust-reviews/decide") {
    const body = await request.json().catch(() => ({}));
    const key = String(body.key || "");
    const [id, img = ""] = key.split("|");
    if (!ID_RE.test(id) || (img && !IMG_RE.test(img)) || !VERDICTS.includes(body.verdict)) {
      return respond({ ok: false, error: "参数不对。" }, 400);
    }
    const now = Date.now();
    // json_patch 只覆盖自己的字段；applied 置空让流水线重新接手
    await env.DB.prepare(
      `INSERT INTO feedback_items (id, kind, email, locale, payload_json, created_at) VALUES (?, 'illust_review', NULL, NULL, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = json_patch(payload_json, excluded.payload_json)`,
    ).bind(`illust:${key}`, JSON.stringify({ verdict: body.verdict, decidedAt: now, applied: null }), now).run();
    return respond({ ok: true });
  }
  return respond({ ok: false, code: "method_not_allowed" }, 405);
}
