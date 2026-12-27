import data from "@/data/figure-lives-public.json";
import type { FigureLife } from "@/lib/explore/figure-lives-format";

export { figureLifeStubProfile, figureLifeMarkdown, figureTheologyMarkdown } from "@/lib/explore/figure-lives-format";
export type { FigureLife } from "@/lib/explore/figure-lives-format";

/** 人物馆上线数据（事项 141）：生成 node tools/gen-figure-lives-public.mjs。本模块带 169KB 数据，浏览器端一律用 import() 取，不要静态 import。 */
const people = (data as { people: FigureLife[] }).people;
const bySlug = new Map(people.flatMap((p) => [[p.slug, p] as const, ...(p.card ? [[p.card.replace(/^figure-/, ""), p] as const] : [])]));

export function figureLifeBySlug(slug: string): FigureLife | null {
  const s = decodeURIComponent(slug).trim();
  return bySlug.get(s) ?? bySlug.get(s.replace(/^figure-/, "")) ?? null;
}

/** 扩展人物（事项 141 第二批，726KB）单独成块，只在主 165 位里找不到时才加载 */
export async function figureLifeAnyBySlug(slug: string): Promise<FigureLife | null> {
  const main = figureLifeBySlug(slug);
  if (main) return main;
  const m = await import("@/lib/explore/figure-ext-public");
  return m.figureExtBySlug(slug);
}
