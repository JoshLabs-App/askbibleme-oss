#!/usr/bin/env node
/**
 * 生成读经页「伴读 · 神学课」的数据：data/theology-courses/<书卷>.json（只给管理员看）。
 *
 * 真源在神学课仓库（shenxue）的 web/ 目录：课包 src/data/studio/<课>/lesson.json、讲解时间轴
 * public/audio/studio/<课>/lecture-manifest.json、争议区 src/data/controversy.ts、目录 public/catalog/index.json。
 * 只收「正在讲这卷书」的课（课包的 scriptureRef 写到这一章），别的课顺带引用的不收。
 * App 正文用「神」，课包写「上帝」，这里统一换成「神」；讲员原话不收。
 *
 *   node tools/gen-theology-courses.mjs --shenxue <神学课仓库路径>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = process.argv.indexOf("--shenxue");
const src = arg > 0 ? resolve(process.argv[arg + 1] ?? "") : "";
if (!src || !existsSync(join(src, "web/src/data/studio"))) {
  console.error("用法：node tools/gen-theology-courses.mjs --shenxue <神学课仓库路径>");
  process.exit(1);
}
const web = join(src, "web");
const read = (p) => readFileSync(join(web, p), "utf8");

/** 每卷用哪几门课；main 是专讲这卷的，排在前面。review = 复习答问课，排在专讲课最后 */
const BOOKS = {
  JHN: { nameZh: "约翰福音", chapters: 21, main: 26, courses: [26, 25], review: ["c26-l9"] },
  GEN: { nameZh: "创世记", chapters: 50, main: 14, courses: [14] },
  EXO: { nameZh: "出埃及记", chapters: 40, main: 15, courses: [15] },
  RUT: { nameZh: "路得记", chapters: 4, main: 18, courses: [18] },
  "1SA": { nameZh: "撒母耳记上", chapters: 31, main: 16, courses: [16, 17] },
  ISA: { nameZh: "以赛亚书", chapters: 66, main: 19, courses: [19] },
  JON: { nameZh: "约拿书", chapters: 4, main: 21, courses: [21] },
  DAN: { nameZh: "但以理书", chapters: 12, main: 20, courses: [20] },
  HAG: { nameZh: "哈该书", chapters: 2, main: 40, courses: [40] },
  ACT: { nameZh: "使徒行传", chapters: 28, main: 27, courses: [27] },
  ROM: { nameZh: "罗马书", chapters: 16, main: 28, courses: [28, 36] },
  "1CO": { nameZh: "哥林多前书", chapters: 16, main: 29, courses: [29] },
  GAL: { nameZh: "加拉太书", chapters: 6, main: 30, courses: [30] },
  "1TH": { nameZh: "帖撒罗尼迦前书", chapters: 5, main: 31, courses: [31] },
  "2TH": { nameZh: "帖撒罗尼迦后书", chapters: 3, main: 31, courses: [31] },
  HEB: { nameZh: "希伯来书", chapters: 13, main: 32, courses: [32] },
  JAS: { nameZh: "雅各书", chapters: 5, main: 33, courses: [33] },
  "1PE": { nameZh: "彼得前书", chapters: 5, main: 34, courses: [34] },
  "2PE": { nameZh: "彼得后书", chapters: 3, main: 34, courses: [34] },
  REV: { nameZh: "启示录", chapters: 22, main: 35, courses: [35, 36] },
};

/** 争议区名单还没收、但讲员站了一边的课：先补在这里（JOSHUA 2026-12-25 的方案里点过） */
const EXTRA_CONTESTED = {
  "c14-l1": [{ topic: "创造的日子", stance: "主张", note: "讲员认为「日」不能无限拉长，也说这一章没有回答地球有多老；信徒中间看法不同。" }],
  "c14-l2": [{ topic: "丈夫作头", stance: "主张", note: "讲员认为「头」先是服事，创世记 1、2 章没有男人管辖女人；各教会看法不同。" }],
  "c14-l7": [{ topic: "离婚与再婚", stance: "主张", note: "讲员说自己在圣经里找不到再婚的根据；各教会看法不同。" }],
  "c15-l5": [{ topic: "安息日与律法", stance: "主张", note: "讲员认为主日不是安息日搬了日子，信徒也不靠律法称义、不在律法之下；各教会怎样守安息日，看法不同。" }],
  "c15-l6": [{ topic: "信徒与律法", stance: "主张", note: "讲员认为信徒不在律法之下，却仍能从律法学义；也有教会把其中的道德律看作今天仍要守的。" }],
  "c19-l3": [{ topic: "以马内利的应验", stance: "倾向", note: "讲员个人认为当时先应验过一次，到耶稣才完全应验；也有人认为单指耶稣。" }],
  "c26-l4": [{ topic: "拣选、救恩会不会失去", stance: "主张", note: "讲员把拣选和人的信心紧紧连在一起，并说自己相信「直到永恒的稳妥」。" }],
  "c30-l4": [{ topic: "救恩会不会失去", stance: "主张", note: "讲员认为加拉太书 5:4「从恩典中坠落」是退回靠律法的老路，不是失去救恩。" }],
  "c20-l5": [{ topic: "末世的次序", stance: "主张", note: "讲员把第 7 章的小角看作将来的一个王；也有人认为已经在从前的王身上应验。" }],
  "c20-l6": [{ topic: "七十个七", stance: "主张", note: "讲员认为末后一个七还在将来，中间隔着教会的时代；计算和应验另有好几种看法。" }],
  "c28-l6": [{ topic: "罗马书第 7 章的「我」", stance: "主张", note: "讲员认为说的是信徒和罪的争战；也有人看作信主以前，或在律法下的人。" }],
  "c32-l3": [{ topic: "救恩会不会失去", stance: "主张", note: "讲员认为信心坚持到底是蒙拣选的记号，蒙拣选的人必坚持到底。" }],
  "c35-l4": [{ topic: "启示录怎样解释", stance: "主张", note: "讲员把七印、七号看作将来大灾难里的事，十四万四千人就是以色列人；各教会看法不同。" }],
  "c35-l6": [{ topic: "大巴比伦指什么", stance: "主张", note: "讲员认为是将来在巴比伦本地的一座城，先后两次受审；他也说这题很有争议。" }],
  "c35-l7": [{ topic: "千禧年", stance: "主张", note: "讲员认为基督再来以后，有实在的一千年；有的教会认为是象征，或认为在基督再来以前。" }],
  "c36-l13": [{ topic: "千禧年、以色列的将来", stance: "主张", note: "讲员认为基督先回来，再在地上作王，将来以色列全家要认耶稣为弥赛亚；各教会看法不同。" }],
};

const god = (s) => String(s ?? "").replaceAll("上帝", "神").trim();

/** 从 controversy.ts 取「课 → 话题、立场、说明」。那份文件是手写的规整对象，按行取就够 */
function loadContested() {
  const map = {};
  let topic = "";
  for (const line of read("src/data/controversy.ts").split("\n")) {
    const t = line.match(/^\s+title: '([^']+)'/);
    if (t) topic = t[1];
    const m = line.match(/num: (\d+), course: '[^']+', lessons: \[([\d, ]+)\], stance: '([^']+)', note: '((?:[^'\\]|\\.)*)'/);
    if (!m) continue;
    for (const n of m[2].split(",")) {
      const key = `c${m[1].padStart(2, "0")}-l${Number(n)}`;
      (map[key] ??= []).push({ topic: god(topic), stance: m[3], note: god(m[4]) });
    }
  }
  if (!Object.keys(map).length) throw new Error("controversy.ts 里一条都没读到，格式可能变了");
  for (const [k, v] of Object.entries(EXTRA_CONTESTED)) map[k] = [...(map[k] ?? []), ...v];
  return map;
}

/** 课包 scriptureRef 里写到这卷书的章。形如「约翰福音 2:1–11；约翰福音 13–17 章；约翰福音 7:40–8:11」 */
function chaptersIn(ref, nameZh, max) {
  const out = new Set();
  for (const seg of ref.split("；")) {
    const s = seg.trim();
    if (!s.startsWith(nameZh)) continue;
    const body = s.slice(nameZh.length).replace(/[第章]/g, "").trim();
    const m = body.match(/^(\d+):\d+(?:[–-](?:(\d+):)?\d+)?/) ?? body.match(/^(\d+)(?:[–-](\d+))?/);
    if (!m) throw new Error(`看不懂的经文范围：${s}`);
    for (let c = Number(m[1]); c <= Number(m[2] ?? m[1]); c++) if (c >= 1 && c <= max) out.add(c);
  }
  return [...out].sort((a, b) => a - b);
}

const contested = loadContested();
const catalog = JSON.parse(read("public/catalog/index.json")).courses;

for (const [bookId, cfg] of Object.entries(BOOKS)) {
  const lessons = [];
  for (const num of cfg.courses) {
    const course = catalog.find((c) => c.num === num);
    for (const { n } of course.lessons) {
      const key = `c${String(num).padStart(2, "0")}-l${n}`;
      const pack = JSON.parse(read(`src/data/studio/${key}/lesson.json`));
      const chapters = chaptersIn(pack.scriptureRef, cfg.nameZh, cfg.chapters);
      if (!chapters.length) continue;
      const track = Object.values(JSON.parse(read(`public/audio/studio/${key}/lecture-manifest.json`)).tracks)[0];
      lessons.push({
        key,
        course: god(course.title),
        n,
        title: god(pack.title),
        speaker: course.speaker,
        summary: god(pack.oneLiner),
        chapters,
        minutes: Math.round(track.durationSec / 60),
        audio: `https://sx.askbible.me/${track.url.replace(/^\.\//, "")}`,
        page: `https://sx.askbible.me/?embed=1#/c/${num}/L${n}`,
        points: pack.studio.keyPoints.map((k) => ({ title: god(k.title), body: god(k.body) })),
        ...(contested[key] ? { contested: contested[key] } : {}),
      });
    }
  }
  const rank = (l) => (cfg.review?.includes(l.key) ? 1 : l.key.startsWith(`c${cfg.main}-`) ? 0 : 2);
  lessons.sort((a, b) => rank(a) - rank(b) || a.n - b.n);
  mkdirSync(join(root, "data/theology-courses"), { recursive: true });
  const file = join(root, `data/theology-courses/${bookId}.json`);
  writeFileSync(file, `${JSON.stringify({ book: bookId, lessons }, null, 1)}\n`);
  console.log(`${bookId}：${lessons.length} 课 → ${file}`);
}
