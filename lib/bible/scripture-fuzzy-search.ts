import {
  buildFuzzyScriptureIndex,
  postingCount,
  verseTokens,
  type FuzzyScriptureFilter,
  type FuzzyScriptureHit,
  type FuzzyScriptureIndex,
} from "@/lib/bible/scripture-fuzzy-index";
import { isHanChar, QUERY_PARTICLES, tokenizeForFuzzySearch } from "@/lib/bible/scripture-fuzzy-tokens";

/**
 * 经文「盲搜」：用户只记得个大概（少字、错字、换了说法、繁简不同、词序颠倒、中间多打了空格 / 标点）也能找到。
 *
 * 做法（纯内存，不依赖任何库）：
 * 1. 把每节经文切成记号——汉字一字一个，其余文字一词一个（去大小写、去重音符）；
 *    汉字先繁转简，再把常见的同义 / 异体字归成一类（把≈将、给≈赐、祂≈他、说≈曰 …）。
 * 2. 倒排索引：记号 → 含它的节；按记号稀有度（IDF）加权，「的」「之」几乎不算分，「恒」「忍」分量重。
 * 3. 查询时先按加权覆盖率粗筛候选，再对候选算「按顺序对上了多少」（加权最长公共子序列）、
 *    「对上的字挤得多紧」、「最长一段连着对上的」，合成分数排序。
 * 4. 查询里用空格隔开的几段各自按序比、段与段之间不论先后（「爱是恒久忍耐 恩慈」）。
 *
 * 整本圣经建索引约几十毫秒，只建一次；每次查询几毫秒。
 */

function editDistanceAtMost(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (cur[j]! < rowMin) rowMin = cur[j]!;
    }
    if (rowMin > max) return false;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]! <= max;
}

/** 一个查询词能对上词表里哪些词（id → 打几折）：汉字只认自己那一类；外文词容许词尾变化和一两个错字母。 */
function expandQueryToken(index: FuzzyScriptureIndex, tok: string): Map<number, number> {
  const out = new Map<number, number>();
  const exact = index.vocab.get(tok);
  if (exact !== undefined) out.set(exact, 1);
  if (isHanChar(tok) || tok.length < 4) return out;
  const maxEdit = tok.length >= 7 ? 2 : tok.length >= 5 ? 1 : 0;
  for (let id = 0; id < index.vocabList.length; id += 1) {
    const w = index.vocabList[id]!;
    if (w === tok || isHanChar(w)) continue;
    if (w.length > tok.length && w.length - tok.length <= 3 && w.startsWith(tok)) {
      out.set(id, 0.85);
    } else if (w.length >= 4 && tok.length > w.length && tok.length - w.length <= 2 && tok.startsWith(w)) {
      out.set(id, 0.85);
    } else if (maxEdit > 0 && editDistanceAtMost(tok, w, maxEdit)) {
      out.set(id, 0.7);
    }
  }
  return out;
}

type QueryGroup = { accept: Map<number, number>; weight: number; bit: number };

type QueryPart = {
  /** 每个位置能接受的词表 id → 打几折。 */
  accept: Array<Map<number, number>>;
  weights: number[];
};

type PreparedQuery = {
  parts: QueryPart[];
  totalWeight: number;
  /** 去重后的查询记号；分量最重的 31 个各占一位，用位掩码算覆盖率。 */
  groups: QueryGroup[];
  bitWeights: number[];
  /** 去重后所有查询字的分量和（含经文里没有的字），覆盖率的分母。 */
  distinctWeight: number;
  tokenCount: number;
};

function prepareQuery(index: FuzzyScriptureIndex, query: string): PreparedQuery | null {
  const segments = query
    .split(/\s+/)
    .map((s) =>
      tokenizeForFuzzySearch(s)
        .map((t) => t.tok)
        .filter((t) => !QUERY_PARTICLES.has(t)),
    )
    .filter((s) => s.length > 0);
  if (segments.length === 0) return null;

  const cache = new Map<string, QueryGroup>();
  const n = Math.max(1, index.n);
  const groupFor = (tok: string) => {
    let g = cache.get(tok);
    if (g) return g;
    const accept = expandQueryToken(index, tok);
    let df = 0;
    for (const id of accept.keys()) df += postingCount(index, id);
    /** 稀有度：几乎每节都有的字（的、人）分量很轻。 */
    const weight = accept.size > 0 ? Math.log(1 + n / Math.min(n, df)) : 0;
    g = { accept, weight, bit: 0 };
    cache.set(tok, g);
    return g;
  };

  const parts: QueryPart[] = [];
  let tokenCount = 0;
  for (const seg of segments) {
    const accept: Array<Map<number, number>> = [];
    const weights: number[] = [];
    for (const tok of seg) {
      const g = groupFor(tok);
      accept.push(g.accept);
      weights.push(g.weight);
      tokenCount += 1;
    }
    parts.push({ accept, weights });
  }
  const known = [...cache.values()].filter((g) => g.accept.size > 0);
  /** 经文里根本没有的字（多半是打错的字）：按其余字的平均分量算，让它拉低覆盖率但不至于一票否决。 */
  const mean = known.length > 0 ? known.reduce((a, g) => a + g.weight, 0) / known.length : 1;
  let totalWeight = 0;
  for (const p of parts) {
    for (let k = 0; k < p.weights.length; k += 1) {
      if (p.weights[k] === 0) p.weights[k] = mean;
      totalWeight += p.weights[k]!;
    }
  }
  let distinctWeight = 0;
  for (const g of cache.values()) distinctWeight += g.accept.size > 0 ? g.weight : mean;
  const groups = known.sort((a, b) => b.weight - a.weight).slice(0, 31);
  const bitWeights: number[] = [];
  groups.forEach((g, k) => {
    g.bit = 1 << k;
    bitWeights.push(g.weight);
  });
  return { parts, totalWeight, groups, bitWeights, distinctWeight, tokenCount };
}

/** 查询多短时不做模糊（太短一模糊就满屏都是）。 */
export function isFuzzyScriptureQueryLongEnough(query: string): boolean {
  const toks = tokenizeForFuzzySearch(query).filter((t) => !QUERY_PARTICLES.has(t.tok));
  if (toks.length === 0) return false;
  const han = toks.filter((t) => isHanChar(t.tok)).length;
  if (han > 0) return toks.length >= 3;
  return toks.length >= 2 || (toks[0]?.tok.length ?? 0) >= 5;
}

type PartMatch = { weight: number; positions: number[]; run: number };

/** 加权最长公共子序列：查询这一段按先后顺序在经文里对上了多少（并记下对上的位置）。 */
function matchPart(seq: ArrayLike<number>, part: QueryPart): PartMatch {
  const m = part.accept.length;
  const L = seq.length;
  const w = L + 1;
  const dp = new Float64Array((m + 1) * w);
  const runLen = new Uint16Array((m + 1) * w);
  let run = 0;
  for (let i = 1; i <= m; i += 1) {
    const acc = part.accept[i - 1]!;
    const wt = part.weights[i - 1]!;
    for (let j = 1; j <= L; j += 1) {
      const f = acc.get(seq[j - 1]!);
      const up = dp[(i - 1) * w + j]!;
      const left = dp[i * w + j - 1]!;
      let best = up > left ? up : left;
      if (f !== undefined) {
        const diag = dp[(i - 1) * w + j - 1]! + wt * f;
        if (diag > best) best = diag;
        const r = runLen[(i - 1) * w + j - 1]! + 1;
        runLen[i * w + j] = r;
        if (r > run) run = r;
      }
      dp[i * w + j] = best;
    }
  }
  const positions: number[] = [];
  let i = m;
  let j = L;
  while (i > 0 && j > 0) {
    const cur = dp[i * w + j]!;
    const f = part.accept[i - 1]!.get(seq[j - 1]!);
    if (f !== undefined && Math.abs(cur - (dp[(i - 1) * w + j - 1]! + part.weights[i - 1]! * f)) < 1e-9) {
      positions.push(j - 1);
      i -= 1;
      j -= 1;
    } else if (dp[(i - 1) * w + j]! >= dp[i * w + j - 1]!) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  positions.reverse();
  return { weight: dp[m * w + L]!, positions, run };
}

/** 经文里最长的一段「每个记号都在查询里、且不重复」的连续位置（不论顺序）。 */
function longestBagRun(seq: ArrayLike<number>, querySet: Set<number>): { length: number; positions: number[] } {
  let best = 0;
  let bestStart = 0;
  let start = 0;
  const inRun = new Set<number>();
  for (let j = 0; j < seq.length; j += 1) {
    const id = seq[j]!;
    if (!querySet.has(id)) {
      inRun.clear();
      start = j + 1;
      continue;
    }
    while (inRun.has(id)) {
      inRun.delete(seq[start]!);
      start += 1;
    }
    inRun.add(id);
    if (j - start + 1 > best) {
      best = j - start + 1;
      bestStart = start;
    }
  }
  const positions: number[] = [];
  for (let k = 0; k < best; k += 1) positions.push(bestStart + k);
  return { length: best, positions };
}

function minAcceptScore(tokenCount: number): number {
  if (tokenCount <= 3) return 0.99;
  if (tokenCount <= 5) return 0.74;
  if (tokenCount <= 8) return 0.62;
  return 0.55;
}

const MAX_CANDIDATES = 3000;
/** 合成分低于这个基本是凑字，不列。 */
const MIN_SHOWN_SCORE = 0.5;
/** 一句话跨好几节（「要常常喜乐，不住地祷告，凡事谢恩」是三节）：最多连看三节。 */
const MAX_PASSAGE_VERSES = 3;

type Scored = { vid: number; last: number; score: number; positions: number[] };

/**
 * 在索引里找「像」的经文，按像的程度从高到低。
 * `filter` 限定范围（旧约 / 新约 / 本章）；`exclude` 是已经一字不差列出来的节（`书:章:节`），不重复给。
 */
export function searchFuzzyScripture(
  index: FuzzyScriptureIndex,
  query: string,
  options: {
    limit?: number;
    filter?: FuzzyScriptureFilter;
    exclude?: Set<string>;
  } = {},
): FuzzyScriptureHit[] {
  const limit = options.limit ?? 30;
  if (!isFuzzyScriptureQueryLongEnough(query)) return [];
  const q = prepareQuery(index, query);
  if (!q || q.totalWeight <= 0 || q.groups.length === 0) return [];
  const threshold = minAcceptScore(q.tokenCount);

  /** 1. 粗筛：每节记下含了哪些查询字（位掩码），不论顺序。 */
  const mask = new Uint32Array(index.n);
  const touched: number[] = [];
  for (const g of q.groups) {
    for (const id of g.accept.keys()) {
      const end = index.postingStart[id + 1]!;
      for (let k = index.postingStart[id]!; k < end; k += 1) {
        const vid = index.postingFlat[k]!;
        if (mask[vid] === 0) touched.push(vid);
        mask[vid] |= g.bit;
      }
    }
  }
  const coverBase = Math.max(1e-9, q.distinctWeight);
  const coverOf = (m: number) => {
    let sum = 0;
    for (let k = 0; m !== 0; k += 1, m >>>= 1) if (m & 1) sum += q.bitWeights[k]!;
    return sum / coverBase;
  };
  const minCover = Math.min(threshold, 0.9) * 0.85;
  const inScope = (vid: number) => {
    const bookId = index.bookIds[index.verseBook[vid]!]!;
    if (options.filter && !options.filter(bookId, index.verseChapter[vid]!)) return false;
    return !options.exclude?.has(`${bookId}:${index.verseChapter[vid]}:${index.verseNumber[vid]}`);
  };
  const sameChapter = (a: number, b: number) =>
    b < index.n && index.verseBook[a] === index.verseBook[b] && index.verseChapter[a] === index.verseChapter[b];

  const singles: Array<{ vid: number; cover: number }> = [];
  const passages: Array<{ vid: number; last: number; cover: number }> = [];
  for (const vid of touched) {
    const own = coverOf(mask[vid]!);
    if (own >= minCover) singles.push({ vid, cover: own });
    if (q.tokenCount < 6 || !inScope(vid)) continue;
    let m = mask[vid]!;
    let bestPart = own;
    let best: { last: number; cover: number } | null = null;
    for (let last = vid + 1; last < vid + MAX_PASSAGE_VERSES && sameChapter(vid, last); last += 1) {
      m |= mask[last]!;
      bestPart = Math.max(bestPart, coverOf(mask[last]!));
      if (mask[last] === 0) continue;
      const c = coverOf(m);
      /** 多看一节要多对上一截才值得（不然就是前后凑字）。 */
      if (c >= minCover && c >= bestPart + 0.2 && (!best || c >= best.cover + 0.1)) best = { last, cover: c };
    }
    if (best) passages.push({ vid, last: best.last, cover: best.cover });
  }
  const capped = (list: typeof singles) =>
    list.length > MAX_CANDIDATES ? list.sort((a, b) => b.cover - a.cover).slice(0, MAX_CANDIDATES) : list;

  const querySet = new Set<number>();
  for (const g of q.groups) for (const id of g.accept.keys()) querySet.add(id);

  /** 2. 细算：按顺序对上的分量 + 紧凑度 + 最长连续段。 */
  const scoreSeq = (
    seq: ArrayLike<number>,
    coverage: number,
    minOrdered = 0,
    minCompact = 0,
  ): { score: number; positions: number[] } | null => {
    let matched = 0;
    let longestRun = 0;
    let compactSum = 0;
    const positions: number[] = [];
    for (const part of q.parts) {
      const r = matchPart(seq, part);
      matched += r.weight;
      if (r.run > longestRun) longestRun = r.run;
      if (r.positions.length > 0) {
        const span = r.positions[r.positions.length - 1]! - r.positions[0]! + 1;
        compactSum += (r.positions.length / span) * r.positions.length;
        positions.push(...r.positions);
      }
    }
    const compact = positions.length > 0 ? compactSum / positions.length : 0;
    /** 词序记反了（「世人神爱」）：经文里连着一段全是查询里的字，也算对上，只是比按序的略低。 */
    const bag = longestBagRun(seq, querySet);
    const ordered = matched / q.totalWeight;
    const bagRatio = bag.length / q.tokenCount;
    const base = Math.max(ordered, coverage * 0.9 * Math.min(1, 0.5 + bagRatio));
    if (base < threshold || ordered < minOrdered || compact < minCompact) return null;
    if (bag.length > longestRun && bag.length >= 2) positions.push(...bag.positions);
    const runRatio = Math.max(longestRun, 0.85 * bag.length) / q.tokenCount;
    /** 太长的节稍降一点，免得长节因为什么字都有而占便宜。 */
    const lengthPenalty = Math.min(0.08, Math.max(0, seq.length - 3 * q.tokenCount) / 600);
    const score = 0.55 * ordered + 0.15 * coverage + 0.15 * compact + 0.15 * runRatio - lengthPenalty;
    return { score, positions };
  };

  const scored: Scored[] = [];
  const singleScore = new Map<number, number>();
  for (const { vid, cover } of capped(singles)) {
    if (!inScope(vid)) continue;
    const r = scoreSeq(verseTokens(index, vid), Math.min(1, cover));
    if (!r) continue;
    scored.push({ vid, last: vid, score: r.score, positions: r.positions });
    singleScore.set(vid, r.score);
  }
  for (const { vid, last, cover } of capped(passages as typeof singles) as typeof passages) {
    const parts: Array<Uint16Array | Uint32Array> = [];
    let total = 0;
    for (let v = vid; v <= last; v += 1) {
      const t = verseTokens(index, v);
      parts.push(t);
      total += t.length;
    }
    const seq = new Uint32Array(total);
    let off = 0;
    for (const t of parts) {
      seq.set(t, off);
      off += t.length;
    }
    /** 跨节只收「按顺序几乎都对上」的，免得前后几节凑字。 */
    const r = scoreSeq(seq, Math.min(1, cover), Math.max(threshold, 0.9), 0.6);
    if (!r) continue;
    const score = r.score * 0.97 - 0.03;
    let bestSingle = 0;
    for (let v = vid; v <= last; v += 1) bestSingle = Math.max(bestSingle, singleScore.get(v) ?? 0);
    if (bestSingle >= score - 0.05) continue;
    scored.push({ vid, last, score, positions: r.positions });
  }

  scored.sort((a, b) => b.score - a.score || a.vid - b.vid);
  /** 同一节既单独出现、又在更像的一段里：只留那一段。 */
  const covered = new Set<number>();
  const picked: Scored[] = [];
  for (const s of scored) {
    if (s.score < MIN_SHOWN_SCORE) break;
    let overlaps = false;
    for (let v = s.vid; v <= s.last && !overlaps; v += 1) overlaps = covered.has(v);
    if (overlaps) continue;
    picked.push(s);
    for (let v = s.vid; v <= s.last; v += 1) covered.add(v);
    if (picked.length >= limit) break;
  }

  return picked.map(({ vid, last, score, positions }) => {
    const verseTexts: string[] = [];
    for (let v = vid; v <= last; v += 1) verseTexts.push(index.texts[v]!);
    const { text, marks } = passageTextAndMarks(verseTexts, positions);
    const hit: FuzzyScriptureHit = {
      bookId: index.bookIds[index.verseBook[vid]!]!,
      chapter: index.verseChapter[vid]!,
      verse: index.verseNumber[vid]!,
      text,
      score: Math.max(0, Math.min(1, score)),
      marks,
    };
    if (last > vid) hit.verseEnd = index.verseNumber[last]!;
    return hit;
  });
}

/**
 * 章页：在一节经文里标出和查询「对上」的字（盲搜点进来时，原词不在这节里也能标）。
 * 只看这一节自己，不打分、不设门槛；查询太短或一个字都没对上时返回空数组。
 */
export function markFuzzyQueryInVerse(text: string, query: string): Array<[number, number]> {
  if (!text || !isFuzzyScriptureQueryLongEnough(query)) return [];
  const index = buildFuzzyScriptureIndex({ X: [[text]] }, ["X"]);
  const q = prepareQuery(index, query);
  if (!q) return [];
  const seq = verseTokens(index, 0);
  const positions: number[] = [];
  let ordered = 0;
  for (const part of q.parts) {
    const r = matchPart(seq, part);
    ordered += r.positions.length;
    positions.push(...r.positions);
  }
  const querySet = new Set<number>();
  for (const g of q.groups) for (const id of g.accept.keys()) querySet.add(id);
  const bag = longestBagRun(seq, querySet);
  if (bag.length >= 2 && bag.length > ordered / 2) positions.push(...bag.positions);
  return passageTextAndMarks([text], positions).marks;
}

/** 几节连起来的原文，以及记号位置 → 原文 [起, 止) 区间（相邻的合并成一段）。 */
function passageTextAndMarks(
  verseTexts: string[],
  positions: number[],
): { text: string; marks: Array<[number, number]> } {
  const spans: Array<[number, number]> = [];
  let text = "";
  for (const t of verseTexts) {
    if (text) text += isHanChar(text.slice(-1)) || isHanChar(t.slice(0, 1)) ? "" : " ";
    const base = text.length;
    for (const tok of tokenizeForFuzzySearch(t)) spans.push([base + tok.start, base + tok.end]);
    text += t;
  }
  const sorted = [...new Set(positions)].sort((a, b) => a - b);
  const marks: Array<[number, number]> = [];
  for (const p of sorted) {
    const span = spans[p];
    if (!span) continue;
    const last = marks[marks.length - 1];
    if (last && span[0] - last[1] <= 0) last[1] = span[1];
    else marks.push([span[0], span[1]]);
  }
  return { text, marks };
}
