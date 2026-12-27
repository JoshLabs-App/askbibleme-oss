import data from "@/data/figure-ext-public.json";
import type { FigureLife } from "@/lib/explore/figure-lives-format";

/** 人物馆扩展数据（事项 141 第二批）：生成 node tools/gen-figure-ext-public.mjs。726KB，浏览器端一律 import() 取。 */
const people = (data as { people: FigureLife[] }).people;
const bySlug = new Map(people.map((p) => [p.slug, p] as const));

export function figureExtBySlug(slug: string): FigureLife | null {
  return bySlug.get(decodeURIComponent(slug).trim()) ?? null;
}
