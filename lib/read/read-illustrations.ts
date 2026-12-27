import { useEffect, useMemo, useState } from "react";

/**
 * 读经插图（D-544，说明见 docs/read-illustrations.md）。
 * 数据 data/read-illustrations.json 由 tools/gen-read-illustrations.mjs 生成：图在「看到」博物馆，这里只有对位和图注。
 */
/** 四类固定叫法：实拍照片 / 考古资料 / 模型、复制品照片 / 复原示意图（只指画出来的） */
export type ReadIllustrationKind = "photo" | "arch" | "model" | "recon" | "route";

export type ReadIllustrationItem = {
  type: "card" | "scene" | "person" | "extra";
  kind: ReadIllustrationKind;
  title: string;
  caption: string;
  note: string;
  refs?: string;
  certainty?: string;
  /** 作者 · 授权；实拍照片、考古资料、模型复制品照片必带 */
  credit?: string;
  /** 绘制复原的图。图注标「复原示意图」 */
  gen?: true;
  /** 生成图的依据（照「看到」的原话）；生成图没有这一项就是依据未记录 */
  basis?: string;
  /** 生成图图下一句「画的是什么」（data/read-illustrations-brief.json） */
  brief?: string;
  /** 非生成图的详细说明，只取博物馆卡片已有的字：藏处 / 与经文的关系 / 年代 / 原图页面 */
  at?: string;
  link?: string;
  when?: string;
  era?: string;
  src?: string;
  img: string;
  thumb: string;
  /** 够宽、能当整幅图用的才有：[宽, 高] */
  plate?: [number, number];
  open?: string;
  rel: string[];
};

/** [图 id, 第几节, 经文里要标的词（正则源码，可无）] */
export type ReadIllustrationEntry = [id: string, verse: number, anchor?: string];

/** 人物库里的人：名字每次出现都能点；only = 只在这些章标（同名容易认错的） */
export type ReadIllustrationPerson = { title: string; pattern: string; thumb?: string; only?: string[] };

/** 地点百科里的地点：地名每次出现都能点（规则在 tools/read-illustration-places.mjs） */
export type ReadIllustrationPlace = { title: string; thumb?: string };

export type ReadIllustrationData = {
  version: number;
  origin: string;
  /** 人物头像的来源说明（全部头像同一句）：人物卡片里照写 */
  portrait?: { gen?: true; basis?: string; credit?: string };
  items: Record<string, ReadIllustrationItem>;
  chapters: Record<string, ReadIllustrationEntry[]>;
  people?: Record<string, ReadIllustrationPerson>;
  /** 书卷 → 人物 id；带 ? 的只在 only 列出的章里标 */
  peopleByBook?: Record<string, string[]>;
  places?: Record<string, ReadIllustrationPlace>;
  /** 书卷 → [地点 id, 经文写法（正则源码）, 出现的章] */
  placesByBook?: Record<string, [id: string, pattern: string, chapters: number[]][]>;
  /** 有路线小图的章（"书.章"）；路线本身在 data/read-illustration-routes.json，读到这些章才取 */
  routeChapters?: string[];
};

/** 一段行程：v 起止节；sea 海路；pts 途经点 [经度, 纬度]；debated 路线有不同说法 */
export type ReadIllustrationRouteLeg = { v: [number, number]; from: string; to: string; ref: string; note: string; debated?: 1; sea: 0 | 1; pts: [number, number][] };
/** places：地点 id → [短名, 经度, 纬度] */
/** 「看到」按章出好的路线地图：两种宽度的静态图（8:5），和点进去按路线取景的地图网址 */
export type ReadIllustrationRouteShot = { src720: string; src1440: string; map: string };
export type ReadIllustrationChapterRoute = { book: string; chapter: number; legs: ReadIllustrationRouteLeg[]; places: Record<string, [string, number, number]>; shot?: ReadIllustrationRouteShot };
/** shots：书.章 → [「看到」的书卷写法, route 参数, 图片版本号]；没有的章用自绘小图 */
type RouteFile = { places: ReadIllustrationChapterRoute["places"]; chapters: Record<string, ReadIllustrationRouteLeg[]>; shots?: Record<string, [string, string, string]> };

export function routeShotOf(origin: string, chapter: number, shot: [string, string, string] | undefined): ReadIllustrationRouteShot | undefined {
  if (!shot) return undefined;
  const [book, route, hash] = shot;
  const img = (w: number) => `${origin}/route-shots/${book}-${chapter}-${w}.webp?v=${hash}`;
  return {
    src720: img(720),
    src1440: img(1440),
    map: `${origin}/?embed=1&route=${encodeURIComponent(route)}&book=${encodeURIComponent(book)}&ch=${chapter}&audio=muted&ref=askbible-read-route&lang=zh-CN`,
  };
}
let routeFile: RouteFile | null = null;
let routePending: Promise<RouteFile> | null = null;

/** 路线小图底下那层淡海岸线（Natural Earth，公有领域）：每条线是千分之一度的整数，首点绝对值、其后逐点差值 */
export type ReadIllustrationCoast = { q: number; lines: number[][]; rivers?: number[][] };
/** 解开后的海岸线：每条带外框，画图时先按外框筛 */
export type ReadIllustrationCoastLine = { box: [number, number, number, number]; pts: [number, number][]; river?: true };
let coastLines: ReadIllustrationCoastLine[] | null = null;
let coastPending: Promise<ReadIllustrationCoastLine[]> | null = null;

export function unpackCoast(file: ReadIllustrationCoast): ReadIllustrationCoastLine[] {
  const unpack = (line: number[], river: boolean): ReadIllustrationCoastLine => {
    const pts: [number, number][] = [];
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    let x = 0;
    let y = 0;
    for (let i = 0; i + 1 < line.length; i += 2) {
      x += line[i]!;
      y += line[i + 1]!;
      const lon = x / file.q;
      const lat = y / file.q;
      pts.push([lon, lat]);
      if (lon < box[0]) box[0] = lon;
      if (lat < box[1]) box[1] = lat;
      if (lon > box[2]) box[2] = lon;
      if (lat > box[3]) box[3] = lat;
    }
    return river ? { box, pts, river: true } : { box, pts };
  };
  return [...file.lines.map((l) => unpack(l, false)), ...(file.rivers ?? []).map((l) => unpack(l, true))];
}

function loadRouteCoast(): Promise<ReadIllustrationCoastLine[]> {
  coastPending ??= import("@/data/read-illustration-coast.json").then((m) => (coastLines = unpackCoast((m.default ?? m) as unknown as ReadIllustrationCoast)));
  return coastPending;
}

/** 有路线小图时才取海岸线；没取到之前路线图照常画，取到再补上，不挡打开 */
export function useRouteCoast(wanted: boolean): ReadIllustrationCoastLine[] | null {
  const [lines, setLines] = useState<ReadIllustrationCoastLine[] | null>(coastLines);
  useEffect(() => {
    if (!wanted || lines) return;
    let alive = true;
    loadRouteCoast().then((l) => alive && setLines(l), () => undefined);
    return () => {
      alive = false;
    };
  }, [wanted, lines]);
  return lines;
}

/** 这一章有现成行程数据才返回；数据只用「看到」现成的，没有的章不画 */
export function useChapterRoute(data: ReadIllustrationData | null, bookId: string, chapter: number): ReadIllustrationChapterRoute | null {
  const key = `${bookId}.${chapter}`;
  const has = Boolean(data?.routeChapters?.includes(key));
  const [file, setFile] = useState<RouteFile | null>(routeFile);
  useEffect(() => {
    if (!has || file) return;
    let alive = true;
    routePending ??= import("@/data/read-illustration-routes.json").then((m) => (routeFile = (m.default ?? m) as unknown as RouteFile));
    routePending.then((f) => {
      /* 用自绘小图的章，海岸线跟着一起取；用「看到」地图图的章不取 */
      if (!f.shots?.[key]) void loadRouteCoast().catch(() => undefined);
      if (alive) setFile(f);
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, [has, file, key]);
  const origin = data?.origin ?? "";
  return useMemo(() => {
    const legs = has ? file?.chapters[key] : undefined;
    if (!legs?.length || !file) return null;
    const shot = origin ? routeShotOf(origin, chapter, file.shots?.[key]) : undefined;
    return { book: bookId, chapter, legs, places: file.places, ...(shot ? { shot } : {}) };
  }, [has, file, key, bookId, chapter, origin]);
}

export type ReadIllustrationMark = { id: string; anchor: string | null; thumb: string; label: string };
/** 人名和地名共用：place = 地名 */
export type ReadIllustrationPersonCandidate = { id: string; pattern: string; thumb: string; label: string; place?: boolean };

export type ReadIllustrationLayout = {
  /** 段落最后一节 → 这段后面放的整幅图 */
  platesAfterVerse: Map<number, string>;
  /** 同一节有多张博物馆 / 考古图时合成一个轮播：段落最后一节 → 全部图 id（第一个就是 platesAfterVerse 里的那个）；只有一张的不在这里 */
  carouselsAfterVerse: Map<number, string[]>;
  /** 第几节 → 这一节里的小标记 */
  marksByVerse: Map<number, ReadIllustrationMark[]>;
};

export const READ_ILLUSTRATION_KIND_LABEL: Record<ReadIllustrationKind, string> = {
  photo: "实拍照片",
  arch: "考古资料",
  model: "模型 / 复制品照片",
  recon: "复原示意图",
  route: "路线示意",
};

const MAX_PLATES_PER_CHAPTER = 3;

let cached: ReadIllustrationData | null = null;
let pending: Promise<ReadIllustrationData> | null = null;

function loadData(): Promise<ReadIllustrationData> {
  pending ??= import("@/data/read-illustrations.json").then((m) => {
    cached = (m.default ?? m) as unknown as ReadIllustrationData;
    return cached;
  });
  return pending;
}

/** 图多数在「看到」那边；本仓自己存的补图在 public/read/illust/，走本站 */
export function readIllustrationUrl(data: ReadIllustrationData, path: string): string {
  return /^https?:/.test(path) || path.startsWith("/read/illust/") ? path : `${data.origin}${path}`;
}

/** 这一章没有图、或开关关着、或数据还没到：返回 null，读经页和原来一样 */
export function useChapterIllustrations(
  bookId: string,
  chapter: number,
  enabled: boolean,
): { data: ReadIllustrationData; entries: ReadIllustrationEntry[]; people: ReadIllustrationPersonCandidate[] } | null {
  const [data, setData] = useState<ReadIllustrationData | null>(cached);
  useEffect(() => {
    if (!enabled || data) return;
    let alive = true;
    loadData().then((d) => alive && setData(d), () => undefined);
    return () => {
      alive = false;
    };
  }, [enabled, data]);
  if (!enabled || !data) return null;
  return chapterIllustrations(data, bookId, chapter);
}

const EMPTY_ENTRIES: ReadIllustrationEntry[] = [];
let lastChapter: { key: string; value: ReturnType<typeof useChapterIllustrations> } | null = null;

/** 同一章反复渲染拿到的是同一个对象，下游的 useMemo 才不会白算 */
function chapterIllustrations(data: ReadIllustrationData, bookId: string, chapter: number) {
  const key = `${bookId}.${chapter}`;
  if (lastChapter?.key === key) return lastChapter.value;
  const people: ReadIllustrationPersonCandidate[] = [];
  for (const raw of data.peopleByBook?.[bookId] ?? []) {
    const restricted = raw.endsWith("?");
    const id = restricted ? raw.slice(0, -1) : raw;
    const person = data.people?.[id];
    if (!person) continue;
    if (restricted && !person.only?.includes(key)) continue;
    people.push({ id, pattern: person.pattern, thumb: person.thumb ? readIllustrationUrl(data, person.thumb) : "", label: person.title });
  }
  for (const [id, pattern, chapters] of data.placesByBook?.[bookId] ?? []) {
    const place = data.places?.[id];
    if (!place || !chapters.includes(chapter)) continue;
    people.push({ id, pattern, thumb: place.thumb ? readIllustrationUrl(data, place.thumb) : "", label: place.title, place: true });
  }
  const entries = data.chapters[key] ?? EMPTY_ENTRIES;
  const value = entries.length || people.length || data.routeChapters?.includes(key) ? { data, entries, people } : null;
  lastChapter = { key, value };
  return value;
}

export type ReadIllustrationPersonDetail = { note: string; open: string; rel: string[] };
let peopleDetails: Promise<Record<string, ReadIllustrationPersonDetail>> | null = null;

/** 人物卡片的内容点开才取（JOSHUA：不要一进章就全部加载） */
export function loadReadIllustrationPerson(id: string): Promise<ReadIllustrationPersonDetail | null> {
  peopleDetails ??= import("@/data/read-illustration-people.json").then(
    (m) => (m.default ?? m) as unknown as Record<string, ReadIllustrationPersonDetail>,
  );
  return peopleDetails.then((all) => all[id] ?? null, () => null);
}

export type ReadIllustrationPlaceDetail = {
  region: string;
  modern: string;
  /** a 有考古依据 / m 主流看法 / d 有争议 */
  certainty: "a" | "m" | "d";
  certaintyNote: string;
  geo: string;
  /** [经文出处, 发生了什么, 书卷, 章]；出处解析不了的没有后两项 */
  events: [ref: string, summary: string, book?: string, chapter?: number][];
  persons: string[];
  rel: string[];
  /** 场景图有已知问题、先不显示的地点没有这一项 */
  img?: string;
  gen?: true;
  basis?: string;
  credit?: string;
  map: string;
};
let placeDetails: Promise<Record<string, ReadIllustrationPlaceDetail>> | null = null;

/** 地点卡片的内容同样点开才取 */
export function loadReadIllustrationPlace(id: string): Promise<ReadIllustrationPlaceDetail | null> {
  placeDetails ??= import("@/data/read-illustration-places.json").then(
    (m) => (m.default ?? m) as unknown as Record<string, ReadIllustrationPlaceDetail>,
  );
  return placeDetails.then((all) => all[id] ?? null, () => null);
}

export const READ_ILLUSTRATION_CERTAINTY_LABEL: Record<ReadIllustrationPlaceDetail["certainty"], string> = {
  a: "位置有考古依据",
  m: "位置按主流看法",
  d: "位置有争议",
};

/**
 * 排版：整幅图每章最多 3 张、每段最多 1 张，放在所在段落的最后一节后面；其余变成文中小标记。
 * paragraphEndOf：给一节，返回它所在段落的最后一节。
 */
export function layoutChapterIllustrations(
  data: ReadIllustrationData,
  entries: readonly ReadIllustrationEntry[],
  paragraphEndOf: (verse: number) => number | null,
): ReadIllustrationLayout {
  const platesAfterVerse = new Map<number, string>();
  const marksByVerse = new Map<number, ReadIllustrationMark[]>();
  const carouselsAfterVerse = new Map<number, string[]>();
  /* 同一节 2 张以上的博物馆 / 考古图（非生成图）合成一个轮播，占一个整幅图名额，不再在节旁放小圆图 */
  const byVerse = new Map<number, string[]>();
  for (const [id, verse] of entries) {
    const it = data.items[id];
    if (it?.type === "card" && !it.gen) byVerse.set(verse, [...(byVerse.get(verse) ?? []), id]);
  }
  const grouped = new Set<string>();
  /* 所有能当整幅图用的条目想占的段落末尾：给撞车的生成图挑空段落时避开，免得挤掉别的图 */
  const wantedEnds = new Set<number>();
  for (const [id, verse] of entries) {
    if (!data.items[id]?.plate) continue;
    const end = paragraphEndOf(verse);
    if (end != null) wantedEnds.add(end);
  }
  let quotaUsed = 0;
  for (const [id, verse, anchor] of entries) {
    const item = data.items[id];
    if (!item) continue;
    const end = paragraphEndOf(verse);
    if (end == null) continue;
    if (grouped.has(id)) continue;
    const group = byVerse.get(verse);
    if (group && group.length > 1 && group[0] === id && quotaUsed < MAX_PLATES_PER_CHAPTER && !platesAfterVerse.has(end)) {
      platesAfterVerse.set(end, id);
      carouselsAfterVerse.set(end, [...new Set(group)]);
      for (const g of group) grouped.add(g);
      quotaUsed += 1;
      continue;
    }
    const isGenExtra = item.type === "extra" && item.gen === true;
    if (item.plate && isGenExtra && platesAfterVerse.has(end)) {
      /* 整幅水彩图和原有图落在同一段（创 11/12/18/24/26/29 都撞车）：往后找一个空段落挂它，不占普通图名额 */
      let place = -1;
      for (let n = end + 1; n <= end + 120 && place < 0; n += 1) {
        if (paragraphEndOf(n) === n && !platesAfterVerse.has(n) && !wantedEnds.has(n)) place = n;
      }
      if (place >= 0) {
        platesAfterVerse.set(place, id);
        continue;
      }
    } else if (item.plate && quotaUsed < MAX_PLATES_PER_CHAPTER && !platesAfterVerse.has(end)) {
      platesAfterVerse.set(end, id);
      quotaUsed += 1;
      continue;
    }
    const list = marksByVerse.get(verse) ?? [];
    list.push({ id, anchor: anchor ?? null, thumb: readIllustrationUrl(data, item.thumb), label: item.title });
    marksByVerse.set(verse, list);
  }
  return { platesAfterVerse, carouselsAfterVerse, marksByVerse };
}

/** quiet：同一个人在这一章不是第一次出现，只留很淡的底线、不带小头像 */
export type ReadIllustrationTextMark = {
  id: string;
  start: number;
  end: number;
  thumb: string;
  label: string;
  quiet?: boolean;
  place?: boolean;
  /** 原文参考词标记（点线，id 形如 ow:G25）：由 read-original-words 模块产出 */
  orig?: true;
  /** 词条注释标记（id 形如 wn:m-liang）：由 read-word-notes 模块产出 */
  note?: true;
  /** 神学辨正小图标（id 形如 dx:12，节末）：由 read-doctrine-marks 模块产出 */
  doctrine?: true;
  /** 异端辨识小图标（id 形如 hx:12，节末）：由 read-heresy-marks 模块产出 */
  heresy?: true;
};

const personRegexCache = new Map<string, RegExp[]>();
function personRegexes(pattern: string, convert: (s: string) => string): RegExp[] {
  let list = personRegexCache.get(pattern);
  if (!list) {
    list = [];
    for (const source of new Set([pattern, convert(pattern)])) {
      try {
        list.push(new RegExp(source, "g"));
      } catch {
        /* 旧浏览器不认的写法：这个人不标 */
      }
    }
    personRegexCache.set(pattern, list);
  }
  return list;
}

/**
 * 人名每次出现都标：seen 里没有的人（这一章第一次出现）带小头像，之后的只留淡底线。
 * 和已有的标记（marks）重叠的不标。返回按位置排好的全部标记。
 */
export function addPersonTextMarks(
  text: string,
  marks: ReadIllustrationTextMark[] | null,
  people: readonly ReadIllustrationPersonCandidate[],
  seen: Set<string>,
  convert: (s: string) => string,
): ReadIllustrationTextMark[] | null {
  if (!people.length) return marks;
  let out = marks;
  for (const person of people) {
    for (const re of personRegexes(person.pattern, convert)) {
      re.lastIndex = 0;
      let hit = false;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        if (!m[0]) break;
        const start = m.index;
        const end = start + m[0].length;
        if (out?.some((x) => start < x.end && end > x.start)) continue;
        const first = !seen.has(person.id);
        seen.add(person.id);
        (out ??= []).push({ id: person.id, start, end, thumb: first ? person.thumb : "", label: person.label, quiet: !first, ...(person.place ? { place: true } : {}) });
        hit = true;
      }
      if (hit) break;
    }
  }
  if (out && out !== marks) out.sort((a, b) => a.start - b.start);
  return out;
}

/** 把小标记落到这一节的字上：找得到词就标在词上，找不到的人名不标，没有词的放在节末 */
export function resolveVerseTextMarks(
  text: string,
  marks: readonly ReadIllustrationMark[] | undefined,
  convert: (s: string) => string,
): ReadIllustrationTextMark[] | null {
  if (!marks?.length) return null;
  const out: ReadIllustrationTextMark[] = [];
  for (const mark of marks) {
    if (!mark.anchor) {
      out.push({ id: mark.id, start: text.length, end: text.length, thumb: mark.thumb, label: mark.label });
      continue;
    }
    let found: RegExpExecArray | null = null;
    try {
      found = new RegExp(mark.anchor).exec(text) ?? new RegExp(convert(mark.anchor)).exec(text);
    } catch {
      found = null;
    }
    if (!found) continue;
    const start = found.index;
    const end = start + found[0].length;
    if (out.some((m) => start < m.end && end > m.start)) continue;
    out.push({ id: mark.id, start, end, thumb: mark.thumb, label: mark.label });
  }
  out.sort((a, b) => a.start - b.start);
  return out.length ? out : null;
}
