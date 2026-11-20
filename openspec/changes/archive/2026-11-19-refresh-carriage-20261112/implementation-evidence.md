# 2026-11-12 车厢本地刷新

已接入并接受本地版本，随后按主人明确授权于 2026-11-12 11:52（Asia/Shanghai）部署。线上：<https://plusplus7.com/lab/carriage/>；本地预览：<http://127.0.0.1:4100/lab/carriage/>。本地验收目录：`output/carriage/curation/20261112-refresh-v2/`，生产交付见 [部署记录](../../../../resources/DEPLOY_2026-11-12_CARRIAGE_REFRESH.md)。以下保留初次本地验收时的范围和证据。

## 当前内容与布置

来源为 plusplus7.com 当前公开快照，生成于 `2026-11-12T03:06:56.990Z`，获取于 `2026-11-12T03:10:55.143Z`；manifest SHA256 为 `33db1081a43f6aef3dddc5f6857d940425e299c6e5e582142de6674d32a7c8e9`。获取首尾与最终 `03:17:24Z` 复核一致。首次 15 照候选之后线上改为 12 照，故重新获取全量一致快照；旧候选及失败尝试保留，不混入本轮接受证据。

覆盖 36 篇全文及正文图片语境、12 张真实摄影，完整逐项依据和入口见 `coverage.md/json`。相对原接受 inventory：新增 2 张摄影，3 张旧照日期变化，1 张旧照不再公开；无新增/删除文章，转山文章仅派生 coverImage 变化，正文未改。没有凭发布日期推断编辑时间。下架与删除无法从公开源区分，均按不再公开处理。

桌面保留转山手记，摄影改为《库克山 日照金山》；上部书架 3 篇技术近作，错落摄影墙 10 张，下层六组收藏可查 32 篇历史文章，实体摄影册可查全部 12 张摄影（含 1 张未直接展示的更早作品）。沿用已验收的角色、空间和透明物件；本轮没有生成替代摄影或重绘角色。两个新资产位于 `src/client/assets/curated/photo-1794325964341-3b42672d-af0.webp` 和 `photo-1794326066250-a4be427d-380.webp`。

通过 `CarriageMapStore.read()` 读取有效地图，revision 为 `d031bf45f59ca1adc797477bfb76a126f15a2a97b1f7272f39e0b989bc4b030d`；17 个 placements、0 条独立 trips，最终复核未变。未改地图源或杜撰新坐标；公开构建过滤下架引用。无关联的独立公开出行由浏览器专用 fixture 验证，未把 fixture 写入配置。

## 验证结果

- `node scripts/prepare-carriage-performance.mjs`：优化派生素材重建完成。
- `npm run check` 与 `npm test`（仓库已有 Node22.12 runtime）：54 个文件、462 项测试通过。原 Node27 尝试因 SQLite 原生 ABI 不匹配失败，原日志保留在首份候选目录，切换 Node22 完整重跑通过。
- `npm run build:public-preview -- output/carriage/curation/20261112-refresh-v2/snapshot` 及 `verifyRelease('./dist')` 通过。冻结构建 SHA256：`e39d908c4d88ca9b64c14df330e2e99b52fbdfcd5d988c76eae16648ecd083e8`；接受前逐文件核对 dist 与冻结构建一致。
- experiments 浏览器组 13 个脚本全部通过；另行运行 `qa-home-carriage.mjs` 通过。包含 25 个物件、2 个桌面项、3 篇书架近作、10 张墙照、11 张实际摄影解码、32 篇历史文章、两种桌面宽度及五种视口比例、hover/focus/返回恢复、内部滚动、减少动态效果、手机提示与普通页面隔离。
- 全部 36 篇文章 HTML 与原快照相同，97 张正文图片引用保留；转山文章的 7 张正文图在车厢阅读器及标准文章页均实际加载。发布目录仅有 11 个当前引用摄影副本，无多余副本或下架引用。
- 地图 HTTP/JSON 失败恢复、目标为空的独立出行、眨眼/毛发、三种窗景与混合、平移起点/中段/两端换向及近处铁路杆均通过。目视检查原图及截图，未见镜像拼接/露边、角色遮挡或热点错位；竖幅摄影保持原比例。
- 分别验证 SVG 道具终态失败仍阻止完整就绪、重试收藏图片后重挂载恢复，以及生成摄影失败后真实缩略图回退的实际 href 更新并恢复就绪。

## 当前构建受控五轮

运行 `profile-public-loading.mjs --build=<本轮 frozen-build> --out=<本轮 controlled-loading> --prepare --samples=5`。Chromium 156、1440×900/DPR1、150ms RTT、200000B/s 下载、4× CPU。冷首页、热首页、直接进入、热房间、站内进入各 5 次，共 25 次全部成功；无失败请求或缺失 fixture，全部 gates 为 true。15 次房间观察均独立确认地图 HTTP200 完成、合法数据及 17 个原始红点 ID 一致。

| 指标 | 结果 | 预算 |
|---|---:|---:|
| 首页响应体 | 433921B | 600000B |
| 房间完整关键响应体 | 1292303B | 1800000B |
| 首页 LCP 中位数 | 1464ms | 2500ms |
| 直接进入首帧中位数 | 3455ms | 3500ms |
| 站内进入首帧中位数 | 3082ms | 3500ms |
| 房间完整就绪中位数 | 7687ms | 12000ms |
| 最大 CLS | 0 | 0.1 |

这是当前构建的受控绝对预算验收，不是生产网络测量或不同内容之间的性能因果比较。未部署、未验证本轮生产传输与缓存。

## 接受与回退

已将本轮接受 inventory 写入 `config/carriage-inventory.json`，本地副本 `inventory.json`，接受信息见 `acceptance.json`；当前 scene 与候选 SHA256 一致。原接受 scene、curation、inventory 在本轮 `previous/`，旧摄影素材保留以便回退；未公开的新候选资产移到首份候选目录的 `superseded-assets/`，不进入构建。没有未处理内容或本地验收缺口。本轮没有提交、推送或生产操作。

## 后续生产部署

主人随后明确要求部署。SRE 在生产当前应用的隔离副本上仅叠加 3 个车厢配置与 2 张新照片，通过真实内容构建和 release verifier；生产文章/摄影元数据及地图保持一致，公开 scene 与本地接受版本完全相同。实际切换时间为 `2026-11-12T03:52:03.685Z`，active release 为 `20261112-carriage-refresh-dirty`，上一版为 `20261112-030628`。API 重启后健康，留言服务保持运行，未修改 nginx 或旅行地图源。

主 agent 于 `2026-11-12T03:52:41.333Z` 独立通过公网 Chromium 验收：完整初始就绪为 true、25 个物件、11 张真实摄影均解码、17 个红点 ID 与实际地图响应一致，桌面为《库克山 日照金山》，无 pageerror。证据：`output/deploy/20261112-carriage-refresh-dirty/public-browser.json` 和 `public-carriage.png`。本轮没有进行生产五轮性能测量；原 refactor 相对时序门槛失败的记录不变。


## 2026-11-13 New Zealand map correction deployment

After the owner authorized “上线”, dedicated SRE re-read the production effective source/revision and saved the merged `aoraki-mount-cook` association through the authenticated revision-checked API. Standard Publish activated `20261113-065020` at `2026-11-13T06:50:55.762Z`; the persistent owner override has 18 placements and no trips, preserving all previous data. Production source/seeds were not replaced; no service restart or nginx operation occurred.

Local Node22 tests passed 54 files / 462 tests. Production current/rollback release verification and API/guestbook health passed. All 36 article payloads and scene data remain unchanged. Independent public Chromium acceptance at `2026-11-13T06:51:17.414Z` confirmed 18 wall pins, all 17 old points preserved, both New Zealand viewers and both actual Azure originals decoded, with no page errors. Public HTTP/auth checks passed. Normal generated timestamps and homepage date basis advanced with the build.

Commands, source revisions, retention backups, guarded rollback and verification retries: [deployment record](../../../../resources/DEPLOY_2026-11-13_NEW_ZEALAND_MAP.md). Evidence: `output/deploy/20261113-new-zealand-map-dirty/`. Rollback target: `20261112-carriage-refresh-dirty`; private server backup: `/var/www/cirno11/owner/deploy-backups/20261113-new-zealand-map/`.
