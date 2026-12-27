/**
 * 安全区（刘海 / 灵动岛）门禁 · 移植自 01TovCore v2 safe-area-gate（D-535）
 *
 * 背景：AskBible iOS 壳 `.ignoresSafeArea()` + `viewport-fit=cover` 让 WebView 延伸进
 * 刘海区，网页层必须自己消费安全区。TovCore 曾因顶栏漏写安全区整排按键被刘海
 * 挡住（D-534 事故）。本仓 U-9（D-374）规范：业务 CSS 只用四个安全区令牌
 * `--askbible-safe-{top,bottom,left,right}`，不写裸 env()。
 *
 * 本门禁三道闸：
 *  1. 全屏浮层清单：app/ + components/ + kernel/src 下所有 CSS 里 `position:fixed`
 *     全屏层必须登记进 OVERLAY_REGISTRY；未登记的新浮层直接失败。
 *  2. 关键顶/底区逐条断言：顶栏、弹层面板、全屏表单等必须消费安全区令牌。
 *  3. TS/TSX 内联 `position:fixed` 白名单制：新增内联全屏层要显式登记。
 *  4. 吸顶栏扫描（2026-12-26 补）：app/ + components/ + kernel/src + 独立子站
 *     （public/jd、hub）全部 CSS 里 `position:sticky; top:0` 的栏必须自带顶部
 *     安全区。此前门禁只查 fixed，jd 讲道集顶栏与两处内容表头整类漏检。
 *
 * 已知待真机核验项（静态定不了罪，登记为 device-check）：
 *  - .bc-sheet-panel：position:fixed 但定位由 JS 内联设置（book/chapter 选择弹层），
 *    需真机确认底部锚定时不压 Home 指示条。
 *
 * 新增全屏浮层的正确姿势：
 *   a. 浮层自身或内层面板预留 var(--askbible-safe-top/bottom)（左右用 --askbible-safe-left/right）；
 *   b. 登记进 OVERLAY_REGISTRY；
 *   c. 跑 npm test（vitest）。
 */
import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');

const SCAN_DIRS = ['app', 'components', 'kernel/src'];

/** 浮层标识 → { kind, reqs?, why }；kind: topSafe|bottomSafe|selfBottom|decorative|deviceCheck */
const OVERLAY_REGISTRY: Record<string, { kind: string; reqs?: Array<{ sel: string; tokens: string[] }>; why: string }> = {
  '.shell-compact-title-bar': {
    kind: 'topSafe',
    reqs: [{ sel: '.shell-compact-title-bar', tokens: ['--askbible-safe-top'] }],
    why: '阅读页紧凑顶栏（fixed 贴顶，自身用 safe-top 撑高度）',
  },
  '.member-reading-sync-sheet-backdrop': {
    kind: 'topSafe',
    reqs: [{ sel: '.member-reading-sync-sheet', tokens: ['--askbible-safe-top', '--askbible-safe-bottom'] }],
    why: '阅读同步设置弹层（自身顶+底已处理）',
  },
  '.read-illust-lightbox': {
    kind: 'topSafe',
    reqs: [{ sel: '.read-illust-lightbox', tokens: ['--askbible-safe-top', '--askbible-safe-bottom'] }],
    why: '读经插图轮播全屏看图（自身顶+底已处理）',
  },
  '.read-kandao-sheet-scrim': {
    kind: 'topSafe',
    reqs: [{ sel: '.read-kandao-sheet', tokens: ['--askbible-safe-top', '--askbible-safe-bottom'] }],
    why: '看道地图弹层（自身顶+底已处理）',
  },
  '.app-shell-modal-root': {
    kind: 'topSafe',
    reqs: [{ sel: '.app-shell-modal-slot', tokens: ['--askbible-safe-top'] }],
    why: 'App Shell 通用弹层（遮罩无内容，内容槽 .app-shell-modal-slot 预留顶）',
  },
  '.music-home-backdrop': {
    kind: 'topSafe',
    reqs: [
      { sel: '.music-home-back-btn', tokens: ['--askbible-safe-top'] },
      { sel: '.music-home-wide-clock', tokens: ['--askbible-safe-top'] },
    ],
    why: '音乐页遮罩（返回键与宽屏时钟用 safe-top 定位）',
  },
  '.read-chapter-xref-sheet-backdrop': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.read-chapter-xref-sheet', tokens: ['--askbible-safe-bottom'] }],
    why: '交叉引用弹层（flex-end 锚定底部，面板预留底）',
  },
  '.bcat-root': {
    kind: 'bottomSafe',
    reqs: [
      { sel: '.bcat-panel', tokens: ['--bcat-pad-bottom', '--askbible-safe-bottom'] },
    ],
    why: '共用目录选择弹层（面板锚定底部，底部留白由 read-bible-catalog-theme.css 的 --bcat-pad-bottom 给）',
  },
  '.read-chapter-verse-action-root': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.read-chapter-verse-action', tokens: ['--askbible-safe-bottom'] }],
    why: '经文高亮/朗读操作弹层（面板锚定底部预留底）',
  },
  '.prayer-on-parchment': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.prayer-on-parchment', tokens: ['--askbible-safe-bottom'] }],
    why: '探索页祷告弹层（底部锚定预留底）',
  },
  '.parchment-control-overlay': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.parchment-control-overlay', tokens: ['--askbible-safe-bottom'] }],
    why: '羊皮控制弹层（flex-end 锚定底部，padding 已含 safe-bottom；fullscreen-form 修饰类另加 padding-top）',
  },
  '.parchment-control-modal-backdrop': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.parchment-control-modal-backdrop', tokens: ['--askbible-safe-bottom'] }],
    why: '羊皮控制弹层（flex-end 锚定底部，padding 已含 safe-bottom）',
  },
  '.app-shell-parchment-backdrop': {
    kind: 'decorative',
    why: '羊皮背景填充层（纯背景，无交互内容）',
  },
  '.music-home-landscape-tap-layer': {
    kind: 'decorative',
    why: '横屏点击唤醒层（全屏点击面，无贴边交互控件）',
  },
  'html[data-app-shell-safe-fill': {
    kind: 'decorative',
    why: 'html 级羊皮安全区填充（背景层，无交互内容）',
  },
  '.explore-museum-page': {
    kind: 'bottomSafe',
    reqs: [{ sel: '.explore-museum-status', tokens: ['--askbible-safe-top', '--askbible-safe-bottom'] }],
    why: '整页博物馆（D-526）：内嵌页面按 topOffset / bottomOffset 自己避让，打开中 / 连不上的提示层留安全区',
  },
  '.bc-sheet-root': {
    kind: 'deviceCheck',
    why: '书卷/章节选择弹层：面板 .bc-sheet-panel 定位由 JS 内联设置，静态无法定罪——真机核验底部不压 Home 指示条（TODO）',
  },
};

const MUST_HAVE: Array<{ sel: string; tokens: string[]; why: string }> = [
  { sel: '.shell-compact-title-bar', tokens: ['--askbible-safe-top'], why: '阅读页顶栏' },
  { sel: '.app-shell-modal-slot', tokens: ['--askbible-safe-top'], why: '通用弹层内容槽' },
  { sel: '.music-home-back-btn', tokens: ['--askbible-safe-top'], why: '音乐页返回键' },
  { sel: '.bcat-panel', tokens: ['--askbible-safe-bottom'], why: '目录选择面板' },
  { sel: '.read-chapter-xref-sheet', tokens: ['--askbible-safe-bottom'], why: '交叉引用面板' },
  { sel: '.parchment-control-overlay--fullscreen-form', tokens: ['--askbible-safe-top'], why: '全屏表单（内容从屏幕顶部画起）' },
  { sel: '.parchment-control-overlay', tokens: ['--askbible-safe-bottom'], why: '底部锚定弹层' },
  { sel: ':root', tokens: ['--askbible-safe-top:', '--askbible-safe-bottom:'], why: 'U-9 安全区令牌链的 :root 定义' },
];

/** TS/TSX 内联 position:fixed 白名单（探针/特殊全屏层） */
const INLINE_FIXED_ALLOW: Array<{ file: string; pattern: RegExp; why: string }> = [
  { file: 'lib/read/kandao-embed-offsets.ts', pattern: /position:fixed;left:0;bottom:0;width:0;height:env\(safe-area-inset-bottom/, why: 'safe-area 测量探针（width:0 不可见）' },
  { file: 'components/tvscreen/TvScreen.tsx', pattern: /position: "fixed", top: 0, left: 0, width: "100vw"/, why: 'TV 投屏专用全屏渐变层（内容居中无贴边控件；如需加顶部 UI 必须补安全区）' },
  { file: 'lib/read/measure-app-shell-safe-top.ts', pattern: /position:fixed;top:0;left:0;height:0;width:0;visibility:hidden/, why: 'safe-top 测量探针（height:0 不可见）' },
  { file: 'lib/read/parchment-shell-boot.ts', pattern: /position:fixed;top:0;left:0;height:0;width:0;visibility:hidden/, why: 'safe-top 测量探针（height:0 不可见）' },
  { file: 'components/app-shell/AppShellFixedChrome.tsx', pattern: /壳内 `position:fixed`（如侧栏菜单）/, why: '仅文档注释提及，非实际内联样式' },
];

type Block = { file: string; selector: string; body: string };
const blocks: Block[] = [];
for (const dir of SCAN_DIRS) {
  const walk = (d: string) => {
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (name.endsWith('.css')) {
        const css = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const re = /([^{}]+)\{([^{}]*)\}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(css))) {
          blocks.push({
            file: p,
            selector: m[1].replace(/\s+/g, ' ').trim(),
            body: m[2].replace(/\s+/g, ''),
          });
        }
      }
    }
  };
  walk(dir);
}

function overlayKey(selector: string): string | null {
  const cls = selector.match(/\.[A-Za-z][\w-]*/);
  if (cls) return cls[0];
  if (selector.includes('data-app-shell-safe-fill')) return 'html[data-app-shell-safe-fill';
  return null;
}

describe('safe-area gate（刘海/灵动岛防遮挡）', () => {
  test('全屏浮层清单：所有 position:fixed 全屏层必须登记，登记的安全区要求必须真实存在', () => {
    const found = new Map<string, Set<string>>();
    for (const b of blocks) {
      const body = b.body;
      if (!body.includes('position:fixed')) continue;
      const fullscreen =
        body.includes('inset:0') ||
        (body.includes('top:0') && body.includes('left:0') && (body.includes('right:0') || body.includes('bottom:0')));
      if (!fullscreen) continue;
      const key = overlayKey(b.selector);
      if (!key) continue;
      if (!found.has(key)) found.set(key, new Set());
      found.get(key)!.add(b.file);
    }

    const registered = new Set(Object.keys(OVERLAY_REGISTRY));
    const unregistered = [...found.keys()].filter((k) => !registered.has(k));
    expect(unregistered).toEqual([]);

    for (const [overlay, def] of Object.entries(OVERLAY_REGISTRY)) {
      expect(found.has(overlay) || blocks.some((b) => b.selector.includes(overlay.slice(1)))).toBe(true);
      if (def.kind === 'decorative' || def.kind === 'deviceCheck') continue;
      for (const req of def.reqs ?? []) {
        for (const token of req.tokens) {
          const hit = blocks.find((b) => b.selector.includes(req.sel) && b.body.includes(token));
          expect(hit, `全屏浮层 ${overlay} 的安全区子规则缺失：${req.sel} 必须包含 ${token}（${def.why}）`).toBeTruthy();
        }
      }
    }
  });

  test('关键顶/底区逐条断言（含 U-9 令牌链 :root 定义）', () => {
    for (const req of MUST_HAVE) {
      for (const token of req.tokens) {
        const hit = blocks.find((b) => b.selector.includes(req.sel) && b.body.includes(token));
        expect(hit, `关键区 ${req.sel} 缺少 ${token}（${req.why}）`).toBeTruthy();
      }
    }
  });

  test('TS/TSX 内联 position:fixed 白名单制', () => {
    const offenders: string[] = [];
    for (const dir of SCAN_DIRS.concat(['lib', 'hooks'])) {
      if (!fs.existsSync(dir)) continue;
      const walk = (d: string) => {
        for (const name of fs.readdirSync(d)) {
          const p = path.join(d, name);
          const st = fs.statSync(p);
          if (st.isDirectory()) walk(p);
          else if (/\.(ts|tsx)$/.test(name)) {
            const text = fs.readFileSync(p, 'utf8');
            if (/position\s*:\s*(fixed|"fixed"|'fixed')/.test(text)) {
              const rel = path.relative(ROOT, p).replace(/\\/g, '/');
              const allowed = INLINE_FIXED_ALLOW.some((a) => a.file === rel && a.pattern.test(text));
              if (!allowed) offenders.push(rel);
            }
          }
        }
      };
      walk(dir);
    }
    expect(offenders).toEqual([]);
  });

  test('吸顶栏扫描：sticky+top:0 的栏必须自带顶部安全区（含独立子站）', () => {
    // 2026-12-26 事故同型：听到课程包 sticky 顶栏返回键压灵动岛；本仓 jd 讲道集
    // .catalog-nav 与两处内容表头同病。sticky 不是 fixed，旧三道闸扫不到。
    const stickyDirs = SCAN_DIRS.concat(['public/jd', 'workers/askbible-hub/public']);
    const offenders: string[] = [];
    for (const dir of stickyDirs) {
      const abs = path.join(ROOT, dir);
      if (!fs.existsSync(abs)) continue;
      const walk = (d: string) => {
        for (const name of fs.readdirSync(d)) {
          const p = path.join(d, name);
          const st = fs.statSync(p);
          if (st.isDirectory()) walk(p);
          else if (name.endsWith('.css')) {
            const css = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
            const re = /([^{}]+)\{([^{}]*)\}/g;
            let m: RegExpExecArray | null;
            while ((m = re.exec(css))) {
              const body = m[2].replace(/\s+/g, '');
              const stickyTop = body.includes('position:sticky') && /(^|;)top:0(;|$)/.test(body);
              if (!stickyTop) continue;
              const hasSafe =
                body.includes('safe-area-inset-top') || body.includes('--askbible-safe-top');
              if (!hasSafe) {
                offenders.push(
                  `${path.relative(ROOT, p)} :: ${m[1].replace(/\s+/g, ' ').trim()}`,
                );
              }
            }
          }
        }
      };
      walk(abs);
    }
    expect(
      offenders,
      '以下吸顶栏贴屏幕顶部却没预留刘海/灵动岛安全区，栏内按键会被挡住点不到：\n' +
        offenders.join('\n') +
        '\n处理：主站 CSS 加 padding-top: var(--askbible-safe-top)（或 top 偏移含令牌）；' +
        '独立子站无令牌时用 padding-top: env(safe-area-inset-top, 0px)。',
    ).toEqual([]);
  });
});
