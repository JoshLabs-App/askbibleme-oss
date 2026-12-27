import { describe, expect, it } from "vitest";
import { prayerIdsForVerses, type PrayerIndex } from "./prayer-pack";
import index from "../../data/prayers/prayer-index.json";

const idx: PrayerIndex = { v: 1, figures: {}, verses: { "PSA 23": [[1, 3, "a"], [4, 4, "b"], [4, 6, "c"]] } };

describe("祷告反向索引", () => {
  it("按章按节查，去重并保持次序；没有的节返回空", () => {
    expect(prayerIdsForVerses(idx, "PSA", 23, [4])).toEqual(["b", "c"]);
    expect(prayerIdsForVerses(idx, "PSA", 23, [2, 5])).toEqual(["a", "c"]);
    expect(prayerIdsForVerses(idx, "PSA", 23, [9])).toEqual([]);
    expect(prayerIdsForVerses(idx, "PSA", 24, [1])).toEqual([]);
  });
  it("线上索引：腓 1:9 有祷告，每个条目 id 格式合法", () => {
    const real = index as unknown as PrayerIndex;
    expect(prayerIdsForVerses(real, "PHP", 1, [9]).length).toBeGreaterThan(0);
    for (const rows of Object.values(real.verses)) for (const [vs, ve, id] of rows) {
      expect(ve).toBeGreaterThanOrEqual(vs);
      expect(id).toMatch(/^pr-[a-z-]+-\d{2,}$/);
    }
  });
});
