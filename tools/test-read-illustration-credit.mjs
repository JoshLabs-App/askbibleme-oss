#!/usr/bin/env node
/**
 * 署名口径的变异测试：证明「生成图的署名只能是「示意图」」这条断言真能抓到回归。
 *
 * 三层：
 *   A. 规则层：拿真实条目改出 5 种坏写法，逐条必须被 creditViolations 抓到；
 *      没改坏的条目不许被误报。
 *   B. 端到端（生成器）：本地假上游喂给真的生成器脚本（tools/gen-read-illustrations.mjs），
 *      坏数据必须让它 **退出 1 且一个字节都没写盘**（先断言、后写盘）。
 *      同时跑一遍没变异的（正向对照），证明这套环境本身是通的 ——
 *      不然「失败」可能只是环境坏了，看不出断言有没有生效。
 *   C. 门禁层（机器反审）：tools/check-read-illustrations.mjs --strict 跑变异数据，
 *      必须报 WARN 且退出 1（run-ship.sh --strict 与 deploy-direct.sh --online 都调它）。
 *
 * 跑法：node tools/test-read-illustration-credit.mjs
 * 退出码：0 = 全部符合预期；1 = 有不符预期。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { creditViolations, normalizeCredit, CREDIT_GENERIC } from "./read-illustration-credit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
/** 记一条检查结果 */
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "通过" : "不符"}｜${name}${detail ? `｜${detail}` : ""}`);
}

/* ── A. 规则层 ── */
const published = JSON.parse(readFileSync(join(ROOT, "data/read-illustrations.json"), "utf8"));
const placesDoc = JSON.parse(readFileSync(join(ROOT, "data/read-illustration-places.json"), "utf8"));
const extraDoc = JSON.parse(readFileSync(join(ROOT, "data/read-illustrations-extra.json"), "utf8"));

const publishedBad = creditViolations(Object.entries(published.items ?? {}));
const placesBad = creditViolations(Object.entries(placesDoc));
const extraBad = creditViolations((extraDoc.items ?? []).map((e) => [e.id, e]));
check(
  "现行数据 0 违规（已发布插图索引）",
  publishedBad.length === 0,
  publishedBad.length ? publishedBad.map((b) => `${b.id}: ${b.msg}`).join("；") : `${Object.keys(published.items ?? {}).length} 条`,
);
check(
  "现行数据 0 违规（地点卡片）",
  placesBad.length === 0,
  placesBad.length ? placesBad.map((b) => `${b.id}: ${b.msg}`).join("；") : `${Object.keys(placesDoc).length} 条`,
);
check(
  "现行数据 0 违规（流水线补图）",
  extraBad.length === 0,
  extraBad.length ? extraBad.map((b) => `${b.id}: ${b.msg}`).join("；") : `${(extraDoc.items ?? []).length} 条`,
);

/* 归一：上游出现过的措辞都收成一种 —— 这是「第一道防线」，断言是第二道 */
for (const raw of ["AI 生成", "生成示意图", "生成的示意图", "AI", "AI生成"]) {
  check(`归一「${raw}」→「${CREDIT_GENERIC}」`, normalizeCredit(raw) === CREDIT_GENERIC, `实为「${normalizeCredit(raw)}」`);
}
/* 归一不认识的新措辞要原样透传（不然断言就没有第二道防线可守） */
check("归一不认识的新措辞原样透传", normalizeCredit("AI 绘制的水彩复原图") === "AI 绘制的水彩复原图");

/* 真实条目当样本（形状照抄真实数据，不另造结构） */
const realGen = Object.entries(published.items ?? {}).find(([, it]) => it.gen && it.credit === CREDIT_GENERIC);
const realPhoto = Object.entries(published.items ?? {}).find(([, it]) => !it.gen && it.credit);
if (!realGen) {
  check("找得到真实生成图样本", false, "published.items 里没有 gen 条目");
} else {
  const [genId, genIt] = realGen;
  const mutations = [
    ["生成图署名改成「AI 生成」", { ...genIt, credit: "AI 生成" }],
    ["生成图署名改成「生成的示意图」", { ...genIt, credit: "生成的示意图" }],
    ["生成图署名改成归一不认识的新措辞", { ...genIt, credit: "AI 绘制的水彩复原图" }],
    ["生成图删掉署名", { ...genIt, credit: undefined }],
    ["非生成图署名写成「ChatGPT · 公有领域」", { ...genIt, gen: false, credit: "ChatGPT · 公有领域" }],
    ["非生成图却写着「生成的示意图」", { ...genIt, gen: false, credit: "生成的示意图" }],
  ];
  for (const [name, mutated] of mutations) {
    const bad = creditViolations([[genId, mutated]]);
    check(`规则层变异被抓到：${name}`, bad.length === 1 && bad[0].id === genId, bad.length ? bad[0].msg : "没抓到（断言失效）");
  }
  check("未变异的真实生成图条目不误报", creditViolations([[genId, genIt]]).length === 0);
  if (realPhoto) {
    const [photoId, photoIt] = realPhoto;
    check("未变异的真实照片条目不误报", creditViolations([[photoId, photoIt]]).length === 0, photoIt.credit);
  }
}

/* ── B / C. 端到端：真生成器 + 假上游 ── */
/**
 * 假上游：只给生成器要的几条路径。上游的横幅图署名在这里注入，
 * 模拟「上游又换了措辞」——这是断言真正要防的事。
 * 人物条目按仓库里的博物馆人物名单给齐（生成器会把人物库的名字对到经文，
 * 少给会在别处炸掉，看不出断言有没有生效）。
 */
const MUSEUM_PEOPLE = [
  ...readFileSync(join(ROOT, "lib/explore/figure-museum.ts"), "utf8").split("MUSEUM_FIGURE_SLUG")[1].split("};")[0].matchAll(/([a-z_]+): "([^"]+)"/g),
].map((m) => m[1]);

function fakeUpstream(banner) {
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    let body = {};
    if (path.endsWith("/archaeology/index.json")) body = { cities: [], totalCards: 0 };
    else if (path.endsWith("/archaeology/home.json")) body = { scenes: [{ id: "probe_scene", nameZh: "测试场景", placeZh: "耶路撒冷", verse: "创 1:1", ref: "创 1:1" }] };
    else if (path.endsWith("/archaeology/people.json")) body = { people: MUSEUM_PEOPLE.map((id) => ({ id, nameZh: id, keys: [], cards: [] })) };
    else if (path.endsWith("bible-landmarks-encyclopedia.json")) body = { landmarks: [{ id: "probe_scene", zh: "测试地点", lon: 35.2, lat: 31.7, region: "犹大", modernRef: "今耶路撒冷", certainty: "archaeological", certaintyNote: "", geography: "", keyEvents: [], keyPersons: [], banner }] };
    else if (path.endsWith("journey-transitions.json")) body = { entries: [] };
    else if (path.endsWith("/route-shots/index.json")) body = { chapters: {} };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

/* 临时仓库：只拷生成器要读的那些文件，其余不给 */
const TMP = join(ROOT, "..", ".tmp-credit-mutation");
const OUTPUTS = ["data/read-illustrations.json", "data/read-illustration-places.json", "data/read-illustration-people.json", "data/read-illustration-routes.json"];
function prepareRepo(extraItems) {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(join(TMP, "tools"), { recursive: true });
  mkdirSync(join(TMP, "data", "bible", "uploads"), { recursive: true });
  mkdirSync(join(TMP, "lib", "explore"), { recursive: true });
  for (const f of ["tools/gen-read-illustrations.mjs", "tools/read-illustration-credit.mjs", "tools/read-illustration-places.mjs"]) {
    cpSync(join(ROOT, f), join(TMP, f));
  }
  for (const f of ["data/read-illustrations-review.json", "data/legacy-figure-preview.json", "data/bible/uploads/cuv-simp.json", "lib/explore/figure-museum.ts", "data/read-illustrations-detail.json", "data/figure-name-map.json", "data/figure-name-map-review.json", "data/figure-adjudication.json", "data/figure-adjudication-claude.json", "data/figure-lives-public.json", "data/figure-ext-public.json"]) {
    cpSync(join(ROOT, f), join(TMP, f));
  }
  writeFileSync(join(TMP, "data/read-illustrations-extra.json"), JSON.stringify({ items: extraItems }));
  /* 输出文件先放哨兵：断言失败时它们必须一字不差 */
  for (const f of OUTPUTS) writeFileSync(join(TMP, f), "SENTINEL\n");
}
/** 输出文件一个字节都没被动 */
function outputsUntouched() {
  return OUTPUTS.every((f) => readFileSync(join(TMP, f), "utf8") === "SENTINEL\n");
}

/**
 * 跑一个子进程并等它结束。
 * 用异步 spawn 而不是 spawnSync —— 假上游的服务跟子进程在同一台机上，
 * spawnSync 会堵死本进程的事件循环，服务响应发不出去，子进程就一直重试。
 */
function runNode(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const timer = setTimeout(() => child.kill("SIGKILL"), 90000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
  });
}

const realExtra = extraDoc.items ?? [];
const extraGen = realExtra.find((e) => e.gen);
const extraPhoto = realExtra.find((e) => !e.gen);
if (!extraGen || !extraPhoto) {
  check("找得到真实 extra 样本", false);
} else {
  /* 上游横幅图的四种写法：
     1) 正常的生成图（署名「示意图」）—— 正向对照
     2) 归一认识的老措辞（生成的示意图）—— 应被归一成「示意图」，不该报错
     3) 归一不认识的新措辞 —— 断言的第二道防线要抓住它
     4) 不是生成图却写着「生成的示意图」—— 界面会显示成「照片 示意图」，要抓住 */
  const banners = {
    ok: { generated: true, provenance: "recorded", basisZh: "按文字描述生成的水彩复原图，没有参考照片。", creditZh: "示意图" },
    known: { generated: true, provenance: "recorded", basisZh: "按文字描述生成的水彩复原图，没有参考照片。", creditZh: "生成的示意图" },
    unknown: { generated: true, provenance: "recorded", basisZh: "按文字描述生成的水彩复原图，没有参考照片。", creditZh: "AI 绘制的水彩复原图" },
    contradictory: { generated: false, provenance: "recorded", creditZh: "生成的示意图" },
  };

  for (const [bannerKey, banner] of Object.entries(banners)) {
    const { server, port } = await fakeUpstream(banner);
    const origin = `http://127.0.0.1:${port}`;
    const run = async (extraItems) => {
      prepareRepo(extraItems);
      return runNode([join(TMP, "tools/gen-read-illustrations.mjs")], { KD_ORIGIN: origin });
    };

    const good = await run([{ ...extraGen, id: "probe_gen" }, { ...extraPhoto, id: "probe_photo" }]);
    if (bannerKey === "ok") {
      check("端到端正向对照：未变异的补图跑通（退出 0）", good.code === 0, `退出 ${good.code}｜${good.out.split("\n").filter(Boolean).slice(-2).join(" / ")}`);
      check("端到端正向对照：跑通后确实写了盘", !outputsUntouched());
    } else if (bannerKey === "known") {
      check("端到端：上游老措辞被归一成「示意图」，不报错（退出 0）", good.code === 0, `退出 ${good.code}｜${good.out.split("\n").filter(Boolean).slice(-2).join(" / ")}`);
      const written = JSON.parse(readFileSync(join(TMP, "data/read-illustrations.json"), "utf8"));
      const scene = Object.values(written.items ?? {}).find((it) => it.title === "测试场景");
      check("端到端：上游老措辞归一后写盘是「示意图」", scene?.credit === CREDIT_GENERIC, `写盘为「${scene?.credit}」`);
    } else {
      check(`端到端：上游新措辞（${banner.creditZh}）必须让生成器退出 1`, good.code === 1, `退出 ${good.code}｜${good.out.split("\n").filter(Boolean).slice(0, 2).join(" / ")}`);
      check(`端到端：上游新措辞（${banner.creditZh}）一个字节都没写盘`, outputsUntouched());
    }
    server.close();
  }

  /* 补图（extra.json）层的三种变异：上游保持正常（banner 署名就是「示意图」），
     这样报错必然来自补图条目本身，不会被上游的坏措辞盖住。 */
  {
    const { server, port } = await fakeUpstream(banners.ok);
    const origin = `http://127.0.0.1:${port}`;
    const run = async (extraItems) => {
      prepareRepo(extraItems);
      return runNode([join(TMP, "tools/gen-read-illustrations.mjs")], { KD_ORIGIN: origin });
    };
    const badExtras = [
      ["补图生成图署名改成归一不认识的新措辞", { ...extraGen, id: "bad_gen_1", credit: "AI 绘制的水彩复原图" }, "bad_gen_1"],
      ["补图生成图删掉署名", { ...extraGen, id: "bad_gen_2", credit: undefined }, "bad_gen_2"],
      ["补图非生成图署名写成「ChatGPT · 公有领域」", { ...extraPhoto, id: "bad_photo_1", credit: "ChatGPT · 公有领域" }, "bad_photo_1"],
    ];
    for (const [name, item, id] of badExtras) {
      const r = await run([item]);
      check(`端到端：${name} → 退出 1`, r.code === 1 && r.out.includes(id), `退出 ${r.code}｜${r.out.split("\n").filter((l) => l.includes("署名口径不对") || l.includes(id)).slice(0, 2).join(" / ")}`);
      check(`端到端：${name} → 一个字节都没写盘`, outputsUntouched());
    }
    server.close();
  }

  /* ── C. 门禁层：机器反审脚本必须报 WARN 且退出 1 ── */
  const gateDir = join(TMP, "gate");
  mkdirSync(gateDir, { recursive: true });
  const extraBadFile = join(gateDir, "extra-bad.json");
  const extraBad = structuredClone(extraDoc);
  const victim = extraBad.items.find((e) => e.gen) ?? extraBad.items[0];
  victim.credit = "AI 绘制的水彩复原图";
  writeFileSync(extraBadFile, JSON.stringify(extraBad));
  const gate1 = await runNode([join(ROOT, "tools/check-read-illustrations.mjs"), "--strict", "--data", extraBadFile]);
  check("门禁层：补图署名坏了 → 机器反审报 WARN 且退出 1", gate1.code === 1 && gate1.out.includes("署名口径不对"), `退出 ${gate1.code}｜${gate1.out.split("\n").filter((l) => l.includes("署名口径")).slice(0, 1).join("")}`);

  const pubBadFile = join(gateDir, "published-bad.json");
  const pubBad = structuredClone(published);
  const pubVictim = Object.entries(pubBad.items).find(([, it]) => it.gen);
  pubVictim[1].credit = "AI 绘制的水彩复原图";
  writeFileSync(pubBadFile, JSON.stringify(pubBad));
  const gate2 = await runNode([join(ROOT, "tools/check-read-illustrations.mjs"), "--strict", "--credit-files", pubBadFile]);
  check("门禁层：已发布数据署名坏了 → 机器反审报 WARN 且退出 1", gate2.code === 1 && gate2.out.includes("署名口径不对"), `退出 ${gate2.code}｜${gate2.out.split("\n").filter((l) => l.includes("署名口径")).slice(0, 1).join("")}`);

  const gateOk = await runNode([join(ROOT, "tools/check-read-illustrations.mjs"), "--strict"]);
  check("门禁层：现行数据 → 机器反审退出 0", gateOk.code === 0, `退出 ${gateOk.code}｜${gateOk.out.split("\n").filter(Boolean).slice(-1).join("")}`);
}

rmSync(TMP, { recursive: true, force: true });

/* ── 汇总 ── */
const failed = results.filter((r) => !r.pass);
console.log("");
console.log(failed.length ? `${failed.length} / ${results.length} 项不符预期，退出 1。` : `${results.length} 项全部符合预期。`);
process.exit(failed.length ? 1 : 0);
