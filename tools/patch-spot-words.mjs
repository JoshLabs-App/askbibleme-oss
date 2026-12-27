#!/usr/bin/env node
/** 把抽查判错的词条改成结构化补丁并写回 words.json（独立 claude 会话出补丁，机器校验出处含词）。 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = path.join(ROOT, "data/spot-check");
const WF = path.join(ROOT, "data/word-notes/words.json");
const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "data/bible/uploads/cuv-simp.json"), "utf8")).books;
const verse = (r) => { const [b, c, v] = r.split("."); return bible[b]?.[c]?.[v] ?? ""; };
const res = JSON.parse(fs.readFileSync(path.join(D, "results-words.json"), "utf8"));
const AF = path.join(D, "applied-words.json");
const done = fs.existsSync(AF) ? JSON.parse(fs.readFileSync(AF, "utf8")) : {};
const W = JSON.parse(fs.readFileSync(WF, "utf8"));
const todo = Object.values(res).filter((r) => r.verdict !== "ok" && !done[r.key]);
const SYS = "你是读经App词条编辑，对照和合本经文改写词条卡。不用工具，只输出一个JSON对象。";
const hasTerm = (e, t) => e.match.some((m) => { try { return new RegExp(m).test(t); } catch { return t.includes(m); } });
const ask = (p) => new Promise((ok) => { const c = spawn("claude", ["-p", "--model", "opus", "--tools", "", "--system-prompt", SYS, "--no-session-persistence"], { stdio: ["pipe", "pipe", "pipe"] }); let o = ""; c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", () => {}); c.stdin.end(p); c.on("close", () => { try { ok(JSON.parse(o.match(/\{[\s\S]*\}/)[0])); } catch { ok(null); } }); });
let i = 0;
async function worker() {
  while (i < todo.length) {
    const r = todo[i++]; const e = W.entries.find((x) => x.id === r.key); if (!e) continue;
    const cand = [...new Set([...e.refs, ...(r.fixed?.match(/[1-3]?[A-Z]{2,3}\.\d+\.\d+/g) ?? [])])];
    const p = `词条卡现稿：\n${JSON.stringify({ term: e.term, era: e.era, gist: e.gist, modern: e.modern, conf: e.conf, refs: e.refs })}\n\n独立核查员的意见（类型${r.error_type}，判定${r.verdict}）：${r.issue}\n他的建议改法：${r.fixed ?? ""}\n\n出处经文（和合本）：\n${e.refs.map((x) => `${x} ${verse(x)}`).join("\n")}\n\n请改出新稿：gist（一句话）、modern（现代怎么理解），两者合计不超90字，白话，不编精确数字，没有文献依据的换算只写大概；经文没明写的推断要说明是推断；和合本与原文对不上处要交代。refs 只留经文里确实含该词且支持说法的节（格式 GEN.23.16）；conf 取 A/B/C（有争议或站不稳取C）；若词条无法改对，设 drop:true。输出 {"gist":"","modern":"","refs":[],"conf":"","drop":false}`;
    let n = null;
    for (let t = 0; t < 2 && !n; t++) { n = await ask(p); if (n && n.gist && n.modern && [...(n.gist + n.modern)].length > 110) n = null; }
    if (!n) { console.log("失败", r.key); continue; }
    const old = { gist: e.gist, modern: e.modern, refs: e.refs, conf: e.conf, status: e.status };
    if (n.drop) e.status = "dropped"; else {
      const refs = (n.refs ?? []).filter((x) => verse(x) && hasTerm(e, verse(x)));
      e.gist = n.gist; e.modern = n.modern; e.refs = refs.length ? refs : e.refs.filter((x) => hasTerm(e, verse(x)));
      if (r.verdict === "downgrade" || ["C"].includes(n.conf)) e.conf = "C";
      e.status = "spot-checked";
    }
    done[r.key] = { old, new: { gist: e.gist, modern: e.modern, refs: e.refs, conf: e.conf, status: e.status }, error_type: r.error_type, issue: r.issue };
    fs.writeFileSync(WF, JSON.stringify(W, null, 1)); fs.writeFileSync(AF, JSON.stringify(done, null, 1));
    console.log("改", r.key, i, "/", todo.length);
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
