import { describe, expect, it } from "vitest";
import index from "@/data/doctrine-verse-index.json";
import { doctrineIdsForVerse, doctrineMarkVerses, type DoctrineIndexRow } from "@/lib/read/read-doctrine-marks";

const rows = (k: string) => (index as unknown as Record<string, DoctrineIndexRow[]>)[k] ?? [];

describe("神学辨正读经页索引", () => {
  it("范围经文整段覆盖，图标只放在范围第一节", () => {
    expect(doctrineIdsForVerse(rows("JHN.1"), 7)).toEqual(["arius"]);
    expect(doctrineIdsForVerse(rows("1TI.6"), 10)).toEqual(["prosperity"]);
    expect(doctrineMarkVerses(rows("1TI.6"))).toEqual([5]);
  });
  it("同一节命中多条合并，每章图标有上限", () => {
    expect(doctrineIdsForVerse(rows("JHN.1"), 14).sort()).toEqual(["arius", "christ", "gnostic"]);
    expect(doctrineIdsForVerse(rows("2TI.3"), 16).sort()).toEqual(["authority", "liberal"]);
    for (const k of Object.keys(index)) expect(doctrineMarkVerses(rows(k)).length).toBeLessThanOrEqual(4);
  });
});
