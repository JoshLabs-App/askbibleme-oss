// Bibi 只读脱敏业务指标：真人 = 当日有登录（会话建立或仍在用）或有核心动作（读经 / 查到 / 祷告同步写入）的独立账号。
// 只读现有表，不新增表；只返回数量，不返回邮箱 / 用户 ID / 设备 ID。需要 Bearer METRICS_TOKEN，无令牌 404。
const TZ = "America/Toronto";

function torontoOffsetMs(utcMs) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const g = (t) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(utcMs / 1000) * 1000;
}

export function torontoDayRange(day) {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const start = guess - torontoOffsetMs(guess);
  const next = Date.UTC(y, m - 1, d + 1);
  return [start, next - torontoOffsetMs(next)];
}

export function torontoToday(nowMs = Date.now()) {
  return new Date(nowMs + torontoOffsetMs(nowMs)).toISOString().slice(0, 10);
}

function shiftDay(day, delta) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

const col = (res) => (res?.results || []).map((r) => String(r.u));

export async function realUsersForDay(env, day, nowMs = Date.now()) {
  const [a, b] = torontoDayRange(day);
  const q = (sql, ...args) => env.DB.prepare(sql).bind(...args).all();
  const [seenNew, seenLast, reading, chadao, prayer, signups] = await Promise.all([
    q("SELECT DISTINCT user_id AS u FROM sessions WHERE created_at >= ? AND created_at < ?", a, b),
    q("SELECT DISTINCT user_id AS u FROM sessions WHERE last_seen_at >= ? AND last_seen_at < ? AND expires_at > ?", a, b, nowMs),
    q("SELECT DISTINCT user_id AS u FROM reading_sync_docs WHERE updated_at >= ? AND updated_at < ?", a, b),
    q("SELECT DISTINCT user_id AS u FROM chadao_sync_docs WHERE updated_at >= ? AND updated_at < ?", a, b),
    q("SELECT DISTINCT user_id AS u FROM prayer_sync_docs WHERE updated_at >= ? AND updated_at < ?", a, b),
    q("SELECT COUNT(*) AS n FROM users WHERE created_at >= ? AND created_at < ?", a, b),
  ]);
  const login = new Set([...col(seenNew), ...col(seenLast)]);
  const action = new Set([...col(reading), ...col(chadao), ...col(prayer)]);
  const union = new Set([...login, ...action]);
  return { day, login: login.size, action: action.size, union: union.size, newUsers: Number(signups?.results?.[0]?.n || 0) };
}

function tokenOk(request, env) {
  const want = env.METRICS_TOKEN || "";
  const got = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i += 1) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

export async function handleOwnerMetrics(request, env) {
  const notFound = () => new Response("not found", { status: 404 });
  if (request.method !== "GET" || !tokenOk(request, env)) return notFound();
  const asked = new URL(request.url).searchParams.get("day") || "";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : torontoToday();
  const series = await Promise.all(Array.from({ length: 7 }, (_, i) => realUsersForDay(env, shiftDay(day, i - 6))));
  const cur = series[6];
  return new Response(
    JSON.stringify({
      app: "askbible",
      day,
      generatedAt: Date.now(),
      metrics: {
        signups: { label: "新注册账号", value: cur.newUsers },
        active: { label: "登录或读经账号", value: cur.union },
        core: { label: "读经/查到/祷告账号", value: cur.action },
        errors: { label: "报错", value: 0 },
      },
      real: { basis: "登录/读经", login: cur.login, action: cur.action, union: cur.union, series },
      pending: [],
      recent: [],
    }),
    { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
  );
}
