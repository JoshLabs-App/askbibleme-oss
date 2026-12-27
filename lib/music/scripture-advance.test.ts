import { describe, expect, it } from "vitest";
import { neighborInPlanQueue, scriptureAdvanceFollow } from "./scripture-advance";

describe("scriptureAdvanceFollow", () => {
  const jhn3 = { bookId: "JHN", chapter: 3 };
  it.each([
    ["/read/JHN/3", "navigate"],
    ["/read/ROM/5", "stay"],
    ["/read/plan-play", "stay"],
    ["/plan", "stay"],
    ["/", "stay"],
    ["/explore", "stay"],
    ["/panorama", "panorama"],
  ])("%s → %s", (path, want) => expect(scriptureAdvanceFollow(path, jhn3)).toBe(want));
});

describe("neighborInPlanQueue", () => {
  const q = [
    { bookId: "MAT", chapter: 1 },
    { bookId: "PRO", chapter: 2 },
    { bookId: "GEN", chapter: 3 },
  ];
  it("沿计划队列走，末章绕回开头，首章不再往前", () => {
    expect(neighborInPlanQueue(q, q[0]!, 1)).toEqual(q[1]);
    expect(neighborInPlanQueue(q, q[2]!, 1)).toEqual(q[0]);
    expect(neighborInPlanQueue(q, q[1]!, -1)).toEqual(q[0]);
    expect(neighborInPlanQueue(q, q[0]!, -1)).toBeNull();
  });
  it("不在队列里就交回圣经顺序", () => {
    expect(neighborInPlanQueue(q, { bookId: "JHN", chapter: 1 }, 1)).toBeUndefined();
    expect(neighborInPlanQueue(null, q[0]!, 1)).toBeUndefined();
  });
});
