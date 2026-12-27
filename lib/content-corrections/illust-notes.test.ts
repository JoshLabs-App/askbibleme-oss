import { describe, expect, it } from "vitest";
import { call, IMG, login, newEnv } from "./sync-worker-test-util";

const note = (over = {}) => ({ illust_id: "x:gen-PSA01", illust_img: IMG, illust_title: "溪水旁的树", book_id: "PSA", chapter: 1, note: "人物手里多了一根拐杖", ...over });

describe("插图修改说明：填了就提交，流水线照着重画", () => {
  it("未登录不能写、不能读", async () => {
    const { env } = newEnv();
    expect((await call(env, "/v1/illust-notes")).status).toBe(401);
    expect((await call(env, "/v1/illust-notes", note())).status).toBe(401);
  });

  it("只有管理员能用；参数不对的挡掉", async () => {
    const { env, sqlite } = newEnv();
    const reader = await login(env, sqlite, "reader@example.com", false);
    expect((await call(env, "/v1/illust-notes", note(), reader)).status).toBe(403);
    expect((await call(env, "/v1/illust-notes", undefined, reader)).status).toBe(403);

    const admin = await login(env, sqlite, "boss@example.com", true);
    expect((await call(env, "/v1/illust-notes", note(), admin)).data.ok).toBe(true);
    expect((await call(env, "/v1/illust-notes", note({ illust_id: "<b>" }), admin)).status).toBe(400);
    expect((await call(env, "/v1/illust-notes", note({ illust_img: "https://evil.com/a.webp" }), admin)).status).toBe(400);
  });

  it("说明按图归档，再写一条就是覆盖；清空 = 撤回", async () => {
    const { env, sqlite } = newEnv();
    const admin = await login(env, sqlite, "boss@example.com", true);

    expect((await call(env, "/v1/illust-notes", note(), admin)).data.ok).toBe(true);
    const [first] = (await call(env, "/v1/illust-notes", undefined, admin)).data.items;
    expect(first).toMatchObject({ illustId: "x:gen-PSA01", note: "人物手里多了一根拐杖", status: "pending", attempts: 0 });

    // 同一张图再写说明 = 覆盖，不是新增一行
    expect((await call(env, "/v1/illust-notes", note({ note: "改成左手拄杖" }), admin)).data.ok).toBe(true);
    const list = (await call(env, "/v1/illust-notes", undefined, admin)).data.items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ note: "改成左手拄杖", status: "pending" });

    // 清空说明 = 撤回这一条
    expect((await call(env, "/v1/illust-notes", note({ note: "   " }), admin)).data.withdrawn).toBe(true);
    expect((await call(env, "/v1/illust-notes", undefined, admin)).data.items).toHaveLength(0);
  });

  it("流水线写的状态不影响管理员再写说明", async () => {
    const { env, sqlite } = newEnv();
    const admin = await login(env, sqlite, "boss@example.com", true);
    await call(env, "/v1/illust-notes", note(), admin);
    // 本机流水线把这条标成重画中
    sqlite.prepare("UPDATE feedback_items SET payload_json = json_patch(payload_json, '{\"status\":\"queued\",\"attempts\":1}') WHERE kind = 'illust_note'").run();
    expect((await call(env, "/v1/illust-notes", undefined, admin)).data.items[0]).toMatchObject({ status: "queued", attempts: 1 });

    // 管理员补一句说明 → 状态回到待处理，流水线会再接手
    await call(env, "/v1/illust-notes", note({ note: "再加一句" }), admin);
    const item = (await call(env, "/v1/illust-notes", undefined, admin)).data.items[0];
    expect(item).toMatchObject({ note: "再加一句", status: "pending", attempts: 0 });
  });

  it("不把别的反馈混进来", async () => {
    const { env, sqlite } = newEnv();
    const admin = await login(env, sqlite, "boss@example.com", true);
    sqlite.prepare("INSERT INTO feedback_items VALUES (?, 'feedback', NULL, NULL, ?, 1)").run("fb-1", JSON.stringify({ message: "网站好用" }));
    await call(env, "/v1/illust-notes", note(), admin);
    const items = (await call(env, "/v1/illust-notes", undefined, admin)).data.items;
    expect(items).toHaveLength(1);
    expect(items[0].illustId).toBe("x:gen-PSA01");
  });
});
