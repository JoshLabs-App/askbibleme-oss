// 祷告收藏与名字的跨设备同步（O-687，JOSHUA 2026-12-23 点头）。
// 独立表 prayer_sync_docs：只增表，不碰 reading_sync_docs / chadao_sync_docs 等已有表；老版本客户端不会请求这条路径。
// blobs 形状：{ favs: { [prayerId]: { t, on } }, names: { [themeId]: { t, name, pronoun } } }
// 合并规则：逐项取 t（毫秒时间戳）较大者，t 相同取服务端已有的；收藏用 on:0 作墓碑，取消收藏也能跨设备生效。
import { randomHex } from "./shared.js";

export const PRAYER_SYNC_MAX_BYTES = 64 * 1024;
const FAV_ID = /^pr-[a-z-]+-\d{2,}$/;
const THEME_ID = /^[a-z-]{2,40}$/;
const PRONOUNS = new Set(["any", "he", "she", "self"]);
const MAX_FAVS = 1500;
const MAX_NAMES = 100;

let prayerSyncTableReady = false;
export async function ensurePrayerSyncTable(env) {
  if (prayerSyncTableReady) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS prayer_sync_docs (
      user_id TEXT PRIMARY KEY,
      schema_version INTEGER NOT NULL DEFAULT 1,
      revision TEXT NOT NULL,
      blobs_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    )`
  ).run();
  prayerSyncTableReady = true;
}

const isTime = (t) => Number.isFinite(t) && t > 0 && t < 4e12;

/** 清洗客户端传来的 blobs：只留合法键与字段，丢掉其余 */
export function normalizePrayerBlobs(raw) {
  const out = { favs: {}, names: {} };
  const favs = raw && typeof raw === "object" && raw.favs && typeof raw.favs === "object" ? raw.favs : {};
  for (const [id, v] of Object.entries(favs)) {
    if (!FAV_ID.test(id) || !v || typeof v !== "object" || !isTime(Number(v.t))) continue;
    out.favs[id] = { t: Math.floor(Number(v.t)), on: v.on ? 1 : 0 };
    if (Object.keys(out.favs).length >= MAX_FAVS) break;
  }
  const names = raw && typeof raw === "object" && raw.names && typeof raw.names === "object" ? raw.names : {};
  for (const [id, v] of Object.entries(names)) {
    if (!THEME_ID.test(id) || !v || typeof v !== "object" || !isTime(Number(v.t))) continue;
    out.names[id] = {
      t: Math.floor(Number(v.t)),
      name: typeof v.name === "string" ? v.name.slice(0, 20) : "",
      pronoun: PRONOUNS.has(v.pronoun) ? v.pronoun : "any",
    };
    if (Object.keys(out.names).length >= MAX_NAMES) break;
  }
  return out;
}

/** 逐项取较新的一方 */
export function mergePrayerBlobs(base, incoming) {
  const a = normalizePrayerBlobs(base);
  const b = normalizePrayerBlobs(incoming);
  const out = { favs: { ...a.favs }, names: { ...a.names } };
  for (const [id, v] of Object.entries(b.favs)) if (!out.favs[id] || v.t > out.favs[id].t) out.favs[id] = v;
  for (const [id, v] of Object.entries(b.names)) if (!out.names[id] || v.t > out.names[id].t) out.names[id] = v;
  return out;
}

function docOf(uid, row, blobs) {
  return {
    schemaVersion: Number(row?.schema_version || 1),
    userId: uid,
    revision: row.revision,
    updatedAt: new Date(Number(row.updated_at || Date.now())).toISOString(),
    blobs,
  };
}

/** GET 读文档；POST 带 blobs 合并后写回并返回合并结果（乐观并发，最多重试 5 次） */
export async function handlePrayerSync(request, env, uid, respond) {
  await ensurePrayerSyncTable(env);
  if (request.method === "GET") {
    const row = await env.DB.prepare(
      "SELECT schema_version, revision, blobs_json, updated_at FROM prayer_sync_docs WHERE user_id = ?"
    )
      .bind(uid)
      .first();
    if (!row) return respond({ ok: true, doc: null });
    return respond({ ok: true, doc: docOf(uid, row, normalizePrayerBlobs(JSON.parse(row.blobs_json || "{}"))) });
  }
  if (request.method !== "POST" && request.method !== "PUT") return respond({ ok: false, code: "method_not_allowed" }, 405);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.blobs !== "object" || !body.blobs || Array.isArray(body.blobs)) {
    return respond({ ok: false, code: "invalid_body", error: "缺少 blobs。" }, 400);
  }
  if (JSON.stringify(body.blobs).length > PRAYER_SYNC_MAX_BYTES * 2) {
    return respond({ ok: false, code: "too_large", error: "同步数据过大。" }, 413);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await env.DB.prepare(
      "SELECT schema_version, revision, blobs_json FROM prayer_sync_docs WHERE user_id = ?"
    )
      .bind(uid)
      .first();
    const merged = mergePrayerBlobs(existing ? JSON.parse(existing.blobs_json || "{}") : {}, body.blobs);
    const json = JSON.stringify(merged);
    if (json.length > PRAYER_SYNC_MAX_BYTES) return respond({ ok: false, code: "too_large", error: "同步数据过大。" }, 413);
    const now = Date.now();
    const revision = `${now}-${randomHex(4)}`;
    const res = existing
      ? await env.DB.prepare("UPDATE prayer_sync_docs SET revision = ?, blobs_json = ?, updated_at = ? WHERE user_id = ? AND revision = ?")
          .bind(revision, json, now, uid, existing.revision)
          .run()
      : await env.DB.prepare(
          "INSERT INTO prayer_sync_docs (user_id, schema_version, revision, blobs_json, updated_at) VALUES (?, 1, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING"
        )
          .bind(uid, revision, json, now)
          .run();
    if (Number(res?.meta?.changes || 0) > 0) {
      return respond({ ok: true, doc: docOf(uid, { revision, updated_at: now }, merged) });
    }
  }
  return respond({ ok: false, code: "sync_conflict", error: "并发同步冲突，请重试。" }, 409);
}
