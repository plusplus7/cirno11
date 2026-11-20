# 2026-11-18 发布保留清理修复：操作员脚本

状态：站主已手动 sudo 执行 apply，并返回 `apply-complete`。2026-11-18 14:19:46（+08:00）只读复核通过：已审阅源码生效、705个静态树条目符合预期所有者且字节/模式不变，API与公开文章健康。11 月 20 日真实后台发布 `20261120-063126` 验收通过，先记录发布成功，随后按保留策略清理 13 个旧版本。 [诊断记录](PUBLISH_DIAGNOSIS_2026-11-18.md) · [真实发布验收](DEPLOY_2026-11-20_OWNER_PUBLISH.md)

## 范围

后台修复将已完成切换的成功状态先持久化；旧版本清理逐项处理失败，保留失败项并输出 WARNING，不把已生效发布改报失败。清理期间仍拒绝并发发布/回滚。旧源码 SHA256 为 `1fb8c05b380190682d2de7f44e155249f88b3426c02f64c30b979581b67b5401`，固定新 SHA256 为 `4499cd6f75286dc812d3534113c24d7e3bad7e7a058d420cfe7a78f72ce04fda`。

sudo 脚本只原子替换 `app/src/server/publish/publishService.ts`，修复以下三个已验证静态 release 树的 owner/group 为 admin，并只重启 `cirno11-api.service`：

- `20261116-rss-home-icons-dirty`
- `20261117-photo-exif-v3-dirty`
- `20261117-photo-exif-cache-dirty`

共705个目录/文件条目。保留目录0755、文件0644和全部静态字节、inode、文件 mtime。拒绝符号链接、硬链接、特殊文件、非预期路径/模式，以及包含 env/content/media/cache/dependencies 等私有路径的成员。使用不跟随链接的目录文件描述符执行有限的 fchown；不会递归 chown 整个站点。

脚本不会构建前端、切换 current、重写历史 failed job、触发发布/旧版本清理、操作 nginx、Azure、留言服务、原图、EXIF缓存、依赖或已有私有部署备份。

## 操作

执行期间不要点击后台发布或同时运行另一个修复。快照绑定 current=`20261118-054703`、job=`20261118-054703`，以及当时账本/源码/unit哈希和三个 release 树。任何漂移都会拒绝；若此后已发布新内容，需要重新生成快照包，不应移除保护。

默认只读检查：

```sh
python3 /home/admin/cirno11-publish-repair-20261118/repair.py
```

由站主在服务器手动执行：

```sh
sudo python3 /home/admin/cirno11-publish-repair-20261118/repair.py apply
```

脚本在停止 API 前后均核对无 pending 发布、unit/User=admin、current、账本、源码和静态树；修改后、启动前及健康检查后再次验证。成功输出 `apply-complete`，重复 apply 为无变更检查。当前公开内容和账本保持原值，所以旧 failed 状态不会被伪造为成功。

首次执行前建立 root 私有0700备份 `/var/lib/cirno11-publish-repair/20261118-publish-retention-repair/`，文件0600，保存原源码、unit、账本/current及所有者快照，另保存已审核脚本/新源码及执行 receipt。apply 中途失败时尝试恢复原源码/所有者并重启探活；即使所有者恢复遇到静态漂移，也继续尝试启动 API并输出健康/恢复错误，停止并交给操作员检查 private receipt。

## 回滚与验收

需要显式回滚且快照未漂移时：

```sh
sudo python3 /var/lib/cirno11-publish-repair/20261118-publish-retention-repair/repair.py rollback
```

回滚恢复旧后台源码及原所有者，仍不改页面/账本。若回滚中途出现瞬时错误，脚本尝试恢复完整“已应用”状态并保留可重试 receipt。后续已发布/清理或文件发生漂移时，回滚拒绝，不能强行复用旧包。

站主执行后的只读验证已经通过：API健康、源码哈希、705项所有者/字节/模式，以及 current/账本不变。11 月 20 日真实发布确认后台记录 `succeeded`，旧目录清理成功。 [验收记录](DEPLOY_2026-11-20_OWNER_PUBLISH.md)

## 已完成的准备验证

- 19个临时目录隔离操作测试通过，UID/chown/systemctl被模拟；含真实 bundle加载/固定新哈希、文件与账本漂移、symlink/hardlink拒绝、apply/rollback幂等、原子临时文件清理、部分所有者错误恢复、静态字节迟到变化拒绝、回滚错误后再次成功回滚。
- Python语法编译通过；生产Python3.6默认只读检查通过。仅上传 admin 所有的私有 staging 文件。
- 生产快照与检查记录、脚本及测试位于 `output/deploy/20261118-publish-retention-repair/`。执行前最终远端检查于2026-11-18 14:12:28（+08:00）使用 Python3.6.8 通过，current仍为 `20261118-054703`，旧源码哈希保持不变。


## 最终已审阅包校验和

服务器目录：`/home/admin/cirno11-publish-repair-20261118/`，admin/0700，四个包文件均0600。独立操作审查通过；主流程独立重跑19个操作测试通过。以下哈希与实际远端文件一致：

| 文件 | SHA256 |
| --- | --- |
| `repair.py` | `183c762943487c30ed2bb1d9215134ed39adbb90cbf7c0d07bd549cec3aa6e5d` |
| `bundle.json` | `d4cfe3aec79d9a9ffff4e07044fa48a253559eaec8b01d2a2e367b99f8648e26` |
| `snapshot.json` | `1c180c6e3fb24135ec1c91024f4cd9d90a6cd4203512199f05717f748b3653bb` |
| `publishService.ts` | `4499cd6f75286dc812d3534113c24d7e3bad7e7a058d420cfe7a78f72ce04fda` |

最终只读证据：`output/deploy/20261118-publish-retention-repair/final-remote-check.json`。该文件保留执行前检查。生产 apply 随后由站主执行，执行后检查见下。


## 站主执行后的只读复核

站主回报 `apply-complete`、`apiHealthy=true`、`currentUnchanged=/var/www/cirno11/releases/20261118-054703`、`ledgerUnchanged=true`，备份路径为上述 root 私有目录。Agent 没有代执行 apply，也没有再次重启或触发发布。

2026-11-18 14:19:46（+08:00）实际只读检查：

- 默认检查输出 `already-applied-check-passed`，三个目标树共705条目全部匹配原快照，只有预期 owner/group 改为 admin；静态字节、inode、文件 mtime及0755/0644模式保持。
- 线上源码 SHA256 为固定已审阅 `4499cd6f75286dc812d3534113c24d7e3bad7e7a058d420cfe7a78f72ce04fda`；脚本 SHA仍为 `183c762943487c30ed2bb1d9215134ed39adbb90cbf7c0d07bd549cec3aa6e5d`。
- current仍指向 `20261118-054703`。账本 SHA仍为 `7ae9e91af0484cd3e25f3b93dd9dac0437f8a4406afed067e2566fad128ca91a`，历史 job仍为 failed，未伪造历史状态。
- API以 admin运行、active，PID23660，启动时间14:19:07。留言服务active、PID957未变。
- 11项公网 HTTP检查均200，含首页/blog/photos/Lab/后台入口、当前JS/CSS、manifest、session及 `/blog/202611.NZ`。公开数据仍为37文章/12照片/11条EXIF，生成时间未变。

实际证据：`output/deploy/20261118-publish-retention-repair/post-apply-check.json`。这确认后台修复及目录所有者修复已应用，尚未代替下一次真实发布与保留清理验收。
