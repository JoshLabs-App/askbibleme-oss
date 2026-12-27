/**
 * 邮件「确认登录」+ 确认页三选一配对数字（JoshLabs 邮箱登录标准，JOSHUA 2026-12-01，样板 Cabinet-X D-266）
 * otp/send 照旧发 6 位码并建等待记录 → 原窗口拿 pendingId + pick；邮件按钮 → /v1/auth/confirm#t=<linkToken>；
 * 确认页点对 → approved；原窗口拿 pendingId 轮询 otp/verify 换会话（领到后 2 分钟内同一台设备可再领，防回包丢失）。库里只存两个码的 SHA-256，10 分钟有效。
 */
const TTL_MS = 10 * 60_000;
const RECLAIM_MS = 2 * 60_000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const TABLE = `CREATE TABLE IF NOT EXISTS email_link_logins (
  pending_hash TEXT PRIMARY KEY, link_hash TEXT NOT NULL UNIQUE, email TEXT NOT NULL,
  pick INTEGER NOT NULL, choices TEXT NOT NULL, device TEXT, status TEXT NOT NULL DEFAULT 'pending',
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`;

async function digest(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function randomInt(max) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

/** 三个不同的两位数（10–99），其中一个是要点的 */
export function pickNumbers() {
  const set = new Set();
  while (set.size < 3) set.add(10 + randomInt(90));
  const choices = [...set];
  return { pick: choices[randomInt(3)], choices };
}

/** 发起设备：系统 · 浏览器/App · 城市 */
export function describeDevice(req) {
  const ua = req.headers.get("user-agent") ?? "";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X|Darwin/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /AskBible/i.test(ua) ? "AskBible App" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /okhttp|CFNetwork/i.test(ua) ? "AskBible App" : "";
  const city = req.cf?.city ?? "";
  return [os, browser, city].filter(Boolean).join(" · ").slice(0, 80);
}

/** 建等待记录；同一邮箱以前没确认的作废 */
export async function createEmailLink(db, email, device, now = Date.now()) {
  const pendingId = randomToken();
  const linkToken = randomToken();
  const { pick, choices } = pickNumbers();
  await db.batch([
    db.prepare(TABLE),
    db.prepare(`DELETE FROM email_link_logins WHERE expires_at < ?`).bind(now - TTL_MS),
    db.prepare(`UPDATE email_link_logins SET status = 'void' WHERE email = ? AND status = 'pending'`).bind(email),
    db.prepare(`INSERT INTO email_link_logins (pending_hash, link_hash, email, pick, choices, device, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(await digest(pendingId), await digest(linkToken), email, pick, JSON.stringify(choices), device, now + TTL_MS, now),
  ]);
  return { pendingId, linkToken, pick };
}

async function rowByLink(db, token) {
  if (!TOKEN.test(token)) return null;
  const hash = await digest(token);
  const row = await db.prepare(`SELECT email, pick, choices, device, status, expires_at, created_at FROM email_link_logins WHERE link_hash = ?`)
    .bind(hash).first().catch(() => null);
  return row ? { ...row, link_hash: hash } : null;
}

/** 确认页信息：不回 pick */
export async function linkInfo(db, token, now = Date.now()) {
  const row = await rowByLink(db, token);
  if (!row || row.status !== "pending" || Number(row.expires_at) < now) return { state: row?.status === "approved" ? "done" : "expired" };
  const email = String(row.email).replace(/^(.).*?(@.*)$/, "$1***$2");
  return { state: "pending", choices: JSON.parse(row.choices), device: row.device ?? "", createdAt: Number(row.created_at), email };
}

/** 点数字：对 → approved（连带返回邮箱供确认页种同域 SSO Cookie）；错 → void */
export async function confirmLinkWithEmail(db, token, pick, now = Date.now()) {
  const row = await rowByLink(db, token);
  if (!row || row.status !== "pending" || Number(row.expires_at) < now) return { result: "expired", email: null };
  const right = Number(pick) === Number(row.pick);
  const res = await db.prepare(`UPDATE email_link_logins SET status = ? WHERE link_hash = ? AND status = 'pending'`)
    .bind(right ? "approved" : "void", row.link_hash).run();
  if ((res.meta?.changes ?? 0) !== 1) return { result: "expired", email: null };
  return right ? { result: "ok", email: row.email } : { result: "wrong", email: null };
}

export async function confirmLink(db, token, pick, now = Date.now()) {
  return (await confirmLinkWithEmail(db, token, pick, now)).result;
}

/**
 * 原窗口轮询：approved → 标成已领并返回邮箱。
 * 回包可能丢在路上：已领的在 2 分钟内、同一台设备凭同一个 pendingId 可以再领（JOSHUA 2026-12-16 定，看到 O-63）。
 * 已领状态写成 `used:<时间>:<设备摘要>`，不加列、不迁移；没报设备号的一律只给一次。
 */
export async function pollLink(db, pendingId, deviceId = "", now = Date.now()) {
  if (!TOKEN.test(pendingId)) return "expired";
  const hash = await digest(pendingId);
  const row = await db.prepare(`SELECT email, status, expires_at FROM email_link_logins WHERE pending_hash = ?`)
    .bind(hash).first().catch(() => null);
  if (!row || Number(row.expires_at) < now) return "expired";
  if (row.status === "pending") return "pending";
  const id = String(deviceId ?? "").trim();
  const device = id && id !== "web" ? (await digest(id)).slice(0, 32) : "";
  let status = String(row.status);
  if (status === "approved") {
    const res = await db.prepare(`UPDATE email_link_logins SET status = ? WHERE pending_hash = ? AND status = 'approved'`)
      .bind(`used:${now}:${device}`, hash).run();
    if ((res.meta?.changes ?? 0) === 1) return { email: row.email };
    // 同一窗口两次请求撞在一起：按刚写下的领取记录判断
    status = String((await db.prepare(`SELECT status FROM email_link_logins WHERE pending_hash = ?`).bind(hash).first())?.status ?? "");
  }
  const used = /^used:(\d+):([0-9a-f]{32})$/.exec(status);
  return used && device && used[2] === device && now - Number(used[1]) <= RECLAIM_MS ? { email: row.email } : "expired";
}

/** 删账号时清掉该邮箱的登录确认记录（表可能还没建，忽略） */
export async function deleteEmailLinks(db, email) {
  await db.prepare(`DELETE FROM email_link_logins WHERE email = ?`).bind(email).run().catch(() => {});
}
