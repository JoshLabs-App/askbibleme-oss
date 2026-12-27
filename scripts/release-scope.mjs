// 这次发布要不要测速（D-553，JOSHUA 2026-12-24「改规则，现在就发」）：
// 拿「线上正在跑的提交」和「要发布的提交」逐个文件比，全部只改了文字 → 不测速；其余一律照旧测速。
// 只管测速这一项，体积、版面、阅读、流程、测试、发布后核对都不归它管。
//
// 判定不收任何人工开关：只看两份代码的差别。读不到线上版本、比不出来、脚本自己出错，都算「要测速」。
// 用法：
//   node scripts/release-scope.mjs --repo <仓库> --sha <要发布的提交>   （deploy-direct.sh 用）
//   npm run ship:scope                                                  （发布前先看这次走哪条路）
// 退出码：0 = 只改了文字，可以不测速；其它任何值 = 要测速。
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ---------- 允许的文件（不在表里 = 要测速） ----------
/** 不进产品的文字：说明文档、章前背景与全书导读的底稿。增删改都行。 */
const NOT_SHIPPED = [/^docs\/.+\.md$/, /^[^/]+\.md$/, /^data\/chapter-context\/(chapters\/\w+\.txt|intros\/\w+\.json)$/];
/** 只装文字的数据，可以加一条、减一条。 */
const TEXT_ENTRIES = new Set(['lib/explore/release-notes.json', 'data/read-chapter-context.json', 'data/read-book-intros.json']);
/** 装着文字、也装着编号 / 出处的数据：只许改已有的中英文句子，结构、编号、条数一个都不能动。 */
const TEXT_IN_PLACE = new Set([
  'data/prayers/how-to-pray.json', 'data/prayers/prayer-pack.json', 'data/prayers/prayers.json', 'data/prayers/themes.json',
  'data/figure-lives.json', 'data/figure-lives-public.json', 'data/figure-ext-lives.json', 'data/figure-ext-public.json', 'data/figure-theology.json',
  'data/word-notes/words.json', 'data/read-word-note-cards.json',
]);
/** 代码文件：去掉显示给人看的文字和注释以后，必须一个符号都不差。 */
const CODE = /^(app|components|lib|kernel\/src|workers\/askbible-edge\/src)\/.+\.(ts|tsx|js|mjs)$/;
/** 经文出处 ref("EXO", 3, 1, 15) 只有这里当成文字的一部分。 */
const CITATIONS = /^lib\/bible\/book-guide\//;
/** 产品里净增的文字总量上限：约 8KB 压缩后，4G 上几十毫秒；再多就可能拖慢，照旧测速。 */
export const MAX_GROWTH_BYTES = 20 * 1024;

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const LINK_OR_FILE = /:\/\/|url\(|\.(webp|png|jpe?g|gif|svg|avif|mp[34]|m4a|webm|json|m?js|css|woff2?|html?)\b/i;
const plain = (s) => !LINK_OR_FILE.test(s) && !/[<>]/.test(s);

// ---------- 数据文件 ----------
function jsonWords(a, b, key, path) {
  if (typeof a === 'string' && typeof b === 'string') {
    if (a === b) return null;
    const words = (CJK.test(a) && CJK.test(b)) || (/^en$|En$/.test(key) && /[A-Za-z]{2}/.test(a) && /[A-Za-z]{2}/.test(b));
    return words && plain(a) && plain(b) ? null : `${path} 不是单纯的文字`;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b ? null : `${path} 的值变了`;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (Array.isArray(a) !== Array.isArray(b) || ka.join('\n') !== kb.join('\n')) return `${path || '最外层'} 的结构或条数变了`;
  for (const k of ka) {
    const bad = jsonWords(a[k], b[k], Array.isArray(a) ? key : k, `${path}.${k}`);
    if (bad) return bad;
  }
  return null;
}
function jsonStrings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.push(k); jsonStrings(x, out); }
  return out;
}

// ---------- 代码文件 ----------
/** 显示文字用的取词函数（中英两份、简转繁、页面标题） */
const COPY_FNS = new Set(['tx', 'zh', 'zhText', 'pick', 'pickCopy', 'pickGuideCopy', 'pickPsalmCopy', 'pickPlanCopy', 'toZhTwText', 'sitePageTitle']);
const TEXT_ATTRS = new Set(['title', 'alt', 'placeholder', 'label', 'subtitle', 'description']);
const NOT_TEXT_PROPS = /^(className|class|id|key|href|src|url|path|style|font|fontFamily|background|backgroundImage|content|type|kind)$/;
/** 会影响打包结果的注释，改了不算文字改动 */
const MAGIC_COMMENT = /@ts-\w+|@vite\S*|@jsx\w*|[@#]__\w+__|webpack\w+|sourceMappingURL|\/\/\/\s*<|@(license|preserve)\b/g;

/** 两份代码去掉显示文字和注释后是否一样；一样返回 null，不一样返回原因。 */
export function codeWords(ts, path, before, after) {
  const K = ts.SyntaxKind;
  const parse = (src) => ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true, /\.tsx$/.test(path) ? ts.ScriptKind.TSX : /\.ts$/.test(path) ? ts.ScriptKind.TS : ts.ScriptKind.JS);
  const A = parse(before), B = parse(after);
  if (A.parseDiagnostics?.length || B.parseDiagnostics?.length) return '语法读不懂';
  const at = (node) => `第 ${B.getLineAndCharacterOfPosition(node.getStart(B)).line + 1} 行`;

  const LITERAL = new Set([K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail]);
  const nameOf = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : '');
  const isCopyCall = (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && COPY_FNS.has(n.expression.text);
  const inRawTag = (n) => ts.isJsxElement(n) && /^(style|script)$/i.test(n.openingElement.tagName.getText());
  const hasCjk = (n) => (LITERAL.has(n.kind) && CJK.test(n.text)) || !!ts.forEachChild(n, (c) => hasCjk(c) || undefined);

  /** 这个字符串是不是直接显示给人看的（只认得出来的几种写法，其余都不算） */
  function shown(node) {
    let n = node;
    for (let p = n.parent; p; n = p, p = p.parent) {
      if (ts.isTemplateSpan(p) || ts.isTemplateExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isArrayLiteralExpression(p)) continue;
      if (ts.isConditionalExpression(p) && p.condition !== n) continue;
      if (ts.isPropertyAssignment(p)) return p.initializer === n && nameOf(p) !== '' && !NOT_TEXT_PROPS.test(nameOf(p));
      if (ts.isJsxAttribute(p)) return TEXT_ATTRS.has(p.name.getText());
      if (ts.isJsxExpression(p)) { if (ts.isJsxAttribute(p.parent)) continue; return !inRawTag(p.parent); }
      if (ts.isCallExpression(p)) return isCopyCall(p) && p.arguments.includes(n);
      return false;
    }
    return false;
  }
  /** 英文字符串要有中文对照在旁边，才认它是显示文字而不是内部名字 */
  function englishOfPair(node) {
    let n = node;
    while (n.parent && (ts.isParenthesizedExpression(n.parent) || ts.isTemplateSpan(n.parent) || ts.isTemplateExpression(n.parent))) n = n.parent;
    const p = n.parent;
    if (ts.isPropertyAssignment(p)) return /^en$|En$/.test(nameOf(p));
    if (ts.isConditionalExpression(p)) return hasCjk(p.whenTrue === n ? p.whenFalse : p.whenTrue);
    return isCopyCall(p) && p.arguments.some((x) => x !== n && hasCjk(x));
  }
  function wordsOnly(a, b) {
    const [s, t] = [a.text, b.text];
    if (![s, t].every((x) => plain(x) && !/[{}]/.test(x)) || !shown(a) || !shown(b)) return false;
    if (CJK.test(s) && CJK.test(t)) return true;
    return [s, t].every((x) => /[A-Za-z]{2}/.test(x)) && englishOfPair(a) && englishOfPair(b);
  }
  const isRef = (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'ref' && n.arguments.length > 1
    && n.arguments.every((x, i) => (i ? ts.isNumericLiteral(x) : ts.isStringLiteral(x) && /^[1-3]?[A-Z]{2,3}$/.test(x.text)));
  const isRefs = (n) => ts.isArrayLiteralExpression(n) && ts.isPropertyAssignment(n.parent) && nameOf(n.parent) === 'refs' && n.elements.length > 0 && n.elements.every(isRef);

  const kids = (n, sf) => n.getChildren(sf).filter((c) => c.kind < K.FirstJSDocNode || c.kind > K.LastJSDocNode);
  const magic = (n, sf) => (n.kind === K.JsxText ? '' : (sf.text.slice(n.pos, n.getStart(sf)).match(MAGIC_COMMENT) ?? []).join());
  function diff(a, b) {
    if (a.kind !== b.kind) return `${at(b)}代码变了`;
    if (CITATIONS.test(path) && ((isRef(a) && isRef(b)) || (isRefs(a) && isRefs(b)))) return null;
    const ca = kids(a, A), cb = kids(b, B);
    if (ca.length !== cb.length) return `${at(b)}代码变了`;
    if (!ca.length) {
      if (magic(a, A) !== magic(b, B)) return `${at(b)}有影响打包的注释变了`;
      if (a.getText(A) === b.getText(B)) return null;
      if (a.kind === K.JsxText) return a.text.trim() && b.text.trim() && plain(a.text) && plain(b.text) && !inRawTag(a.parent) ? null : a.text.trim() === b.text.trim() ? null : `${at(b)}代码变了`;
      if (LITERAL.has(a.kind) && (a.text === b.text || wordsOnly(a, b))) return null;
      return `${at(b)}代码变了`;
    }
    for (let i = 0; i < ca.length; i++) { const bad = diff(ca[i], cb[i]); if (bad) return bad; }
    return null;
  }
  return diff(A, B);
}

// ---------- 逐个文件判 ----------
/**
 * @param {{status:string, oldMode:string, newMode:string, path:string}[]} changes
 * @param {(side:'old'|'new', path:string)=>string} read
 */
export function judge(changes, read, ts) {
  if (!changes.length) return { textOnly: false, why: '和线上比没有文件改动，按老规矩测速' };
  let growth = 0;
  for (const { status, oldMode, newMode, path } of changes) {
    const no = (why) => ({ textOnly: false, why: `${path}：${why}` });
    const modes = [oldMode, newMode].filter((m) => m !== '000000');
    if (modes.some((m) => m !== '100644') && !(modes.length === 2 && modes[0] === '100755' && modes[1] === '100755')) return no('文件类型或权限变了');
    if (NOT_SHIPPED.some((re) => re.test(path)) && /^[AMD]$/.test(status)) continue;
    const isJson = TEXT_ENTRIES.has(path) || TEXT_IN_PLACE.has(path);
    if (!isJson && !CODE.test(path)) return no('不是文字文件');
    if (status !== 'M') return no('文件是新增或删除的');
    const before = read('old', path), after = read('new', path);
    if (isJson) {
      let a, b;
      try { a = JSON.parse(before); b = JSON.parse(after); } catch { return no('数据读不懂'); }
      if (TEXT_IN_PLACE.has(path)) { const bad = jsonWords(a, b, '', ''); if (bad) return no(bad); }
      else {
        const had = new Set(jsonStrings(a));
        if (jsonStrings(b).some((s) => !had.has(s) && !plain(s))) return no('新内容里有网址、文件名或标签');
      }
    } else {
      const bad = codeWords(ts, path, before, after);
      if (bad) return no(bad);
    }
    growth += Math.max(0, Buffer.byteLength(after) - Buffer.byteLength(before));
  }
  if (growth > MAX_GROWTH_BYTES) return { textOnly: false, why: `文字一次多了 ${Math.round(growth / 1024)}KB，超过 ${MAX_GROWTH_BYTES / 1024}KB` };
  return { textOnly: true, why: `和线上比改了 ${changes.length} 个文件，全是文字` };
}

/** 从 git 里取两个提交的差别再判 */
export function judgeCommits(repo, live, sha, ts) {
  const git = (...a) => {
    const r = spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    return r.status === 0 ? r.stdout : null;
  };
  if (!/^[0-9a-f]{40}$/.test(live)) return { textOnly: false, why: '读不到线上是哪一版' };
  if (git('cat-file', '-e', `${live}^{commit}`) === null) git('fetch', '-q', 'origin', live);
  if (git('merge-base', '--is-ancestor', live, sha) === null) return { textOnly: false, why: `线上 ${live.slice(0, 7)} 不在这次发布的历史里，比不出来` };
  const raw = git('diff', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-ext-diff', live, sha);
  if (raw === null) return { textOnly: false, why: '和线上版本比对失败' };
  const parts = raw.split('\0').filter(Boolean);
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const [oldMode, newMode, , , status] = parts[i].slice(1).split(' ');
    changes.push({ oldMode, newMode, status, path: parts[i + 1] });
  }
  return judge(changes, (side, path) => {
    const text = git('show', `${side === 'old' ? live : sha}:${path}`);
    if (text === null) throw new Error(`取不到 ${path}`);
    return text;
  }, ts);
}

async function liveBuildId() {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`https://xd.askbible.me/api/app-build?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      const id = String((await res.json()).id ?? '');
      if (id) return id;
    } catch { /* 再试 */ }
  }
  return '';
}

// Mac 的临时目录是软链接（/var → /private/var），必须比真实路径，否则脚本会一声不响地什么都不做
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = 10;
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  let r;
  try {
    const { default: ts } = await import('typescript');
    r = judgeCommits(arg('--repo', '.'), await liveBuildId(), arg('--sha', 'origin/main'), ts);
  } catch (e) {
    r = { textOnly: false, why: `判断出错（${String(e?.message ?? e).split('\n')[0]}）` };
  }
  console.log(r.textOnly ? `[测速] 这次不测速：${r.why}。其它检查照做。` : `[测速] 这次要测速：${r.why}。`);
  if (r.textOnly) process.exitCode = 0;
}
