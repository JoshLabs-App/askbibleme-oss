# 圣经目录选择（共用组件，D-392）

正本只在这里。「寻到」直接引用；「看到」「查到」「听到」用分发过去的副本（D-514）。

## 改了之后

1. 在这里改，先看「寻到」手机和宽屏两种排版。
2. 提交、合并进 `main`。
3. `npm run shared:publish`：逐个兄弟仓库开临时工作目录，写入副本，跑它自己的门禁，推 `main` 并上线。
   只想写入不发布：`npm run shared:sync -- --target 看到 --into <那个仓库的工作目录>`。

兄弟仓库的副本带 `shared.lock.json`，私改过不了门禁。

## 接一个新软件

1. 在 `../targets.json` 加一项，跑 `shared:sync`，副本里有组件、样式、文案（`bible-catalog-labels.ts`）、书卷数据（`bible-catalog-data.ts`）和分类色（`bible-catalog-colors.css`）。
2. 写一份主题 CSS，在 `.bcat-root` 上给齐 `--bcat-*`（照抄 `components/bible/read-bible-catalog-theme.css` 再改值），并引入三份样式。
3. 调 `openBibleCatalog(容器, 选项)`，拿到 `{ update, close, destroy }`。容器要在 `size` 类型的容器查询里（用了 `cqh` / `cqw`）。

## 各软件自己决定的

| 选项 | 作用 |
|---|---|
| `onPick` | 点了章去哪里 |
| `readChapters` | 已读进度从哪来；不传就不显示进度 |
| `embedded` | 铺在页面里，不弹层（查到「书目」、听到「书卷」）。主题要给 `--bcat-embed-height`（视口高）和 `--bcat-embed-bottom`（页面底部留白） |
| `lockTestament` | 宿主自己有旧约 / 新约分类栏时只显示一约 |
| `contentChapters` | 有内容的章，其余变灰；返回 `null` 表示还没载入，全部可点 |
| `cardLinks` / `badge`（书卷数据） | 书卷卡里的入口；左栏小字，不给就是章数 |
| `selectedBookId` / `onSelect` | 先选中哪一卷；宿主想记住就接 `onSelect` |
| `layout` | 手机 `narrow` 从底部升起，宽屏 `wide` 缩成居中小面板，由宿主判断；里面都是同样的两栏 |
| `--bcat-pad-bottom` / `--bcat-body-height` | 避开各自的底栏和安全区 |

66 卷名称、章数、分段、分类色、文案、样子和操作不在各软件里改。
