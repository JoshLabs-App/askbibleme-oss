import { normalizeTripleLoopChaptersReadKeys } from "./triple-loop-chapters-read";
import { scriptureBooks, type ScriptureBook } from "../scripture-books";

/**
 * 三循环（每天四段）：新约一章、诗篇一篇、箴言一章、旧约一章。
 *
 * 存档 / 同步仍是三条「轨」（ot / nt / wisdom）——旧版手机和同步服务认的就是这三个字段，
 * 换名字会让旧端把整份进度当成坏数据丢掉。轨只决定「已读章」记在哪个桶里：
 *   - ot：旧约，除诗篇、箴言外全部（约伯记、传道书、雅歌回到正典里各自的位置）；
 *   - nt：新约；
 *   - wisdom：诗篇和箴言。`wisdom` 指针 = 今天的诗篇，`proverbs` 指针 = 今天的箴言。
 *
 * 四段都只由「计划第几天」算出来（取模），不再一天天推指针：循环到头接回第一章不会卡住。
 */
export type TripleLoopTrack = "ot" | "nt" | "wisdom";

export type TripleLoopPointer = {
  bookId: string;
  chapter: number;
};

export type TripleLoopChaptersRead = {
  ot: number;
  nt: number;
  wisdom: number;
};

export type TripleLoopChaptersReadKeys = {
  ot: string[];
  nt: string[];
  wisdom: string[];
};

export type TripleLoopReadingState = {
  ot: TripleLoopPointer;
  nt: TripleLoopPointer;
  /** 今天的诗篇（字段名沿用旧版「智慧书」轨，旧端能读）。 */
  wisdom: TripleLoopPointer;
  /** 今天的箴言（按日期：几号读第几章）。旧端存档没有这个字段。 */
  proverbs?: TripleLoopPointer;
  chaptersReadKeys?: Partial<TripleLoopChaptersReadKeys>;
  chaptersRead?: Partial<TripleLoopChaptersRead>;
  startedAt?: string;
};

/**
 * 归一化之后的状态：该有的都有了。
 *
 * 存档里的状态字段是可选的（旧版本可能没写），但 `normalizeTripleLoopReadingState`
 * 的职责就是把它们补齐——返回类型说清楚这件事，调用方才不用在每个读取点再判一次空。
 */
type NormalizedTripleLoopReadingState = TripleLoopReadingState & {
  proverbs: TripleLoopPointer;
  chaptersReadKeys: TripleLoopChaptersReadKeys;
  chaptersRead: TripleLoopChaptersRead;
};

/** 从旧约轨里拿出来、每天单读的两卷 */
const DAILY_IDS = new Set<string>(["PSA", "PRO"]);

const NT_START = scriptureBooks.findIndex((b) => b.bookId === "MAT");

export const TRIPLE_LOOP_OT_BOOK_IDS: string[] =
  NT_START < 0
    ? []
    : scriptureBooks
        .slice(0, NT_START)
        .filter((b) => !DAILY_IDS.has(b.bookId))
        .map((b) => b.bookId);

export const TRIPLE_LOOP_NT_BOOK_IDS: string[] =
  NT_START < 0 ? [] : scriptureBooks.slice(NT_START).map((b) => b.bookId);

/** 诗篇、箴言（「已读章」记在 wisdom 桶） */
export const TRIPLE_LOOP_WISDOM_BOOK_IDS: string[] = ["PSA", "PRO"];

const PSALMS_ORDER = ["PSA"];
const PROVERBS_ORDER = ["PRO"];

/** 全站读经计划历元（与 lib/read/reading-plan-epoch 一致；这里不反向依赖 lib/read）。 */
const EPOCH_UTC_MS = Date.UTC(2026, 3, 5);
const DAY_MS = 86_400_000;

/**
 * 诗篇从第 1 篇读起的那一天（新排法上线日）。之前的日子按 150 篇往回倒推，只为取模连续。
 * 改这一天 = 改所有人今天读哪一篇；三端（网页 / 安卓 / iOS）和同步服务要一起改。
 */
export const TRIPLE_LOOP_PSALMS_START_DATE = "2026-12-14";

function planDayForIsoDate(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return 1;
  return Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - EPOCH_UTC_MS) / DAY_MS) + 1;
}

/** 诗篇第 1 篇落在计划第几天（2026-12-14 = 第 254 天） */
export const TRIPLE_LOOP_PSALMS_START_PLAN_DAY = planDayForIsoDate(TRIPLE_LOOP_PSALMS_START_DATE);

function bookMeta(bookId: string): ScriptureBook | undefined {
  return scriptureBooks.find((b) => b.bookId === bookId);
}

function chapterCount(bookId: string): number {
  return bookMeta(bookId)?.chapters ?? 0;
}

function flattenChapters(order: string[]): TripleLoopPointer[] {
  const out: TripleLoopPointer[] = [];
  for (const bookId of order) {
    const n = chapterCount(bookId);
    for (let c = 1; c <= n; c++) out.push({ bookId, chapter: c });
  }
  return out;
}

const OT_CHAPTERS = flattenChapters(TRIPLE_LOOP_OT_BOOK_IDS);
const NT_CHAPTERS = flattenChapters(TRIPLE_LOOP_NT_BOOK_IDS);
const PSALM_COUNT = Math.max(1, chapterCount("PSA"));
const PROVERBS_COUNT = Math.max(1, chapterCount("PRO"));

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function safePlanDay(planDay: number): number {
  return Number.isFinite(planDay) ? Math.max(1, Math.floor(planDay)) : 1;
}

/** 计划第 N 天对应的公历日期是几号（1–31） */
export function tripleLoopDayOfMonthForPlanDay(planDay: number): number {
  return new Date(EPOCH_UTC_MS + (safePlanDay(planDay) - 1) * DAY_MS).getUTCDate();
}

function otPointerForPlanDay(planDay: number): TripleLoopPointer {
  return { ...OT_CHAPTERS[mod(safePlanDay(planDay) - 1, OT_CHAPTERS.length)]! };
}

function ntPointerForPlanDay(planDay: number): TripleLoopPointer {
  return { ...NT_CHAPTERS[mod(safePlanDay(planDay) - 1, NT_CHAPTERS.length)]! };
}

function psalmPointerForPlanDay(planDay: number): TripleLoopPointer {
  return { bookId: "PSA", chapter: mod(safePlanDay(planDay) - TRIPLE_LOOP_PSALMS_START_PLAN_DAY, PSALM_COUNT) + 1 };
}

/** 箴言按日期：几号读第几章（30 天的月份没有第 31 章那天，2 月同理）。 */
function proverbsPointerForPlanDay(planDay: number): TripleLoopPointer {
  return { bookId: "PRO", chapter: Math.min(PROVERBS_COUNT, tripleLoopDayOfMonthForPlanDay(planDay)) };
}

function clampChapter(bookId: string, chapter: number): number {
  const n = chapterCount(bookId);
  if (n < 1) return 1;
  return Math.min(Math.max(1, chapter), n);
}

/** 不在这条轨里的书（多半是旧版存档）→ 该轨第一卷第 1 章，不沿用别的书的章号。 */
function normalizePointerInOrder(bookId: string, chapter: number, order: string[]): TripleLoopPointer {
  if (!order.length) {
    return { bookId: "GEN", chapter: 1 };
  }
  if (!order.includes(bookId) || !bookMeta(bookId)) {
    return { bookId: order[0]!, chapter: 1 };
  }
  const ch = Number.isFinite(chapter) ? Math.floor(chapter) : 1;
  return { bookId, chapter: clampChapter(bookId, ch) };
}

export function createDefaultTripleLoopReadingState(): NormalizedTripleLoopReadingState {
  return {
    ot: { bookId: "GEN", chapter: 1 },
    nt: { bookId: "MAT", chapter: 1 },
    wisdom: { bookId: "PSA", chapter: 1 },
    proverbs: { bookId: "PRO", chapter: 1 },
    chaptersReadKeys: { ot: [], nt: [], wisdom: [] },
    chaptersRead: { ot: 0, nt: 0, wisdom: 0 },
  };
}

export function normalizeTripleLoopReadingState(
  raw: Partial<TripleLoopReadingState> | null | undefined,
): NormalizedTripleLoopReadingState {
  const d = createDefaultTripleLoopReadingState();
  if (!raw || typeof raw !== "object") {
    return d;
  }
  const keys = normalizeTripleLoopChaptersReadKeys(raw.chaptersReadKeys ?? d.chaptersReadKeys);
  return {
    ot: normalizePointerInOrder(String(raw.ot?.bookId || d.ot.bookId), Number(raw.ot?.chapter) || 1, TRIPLE_LOOP_OT_BOOK_IDS),
    nt: normalizePointerInOrder(String(raw.nt?.bookId || d.nt.bookId), Number(raw.nt?.chapter) || 1, TRIPLE_LOOP_NT_BOOK_IDS),
    wisdom: normalizePointerInOrder(String(raw.wisdom?.bookId || d.wisdom.bookId), Number(raw.wisdom?.chapter) || 1, PSALMS_ORDER),
    proverbs: normalizePointerInOrder(
      String(raw.proverbs?.bookId || d.proverbs.bookId),
      Number(raw.proverbs?.chapter) || 1,
      PROVERBS_ORDER,
    ),
    chaptersReadKeys: keys,
    /*
     * 数出来的，不是存下来的。
     *
     * 这里原本把存档里的 `chaptersRead` 单独归一化一遍，于是「读了几章」有两个存放处：
     * 一份计数、一份章名列表，两者可以对不上，而这份状态正是手机和网页互相同步的。
     * 写入的地方（addUserChapterReadToState）本来就是按列表长度算的，读回来时也照做。
     * 手机侧一直是这个规则；对不齐时两端会显示不同的进度数字。
     */
    chaptersRead: {
      ot: keys.ot.length,
      nt: keys.nt.length,
      wisdom: keys.wisdom.length,
    },
    startedAt: typeof raw.startedAt === "string" && raw.startedAt.trim() ? raw.startedAt.trim() : undefined,
  };
}

export function formatTripleLoopReadingLineVerbose(bookId: string, chapter: number): string {
  const name = bookMeta(bookId)?.bookName || bookId;
  if (bookId === "PSA") {
    return `${name} 第 ${chapter} 篇`;
  }
  return `${name} 第 ${chapter} 章`;
}

export function trackForBookId(bookId: string): TripleLoopTrack | null {
  if (TRIPLE_LOOP_OT_BOOK_IDS.includes(bookId)) return "ot";
  if (TRIPLE_LOOP_NT_BOOK_IDS.includes(bookId)) return "nt";
  if (TRIPLE_LOOP_WISDOM_BOOK_IDS.includes(bookId)) return "wisdom";
  return null;
}

function advanceTripleLoopPointer(current: TripleLoopPointer, order: string[]): TripleLoopPointer {
  const meta = bookMeta(current.bookId);
  const idx = order.indexOf(current.bookId);
  const safeIdx = idx >= 0 ? idx : 0;
  const maxCh = meta?.chapters ?? 1;

  if (meta && current.chapter < maxCh) {
    return { bookId: current.bookId, chapter: current.chapter + 1 };
  }

  const nextIdx = (safeIdx + 1) % order.length;
  return { bookId: order[nextIdx]!, chapter: 1 };
}

/** 单轨推进一章（wisdom 轨 = 诗篇，读完 150 篇接回第 1 篇）。 */
export function advanceTripleLoopTrack(state: TripleLoopReadingState, track: TripleLoopTrack): TripleLoopReadingState {
  const order = track === "ot" ? TRIPLE_LOOP_OT_BOOK_IDS : track === "nt" ? TRIPLE_LOOP_NT_BOOK_IDS : PSALMS_ORDER;
  const cur = state[track];
  const nextPtr = advanceTripleLoopPointer(cur, order);
  return { ...state, [track]: nextPtr };
}

/** 计划第 N 天的四段：旧约、新约按历元逐章，诗篇自上线日起逐篇，箴言按几号。 */
export function tripleLoopStateForPlanDay(planDay: number): NormalizedTripleLoopReadingState {
  const d = createDefaultTripleLoopReadingState();
  return {
    ...d,
    ot: otPointerForPlanDay(planDay),
    nt: ntPointerForPlanDay(planDay),
    wisdom: psalmPointerForPlanDay(planDay),
    proverbs: proverbsPointerForPlanDay(planDay),
  };
}

/** 诗篇轨在一个循环里的位置（0 起）；书不对返回 -1 */
function cyclePosition(track: TripleLoopTrack, pointer: TripleLoopPointer): { pos: number; length: number } {
  if (track === "wisdom") {
    if (pointer.bookId !== "PSA") return { pos: -1, length: PSALM_COUNT };
    return { pos: clampChapter("PSA", pointer.chapter) - 1, length: PSALM_COUNT };
  }
  const list = track === "ot" ? OT_CHAPTERS : NT_CHAPTERS;
  const pos = list.findIndex((p) => p.bookId === pointer.bookId && p.chapter === pointer.chapter);
  return { pos, length: list.length };
}

/**
 * 某条轨的存档指针比计划第 planDay 天超前几天（按循环取模算，跨过循环尾也对）。
 * 落后、超前超过半圈、或书不在这条轨里 → null（当作不超前）。
 */
export function tripleLoopTrackAheadDays(
  track: TripleLoopTrack,
  pointer: TripleLoopPointer,
  planDay: number,
): number | null {
  const { pos, length } = cyclePosition(track, pointer);
  if (pos < 0) return null;
  const floor = cyclePosition(track, tripleLoopStateForPlanDay(planDay)[track]).pos;
  const delta = mod(pos - floor, length);
  return delta * 2 < length ? delta : null;
}

/**
 * 两端同步时同一轨取「更靠前」的那个指针：按循环取模比，前后相差不到半圈的算超前。
 * 旧版按书序比大小，循环接回开头后会把尾巴那章当成更靠前的一端。
 */
export function pickFurtherTripleLoopPointer(
  track: TripleLoopTrack,
  left: TripleLoopPointer,
  right: TripleLoopPointer,
): TripleLoopPointer {
  const a = cyclePosition(track, left);
  const b = cyclePosition(track, right);
  if (a.pos < 0) return b.pos < 0 ? left : right;
  if (b.pos < 0) return left;
  const delta = mod(b.pos - a.pos, a.length);
  return delta > 0 && delta * 2 < a.length ? right : left;
}

export function tripleLoopPointersEqual(
  left: TripleLoopReadingState,
  right: TripleLoopReadingState,
): boolean {
  const same = (a: TripleLoopPointer | undefined, b: TripleLoopPointer | undefined) =>
    (a?.bookId ?? "") === (b?.bookId ?? "") && (a?.chapter ?? 0) === (b?.chapter ?? 0);
  return same(left.ot, right.ot) && same(left.nt, right.nt) && same(left.wisdom, right.wisdom) && same(left.proverbs, right.proverbs);
}

/**
 * 把状态对齐到计划第 planDay 天：四段指针一律取该天的位置，已读章、起始日原样保留。
 *
 * 旧版这里是「落后的轨抬到当天、已超前的轨不动」，按书序比大小——循环读到头接回第一章时，
 * 尾巴那章永远比开头「大」，于是指针卡在最后一章不动（2026-12 智慧书卡在雅歌 8、新约将卡在启示录 22）。
 * 单轨超前的入口早已没有；整体超前由 aheadDays 决定，调用方把它算进 planDay。
 */
export function snapTripleLoopStateToPlanDay(
  state: TripleLoopReadingState,
  planDay: number,
): NormalizedTripleLoopReadingState {
  return normalizeTripleLoopReadingState({
    ...tripleLoopStateForPlanDay(planDay),
    chaptersReadKeys: state.chaptersReadKeys,
    startedAt: state.startedAt,
  });
}

export function tripleLoopTrackTitle(track: TripleLoopTrack): string {
  if (track === "ot") return "旧约循环";
  if (track === "nt") return "新约循环";
  return "诗篇";
}
