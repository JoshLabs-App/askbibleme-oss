import type { CompanionTingdaoLesson } from "@/lib/read/companion-modules-prefs";
import { createBookLoaderCache } from "@/lib/read/book-loader-cache";

/**
 * 伴读「神学课」：读到哪一章，列出正在讲这一章的课。从约翰福音做起，一卷一卷加（D-583），只给管理员看（JOSHUA 2026-12-25）。
 * 数据按卷一个文件，由 tools/gen-theology-courses.mjs 从神学课仓库生成；动态 import 单独成块，
 * 管理员点开才下载，普通用户的脚本里没有任何课程内容。
 */
export type TheologyContested = { topic: string; stance: "主张" | "倾向" | "介绍"; note: string };
export type TheologyLesson = {
  key: string;
  course: string;
  n: number;
  title: string;
  speaker: string;
  summary: string;
  /** 这一课讲到本卷的哪些章 */
  chapters: number[];
  minutes: number;
  audio: string;
  page: string;
  points: { title: string; body: string }[];
  contested?: TheologyContested[];
};
export type TheologyBook = { book: string; lessons: TheologyLesson[] };

const pick = (m: { default?: unknown }) => (m.default ?? m) as TheologyBook;
/** 已经接好课的书卷。加一卷 = 生成数据 + 在这里加一行 */
const BOOK_LOADERS: Record<string, () => Promise<TheologyBook>> = {
  GEN: () => import("@/data/theology-courses/GEN.json").then(pick),
  EXO: () => import("@/data/theology-courses/EXO.json").then(pick),
  RUT: () => import("@/data/theology-courses/RUT.json").then(pick),
  "1SA": () => import("@/data/theology-courses/1SA.json").then(pick),
  ISA: () => import("@/data/theology-courses/ISA.json").then(pick),
  JON: () => import("@/data/theology-courses/JON.json").then(pick),
  DAN: () => import("@/data/theology-courses/DAN.json").then(pick),
  HAG: () => import("@/data/theology-courses/HAG.json").then(pick),
  JHN: () => import("@/data/theology-courses/JHN.json").then(pick),
  ACT: () => import("@/data/theology-courses/ACT.json").then(pick),
  ROM: () => import("@/data/theology-courses/ROM.json").then(pick),
  "1CO": () => import("@/data/theology-courses/1CO.json").then(pick),
  GAL: () => import("@/data/theology-courses/GAL.json").then(pick),
  "1TH": () => import("@/data/theology-courses/1TH.json").then(pick),
  "2TH": () => import("@/data/theology-courses/2TH.json").then(pick),
  HEB: () => import("@/data/theology-courses/HEB.json").then(pick),
  JAS: () => import("@/data/theology-courses/JAS.json").then(pick),
  "1PE": () => import("@/data/theology-courses/1PE.json").then(pick),
  "2PE": () => import("@/data/theology-courses/2PE.json").then(pick),
  REV: () => import("@/data/theology-courses/REV.json").then(pick),
};

export function hasTheologyCourses(bookId: string): boolean {
  return Object.prototype.hasOwnProperty.call(BOOK_LOADERS, bookId.trim().toUpperCase());
}

export const loadTheologyBook = createBookLoaderCache<TheologyBook>(BOOK_LOADERS);

export function theologyLessonsFor(book: TheologyBook, chapter: number): TheologyLesson[] {
  return book.lessons.filter((l) => l.chapters.includes(chapter));
}

/** 「第 2、5 章」「第 13–17 章」：连着的章写成一段，免得人以为一课只讲这一章 */
export function chapterSpanZh(chapters: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const c of chapters) {
    const last = runs[runs.length - 1];
    if (last && c === last[1] + 1) last[1] = c;
    else runs.push([c, c]);
  }
  return `第 ${runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join("、")} 章`;
}

/** 讲解音频走「讲道」同一个播放通道（全 App 只有一个播放坞，D-309） */
export function theologyAsSermon(l: TheologyLesson): CompanionTingdaoLesson {
  return { k: l.key, t: `${l.course}第 ${l.n} 课 ${l.title}`, s: l.speaker, u: l.audio };
}
