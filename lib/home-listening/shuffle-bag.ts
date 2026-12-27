/**
 * 首页金句「洗牌袋」：整个金句池按本机随机种子洗成一副牌，一张张往下翻，
 * 翻完一整副（池里每一节都出现过）才重洗下一副。最热门的几十条每副出现 3 次，均匀散开。进度存在本机，
 * 关掉再开从上次停下的地方接着翻，不再每次都从创世记 1:1 开始，也不会短时间内重复。
 *
 * 只存「种子 + 翻到第几张」，不存整副牌，localStorage 很小。
 */

const STORAGE_KEY = "askbible-home-verse-shuffle-v1";

type StoredBag = {
  v: 1;
  /** 金句池签名；池子换了（增删经文）就重新洗 */
  pool: string;
  seed: number;
  /** 绝对位置：第几副 = floor(pos / 一副的张数) */
  pos: number;
};

/** mulberry32：小而稳定的可复现伪随机，同一种子在各端得到同一副牌 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundSeed(seed: number, round: number): number {
  return (Math.imul((seed ^ (round * 0x9e3779b9)) >>> 0, 0x85ebca6b) ^ round) >>> 0;
}

/** 第 `round` 副牌的顺序（0..size-1 的一个排列）。 */
export function shuffledRoundOrder(size: number, seed: number, round: number): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  const rand = mulberry32(roundSeed(seed, round));
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  if (round > 0 && size > 1) {
    // 两副牌接缝处别连着出同一节
    const prev = shuffledRoundOrder(size, seed, round - 1);
    if (order[0] === prev[size - 1]) [order[0], order[1]] = [order[1]!, order[0]!];
  }
  return order;
}

/** 最热门的金句每副出现几次 */
const HOT_REPEATS = 3;

/**
 * 第 `round` 副牌，热门的每条出现 3 次，其余各一次。
 * 热门牌按固定先后循环、各占一小格，所以同一条两次之间总隔着约三分之一副，跨副也一样。
 */
function roundDeck(size: number, seed: number, round: number, hot: readonly number[]): number[] {
  if (hot.length === 0) return shuffledRoundOrder(size, seed, round);
  const isHot = new Set(hot);
  const cold = Array.from({ length: size }, (_, i) => i).filter((i) => !isHot.has(i));
  const coldOrder = shuffledRoundOrder(cold.length, seed, round).map((i) => cold[i]!);
  const hotOrder = shuffledRoundOrder(hot.length, seed, 0).map((i) => hot[i]!);
  const hotCards = hot.length * HOT_REPEATS;
  const total = cold.length + hotCards;
  const rand = mulberry32(roundSeed(seed, round) ^ 0x5bd1e995);
  const deck = new Array<number>(total).fill(-1);
  for (let j = 0; j < hotCards; j += 1) {
    const from = Math.floor((j * total) / hotCards);
    const to = Math.floor(((j + 1) * total) / hotCards);
    deck[from + Math.floor(rand() * (to - from))] = hotOrder[j % hot.length]!;
  }
  let next = 0;
  return deck.map((card) => (card >= 0 ? card : coldOrder[next++]!));
}

/** 从绝对位置 `start` 起取 `count` 节（可跨副）。纯函数，便于测试。 */
export function shuffleBagSlice(
  verseKeys: readonly string[],
  seed: number,
  start: number,
  count: number,
  hotKeys: ReadonlySet<string> = new Set(),
): string[] {
  if (verseKeys.length === 0 || count <= 0) return [];
  const hot = verseKeys.flatMap((key, i) => (hotKeys.has(key) ? [i] : []));
  const size = verseKeys.length + hot.length * (HOT_REPEATS - 1);
  const out: string[] = [];
  let cachedRound = -1;
  let order: number[] = [];
  for (let k = 0; k < count; k += 1) {
    const pos = Math.max(0, Math.floor(start)) + k;
    const round = Math.floor(pos / size);
    if (round !== cachedRound) {
      order = roundDeck(verseKeys.length, seed, round, hot);
      cachedRound = round;
    }
    out.push(verseKeys[order[pos % size]!]!);
  }
  return out;
}

export function shuffleBagPoolSignature(scopeId: string, verseKeys: readonly string[], hotCount = 0): string {
  return `${scopeId}:${verseKeys.length}:${hotCount}:${verseKeys[0] ?? ""}:${verseKeys[verseKeys.length - 1] ?? ""}`;
}

function randomSeed(): number {
  try {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0]!;
  } catch {
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }
}

let memoryBag: StoredBag | null = null;

function readBag(): StoredBag | null {
  if (typeof window === "undefined") return memoryBag;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<StoredBag> | null;
    if (
      raw &&
      raw.v === 1 &&
      typeof raw.pool === "string" &&
      Number.isFinite(raw.seed) &&
      Number.isFinite(raw.pos)
    ) {
      return { v: 1, pool: raw.pool, seed: Number(raw.seed) >>> 0, pos: Math.max(0, Math.floor(Number(raw.pos))) };
    }
    return null;
  } catch {
    /* localStorage 不可用：退回本会话内存 */
    return memoryBag;
  }
}

function writeBag(bag: StoredBag): void {
  memoryBag = bag;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bag));
  } catch {
    /* localStorage 不可用时仍保留本会话内进度 */
  }
}

/** 取（必要时新建）本机这副牌：返回种子和当前位置。 */
export function openShuffleBag(pool: string): { seed: number; pos: number } {
  const bag = readBag();
  if (bag && bag.pool === pool) return { seed: bag.seed, pos: bag.pos };
  const fresh: StoredBag = { v: 1, pool, seed: randomSeed(), pos: 0 };
  writeBag(fresh);
  return { seed: fresh.seed, pos: fresh.pos };
}

/** 某个绝对位置的金句已经显示出来：下次打开从它后面一张接着翻。 */
export function markShuffleBagShown(pool: string, pos: number): void {
  const bag = readBag();
  if (!bag || bag.pool !== pool) return;
  const next = Math.max(0, Math.floor(pos)) + 1;
  if (next <= bag.pos) return;
  writeBag({ ...bag, pos: next });
}
