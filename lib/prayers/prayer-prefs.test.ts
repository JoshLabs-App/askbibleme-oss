// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

async function fresh() {
  vi.resetModules();
  return import("./prayer-prefs");
}

describe("祷告偏好与同步数据", () => {
  beforeEach(() => store.clear());

  it("本机原有收藏（没有时间记录）按 t=1 导出，不会盖掉云端较新的取消", async () => {
    store.set("selah-prayer-favs-v1", JSON.stringify(["pr-peace-01"]));
    const p = await fresh();
    expect(p.exportPrayerSyncBlobs().favs["pr-peace-01"]).toEqual({ t: 1, on: 1 });
  });

  it("取消收藏留墓碑；云端结果落本机后收藏与名字都对", async () => {
    const p = await fresh();
    p.togglePrayerFav("pr-peace-01");
    p.togglePrayerFav("pr-peace-01");
    const out = p.exportPrayerSyncBlobs();
    expect(out.favs["pr-peace-01"]?.on).toBe(0);
    p.applyPrayerSyncBlobs({ favs: { "pr-work-01": { t: 9, on: 1 } }, names: { marriage: { t: 9, name: "小明", pronoun: "he" } } });
    expect(JSON.parse(store.get("selah-prayer-favs-v1")!)).toEqual(["pr-work-01"]);
    expect(JSON.parse(store.get("selah-prayer-names-v1")!).marriage).toEqual({ name: "小明", pronoun: "he" });
    expect(p.exportPrayerSyncBlobs().names.marriage?.t).toBe(9);
  });

  it("换账号：别人的收藏与名字清掉；首次登录（没有归属）保留并并入账号", async () => {
    const p = await fresh();
    p.togglePrayerFav("pr-peace-01");
    p.bindPrayerSyncOwner("user-a");
    expect(p.getPrayerSyncOwner()).toBe("user-a");
    expect(JSON.parse(store.get("selah-prayer-favs-v1")!)).toEqual(["pr-peace-01"]);
    p.bindPrayerSyncOwner("user-b");
    expect(JSON.parse(store.get("selah-prayer-favs-v1")!)).toEqual([]);
    expect(p.getPrayerSyncOwner()).toBe("user-b");
  });
});
