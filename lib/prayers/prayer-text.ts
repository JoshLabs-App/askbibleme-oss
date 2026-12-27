/**
 * 祷告库的纯逻辑（占位符替换、出处标签）。方案见 docs/PRAYER-PLAN.md。
 * 自成一体、不引用别处：门禁脚本 scripts/check-prayers.mjs 直接读这个文件，页面也用它，两边口径一致。
 */

export type PrayerPronounMode = "gender" | "person" | "noun" | "self";
export type PrayerForm = "he" | "she" | "self" | "noun";
/** 他/她开关：any = 不指定（显示「他/她」），self = 自己（仅「病中」这类主题） */
export type PrayerPronounChoice = "any" | "he" | "she" | "self";

export type PrayerRef = { bookId: string; chapter: number; verseStart: number; verseEnd: number };

export type PrayerTheme = {
  id: string;
  titleZh: string;
  subtitleZh: string;
  group: string;
  audience: string;
  pronounMode: PrayerPronounMode;
  /** 名词类主题（家庭、教会、国家）名字栏空着时用的称呼 */
  defaultName?: string;
  keyVerse: PrayerRef;
  order: number;
  phase: number;
  /** 页尾小字（病中、丧亲等） */
  footerNote?: string;
};

export type Prayer = {
  id: string;
  themeIds: string[];
  kind: "paraphrase" | "bible-prayer";
  refs: PrayerRef[];
  textZh?: string;
  forms: PrayerForm[];
  copyright: { status: "own" | "pd-bible"; basis: string; writer: string; date: string };
  scopeNote?: string;
  figureSlug?: string;
  review: { status: "draft" | "machine-ok" | "second-ok"; by: string; date: string };
};

export type PrayerRenderOptions = {
  mode: PrayerPronounMode;
  /** 用户填的名字（可空） */
  name?: string;
  pronoun?: PrayerPronounChoice;
  defaultName?: string;
};

const PRONOUN_TEXT: Record<PrayerPronounChoice, string> = { any: "他/她", he: "他", she: "她", self: "我" };

/** 把 {名}、{他} 换成名字与代词；名字栏空着时读成「他/她」（群体主题读默认称呼） */
export function renderPrayerText(textZh: string, opt: PrayerRenderOptions): string {
  const name = (opt.name ?? "").trim();
  let who: string;
  let pron: string;
  if (opt.mode === "noun") {
    who = name || opt.defaultName || "我们";
    pron = who;
  } else if (opt.mode === "self") {
    who = "我";
    pron = "我";
  } else {
    const choice: PrayerPronounChoice =
      opt.mode === "gender" && opt.pronoun === "self" ? "any" : (opt.pronoun ?? "any");
    pron = PRONOUN_TEXT[choice];
    who = choice === "self" ? "我" : name || pron;
  }
  return textZh.replaceAll("{名}", who).replaceAll("{他}", pron);
}

/** 「腓立比书 1:9-10」；跨章不用（门禁不许） */
export function prayerRefLabel(ref: PrayerRef, bookName: string): string {
  const v = ref.verseEnd > ref.verseStart ? `${ref.verseStart}-${ref.verseEnd}` : `${ref.verseStart}`;
  return `${bookName} ${ref.chapter}:${v}`;
}

/** 句末出处：（参 腓立比书 1:9-10） */
export function prayerRefSuffix(refs: PrayerRef[], bookNameOf: (bookId: string) => string): string {
  return `（参 ${refs.map((r) => prayerRefLabel(r, bookNameOf(r.bookId))).join("；")}）`;
}

/** 渲染后合法性：不许残留花括号，不许「他他」「我我」「他/她他」这类错位 */
export function renderedTextProblems(text: string): string[] {
  const out: string[] = [];
  if (/[{}]/.test(text)) out.push("残留占位符");
  if (/他他|她她|我我|他\/她[他她]|[他她]他\/她|他\/她他\/她/.test(text)) out.push("代词重复或错位");
  if (/[他她我]自己/.test(text)) out.push("「自己」错位");
  return out;
}

/** 复制整页时的格式：主题名、主题经文行、每条带出处，末尾署名 */
export function buildCopyAll(opts: {
  title: string;
  keyVerseLine: string;
  lines: string[];
  brand: string;
}): string {
  return [`${opts.title}`, opts.keyVerseLine, "", ...opts.lines, "", opts.brand].join("\n");
}
