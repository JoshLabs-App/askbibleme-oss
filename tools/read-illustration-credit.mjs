/**
 * 读经插图的署名口径（唯一真源）：用户可见处不出现「AI」字样（JOSHUA 2026-12-21）。
 * 生成图一律写「示意图」，真实照片写「作者 · 授权」。
 *
 * 为什么单独一份：上游的措辞变过好几轮 —— 「AI 生成」→「生成示意图」→「生成的示意图」
 * （kd 2026-12-22 改成最后一种）。归一正则只认其中一种时，别的一种就会原样透传，
 * 数据里就长出第二个口径（实测：上游 137 张地点横幅图是「生成的示意图」，
 * 而流水线出的 986 条是「示意图」）。所以：措辞全列，归一收成一种，
 * 生成脚本与机器反审都从这里取，别各写一遍。
 */

/** 生成图唯一的署名写法 */
export const CREDIT_GENERIC = "示意图";

/** 上游出现过的各种「这是生成图」的措辞，全收成「示意图」 */
const GENERIC_CREDIT_RE = /AI\s*生成|生成(?:的)?\s*示意图|^\s*AI\s*$/i;

/** 作者栏里写着出图工具的，其实不是照片，是出图工具画/生成的 */
export const GENERATOR_AUTHOR = /ChatGPT|Gemini|DALL|Midjourney|AI\s*生成/i;

/** 归一：生成图的署名一律收成「示意图」，真实照片的作者署名照旧 */
export const normalizeCredit = (credit) =>
  !credit || typeof credit !== "string" ? credit
    : GENERIC_CREDIT_RE.test(credit) ? CREDIT_GENERIC
    : credit;

/** 依据说明同样不出现「生成」字样，改成「绘制」 */
export const normalizeBasis = (basis) =>
  !basis || typeof basis !== "string" ? basis : basis.replace(/描述生成/g, "描述绘制").replace(/AI\s*生成/g, "绘制");

/**
 * 查一批条目的署名口径是否统一。返回问题清单（空数组 = 没问题）。
 * 三条规则：
 *   1. 生成图（gen:true）的署名必须正好是「示意图」——别的写法就是第二个口径。
 *   2. 非生成图的署名里不许出现出图工具名（作者栏是「ChatGPT · 公有领域」这种就是漏网的）。
 *   3. 非生成图却写着「这是生成图」的署名 —— 界面会显示成「照片 生成的示意图」，自相矛盾。
 * @param {Iterable<[string, {gen?: boolean, credit?: string}]>} entries
 * @returns {{id: string, msg: string}[]}
 */
export function creditViolations(entries) {
  const out = [];
  for (const [id, it] of entries) {
    if (!it) continue;
    if (it.gen) {
      if (it.credit !== CREDIT_GENERIC) {
        out.push({ id, msg: `生成图的署名是「${it.credit ?? "（空）"}」，只能是「${CREDIT_GENERIC}」` });
      }
      continue;
    }
    const credit = String(it.credit ?? "");
    const author = credit.split(" · ")[0].trim();
    if (author && GENERATOR_AUTHOR.test(author)) {
      out.push({ id, msg: `不是生成图，署名里却有出图工具「${author}」` });
      continue;
    }
    if (credit === CREDIT_GENERIC || GENERIC_CREDIT_RE.test(credit)) {
      out.push({ id, msg: `不是生成图，署名却写「${credit}」（界面会显示成「照片 ${credit}」）` });
    }
  }
  return out;
}
