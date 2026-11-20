# Proposal

## Why

2026-11-18的后台发布已成功切换线上，但旧手工release属于root，admin清理时报EACCES，状态被改成失败。需要纠正状态语义并由站主执行sudo脚本修复既有目录权限。

## What Changes

- 发布激活成功先持久化；后续保留清理失败只记录警告。
- 每个旧版本独立处理；只从账本移除成功删除的记录，失败项保留以供重试。
- 清理期间继续阻止重入发布，避免跨任务写日志或删除记录。
- 提供只读检查、备份、范围受限的权限/单文件后端修复及回滚脚本，由用户sudo执行。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `static-publish-deploy`: 发布状态与非关键清理分离，明确部分清理和操作员修复保护。

## Impact

仅修改PublishService及回归测试，增加运维脚本/说明。无需前端构建、切换当前静态release、修改文章/媒体/缓存、历史任务状态或重启留言进程。真实执行和后续发布验收由操作员完成后记录。
