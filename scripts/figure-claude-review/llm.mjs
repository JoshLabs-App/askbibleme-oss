// 独立复核用的「调模型」：先 Claude，不可用（没装、额度/订阅到期、超时、空回复）就按顺序落到别的 CLI，并在 stderr 打告警，不静默停摆。
// 不降低审查标准：提示词、批次、判读解析一字不改，只换模型；回退到别家时每条记录带 via，汇总由调用方打印。
// 顺序可用环境变量 FIGURE_REVIEW_PROVIDERS 改（逗号分隔，如 "codex,gemini"）；Claude 2026-12-27 订阅到期。
import { spawn } from "node:child_process";
const TIMEOUT = Number(process.env.FIGURE_REVIEW_TIMEOUT_MS ?? 300000);
const PROVIDERS = {
  claude: { cmd: "claude", args: (m) => ["-p", "--model", m ?? "sonnet", "--tools", ""] },
  codebuddy: { cmd: "codebuddy", args: () => ["-p"] },
  codex: { cmd: "codex", args: () => ["exec", "--skip-git-repo-check", "-"] },
  // 本机模型：默认不在顺序里（质量低于 Claude，会降低审查标准），只有 FIGURE_REVIEW_PROVIDERS 明写 ollama 才用；模型名 FIGURE_REVIEW_OLLAMA_MODEL
  ollama: { cmd: "ollama", args: () => ["run", process.env.FIGURE_REVIEW_OLLAMA_MODEL ?? "qwen3:32b"] },
  gemini: { cmd: "gemini", args: () => ["--skip-trust", "-p", "按标准输入里的任务作答，只输出要求的格式"] },
};
const order = () => (process.env.FIGURE_REVIEW_PROVIDERS ?? "claude,codebuddy,codex,gemini").split(",").map((s) => s.trim()).filter((s) => PROVIDERS[s]);
const bad = new Map(); // 本进程内连续失败的提供方：失败 3 次后不再先试，省得每批都等超时
const run = (name, prompt, model) => new Promise((resolve) => {
  const p = spawn(PROVIDERS[name].cmd, PROVIDERS[name].args(model), { cwd: "/tmp", stdio: ["pipe", "pipe", "pipe"] });
  let out = "", done = false;
  const fin = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
  const t = setTimeout(() => { p.kill("SIGKILL"); fin(""); }, TIMEOUT);
  p.stdout.on("data", (d) => (out += d));
  p.on("close", (code) => fin(code === 0 && out.trim().length > 5 && !/usage limit|rate limit|subscription|not logged in|expired|Invalid API key/i.test(out.slice(0, 400)) ? out : ""));
  p.on("error", () => fin(""));
  p.stdin.on("error", () => {});
  p.stdin.end(prompt);
});
export const via = {};
/** 返回回复文本；全部提供方都失败返回 ""（调用方原有的「缺则重试一次」照常，最后会在汇总里显示缺多少，不会假装通过）。 */
export async function callModel(prompt, model) {
  const names = order();
  for (const name of names) {
    if ((bad.get(name) ?? 0) >= 3) continue;
    const o = await run(name, prompt, model);
    if (o) { bad.set(name, 0); via[name] = (via[name] ?? 0) + 1; if (name !== names[0]) console.error(`[复核告警] ${names[0]} 不可用，本批改由 ${name} 判读（审查标准不变，结果已计入 via）`); return o; }
    bad.set(name, (bad.get(name) ?? 0) + 1);
    console.error(`[复核告警] ${name} 本次无有效回复${bad.get(name) >= 3 ? "，连续 3 次失败，本进程不再先试" : ""}`);
  }
  console.error("[复核告警] 所有提供方都失败，本批缺判");
  return "";
}
