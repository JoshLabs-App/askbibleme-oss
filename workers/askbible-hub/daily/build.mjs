// 按 passages.mjs 到五个站核对每一条，全对才写 src/daily-data.js。node workers/askbible-hub/daily/build.mjs
import { writeFileSync } from "node:fs";
import * as OpenCC from "opencc-js";
import { PASSAGES, SCENES } from "./passages.mjs";
const BOOK = { GEN: ["创世记", "Genesis"], RUT: ["路得记", "Ruth"], JON: ["约拿书", "Jonah"], DAN: ["但以理书", "Daniel"], MAT: ["马太福音", "Matthew"], MRK: ["马可福音", "Mark"], LUK: ["路加福音", "Luke"], JHN: ["约翰福音", "John"], ACT: ["使徒行传", "Acts"], REV: ["启示录", "Revelation"] };
const t2s = OpenCC.Converter({ from: "t", to: "cn" });
const s2t = OpenCC.Converter({ from: "cn", to: "tw" });
const cache = new Map();
const get = (url, kind = "json", init) => {
  const k = url + (init?.body ?? "");
  if (!cache.has(k)) cache.set(k, (async () => {
    for (let i = 0; ; i++) try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r[kind]();
    } catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  })());
  return cache.get(k);
};
const song = async (songId) => {
  const t = await get("https://tovcore.com/api/mcp", "text", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_song_detail", arguments: { songId } } }) });
  const d = JSON.parse(JSON.parse(t.slice(t.indexOf("{"))).result.content[0].text);
  const s = d.song ?? d;
  if (!s.title || !(s.score >= 8)) throw new Error(`诗歌 ${songId} 查不到或低于 8 分：${JSON.stringify(d).slice(0, 200)}`);
  await get(`https://tovcore.com/song/${songId}/`, "text");
  return s;
};
const errors = [], out = [];
const catalog = await get("https://td.askbible.me/data/v2/catalog-zh.json");
const lessons = new Map(catalog.books.flatMap((b) => (b.series ?? []).flatMap((s) => s.lessons)).map((l) => [l.short, l]));
for (const p of PASSAGES) try {
  const [b, cv] = p.ref.split(" "), [c, v] = cv.split(":").map(Number);
  const verse = async (tr) => { const x = (await get(`https://askbible.me/scripture/${tr}/${b}.json`)).c[c][v - 1]; return typeof x === "string" ? x : x.t; };
  const [hans, hant, kjv] = await Promise.all(["cuv-simp", "cuv-trad", "kjv"].map(verse));
  if (!hans.includes(p.zh)) errors.push(`${p.ref} 和合本对不上：${hans}`);
  if (!kjv.includes(p.en)) errors.push(`${p.ref} KJV 对不上：${kjv}`);
  // 繁体取和合本繁体版的同一段（按字数对齐），避免机器转换转错经文
  const at = hans.indexOf(p.zh), tw = hant.length === hans.length ? hant.slice(at, at + p.zh.length) : s2t(p.zh);
  const quiz = await get(`https://cd.askbible.me/data/lessons/${b}/${c}.json`, "text");
  if (!JSON.parse(quiz) || !quiz.includes(JSON.stringify(p.cd).slice(1, -1))) errors.push(`${p.ref} 查经题对不上：${p.cd}`);
  const l = lessons.get(p.td[0]);
  if (!l) throw new Error(`听到没有 ${p.td[0]}`);
  const beats = await get(`https://kd.askbible.me/beats/${b.toLowerCase()}/${c}.md`, "text");
  const kd = beats.match(/canonicalUrl: (\S+)/)[1] + `&verse=${v}`;
  const sg = await song(p.sg), sgEn = p.sgEn ? await song(p.sgEn) : null;
  const end = (s) => { const x = s.replace(/[，；、]$/, ""); return x.split("「").length > x.split("」").length ? `${x}」` : x; };
  const name = (s) => s.replace(/（\d+）$/, "").replace(/^Ruth&Boaz/, "");
  const zh = {
    verse: end(p.zh), ref: `${BOOK[b][0]} ${cv}`, place: p.place[0],
    td: [t2s(p.td[1] ?? l.title), `${t2s(l.speakerName ?? l.teacherName).replace(/（.*）/, "")}，${l.edition === "中文原声" ? "中文原声" : "中文配音"}`],
    cd: [p.cd, `${BOOK[b][0]}第 ${c} 章，小组查经`], sg: [name(sg.title), sg.artist, sg.score.toFixed(1)],
  };
  const tw1 = (x) => (Array.isArray(x) ? x.map(tw1) : typeof x === "string" ? s2t(x) : x);
  out.push({
    id: `${b}-${c}-${v}`.toLowerCase(), bg: p.bg, scene: SCENES[p.ref] ?? 0,
    url: { xd: `https://xd.askbible.me/web/read/${b}/${c}`, td: `https://td.askbible.me/${p.td[0]}`, cd: `https://cd.askbible.me/study/${b.toLowerCase()}/${c}`, kd, sg: `https://tovcore.com/song/${p.sg}/`, sgEn: p.sgEn && `https://tovcore.com/song/${p.sgEn}/` },
    "zh-CN": zh,
    "zh-TW": { ...Object.fromEntries(Object.entries(zh).map(([k, x]) => [k, tw1(x)])), verse: end(tw) },
    en: { verse: p.en.replace(/[,;:]$/, ""), ref: `${BOOK[b][1]} ${cv} (KJV)`, place: p.place[1], sg: sgEn && [sgEn.title, sgEn.artistEn ?? sgEn.artist, sgEn.score.toFixed(1)] },
  });
} catch (e) { errors.push(`${p.ref} ${e.message}`); }
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
writeFileSync(new URL("../src/daily-data.js", import.meta.url), `// 由 daily/build.mjs 生成，不手改\nexport const DAILY = [\n${out.map((o) => `  ${JSON.stringify(o)},\n`).join("")}];\n`);
console.log(`${out.length} 段全部核对通过`);
for (const o of out) console.log(o.id, "|", o["zh-CN"].td.join(" / "), "|", o["zh-CN"].sg.join(" / "), "|", o["zh-TW"].verse);
