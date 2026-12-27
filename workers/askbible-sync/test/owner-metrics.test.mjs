import assert from "node:assert/strict";
import { test } from "vitest";
import { handleOwnerMetrics, torontoDayRange } from "../src/owner-metrics.js";

function fakeDb(rows) {
  return {
    prepare(sql) {
      const key = Object.keys(rows).find((k) => sql.includes(k)) || "";
      const stmt = {
        bind: () => stmt,
        all: async () => (sql.includes("COUNT(*)") ? { results: [{ n: 1 }] } : { results: (rows[key] || []).map((u) => ({ u })) }),
      };
      return stmt;
    },
  };
}

test("多伦多日范围", () => {
  const [a, b] = torontoDayRange("2026-12-24");
  assert.equal(new Date(a).toISOString(), "2026-12-24T05:00:00.000Z");
  assert.equal(b - a, 24 * 3600 * 1000);
});

test("无令牌 404；有令牌只返回数量，登录与读经取并集", async () => {
  const env = {
    METRICS_TOKEN: "secret-token",
    DB: fakeDb({ "created_at >= ? AND created_at < ?\n": [], "FROM sessions WHERE created_at": ["u1"], "FROM sessions WHERE last_seen_at": ["u1", "u2"], reading_sync_docs: ["u3"], chadao_sync_docs: [], prayer_sync_docs: ["u2"] }),
  };
  assert.equal((await handleOwnerMetrics(new Request("https://x/api/owner/metrics"), env)).status, 404);
  const res = await handleOwnerMetrics(new Request("https://x/api/owner/metrics?day=2026-12-24", { headers: { authorization: "Bearer secret-token" } }), env);
  const body = await res.json();
  assert.deepEqual([body.real.login, body.real.action, body.real.union], [2, 2, 3]);
  assert.equal(body.real.series.length, 7);
  assert.ok(!JSON.stringify(body).includes("u1"));
});
