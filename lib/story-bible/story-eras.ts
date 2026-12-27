/**
 * 故事版圣经「按故事」长卷（O-88 / D-533）：整本圣经按发生先后分 11 段，66 卷每一章恰好归一段（有测试核对）。
 * 章名不写在这里，只从上传清单取；这里只定哪一章值得先摆出来。场景图用「看到」博物馆的。
 */
export type StoryEraRange = { book: string; from: number; to: number };
export type StoryEra = {
  id: string;
  name: string;
  about: string;
  /** 博物馆场景图编号 */
  scene: string;
  ranges: StoryEraRange[];
  /** 展开时先摆的几章，录了才出现 */
  picks: [book: string, chapter: number][];
};

const r = (book: string, from: number, to: number): StoryEraRange => ({ book, from, to });

export const STORY_ERAS: readonly StoryEra[] = [
  {
    id: "beginning",
    name: "起初",
    about: "从创造到巴别塔",
    scene: "gen_ararat",
    ranges: [r("GEN", 1, 11)],
    picks: [["GEN", 1], ["GEN", 3], ["GEN", 6], ["GEN", 11]],
  },
  {
    id: "patriarchs",
    name: "列祖",
    about: "从亚伯拉罕到约瑟",
    scene: "gen_hebron",
    ranges: [r("GEN", 12, 50), r("JOB", 1, 42)],
    picks: [["GEN", 12], ["GEN", 22], ["GEN", 28], ["GEN", 37], ["GEN", 45]],
  },
  {
    id: "exodus",
    name: "出埃及",
    about: "摩西带百姓走过旷野",
    scene: "ex_red_sea",
    ranges: [r("EXO", 1, 40), r("LEV", 1, 27), r("NUM", 1, 36), r("DEU", 1, 34)],
    picks: [["EXO", 3], ["EXO", 12], ["EXO", 14], ["NUM", 13], ["DEU", 34]],
  },
  {
    id: "canaan",
    name: "进迦南",
    about: "约书亚、士师、路得",
    scene: "ex_jericho",
    ranges: [r("JOS", 1, 24), r("JDG", 1, 21), r("RUT", 1, 4)],
    picks: [["JOS", 2], ["JOS", 6], ["JDG", 7], ["JDG", 16], ["RUT", 1]],
  },
  {
    id: "kingdom",
    name: "王国",
    about: "扫罗、大卫、所罗门",
    scene: "ke_jerusalem_temple",
    ranges: [
      r("1SA", 1, 31), r("2SA", 1, 24), r("1KI", 1, 11), r("1CH", 1, 29), r("2CH", 1, 9),
      r("PSA", 1, 150), r("PRO", 1, 31), r("ECC", 1, 12), r("SNG", 1, 8),
    ],
    picks: [["1SA", 3], ["1SA", 17], ["1SA", 20], ["2SA", 12], ["1KI", 3]],
  },
  {
    id: "divided",
    name: "南北两国",
    about: "列王和先知",
    scene: "ke_carmel",
    ranges: [
      r("1KI", 12, 22), r("2KI", 1, 25), r("2CH", 10, 36), r("ISA", 1, 66), r("JER", 1, 52), r("HOS", 1, 14), r("JOL", 1, 3),
      r("AMO", 1, 9), r("OBA", 1, 1), r("JON", 1, 4), r("MIC", 1, 7), r("NAM", 1, 3), r("HAB", 1, 3), r("ZEP", 1, 3),
    ],
    picks: [["1KI", 17], ["1KI", 18], ["2KI", 5], ["JON", 1], ["ISA", 6]],
  },
  {
    id: "exile",
    name: "被掳",
    about: "在巴比伦的日子",
    scene: "ke_babylon",
    ranges: [r("LAM", 1, 5), r("EZK", 1, 48), r("DAN", 1, 12)],
    picks: [["LAM", 3], ["EZK", 37], ["DAN", 3], ["DAN", 6]],
  },
  {
    id: "return",
    name: "归回",
    about: "重建圣殿和城墙",
    scene: "ke_susa",
    ranges: [r("EZR", 1, 10), r("NEH", 1, 13), r("EST", 1, 10), r("HAG", 1, 2), r("ZEC", 1, 14), r("MAL", 1, 4)],
    picks: [["EZR", 3], ["NEH", 2], ["EST", 4]],
  },
  {
    id: "jesus",
    name: "耶稣",
    about: "四本福音书",
    scene: "gp_capernaum",
    ranges: [r("MAT", 1, 28), r("MRK", 1, 16), r("LUK", 1, 24), r("JHN", 1, 21)],
    picks: [["JHN", 1], ["LUK", 2], ["JHN", 3], ["LUK", 15], ["JHN", 12], ["JHN", 20]],
  },
  {
    id: "church",
    name: "教会",
    about: "使徒行传和书信",
    scene: "ap_malta",
    ranges: [
      r("ACT", 1, 28), r("ROM", 1, 16), r("1CO", 1, 16), r("2CO", 1, 13), r("GAL", 1, 6), r("EPH", 1, 6), r("PHP", 1, 4),
      r("COL", 1, 4), r("1TH", 1, 5), r("2TH", 1, 3), r("1TI", 1, 6), r("2TI", 1, 4), r("TIT", 1, 3), r("PHM", 1, 1),
      r("HEB", 1, 13), r("JAS", 1, 5), r("1PE", 1, 5), r("2PE", 1, 3), r("1JN", 1, 5), r("2JN", 1, 1), r("3JN", 1, 1), r("JUD", 1, 1),
    ],
    picks: [["ACT", 2], ["ACT", 9], ["ACT", 16], ["ACT", 27], ["PHM", 1]],
  },
  {
    id: "end",
    name: "末了",
    about: "约翰在拔摩海岛看见的",
    scene: "ap_patmos",
    ranges: [r("REV", 1, 22)],
    picks: [["REV", 1], ["REV", 5], ["REV", 21]],
  },
];

export function storyEraOf(book: string, chapter: number): StoryEra | undefined {
  return STORY_ERAS.find((e) => e.ranges.some((x) => x.book === book && chapter >= x.from && chapter <= x.to));
}

export type StoryBookPart = { name: string; from: number; to: number };

/** 长书分段，书页上能直接跳；没列的书不分 */
const BOOK_PARTS: Record<string, StoryBookPart[]> = {
  GEN: [
    { name: "起初", from: 1, to: 11 },
    { name: "亚伯拉罕", from: 12, to: 25 },
    { name: "以撒和雅各", from: 26, to: 36 },
    { name: "约瑟", from: 37, to: 50 },
  ],
  EXO: [
    { name: "出埃及", from: 1, to: 18 },
    { name: "西奈山下", from: 19, to: 40 },
  ],
  PSA: [
    { name: "卷一", from: 1, to: 41 },
    { name: "卷二", from: 42, to: 72 },
    { name: "卷三", from: 73, to: 89 },
    { name: "卷四", from: 90, to: 106 },
    { name: "卷五", from: 107, to: 150 },
  ],
  ISA: [
    { name: "审判与盼望", from: 1, to: 39 },
    { name: "安慰与更新", from: 40, to: 66 },
  ],
};

export function storyBookParts(book: string, total: number): StoryBookPart[] {
  return BOOK_PARTS[book] ?? [{ name: "", from: 1, to: total }];
}
