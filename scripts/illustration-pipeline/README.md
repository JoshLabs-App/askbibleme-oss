# 插图流水线只读镜像

这是从 `~/Desktop/APP/TEMP/AskBible-TEMP/batchall/` 镜像来的**只读副本**（原样拷贝，未改动）。流水线真正运行的位置仍是 TEMP 原目录，本目录只为防丢失。不要在这里改了再指望流水线生效。

## 四类不可再生资产

1. 本目录脚本（2026-12-26 补齐后 66 个文件，含 README）：出图、上传、审核、发布全套流程（如 gen-images-batch.py、run-images.sh、upload-r2.mjs、build-jobs.mjs）。
2. `data/read-illustrations-uploaded.json`（原 uploaded.json，1,144 条，值恒为 1（2026-12-26 更新））：「线上确有此图」的唯一判据，保持 {id:1} 原样。
3. `data/read-illustrations-scenes.jsonl`（原 scenes1..8.jsonl 按 1 到 8 顺序合并，1139 行；另有 scenes-genesis 6 行、scenes9-cf 40 行两个独立文件，2026-12-26 更新）：1139 章的文案手稿；仓库 data 里没有 scene 字段。
4. `data/read-illustrations-r2-versions.json`（原 r2-versions.json，378 条，2026-12-26 更新）：全是 -v2 换名表；丢了会拼出旧文件名，这些章的图全 404。

可再生、故意不镜像：chapters.json（仓库已有）、jobs.jsonl（可由 build-jobs.mjs 重建）、.ship-published.json（可 git show 退回）。

## 恢复路径

- 脚本：复制本目录文件回 `batchall/`。
- uploaded / r2-versions：复制回 `batchall/uploaded.json`、`batchall/r2-versions.json`。
- scenes：按行拆回 scenes1..8 需对照 chapters 范围；合并文件本身可直接当手稿查。
- 镜像是某一时刻的快照，之后 TEMP 侧的新增不会自动同步。

## run-upload.sh 与让路闸门（2026-12-22 同步）

`run-upload.sh`（webp 转换 + R2 上传循环，真正在跑的是 TEMP 侧 `batchall/run-upload.sh`，launchd 拉起）：

- **对应关系**：TEMP 侧是真源，本目录是只读镜像快照。改了 TEMP 侧后要回来把新版拷进本目录同步一次，镜像不会自动跟。
- **恢复路径**：`cp scripts/illustration-pipeline/run-upload.sh ~/Desktop/APP/TEMP/AskBible-TEMP/batchall/run-upload.sh`（TEMP 侧丢了才这样做；改闸门逻辑之类应在 TEMP 侧改）。
- **认让路闸门**：循环每轮先查 `PAUSE.images` / `PAUSE.hold`，闸门文件存在就暂停上传（每 60 秒复查）。**批内也查**：`upload-r2.mjs` 每处理 20 个文件查一次闸门，闸门一落就提前收手退出（退出码 0，让路不是失败），已上传的照常写进 `uploaded.json` 记账、下次接着传——否则一轮上传要跑 ~8 分钟，闸门落了也不生效，发布测速照样被压。发布测速落闸门时上传侧跟着让路，否则 cwebp 吃 CPU 会把测速压出丢 vsync 的噪声值。口径与 `run-images.sh` 同一套：
  - 闸门文件第一行 `#created <unix>`（创建时间戳），第二行 `#max_age N`（超时分钟数，`PAUSE.images` 默认 90、`PAUSE.hold` 默认 2880）。
  - 没写 `#created` 的（手写 `touch` 出来的）按文件 mtime 当起点；超过 `max_age` 自动删闸门解锁，防残留导致永久停摆。
- 闸门是结构性开关：文件在就停、删掉就恢复，不靠 kill 进程（launchd KeepAlive 会拉起来）。

## 未做：TEMP 侧改成优先从仓库读取

本次没做。出图线（run-images.sh、gen-images-batch.py）正在运行，改动或移动 TEMP 文件会打断生产。待出图线停下后再做。

## illust-corrections.mjs（D-547，2026-12-22）

读者插图纠错的取回、初审、执行。TEMP 侧是运行副本，本目录这份内容相同；改完两边都放。它旁边还要放一份 `workers/askbible-sync/src/illust-queue.js`（正本在那里），规则改了就重新拷过去。流程见 `docs/read-illustrations.md`「读者纠错」。

创世记 50 章文案：正本 `data/read-illustrations-genesis-scenes.jsonl`，运行目录里的文件名是 `genesis50-source.jsonl`。
