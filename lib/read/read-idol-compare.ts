/** 「拜偶像 vs 信基督」两栏对照卡（内容 JOSHUA 已认可，勿改文字）：出 20、赛 44、徒 17 三章读到相关处展开 */

export type IdolCompareRow = { point: string; left: string; right: string };

export const IDOL_COMPARE_HEAD = { left: "拜佛、拜偶像", right: "信基督" } as const;

export const IDOL_COMPARE_TITLE = "拜佛拜偶像 vs 信基督";

/** 卡片放在这些章里，该节所在段落的后面 */
export const IDOL_COMPARE_ANCHORS: Readonly<Record<string, number>> = {
  "EXO:20": 6,
  "ISA:44": 20,
  "ACT:17": 29,
};

export function idolCompareAnchor(bookId: string, chapter: number): number | null {
  return IDOL_COMPARE_ANCHORS[`${bookId.toUpperCase()}:${chapter}`] ?? null;
}

export const IDOL_COMPARE_ROWS: readonly IdolCompareRow[] = [
  { point: "拜的根基", left: "供奉换回报：我供香火，你保佑我", right: "恩典在先：神先爱人，人再回应（罗5:8；约一4:19）" },
  { point: "和神的关系", left: "像买卖办事，神明各管一摊（财神、观音、文昌）", right: "像父亲和儿女（罗8:15）" },
  { point: "拜的对象", left: "佛、菩萨、神明、祖先，或人造的像", right: "创造天地的独一真神，父、子、圣灵" },
  { point: "对象的性质", left: "佛教严格讲没有创造主，民间却当神来求", right: "有位格的神，会听、会说、会回应" },
  { point: "用不用像", left: "用像来代表、观想、供奉", right: "不用像，神是灵（出20:4；约4:24）" },
  { point: "供品", left: "食物、香、钱，供给神明", right: "神不缺供品（诗50:9-13；徒17:25）；基督已一次献上自己（来10:10-14）" },
  { point: "烧香", left: "邀请神明降临、传达心意", right: "不要求；旧约的香象征祷告（诗141:2）" },
  { point: "叩头跪拜", left: "对着像或神明跪拜", right: "跪拜不是罪，罪在对象；人和天使都拒绝受拜（徒10:25-26；启22:8-9）" },
  { point: "谁带人到神面前", left: "僧道、庙宇、仪式、法事", right: "唯有基督一位中保（提前2:5），人可直接来到神面前（来4:16）" },
  { point: "许愿", left: "许愿还愿，条件交换", right: "祷告求神的旨意成全（太6:10；26:39）" },
  { point: "算命求签", left: "常见", right: "明确禁止（申18:10-12）" },
  { point: "人的问题", left: "无明、执着、苦", right: "罪，与神隔绝（罗3:23）" },
  { point: "出路", left: "修行、积功德、觉悟", right: "神亲自来救：道成肉身、十字架、复活" },
  { point: "谁做成", left: "人自己（自力）", right: "神做成，人接受（弗2:8-9）" },
  { point: "终点", left: "涅槃，脱离轮回", right: "与神同在，身体复活，新天新地" },
  { point: "偶像的范围", left: "木石金像", right: "还包括取代神位置的东西：钱、名利、肚腹（西3:5；腓3:19）" },
  { point: "祖先", left: "烧香、供食、求保佑", right: "多数新教：不拜不求，可追思、扫墓、鞠躬致敬；各教会略有差异" },
];

export const IDOL_COMPARE_SUMMARY = "左边人造一个神来满足自己；右边神亲自来找人，改变人。";

export const IDOL_COMPARE_NOTE = "佛教派别多、民间混道教，左列是常见实际形态；天主教东正教对圣像圣人看法不同，本卡按新教写。";

const BOOK_ABBR: Readonly<Record<string, string>> = {
  罗: "ROM", 约一: "1JN", 约: "JHN", 出: "EXO", 诗: "PSA", 徒: "ACT", 来: "HEB", 提前: "1TI",
  太: "MAT", 启: "REV", 申: "DEU", 弗: "EPH", 西: "COL", 腓: "PHP",
};

export type IdolRefPart = { text: string; href?: string };

/** 把一段文字里的经文引用（罗5:8、26:39 沿用前一个书卷）拆成可点链接 */
export function splitIdolRefs(text: string): IdolRefPart[] {
  const re = /(提前|约一|[罗约出诗徒来太启申弗西腓])?(\d+):(\d+)(?:-(\d+))?/g;
  const out: IdolRefPart[] = [];
  let last = 0;
  let book = "";
  for (const m of text.matchAll(re)) {
    if (m[1]) book = BOOK_ABBR[m[1]] ?? "";
    if (!book) continue;
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: m[0], href: `/read/${book}/${m[2]}?verse=${m[3]}` });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
