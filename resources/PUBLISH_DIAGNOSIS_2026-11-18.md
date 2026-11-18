# 2026-11-18 后台文章发布失败诊断

只读调查，未重试发布、构建线上 app、改权限/源码/内容/缓存/账本、切换指针、重启、回滚或清理。观察时间为2026-11-18 13:49–13:50（+08:00）。

## 已确认原因

最后一次任务 `20261118-054703` 于13:47:03.237开始、13:47:42.095结束，账本状态为 `failed`，精确错误：

```text
EACCES: permission denied, unlink '/var/www/cirno11/releases/20261116-rss-home-icons-dirty/.verified.json'
```

错误发生在 `PublishService.cleanupReleases()` 的旧版本保留清理，构建、校验及当前指针切换已经成功。`run()` 先切换 current、设置 activeReleaseId，再等待清理并持久化；清理异常进入同一个 catch，把已经生效的发布标记为失败。因此这次不是文章构建失败，后台失败状态也不表示文章没有上线。

手工 SRE 发布创建的 `20261116-rss-home-icons-dirty`、`20261117-photo-exif-v3-dirty`、`20261117-photo-exif-cache-dirty` 目录均为 root:root/0755；API 单元运行用户为 admin，实际只读 `test -w` 结果为 false。删除文件取决于其父目录写权限；root 目录内的 `.verified.json` 无法被 admin 递归清理。此前手工部署未把 release 目录所有者对齐后台发布用户，也没有覆盖后续保留清理验收。

## 当前状态与历史证据边界

current、activeReleaseId 和 verified marker 一致指向 `20261118-054703`。公网首页、blog、photos、Lab、后台入口、当前 JS/CSS、manifest、session 和一篇文章共11项 HTTP 检查返回200；session 为预期未登录 JSON。公开 manifest 生成时间13:47:38.601，含37篇文章、12张照片、11条 EXIF；最新文章日期为2026-11-01。`/blog/202611.NZ` 正常返回，不输出文章正文。

四个当天发布产物均存在且已校验：

| release | marker verifiedAt（+08:00） | 初始 JS 字节 | 已保留的任务状态 |
| --- | --- | ---: | --- |
| `20261118-033820` | 11:39:02.456 | 269600 | 历史任务日志已被覆盖 |
| `20261118-035201` | 11:52:38.832 | 269600 | 历史任务日志已被覆盖 |
| `20261118-054618` | 13:46:54.787 | 269600 | 历史任务日志已被覆盖 |
| `20261118-054703` | 13:47:42.093 | 269600 | failed：上述清理权限错误 |

账本只保存最后一次 job；API journal 没有单次构建/发布错误日志。不能把前三条已覆盖任务的历史状态当作直接证据。现有7条 release 账本记录对应目录全部存在，未发现本次账本中有部分清理导致的悬空记录。清理使用 Promise.all，其他删除先成功后某个删除失败的风险由主 agent 的本地临时目录复现另行证明，不能表述成生产已观察事实。

## 已排除的本次故障解释

- 四个产物初始 JS 均为269600，低于原270000门禁。最后一次构建日志显示 Rsbuild 成功；错误不是预算门禁。
- 缓存目录仍为 admin/0700，12个 JSON 均为 admin/0600；未长期开启 PHOTO_EXIF_REFRESH。构建成功且公开有11条 EXIF。
- 磁盘约1018MiB可用，内存约476MiB available、swap约913MiB可用；内核日志没有对应 OOM/磁盘错误。API与留言服务均 active，无额外重启。
- 对照上次 cache 部署 postguard，产品源码、content、env、API unit、owner map 均无漂移；只有正常构建生成的 site-data.json 与 atom.xml 改变。线上 publishService SHA256 与本地一致：`1fb8c05b380190682d2de7f44e155249f88b3426c02f64c30b979581b67b5401`。

证据：`output/deploy/publish-failures-20261118/{preflight,release-permissions-and-journal,chronology-source-and-runtime,public-health}.json`。主 agent 本地复现：`local-reproduction.json`、`reproduce.ts`。日志已去除签名 URL 查询和凭据；未保存草稿或文章正文。
