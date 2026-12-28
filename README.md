# AskBible （寻到） — open-source code

AskBible is a Bible reading app family: a web app (Next.js-style `app/` +
`components/` + `lib/`), native Android/iOS shells (`apps/`), Cloudflare
Workers for sync/edge/hub (`workers/`), a small static kernel (`kernel/`),
and the build/content pipeline scripts (`scripts/`, `tools/`).

This is the open-source **code** repository for AskBible, published
under AGPL-3.0. It contains no history from the private development
repository, where content data and deployment credentials remain.

## What is NOT in this repository

Content is served by the official API / resource packs and is **not**
included here:

- Bible translation texts and cross-reference data (`data/bible/`)
- Figure/person cards and reference images, chapter illustrations
- Theology course material, devotional and article bodies
- Prayer pools, verse timings, music/nature media, screenshots

`data/` therefore ships as an empty structure (see `data/README.md`).

### Translation rights

No Bible translation text is redistributed in this repository. The
1919 Chinese Union Version （和合本） is public domain; the 1988
新标点和合本 and the 2010 和合本修订版 (RCUV) remain under copyright
(Hong Kong Bible Society), as do the CNV, NIV (Biblica) and other
modern translations referenced by identifier in the translation
catalog — those are fetched online at runtime by the official service
under their publishers' terms and are **not** included here. Short
verse excerpts quoted in UI/test code are quotations, not a
redistribution of any translation. Nothing in this repository grants
rights to any translation text. To run the full product you need your
own licensed content sources and your own API endpoints.

## Run / develop

```bash
npm ci            # install dependencies (Node version: see .node-version)
cp .env.example .env.local   # fill in your own endpoints/keys
npm run dev       # web dev server (content features need your API)
npm test          # unit tests (some suites need content data, see CI notes)
```

Native shells live in `apps/askbible-android` (Kotlin/Gradle) and
`apps/askbible-ios` (Swift/Xcode). Workers in `workers/` deploy with
Wrangler; replace the `<YOUR_...>` placeholders in `wrangler.toml` first.

## License & trademark

Code: AGPL-3.0 (see `LICENSE`). The AskBible name, logo and the official
service at askbible.me are trademarks of JoshLabs (see `TRADEMARK.md`).

---

# AskBible（寻到）— 开源代码仓

AskBible 是圣经阅读应用家族：Web 应用（`app/` + `components/` + `lib/`）、
Android/iOS 原生壳（`apps/`）、同步/边缘/枢纽 Cloudflare Workers
（`workers/`）、静态内核（`kernel/`）及构建与内容管线脚本
（`scripts/`、`tools/`）。

本仓是 AskBible 的**开源代码仓**，AGPL-3.0 发布，不含私有开发仓历史；内容数据与部署凭证留在私有仓。

## 本仓不包含什么

内容由官方 API / 资源包下发，**不在本仓**：

- 圣经译本经文与交叉引用数据（`data/bible/`）
- 人物卡与参考图、章节插图
- 神学课程资料、灵修与文章正文
- 祷告池、经文时间轴、音乐/自然媒体、截图

因此 `data/` 只保留空结构（见 `data/README.md`）。

### 译本权利

本仓不分发任何圣经译本经文。1919 年和合本为公有领域；1988 年
新标点和合本与 2010 年和合本修订版（RCUV）仍有版权（香港圣经公会），
译本目录中以标识引用的新译本、NIV（Biblica）等现代译本同理——它们由
官方服务运行时按出版方条款在线取文，**不在本仓**。UI/测试代码中引用的
短经文摘句属引用，不构成对任何译本的再分发。本仓不授予任何译本经文的
权利。运行完整产品需自备有授权的内容来源与自己的 API 端点。

## 运行 / 开发

```bash
npm ci                       # 装依赖（Node 版本见 .node-version）
cp .env.example .env.local   # 填自己的端点/密钥
npm run dev                  # Web 开发服务器（内容功能需自己的 API）
npm test                     # 单元测试（部分套件需内容数据，见 CI 说明）
```

原生壳在 `apps/askbible-android`（Kotlin/Gradle）与
`apps/askbible-ios`（Swift/Xcode）。`workers/` 用 Wrangler 部署，
先把 `wrangler.toml` 里的 `<YOUR_...>` 占位符换成自己的。

## 许可与商标

代码：AGPL-3.0（见 `LICENSE`）。AskBible 名称、标志与 askbible.me
官方服务为 JoshLabs 商标（见 `TRADEMARK.md`）。
