#!/usr/bin/env node
/**
 * 批量生成圣经章节的场景文案（title / scene / chk）。
 *
 * 事实来源：讲义「本章脉络」（role_356f0ffb）+ 合和本经文（cuv-simp）。
 * 判定依据：与经文原文一致（docs/read-illustrations.md 的反审三关）。
 *
 * 断点续跑：结果追加写 scenes.jsonl，每行一条 {book, chapter, title, scene, chk, refs}。
 * 已存在的 book+chapter 直接跳过。
 *
 *   node gen-scenes.mjs              # 处理待办清单
 *   node gen-scenes.mjs --only ACT   # 只处理某卷
 *   node gen-scenes.mjs --limit 20   # 只跑前 20 章（试跑）
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const REPO = "/Users/joshua/Desktop/APP/圣经项目/01AskBible";
const OLLAMA = "http://127.0.0.1:11434/api/chat";
const MODEL = "qwen4-35b-a3b";
const OUT = join(DIR, "scenes.jsonl");

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : d;
};
const ONLY = arg("--only", "");
const LIMIT = Number(arg("--limit", "0"));

/* ---------- 载入事实来源 ---------- */
const chapters = JSON.parse(readFileSync(join(DIR, "chapters.json"), "utf8"));

/* 已完成的（创世记 50 章由人工精写，作为基准，不重做） */
const GEN50_DONE = new Set();
for (let c = 1; c <= 50; c++) GEN50_DONE.add(`GEN:${c}`);

/* 已生成过的（断点续跑） */
const done = new Set();
if (existsSync(OUT)) {
  for (const line of readFileSync(OUT, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      done.add(`${r.book}:${r.chapter}`);
    } catch {}
  }
}

let todo = chapters.filter((r) => !GEN50_DONE.has(`${r.book}:${r.chapter}`) && !done.has(`${r.book}:${r.chapter}`));
if (ONLY) todo = todo.filter((r) => r.book === ONLY);
if (LIMIT) todo = todo.slice(0, LIMIT);

console.log(`待处理 ${todo.length} 章（已完成 ${done.size} 章，创世记 50 章跳过）`);

/* ---------- 书卷中文名 ---------- */
const ZH = {
  GEN: "创世记", EXO: "出埃及记", LEV: "利未记", NUM: "民数记", DEU: "申命记", JOS: "约书亚记",
  JDG: "士师记", RUT: "路得记", "1SA": "撒母耳记上", "2SA": "撒母耳记下", "1KI": "列王纪上",
  "2KI": "列王纪下", "1CH": "历代志上", "2CH": "历代志下", EZR: "以斯拉记", NEH: "尼希米记",
  EST: "以斯帖记", JOB: "约伯记", PSA: "诗篇", PRO: "箴言", ECC: "传道书", SNG: "雅歌",
  ISA: "以赛亚书", JER: "耶利米书", LAM: "耶利米哀歌", EZK: "以西结书", DAN: "但以理书",
  HOS: "何西阿书", JOL: "约珥书", AMO: "阿摩司书", OBA: "俄巴底亚书", JON: "约拿书",
  MIC: "弥迦书", NAM: "那鸿书", HAB: "哈巴谷书", ZEP: "西番雅书", HAG: "哈该书",
  ZEC: "撒迦利亚书", MAL: "玛拉基书", MAT: "马太福音", MRK: "马可福音", LUK: "路加福音",
  JHN: "约翰福音", ACT: "使徒行传", ROM: "罗马书", "1CO": "哥林多前书", "2CO": "哥林多后书",
  GAL: "加拉太书", EPH: "以弗所书", PHP: "腓立比书", COL: "歌罗西书", "1TH": "帖撒罗尼迦前书",
  "2TH": "帖撒罗尼迦后书", "1TI": "提摩太前书", "2TI": "提摩太后书", TIT: "提多书",
  PHM: "腓利门书", HEB: "希伯来书", JAS: "雅各书", "1PE": "彼得前书", "2PE": "彼得后书",
  "1JN": "约翰一书", "2JN": "约翰二书", "3JN": "约翰三书", JUD: "犹大书", REV: "启示录",
};

/* ---------- 服饰词典（跨章一致，见 gen50/scenes.mjs） ---------- */
const C = {
  早期族长: "a man or woman in a simple rough undyed wool tunic with a leather sash, bare feet",
  早期祭司: "a priest in a coarse undyed linen robe with a woven sash, bare feet",
  族长: "a patriarch in a Middle Bronze cream-and-ochre striped wool cloak with a cloth headwrap, leather sandals",
  族长女: "a woman in a Middle Bronze striped wool gown with a woven head-veil, leather sandals",
  埃及: "an Egyptian in a plain off-white linen knee-length tunic, bare feet",
  埃及贵族: "an Egyptian official in a pleated white linen robe with a gold collar",
  犹大先知: "a prophet in a rough undyed mantle over a plain tunic, leather sandals",
  新约平民: "a Jewish villager in a plain brown wool robe with a shoulder mantle, leather sandals",
  新使徒: "an apostle in a simple travel-worn robe with a short mantle and a satchel, leather sandals",
  罗马: "a Roman soldier in a short segmented tunic, leather belt, metal helmet and a rectangular shield",
  罗马官: "a Roman official in a decorated toga with a broad purple stripe",
  耶路撒冷祭司: "a priest in a long white linen robe with a blue ephod and a turban",
};

/* ---------- 提示词 ---------- */
const SYS = "你是圣经美术指导，负责为圣经章节写水彩全景插画的画面描述。只输出 JSON 对象，不要任何解释、推理、markdown 标记或多余文字。";

const FEWSHOT = `范例（已定稿的合格水准，照这个写法、详略程度和语气写）：
{"title":"神照形像造人","scene":"The climactic sixth day of creation: in a luminous primeval garden, a man with dark hair and beard, wearing a simple rough animal-skin garment in muted earth tones, and a woman with long dark hair in a similar garment, stand upright before the light, freshly formed, gazing at each other in wonder, animals and birds and lush vegetation around them, a great warm light breaking over a dark chaotic watery void in the background.","chk":"造男造女、光、动物植物；不画神的人形，只用光"}
{"title":"亚伯拉罕夜袭救罗得","scene":"A dramatic nighttime rescue: an old silver-bearded patriarch leading a small band of armed household men in a surprise attack on a camp of kings, freeing captives and recovering stolen goods, torches and tents and camels, a moonlit battlefield with deep perspective, courage and decisive action.","chk":"四王五王、掳罗得、318人夜袭、夺回人财物"}
{"title":"合家欢聚伯利恒","scene":"A warm village scene at dusk: a young couple and a newborn infant lie in a humble stable while ragged shepherds kneel nearby, and radiant light streams through the open doorway from a brilliant star-lit sky, the surrounding hills quiet, a mother reaching gently toward her child.","chk":"马槽里的婴孩、牧羊人朝拜、伯利恒城的灯"}`;

function buildPrompt(r) {
  const era = pickEra(r.book, r.chapter);
  const people = pickPeople(r.book, r.chapter, era);
  return `照范例的写法，为下面这一章写插图画面描述。只输出 JSON：
{"title":"中文标题，<=10字","scene":"英文，<=70词，写整体场景；必须写清人物服饰、动作、环境","chk":"中文，<=30字，本章必须画对的两三件事"}

硬要求：
1. scene 只能画本章经文里真实出现的人物、动作、物件、地点。不得自由发挥，不得画经文没有的东西。
2. 人物称呼用本章经文里的原词（如本章称「亚伯兰」就写亚伯兰，不改成后来的名字）。
3. 写整体场景（wide establishing shot），人物在场景之中，不做脸部特写。
4. 不画神的人形。神的同在只用光、云、火、柱焰、烟、角声、天使表示。
5. 不出现现代物品。
6. 服饰照时代：${era}。${people}
7. 若本章是家谱、清单、诗歌、律法条文这类没有具体场景的章，改画本章经文里真实出现的那一件事或那个意象，不要编造场景。

章节：${ZH[r.book] ?? r.book} 第 ${r.chapter} 章
本章脉络（讲义给的要点）：
${r.lm}

本章经文（合和本，节号:原文）：
${r.verses}

只输出 JSON。`;
}

/* 时代与人物（按书卷粗分，够用即可） */
function pickEra(book, ch) {
  if (["GEN", "EXO", "LEV", "NUM", "DEU"].includes(book)) {
    if (book === "GEN" && ch <= 11) return "远古时代用粗糙兽皮或未染羊毛短衣，赤足";
    if (book === "EXO" || book === "LEV" || book === "NUM") return "出埃及与旷野时期用粗糙未染羊毛或亚麻长袍，赤足或皮凉鞋";
    return "族长时期用米甸青铜中期的米色与赭色条纹羊毛袍，草鞋";
  }
  if (["JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST"].includes(book))
    return "以色列王国时期用朴素未染羊毛长袍加外披，祭司用白色亚麻长袍配蓝色以弗得，草鞋";
  if (["JOB", "PSA", "PRO", "ECC", "SNG"].includes(book))
    return "古希伯来智慧文学时代用朴素未染长袍与外披，草鞋";
  if (["ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL"].includes(book))
    return "先知时代以色列用粗糙未染羊毛外袍，草鞋；亚述/巴比伦官员用条纹长袍";
  if (["MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"].includes(book))
    return "新约犹太乡村用褐色羊毛袍加肩披，罗马士兵用短甲配圆盾与头盔";
  return "古代近东用朴素羊毛袍，草鞋";
}

function pickPeople(book, ch, era) {
  const hints = {
    GEN: "亚当用黑发黑须青年，到创3章之后才是白发老人；夏娃用长黑发",
    EXO: "摩西用米甸中期条纹羊毛袍、拄牧杖；以色列人穿未染羊毛；埃及人穿白色亚麻",
    LEV: "亚伦与祭司用白色亚麻长袍加蓝色以弗得",
    NUM: "摩西拄杖，以色列人带帐棚与行旅",
    DEU: "摩西与以色列长老",
    JOS: "约书亚与以色列战士穿战袍",
    JDG: "士师以铁头战士为主",
    RUT: "拿俄米与路得用朴素粗麻衣",
    "1SA": "撒母耳以亚麻以弗得；扫罗与大卫用战士装束",
    "2SA": "大卫为战士与君王两态",
    "1KI": "所罗门与以色列宫廷",
    "2KI": "先知以利亚以利亚褂外袍",
    MAT: "耶稣用朴素褐色长袍；门徒用旅行袍；法利赛人用细长袍与头巾",
    MRK: "耶稣用朴素褐色长袍",
    LUK: "耶稣用朴素褐色长袍；牧羊人用粗麻衣",
    JHN: "耶稣用朴素褐色长袍",
    ACT: "保罗用旅行袍与背囊；罗马官长用装饰托加袍",
  };
  return hints[book] ?? "";
}

/* ---------- 调用模型 ---------- */
/* Claude 优先（订阅，claude -p --model sonnet）；限流/额度/未登录/出错/超时则回退本机千问。
   失败后 10 分钟内直接走千问，不再每章白等。ASK_CLAUDE_BIN 可指向别的可执行文件（测试回退用）。 */
const CLAUDE_BIN = process.env.ASK_CLAUDE_BIN || "claude";
let claudeOffUntil = 0;
function askClaude(prompt) {
  return new Promise((resolve, reject) => {
    const p = spawn(CLAUDE_BIN, ["-p", "--model", "sonnet", "--tools", "", "--system-prompt", SYS], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => { p.kill(); reject(new Error("超时")); }, 180000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) return reject(new Error(`exit ${code} ${(err || out).slice(0, 200)}`));
      if (/rate.?limit|usage limit|limit reached|not logged in|please run \/login|credit balance|overloaded/i.test(out.slice(0, 300)) && out.length < 400) return reject(new Error(out.slice(0, 200)));
      resolve(out);
    });
    p.stdin.on("error", () => {});
    p.stdin.end(FEWSHOT + "\n\n" + prompt);
  });
}

async function ask(prompt) {
  if (Date.now() >= claudeOffUntil) {
    try {
      const t = await askClaude(prompt);
      process.stderr.write("  [claude]\n");
      return t;
    } catch (e) {
      claudeOffUntil = Date.now() + 10 * 60 * 1000;
      process.stderr.write(`  Claude 失败，回退本机千问：${String(e.message).replace(/\s+/g, " ")}\n`);
    }
  }
  return askQwen(prompt);
}

async function askQwen(prompt) {
  const r = await fetch(OLLAMA, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      messages: [
        { role: "system", content: SYS },
        { role: "user", content: FEWSHOT + "\n\n" + prompt },
      ],
      options: { think: false, temperature: 0.45, num_ctx: 12288, num_predict: 1400 },
    }),
  });
  const j = await r.json();
  return j.message?.content ?? "";
}

function parseJson(text) {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b < 0) return null;
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    return null;
  }
}

/* ---------- 主循环 ---------- */
const t0 = Date.now();
let ok = 0;
let fail = 0;
let n = 0;

for (const r of todo) {
  n++;
  const label = `${ZH[r.book] ?? r.book} ${r.chapter}`;
  let parsed = null;
  for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
    try {
      const raw = await ask(buildPrompt(r));
      parsed = parseJson(raw);
      if (!parsed) process.stderr.write(`  [${label}] 第${attempt + 1}次解析失败，重试\n`);
    } catch (e) {
      process.stderr.write(`  [${label}] 调用失败：${e.message}\n`);
      await new Promise((s) => setTimeout(s, 1500));
    }
  }
  if (!parsed || !parsed.scene) {
    fail++;
    process.stderr.write(`✗ ${label} 失败\n`);
    continue;
  }
  const refs = extractRefs(r);
  appendFileSync(OUT, JSON.stringify({
    book: r.book,
    chapter: r.chapter,
    title: String(parsed.title ?? "").trim(),
    scene: String(parsed.scene).trim(),
    chk: String(parsed.chk ?? "").trim(),
    refs,
  }) + "\n");
  ok++;
  const el = ((Date.now() - t0) / 1000).toFixed(0);
  process.stdout.write(`✓ ${label} ${parsed.title} (${ok}/${todo.length}, ${el}s)\n`);
  if (n % 20 === 0) {
    const avg = (Date.now() - t0) / n / 1000;
    process.stdout.write(`  进度 ${n}/${todo.length}，平均 ${avg.toFixed(1)}s/章，预计剩余 ${((todo.length - n) * avg / 60).toFixed(0)} 分钟\n`);
  }
}

console.log(`\n完成：成功 ${ok} 章，失败 ${fail} 章，写入 ${OUT}`);

/* 写引用：从脉络里取节号范围（脉络每条都带「N:M · 小标题」），取覆盖面最广的那条；
   脉络节号与经文节号一致（合和本），所以直接用。 */
function extractRefs(r) {
  const zh = ZH[r.book] ?? r.book;
  const ranges = [];
  for (const line of r.lm.split("\n")) {
    const m = line.match(/\*\*(\d+):(\d+)\s*[–\-—]\s*(\d+)/);
    if (m) ranges.push([Number(m[1]), Number(m[3])]);
  }
  if (!ranges.length) {
    const vs = Object.keys(r.versesObj ?? {});
    return vs.length ? `${zh} ${vs[0]}:1-${vs[vs.length - 1]}` : zh;
  }
  // 取包含最多节的区间（那就是本章的主场景所在）
  ranges.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  const [a, b] = ranges[0];
  return `${zh} ${a}:${b}`;
}
