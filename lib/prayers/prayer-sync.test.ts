import { describe, expect, it } from "vitest";
import worker from "../../workers/askbible-sync/src/index.js";
import { mergePrayerBlobs, normalizePrayerBlobs } from "../../workers/askbible-sync/src/prayer-sync.js";
import { createSqliteD1 } from "../member-reading-sync/sqlite-d1-test-util";
import { parsePrayerSyncMeta } from "./prayer-prefs";

type PrayerBlobsShape = { favs: Record<string, unknown>; names: Record<string, unknown> };
const BASE = "https://sync.askbible.me";
const newEnv = () => ({ DB: createSqliteD1(), DEV_MODE: "1" });

async function signIn(env: ReturnType<typeof newEnv>, email: string) {
  const sent = (await (
    await worker.fetch(new Request(`${BASE}/v1/auth/otp/send`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) }), env as never)
  ).json()) as { devCode: string };
  const signed = (await (
    await worker.fetch(new Request(`${BASE}/v1/auth/otp/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code: sent.devCode }) }), env as never)
  ).json()) as { sessionToken: string };
  return { Authorization: `Bearer ${signed.sessionToken}`, "content-type": "application/json" };
}
const post = (env: unknown, headers: Record<string, string>, blobs: unknown) =>
  worker.fetch(new Request(`${BASE}/v1/sync/prayer`, { method: "POST", headers, body: JSON.stringify({ blobs }) }), env as never);

describe("祷告收藏同步：服务端合并", () => {
  it("逐项取较新，取消收藏（on:0）也能跨设备生效，名字同理", () => {
    const base = { favs: { "pr-peace-01": { t: 100, on: 1 }, "pr-work-01": { t: 100, on: 1 } }, names: { marriage: { t: 100, name: "小明", pronoun: "he" } } };
    const inc = { favs: { "pr-peace-01": { t: 200, on: 0 }, "pr-work-01": { t: 50, on: 0 }, "pr-bp-grief-01": { t: 10, on: 1 } }, names: { marriage: { t: 90, name: "旧名", pronoun: "she" } } };
    const m = mergePrayerBlobs(base, inc) as PrayerBlobsShape;
    expect(m.favs["pr-peace-01"]).toEqual({ t: 200, on: 0 });
    expect(m.favs["pr-work-01"]).toEqual({ t: 100, on: 1 });
    expect(m.favs["pr-bp-grief-01"]).toEqual({ t: 10, on: 1 });
    expect(m.names.marriage).toEqual({ t: 100, name: "小明", pronoun: "he" });
  });
  it("清洗：非法 id、坏时间、过长名字、陌生代词都被丢掉或截断", () => {
    const n = normalizePrayerBlobs({ favs: { bad: { t: 1, on: 1 }, "pr-a-01": { t: "x", on: 1 }, "pr-a-02": { t: 5, on: 1 } }, names: { Bad_Id: { t: 1 }, ok: { t: 3, name: "x".repeat(50), pronoun: "zzz" } }, extra: 1 }) as PrayerBlobsShape;
    expect(Object.keys(n.favs)).toEqual(["pr-a-02"]);
    expect(n.names.ok).toEqual({ t: 3, name: "x".repeat(20), pronoun: "any" });
  });
});

describe("祷告收藏同步：接口与账号隔离", () => {
  it("未登录 401；新增表只影响自己的账号；两台设备合并；注销账号时一并删", async () => {
    const env = newEnv();
    const anon = await worker.fetch(new Request(`${BASE}/v1/sync/prayer`), env as never);
    expect(anon.status).toBe(401);

    const a = await signIn(env, "a@example.com");
    const b = await signIn(env, "b@example.com");
    const empty = (await (await worker.fetch(new Request(`${BASE}/v1/sync/prayer`, { headers: a }), env as never)).json()) as { doc: unknown };
    expect(empty.doc).toBeNull();

    // 设备 1
    await post(env, a, { favs: { "pr-peace-01": { t: 1000, on: 1 } }, names: {} });
    // 设备 2（本机原有的另一条 + 名字），合并后两条都在
    const res = (await (await post(env, a, { favs: { "pr-work-01": { t: 1, on: 1 } }, names: { marriage: { t: 2000, name: "小明", pronoun: "he" } } })).json()) as { doc: { blobs: any } };
    expect(Object.keys(res.doc.blobs.favs).sort()).toEqual(["pr-peace-01", "pr-work-01"]);
    // 设备 1 取消收藏，设备 2 拉到墓碑
    await post(env, a, { favs: { "pr-peace-01": { t: 3000, on: 0 } }, names: {} });
    const pulled = (await (await worker.fetch(new Request(`${BASE}/v1/sync/prayer`, { headers: a }), env as never)).json()) as { doc: { blobs: any } };
    expect(pulled.doc.blobs.favs["pr-peace-01"].on).toBe(0);
    expect(pulled.doc.blobs.names.marriage.name).toBe("小明");

    // 另一个账号看不到
    const other = (await (await worker.fetch(new Request(`${BASE}/v1/sync/prayer`, { headers: b }), env as never)).json()) as { doc: unknown };
    expect(other.doc).toBeNull();

    // 坏请求体 400
    const bad = await worker.fetch(new Request(`${BASE}/v1/sync/prayer`, { method: "POST", headers: a, body: "{}" }), env as never);
    expect(bad.status).toBe(400);

    // 注销账号：祷告同步文档一并删除
    const del = await worker.fetch(new Request(`${BASE}/v1/auth/account`, { method: "DELETE", headers: a }), env as never);
    expect(del.status).toBe(200);
    const left = (env.DB as any).sqlite.prepare("SELECT COUNT(*) c FROM prayer_sync_docs").get();
    expect(Number(left.c)).toBe(0);
  });

  it("只加表：schema.sql 里原有的表一张没少", () => {
    const env = newEnv();
    const names = ((env.DB as any).sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
    for (const t of ["users", "otp_codes", "sessions", "reading_sync_docs", "chadao_sync_docs", "feedback_items", "mcp_proposals", "sso_tickets", "tv_reports", "prayer_sync_docs"]) {
      expect(names).toContain(t);
    }
  });
});

describe("祷告同步元数据", () => {
  it("只收合法键与时间", () => {
    const m = parsePrayerSyncMeta({ owner: "u1", favT: { "pr-a-01": 5, bad: 1, "pr-a-02": "x" }, nameT: { marriage: 7, "Bad Id": 1 } });
    expect(m).toEqual({ owner: "u1", favT: { "pr-a-01": 5 }, nameT: { marriage: 7 } });
    expect(parsePrayerSyncMeta(null)).toEqual({ owner: null, favT: {}, nameT: {} });
  });
});
