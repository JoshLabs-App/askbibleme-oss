import { describe, expect, it } from "vitest";
import { ILLUST_REASONS } from "../../workers/askbible-sync/src/illust-reviews.js";
import { ILLUST_CORRECTION_REASONS } from "./types";
import { canRateIllustration } from "../read/illust-feedback";
import { call, IMG, login, newEnv } from "./sync-worker-test-util";

const KEY = `x:gen-PSA01|${IMG}`;

const report = (over = {}) => ({ scope: "read_illustration", illust_id: "x:gen-PSA01", illust_img: IMG, illust_title: "溪水旁的树", book_id: "PSA", chapter: 1, reason: "drawing", message: "", ...over });

describe("插图纠错：收集与审核", () => {
  it("前端和服务端的原因清单一致", () => {
    expect(ILLUST_REASONS).toEqual([...ILLUST_CORRECTION_REASONS]);
  });

  it("只选原因就能交；外站图片、空内容、乱编号被拒", async () => {
    const { env } = newEnv();
    expect((await call(env, "/v1/corrections", report())).data.ok).toBe(true);
    expect((await call(env, "/v1/corrections", report({ illust_img: "https://evil.com/a.webp" }))).status).toBe(400);
    expect((await call(env, "/v1/corrections", report({ reason: null }))).status).toBe(400);
    expect((await call(env, "/v1/corrections", report({ illust_id: "<b>" }))).status).toBe(400);
    expect((await call(env, "/v1/corrections", { scope: "info_edition", message: "" })).status).toBe(400);
  });

  it("只有管理员看得到；同图归拢；保留后又有人报会重新出现", async () => {
    const { env, sqlite } = newEnv();
    await call(env, "/v1/corrections", report({ device: "device-aaaaaaaa" }));
    await call(env, "/v1/corrections", report({ device: "device-bbbbbbbb", reason: "scripture", message: "少画一个人", email: "reader@example.com" }));
    expect((await call(env, "/v1/illust-reviews")).status).toBe(401);
    const reader = await login(env, sqlite, "reader@example.com", false);
    expect((await call(env, "/v1/illust-reviews", undefined, reader)).status).toBe(403);
    expect((await call(env, "/v1/illust-reviews/decide", { key: KEY, verdict: "drop" }, reader)).status).toBe(403);

    const admin = await login(env, sqlite, "boss@example.com", true);
    const list = await call(env, "/v1/illust-reviews", undefined, admin);
    expect(list.data.items).toHaveLength(1);
    expect(list.data.items[0]).toMatchObject({ key: KEY, count: 2, reasons: { drawing: 1, scripture: 1 }, messages: ["少画一个人"], verdict: null });
    expect(JSON.stringify(list.data)).not.toContain("reader@example.com");

    expect((await call(env, "/v1/illust-reviews/decide", { key: KEY, verdict: "keep" }, admin)).data.ok).toBe(true);
    expect((await call(env, "/v1/illust-reviews", undefined, admin)).data.items).toHaveLength(0);
    sqlite.prepare("UPDATE feedback_items SET created_at = created_at + 9999 WHERE kind = 'correction'").run();
    expect((await call(env, "/v1/illust-reviews", undefined, admin)).data.items).toHaveLength(1);
  });

  it("管理员的决定不冲掉初审意见", async () => {
    const { env, sqlite } = newEnv();
    await call(env, "/v1/corrections", report());
    const admin = await login(env, sqlite, "boss@example.com", true);
    sqlite.prepare("INSERT INTO feedback_items VALUES (?, 'illust_review', NULL, NULL, ?, 1)").run(`illust:${KEY}`, JSON.stringify({ ai: { suggest: "redraw", reason: "手画坏了", at: 1 } }));
    await call(env, "/v1/illust-reviews/decide", { key: KEY, verdict: "redraw" }, admin);
    const [item] = (await call(env, "/v1/illust-reviews", undefined, admin)).data.items;
    expect(item).toMatchObject({ verdict: "redraw", applied: null, ai: { reason: "手画坏了" } });
  });

  it("同一台设备对同一张图只算一次，再点只补说明", async () => {
    const { env, sqlite } = newEnv();
    await call(env, "/v1/corrections", report({ device: "device-aaaaaaaa", reason: "other", hide: true }));
    await call(env, "/v1/corrections", report({ device: "device-aaaaaaaa", reason: "other", hide: true, message: "手多了一只" }));
    await call(env, "/v1/corrections", report({ device: "device-bbbbbbbb", reason: "other", hide: true }));
    const admin = await login(env, sqlite, "boss@example.com", true);
    const [item] = (await call(env, "/v1/illust-reviews", undefined, admin)).data.items;
    expect(item).toMatchObject({ count: 2, sources: 2, hidden: true, messages: ["手多了一只"] });
  });

  it("不恰当：只有生成图被全站隐藏，管理员放回后不再隐藏，清单公开且不含个人信息", async () => {
    const { env, sqlite } = newEnv();
    await call(env, "/v1/corrections", report({ device: "device-aaaaaaaa", reason: "other", hide: true, email: "reader@example.com" }));
    const open = await call(env, "/v1/illust-hidden");
    expect(open.status).toBe(200);
    expect(open.data.hidden).toEqual([KEY]);
    expect(JSON.stringify(open.data)).not.toContain("reader@example.com");
    const admin = await login(env, sqlite, "boss@example.com", true);
    await call(env, "/v1/illust-reviews/decide", { key: KEY, verdict: "keep" }, admin);
    expect((await call(env, "/v1/illust-hidden")).data.hidden).toEqual([]);
    // 放回之后又有人点，也不再隐藏
    await call(env, "/v1/corrections", report({ device: "device-cccccccc", reason: "other", hide: true }));
    expect((await call(env, "/v1/illust-hidden")).data.hidden).toEqual([]);
  });

  it("实拍、博物馆、考古图、路线图：就算客户端带了 hide 也不会被隐藏", async () => {
    const { env } = newEnv();
    for (const [i, id] of ["x:photo-megiddo", "c:megiddo_gate_2156", "c:ur_royal_tombs", "route:GEN12", "p:abraham"].entries()) {
      await call(env, "/v1/corrections", report({ illust_id: id, illust_img: `https://media.askbible.me/read/illust/a${i}.webp`, device: `device-${i}aaaaaaa`, reason: "other", hide: true }));
    }
    expect((await call(env, "/v1/illust-hidden")).data.hidden).toEqual([]);
  });

  it("生成图判定：地点横幅图和生成的卡片算，实拍和路线图不算", () => {
    expect(canRateIllustration({ gen: true })).toBe(true);
    expect(canRateIllustration({})).toBe(false);
    expect(canRateIllustration(undefined)).toBe(false);
  });

  it("同一来源一小时最多新增 30 条", async () => {
    const { env } = newEnv();
    for (let i = 0; i < 30; i++) {
      expect((await call(env, "/v1/corrections", report({ illust_img: `https://media.askbible.me/read/illust/g${i}.webp`, device: `device-${String(i).padStart(8, "0")}`, reason: "other" }))).status).toBe(200);
    }
    expect((await call(env, "/v1/corrections", report({ illust_img: "https://media.askbible.me/read/illust/gx.webp", device: "device-zzzzzzzz", reason: "other" }))).status).toBe(429);
  });
});
