import { describe, expect, it } from "vitest";
import { getReadingPlanDaySinceEpoch } from "../../read/reading-plan-epoch";
import {
  TRIPLE_LOOP_OT_BOOK_IDS,
  TRIPLE_LOOP_PSALMS_START_PLAN_DAY,
  advanceTripleLoopTrack,
  createDefaultTripleLoopReadingState,
  normalizeTripleLoopReadingState,
  pickFurtherTripleLoopPointer,
  snapTripleLoopStateToPlanDay,
  tripleLoopStateForPlanDay,
  tripleLoopTrackAheadDays,
} from "./triple-loop-reading";

describe("每天四段：新约、诗篇、箴言、旧约", () => {
  it("诗篇自 2026-12-14（第 254 天）从第 1 篇起，150 天一轮", () => {
    expect(TRIPLE_LOOP_PSALMS_START_PLAN_DAY).toBe(254);
    expect(tripleLoopStateForPlanDay(253).wisdom).toEqual({ bookId: "PSA", chapter: 150 });
    expect(tripleLoopStateForPlanDay(254).wisdom).toEqual({ bookId: "PSA", chapter: 1 });
    expect(tripleLoopStateForPlanDay(403).wisdom).toEqual({ bookId: "PSA", chapter: 150 });
    expect(tripleLoopStateForPlanDay(404).wisdom).toEqual({ bookId: "PSA", chapter: 1 });
  });

  it("箴言按几号读第几章，31 号以后也是 31", () => {
    expect(tripleLoopStateForPlanDay(1).proverbs).toEqual({ bookId: "PRO", chapter: 5 }); // 4 月 5 日
    expect(tripleLoopStateForPlanDay(254).proverbs).toEqual({ bookId: "PRO", chapter: 14 }); // 12 月 14 日
    expect(tripleLoopStateForPlanDay(271).proverbs).toEqual({ bookId: "PRO", chapter: 31 }); // 12 月 31 日
    expect(tripleLoopStateForPlanDay(272).proverbs).toEqual({ bookId: "PRO", chapter: 1 }); // 1 月 1 日
  });

  it("约伯记、传道书、雅歌回到旧约原位，诗篇箴言不在旧约里", () => {
    const i = TRIPLE_LOOP_OT_BOOK_IDS.indexOf("JOB");
    expect(TRIPLE_LOOP_OT_BOOK_IDS.slice(i - 1, i + 4)).toEqual(["EST", "JOB", "ECC", "SNG", "ISA"]);
    expect(TRIPLE_LOOP_OT_BOOK_IDS).not.toContain("PSA");
    expect(TRIPLE_LOOP_OT_BOOK_IDS).not.toContain("PRO");
  });

  it("读完一轮回到开头，不会卡在最后一章", () => {
    expect(tripleLoopStateForPlanDay(260).nt).toEqual({ bookId: "REV", chapter: 22 });
    expect(tripleLoopStateForPlanDay(261).nt).toEqual({ bookId: "MAT", chapter: 1 });
    const saved = { ...createDefaultTripleLoopReadingState(), nt: { bookId: "REV", chapter: 22 } };
    expect(snapTripleLoopStateToPlanDay(saved, 262).nt).toEqual({ bookId: "MAT", chapter: 2 });
  });

  it("诗篇轨推进只在诗篇里转", () => {
    const s = { ...createDefaultTripleLoopReadingState(), wisdom: { bookId: "PSA", chapter: 150 } };
    expect(advanceTripleLoopTrack(s, "wisdom").wisdom).toEqual({ bookId: "PSA", chapter: 1 });
  });
});

describe("snapTripleLoopStateToPlanDay", () => {
  it("按日历算今天的四段，旧指针不留", () => {
    const snapped = snapTripleLoopStateToPlanDay(tripleLoopStateForPlanDay(131), 136);
    const day136 = tripleLoopStateForPlanDay(136);
    expect(snapped.ot).toEqual(day136.ot);
    expect(snapped.nt).toEqual(day136.nt);
    expect(snapped.wisdom).toEqual(day136.wisdom);
    expect(snapped.proverbs).toEqual(day136.proverbs);
  });

  it("保留已读章节", () => {
    const stale = {
      ...tripleLoopStateForPlanDay(2),
      chaptersReadKeys: { ot: ["GEN:1"], nt: ["MAT:1"], wisdom: ["JOB:1"] },
    };
    expect(snapTripleLoopStateToPlanDay(stale, 5).chaptersReadKeys).toEqual({
      ot: ["GEN:1"],
      nt: ["MAT:1"],
      wisdom: ["JOB:1"],
    });
  });
});

describe("tripleLoopTrackAheadDays / pickFurtherTripleLoopPointer", () => {
  it("超前天数按循环算，跨过一轮末尾也对", () => {
    expect(tripleLoopTrackAheadDays("ot", { bookId: "1SA", chapter: 20 }, 253)).toBe(3);
    expect(tripleLoopTrackAheadDays("nt", { bookId: "MAT", chapter: 1 }, 253)).toBe(8);
    expect(tripleLoopTrackAheadDays("wisdom", { bookId: "PSA", chapter: 3 }, 254)).toBe(2);
    expect(tripleLoopTrackAheadDays("wisdom", { bookId: "JOB", chapter: 10 }, 253)).toBeNull();
  });

  it("两台设备取走得更远的，跨轮也认", () => {
    expect(pickFurtherTripleLoopPointer("nt", { bookId: "REV", chapter: 22 }, { bookId: "MAT", chapter: 1 })).toEqual({
      bookId: "MAT",
      chapter: 1,
    });
    expect(pickFurtherTripleLoopPointer("ot", { bookId: "EXO", chapter: 4 }, { bookId: "GEN", chapter: 9 })).toEqual({
      bookId: "EXO",
      chapter: 4,
    });
  });
});

describe("triple-loop calendar day", () => {
  it("Aug 19 2026 is day 137 = 1 Corinthians 4, not yesterday's chapter 3", () => {
    const day = getReadingPlanDaySinceEpoch(new Date(2026, 7, 19));
    expect(day).toBe(137);
    expect(tripleLoopStateForPlanDay(136).nt).toEqual({ bookId: "1CO", chapter: 3 });
    expect(tripleLoopStateForPlanDay(day).nt).toEqual({ bookId: "1CO", chapter: 4 });
  });
});

/**
 * 「读了几章」只有一个存放处：章名列表。计数是数出来的。
 *
 * 这条规则手机侧一直有，网页侧的归一化却把存档里的计数单独留着——两者能对不上，
 * 而这份状态正是两端互相同步的，于是同一个账号在两台设备上会显示不同的进度数字。
 */
describe("normalizeTripleLoopReadingState 的章数", () => {
  it("按列表长度算，不信存档里的计数", () => {
    const state = normalizeTripleLoopReadingState({
      chaptersReadKeys: { ot: ["GEN:1", "GEN:2"], nt: ["MAT:1"], wisdom: [] },
      chaptersRead: { ot: 99, nt: 0, wisdom: 42 },
    });
    expect(state.chaptersRead).toEqual({ ot: 2, nt: 1, wisdom: 0 });
  });

  it("列表为空就是零，哪怕存档说读过", () => {
    const state = normalizeTripleLoopReadingState({ chaptersRead: { ot: 7, nt: 7, wisdom: 7 } });
    expect(state.chaptersRead).toEqual({ ot: 0, nt: 0, wisdom: 0 });
  });

  /** 重复的章名不该被数两次。 */
  it("同一章记两次只算一次", () => {
    const state = normalizeTripleLoopReadingState({
      chaptersReadKeys: { ot: ["GEN:1", "GEN:1", "GEN:2"], nt: [], wisdom: [] },
    });
    expect(state.chaptersRead.ot).toBe(2);
  });
});
