// 电视端上报落库（D-391）。
//
// 电视自带浏览器里最没法排查的就是播放：遥控器按了没声音、音频加载失败、
// 设备支不支持全屏/DVH —— 以前 `/api/tv-report` 是个空实现，电视一直在报，
// 全被丢掉，出问题只能猜。现在把上报存进 D1，JOSHUA 与 AI 能查真实设备与错误码。
//
// 存什么：电视上报的原始内容（UA、屏幕尺寸、错误码、网络状态、页面路径）+ 时间。
// 不存 IP 与任何账号信息：这是设备诊断数据，不是用户数据。

const MAX_BODY_BYTES = 8 * 1024;
/** 只留最近这些条，旧的删掉，避免电视长时间开着把库撑大。 */
const MAX_KEEP_ROWS = 2000;

let tvReportsTableReady = false;

export async function ensureTvReportsTable(env) {
  if (tvReportsTableReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS tv_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at INTEGER NOT NULL,
        kind TEXT NOT NULL,
        ua TEXT,
        path TEXT,
        payload_json TEXT NOT NULL
      )`,
    ),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_tv_reports_created ON tv_reports(created_at DESC)`),
  ]);
  tvReportsTableReady = true;
}

/** 电视上报的正文是 JSON 文本（sendBeacon 发的），坏了也照存原文。 */
function normalizePayload(raw) {
  const text = String(raw ?? "").slice(0, MAX_BODY_BYTES).trim();
  if (!text) return { kind: "empty", ua: null, path: null, payload: "{}" };
  try {
    const data = JSON.parse(text);
    const obj = data && typeof data === "object" ? data : { value: data };
    return {
      kind: String(obj.what ?? obj.kind ?? obj.tv ?? "unknown").slice(0, 40),
      ua: typeof obj.ua === "string" ? obj.ua.slice(0, 400) : null,
      path: typeof obj.path === "string" ? obj.path.slice(0, 200) : null,
      payload: JSON.stringify(obj).slice(0, MAX_BODY_BYTES),
    };
  } catch {
    return { kind: "unparsed", ua: null, path: null, payload: text.slice(0, 400) };
  }
}

/**
 * 收一条电视上报。永远返回 204：上报失败不能影响电视那边播放。
 */
export async function handleTvReport(request, env) {
  try {
    const raw = await request.text();
    const item = normalizePayload(raw);
    await ensureTvReportsTable(env);
    await env.DB.prepare(
      `INSERT INTO tv_reports (created_at, kind, ua, path, payload_json) VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(Date.now(), item.kind, item.ua, item.path, item.payload)
      .run();
    await pruneTvReports(env);
  } catch {
    /* 存不进去就算了，不影响电视 */
  }
  return new Response(null, { status: 204 });
}

async function pruneTvReports(env) {
  try {
    await env.DB.prepare(
      `DELETE FROM tv_reports WHERE id NOT IN (
         SELECT id FROM tv_reports ORDER BY id DESC LIMIT ?
       )`,
    )
      .bind(MAX_KEEP_ROWS)
      .run();
  } catch {
    /* 清理失败不影响 */
  }
}
