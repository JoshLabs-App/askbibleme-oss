#!/usr/bin/env node
// 神学总结（词典类）：逐位抓免费公版 Easton's Bible Dictionary（1897，公版）原文，
// 让一个无工具的 Claude 会话「只许原句照抄」选出有神学意义的句子并写中文说明，再由另一个新会话独立核「中文说明是否忠于原句」，
// 脚本再核「原句确在抓到的原文里」。三关都过才写入 /tmp/figure-theology-dict.json。无条目或无合格句子的人物一律不写。
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const lives = JSON.parse(readFileSync(join(root, "data/figure-lives.json"), "utf8")).lives;
const main = JSON.parse(readFileSync(join(root, "data/figure-main-people.json"), "utf8")).list;
const SLUG = "jacob david judah moses aaron saul solomon abraham joseph joshua benjamin jeremiah joab samuel hezekiah pharaoh isaac absalom jonathan jeroboam ahab - esau jehoshaphat elijah eleazar nebuchadnezzar balaam zedekiah abner elisha job asa mordecai gideon josiah laban jehu esther haman sarah rachel rehoboam balak zadok noah jesse samson merari abimelech jehoiakim ahaz sihon amaziah leah isaiah uzziah lot eli nun rebekah nathan ahasuerus kohath caleb abiathar ahaziah baasha joash gedaliah daniel jephthah zeruiah nebat jehoiada zerubbabel hazael baruch naomi boaz".split(" ");
const call = (prompt) => new Promise((res) => { const p = spawn("claude", ["-p", "--model", "sonnet", "--tools", ""], { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(o)); p.on("error", () => res("")); p.stdin.end(prompt); });
const fetchText = async (slug) => {
  let r = null;
  for (let i = 0; i < 4 && !r; i++) { try { r = await fetch(`https://www.biblestudytools.com/dictionaries/eastons-bible-dictionary/${slug}.html`, { headers: { "user-agent": "Mozilla/5.0" } }); } catch { await new Promise((x) => setTimeout(x, 2000)); } }
  if (!r || !r.ok) return null; let s = await r.text();
  s = s.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "\n").replace(/&#039;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
  const body = lines.filter((l) => l.length > 40).join(" ").replace(/\s+/g, " ");
  return body.length > 200 ? body : null;
};
const J = (t) => { const m = t.match(/\[[\s\S]*\]/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };
const out = existsSync("/tmp/figure-theology-dict.json") ? JSON.parse(readFileSync("/tmp/figure-theology-dict.json", "utf8")) : {};
const jobs = main.slice(0, 80).map((p, i) => ({ p, slug: SLUG[i] })).filter((j) => j.slug !== "-" && !out[j.p.id]);
let k = 0;
const worker = async () => { while (k < jobs.length) {
  const { p, slug } = jobs[k++];
  const live = lives.find((l) => l.id === p.id); const refs = (live?.paras ?? []).map((x) => x.refs[0]);
  const text = await fetchText(slug); if (!text) { out[p.id] = { skip: "无条目" }; console.log(p.nameZh, "无条目"); continue; }
  const pr = `下面是公版 Easton's Bible Dictionary 的条目「${slug}」原文（可能混有同名的几位人物）。我们要为人物「${p.nameZh}」（${p.kindZh || ""}）写神学总结。\n任务：只选出明确在说这位人物、并且有神学意义（如：在救恩历史中的角色、预表、约、被经文评价的品格、身份）的句子，最多 2 条；与神学无关的事迹（战功、家族关系、年代、纯叙事）一律不选。\n硬性要求：quote 必须是原文里**一字不改**照抄的一个完整句子（英文）；中文说明 zh 必须是该句的直译（逐句对应，句子里没有的词一个都不加，指代词也不要替换成具体人名之外的内容），只能转述该句已说的内容，不得添加原句没有的东西，不得用断语词（异端、唯一正确、必须相信）；zh 以「圣经词典（Easton）说明：」开头；scripture 从这个清单里选 1–2 条最能支持的和合本出处：${refs.join("、")}。\n如果没有合格的句子，返回 []。\n只输出 JSON 数组：[{"quote":"...","zh":"...","scripture":["创世记 12:1-4"]}]\n\n原文：\n${text.slice(0, 30000)}`;
  const picks = J(await call(pr)) ?? [];
  const good = [];
  for (const c of picks) {
    if (!c.quote || !text.replace(/\s+/g, " ").includes(c.quote.replace(/\s+/g, " ").trim())) { console.log(p.nameZh, "原句核不到，弃"); continue; }
    if (!c.scripture?.every((r) => refs.includes(r)) || !c.scripture?.length) { console.log(p.nameZh, "经文不在清单，弃"); continue; }
    const v = await call(`独立核对：下面英文原句与中文说明，中文是否完全忠于原句（没有添加、没有夸大、没有改变意思）？只答「是」或「否」。\n原句：${c.quote}\n中文：${c.zh}`);
    if (/^\s*是/.test(v)) good.push({ ...c, slug }); else console.log(p.nameZh, "中文说明不忠于原句，弃");
  }
  out[p.id] = { slug, conclusions: good };
  writeFileSync("/tmp/figure-theology-dict.json", JSON.stringify(out, null, 1));
  console.log(p.nameZh, good.length);
} };
await Promise.all(Array.from({ length: 4 }, worker));
