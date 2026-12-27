// 插图修改说明：JOSHUA 在反审页给某张图写「哪里要改」，写完自动重新生成（D-549）。
//
// 不新建表：说明进 feedback_items（kind=illust_note，一图一行，id=illust_note:<图编号>），
// 同一张图再写说明就是覆盖上一条（json_patch 换 note 与状态）。
// 流水线（TEMP 侧 illust-notes.mjs）读这张表 → 把说明改写进画面描述 → 删旧图换名 → 重画。
// 状态由两边各写各的字段：本机写 applied/attempts，管理员写 verdict 不适用。
//
// 鉴权：与 D-547 的插图纠错审核一致 —— 只有管理员（is_admin=1）能读写说明。
// 反审页在 media.askbible.me 上，用浏览器里的 ab_sso Cookie（Domain=.askbible.me）跨域带过来。

import { authenticate } from "./shared.js";

const ID_RE = /^[a-z]{1,8}:[\w-]{1,80}$/;
const IMG_RE = /^(https:\/\/(media|kd)\.askbible\.me)?\/[\w\-./]{1,200}\.(webp|jpg|png)$/;
const MAX_ROWS = 2000;
const MAX_NOTE = 800;
const STATUSES = ["pending", "queued", "done", "needs_manual", "rejected"];

/** 说明入库前的校验；不合格返回 null。图编号只收自家命名空间（x:gen-XXX） */
export function normalizeIllustNote(body) {
  const id = String(body.illust_id || "");
  const img = String(body.illust_img || "");
  const note = String(body.note || "").trim().slice(0, MAX_NOTE);
  if (!ID_RE.test(id)) return null;
  if (img && !IMG_RE.test(img)) return null;
  const chapter = Number(body.chapter);
  return {
    illust_id: id,
    illust_img: img,
    illust_title: String(body.illust_title || "").slice(0, 80),
    book_id: /^[A-Z0-9]{3}$/.test(String(body.book_id)) ? body.book_id : null,
    chapter: Number.isInteger(chapter) && chapter > 0 && chapter < 151 ? chapter : null,
    note,
  };
}

function rowToItem(id, payload, createdAt) {
  let p = {};
  try {
    p = JSON.parse(payload || "{}");
  } catch {
    p = {};
  }
  return {
    key: id,
    illustId: p.illust_id || "",
    img: p.illust_img || "",
    title: p.illust_title || "",
    bookId: p.book_id ?? null,
    chapter: p.chapter ?? null,
    note: p.note || "",
    status: STATUSES.includes(p.status) ? p.status : "pending",
    attempts: Number(p.attempts || 0),
    at: Number(p.at || createdAt || 0),
    updatedAt: Number(p.updatedAt || p.at || createdAt || 0),
  };
}

export async function handleIllustNoteRoutes(request, env, path, respond) {
  if (path !== "/v1/illust-notes") return null;
  const auth = await authenticate(request, env);
  if (!auth) return respond({ ok: false, code: "unauthorized", error: "未登录。" }, 401);
  if (Number(auth.userRow.is_admin || 0) !== 1) return respond({ ok: false, code: "forbidden", error: "仅管理员可用。" }, 403);

  /* 读：反审页拿状态用（已提交 / 重画中 / 已完成 / 需人工处理） */
  if (request.method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT id, payload_json, created_at FROM feedback_items WHERE kind = 'illust_note' ORDER BY created_at DESC LIMIT ?",
    ).bind(MAX_ROWS).all();
    return respond({ ok: true, items: (rows.results ?? []).map((r) => rowToItem(r.id, r.payload_json, r.created_at)) });
  }

  /* 写：填了说明就提交。清空说明 = 撤回这一条。 */
  if (request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const note = normalizeIllustNote(body);
    if (!note) return respond({ ok: false, error: "参数不对。" }, 400);
    const id = `illust_note:${note.illust_id}`;
    const now = Date.now();
    /* 说明清空 = 撤回：把这一行删掉，流水线读到就没了 */
    if (!note.note) {
      await env.DB.prepare("DELETE FROM feedback_items WHERE id = ?").bind(id).run();
      return respond({ ok: true, id, withdrawn: true });
    }
    /* 覆盖上一条说明：note 与状态一起换（json_patch 是逐字段覆盖，别的字段留着） */
    await env.DB.prepare(
      `INSERT INTO feedback_items (id, kind, email, locale, payload_json, created_at) VALUES (?, 'illust_note', NULL, NULL, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = json_patch(payload_json, excluded.payload_json), created_at = excluded.created_at`,
    )
      .bind(id, JSON.stringify({ ...note, at: now, updatedAt: now, status: "pending", attempts: 0 }), now)
      .run();
    return respond({ ok: true, id });
  }

  return respond({ ok: false, code: "method_not_allowed" }, 405);
}
