import { createBookLoaderCache } from "@/lib/read/book-loader-cache";
/**
 * 读经时的「读法」提示和「本章要点」（D-582）：神学课教的查经方法，放到用得着的那一节后面；
 * 课里讲到这一章的主要观点，缩成几句放在章末。从约翰福音做起，一卷一卷加（D-583），只给管理员看。
 * 内容是人工按课包写的（不是生成的），放在 data/theology-courses/<书卷>-hints.json，动态 import 单独成块。
 */
export type TheologySource = { course: string; n: number; title: string; page: string };
export type TheologyHintStep = "观察" | "解释" | "比较" | "关联" | "应用";
export type TheologyHint = {
  c: number;
  /** 放在这一节所在段落的后面 */
  v: number;
  step: TheologyHintStep;
  skill: string;
  text: string;
  /** 出自哪一课（sources 的键） */
  src: string;
  refs?: { b: string; c: number; v: number; label: string }[];
};
export type TheologyPoint = { src: string; text: string; contested?: { topic: string; note: string } };
export type TheologyHintsBook = {
  book: string;
  sources: Record<string, TheologySource>;
  hints: TheologyHint[];
  points: Record<string, TheologyPoint[]>;
};
export type TheologyChapterNotes = {
  sources: Record<string, TheologySource>;
  hints: TheologyHint[];
  points: TheologyPoint[];
};

/** 每章最多几条，免得盖过经文 */
export const MAX_HINTS_PER_CHAPTER = 2;
export const MAX_POINTS_PER_CHAPTER = 3;

const pick = (m: { default?: unknown }) => (m.default ?? m) as TheologyHintsBook;
const BOOK_LOADERS: Record<string, () => Promise<TheologyHintsBook>> = {
  GEN: () => import("@/data/theology-courses/GEN-hints.json").then(pick),
  EXO: () => import("@/data/theology-courses/EXO-hints.json").then(pick),
  RUT: () => import("@/data/theology-courses/RUT-hints.json").then(pick),
  "1SA": () => import("@/data/theology-courses/1SA-hints.json").then(pick),
  ISA: () => import("@/data/theology-courses/ISA-hints.json").then(pick),
  JON: () => import("@/data/theology-courses/JON-hints.json").then(pick),
  DAN: () => import("@/data/theology-courses/DAN-hints.json").then(pick),
  HAG: () => import("@/data/theology-courses/HAG-hints.json").then(pick),
  JHN: () => import("@/data/theology-courses/JHN-hints.json").then(pick),
  ACT: () => import("@/data/theology-courses/ACT-hints.json").then(pick),
  ROM: () => import("@/data/theology-courses/ROM-hints.json").then(pick),
  "1CO": () => import("@/data/theology-courses/1CO-hints.json").then(pick),
  GAL: () => import("@/data/theology-courses/GAL-hints.json").then(pick),
  "1TH": () => import("@/data/theology-courses/1TH-hints.json").then(pick),
  "2TH": () => import("@/data/theology-courses/2TH-hints.json").then(pick),
  HEB: () => import("@/data/theology-courses/HEB-hints.json").then(pick),
  JAS: () => import("@/data/theology-courses/JAS-hints.json").then(pick),
  "1PE": () => import("@/data/theology-courses/1PE-hints.json").then(pick),
  "2PE": () => import("@/data/theology-courses/2PE-hints.json").then(pick),
  REV: () => import("@/data/theology-courses/REV-hints.json").then(pick),
};

export function hasTheologyHints(bookId: string): boolean {
  return Object.prototype.hasOwnProperty.call(BOOK_LOADERS, bookId.trim().toUpperCase());
}

export const loadTheologyHints = createBookLoaderCache<TheologyHintsBook>(BOOK_LOADERS);

export function theologyNotesFor(book: TheologyHintsBook, chapter: number): TheologyChapterNotes {
  return {
    sources: book.sources,
    hints: book.hints.filter((h) => h.c === chapter),
    points: book.points[String(chapter)] ?? [],
  };
}

/** 落在这一段后面的提示；endOf 把节号换成所在段落的最后一节 */
export function hintsAfterVerse(hints: readonly TheologyHint[], endOf: ReadonlyMap<number, number>, after: number): TheologyHint[] {
  return hints.filter((h) => endOf.get(h.v) === after);
}

/** 同一课的要点归在一起，顺序照第一次出现 */
export function groupPointsBySource(points: readonly TheologyPoint[]): { src: string; points: TheologyPoint[] }[] {
  const out: { src: string; points: TheologyPoint[] }[] = [];
  for (const p of points) {
    const hit = out.find((g) => g.src === p.src);
    if (hit) hit.points.push(p);
    else out.push({ src: p.src, points: [p] });
  }
  return out;
}
