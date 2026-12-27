import type { LegacyFigureProfile } from "@/lib/legacy-figure-preview";

/** 人物馆文案格式化（不含数据本体：数据 169KB，只在用到时才加载，别让首页首包静态带上它）。 */
/** 人物馆上线数据（事项 141）：165 位主要人物的生平、易混淆提示、有出处的神学结论。生成：node tools/gen-figure-lives-public.mjs */
export type FigureLife = {
  id: string;
  slug: string;
  card: string | null;
  nameZh: string;
  confusable: { nameZh: string; noteZh: string }[];
  paras: { refs: string[]; text: string }[];
  /** 扩展人物（事项 141 第二批）：人名卡字段，只有名字、同名区分、亲属、出处节 */
  distinguish?: string;
  kin?: { relZh: string; nameZh: string; ref: string }[];
  refs?: string;
  theology: { kind: string; textZh: string; scripture: string[]; sources: { nameZh: string; quote?: string; slug?: string }[] }[];
};

/** 没有旧人物卡的人物：给页面一个只有名字的档案，生平与神学区由上面的数据补 */
export function figureLifeStubProfile(life: FigureLife): LegacyFigureProfile {
  return {
    id: life.slug, slug: life.slug, displayNameZh: life.nameZh, englishName: "", aliasesZh: [], identityType: "shared",
    importanceTier: "supporting", profileStatus: "life_only", primaryBookId: "", bookIds: [], characterRoleZh: "", scripturePersonalityZh: "",
    periodLabelZh: "", lifespanZh: "", managementNoteZh: "", linkedArticleSlug: "", article: null,
  };
}

/** 生平区的 Markdown：每段后面带出处，出处由文章组件自动变成可点的经文链接 */
export function figureLifeMarkdown(life: FigureLife): string {
  const lines: string[] = [];
  if (life.confusable.length) {
    lines.push("## 易混淆", ...life.confusable.map((c) => `- 另有「${c.nameZh}」：${c.noteZh}`), "");
  }
  if (life.paras.length) lines.push("## 生平", ...life.paras.map((p) => `${p.text}（${p.refs.join("；")}）\n`));
  if (life.kin?.length) lines.push("## 亲属", ...life.kin.map((k) => `- ${k.relZh}：${k.nameZh}（${k.ref}）`), "");
  if (life.refs) lines.push("## 出现在", `${life.refs.split("；").join("\n\n")}`, "");
  return lines.join("\n");
}

export function figureTheologyMarkdown(life: FigureLife): string {
  if (!life.theology.length) return "";
  return [
    "## 神学",
    ...life.theology.map((c) => `- ${c.textZh}（经文：${c.scripture.join("；")}；出处：${c.sources.map((s) => s.nameZh + (s.slug ? `「${s.slug}」条` : "")).join("、")}）`),
  ].join("\n");
}
