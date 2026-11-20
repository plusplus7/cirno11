# OpenSpec 归档记录 — 2026-11-09

用户确认后，将以下 10 个已完成变更按依赖顺序同步主规格并归档。此次只调整规格、归档与文档引用；没有修改运行代码、部署生产或提交 Git。

## 已归档

- [improve-photo-thumbnails-and-json-editing](../openspec/changes/archive/2026-11-09-improve-photo-thumbnails-and-json-editing/tasks.md)
- [add-admin-managed-friend-links](../openspec/changes/archive/2026-11-09-add-admin-managed-friend-links/tasks.md)
- [add-lab-markdown-pages](../openspec/changes/archive/2026-11-09-add-lab-markdown-pages/tasks.md)
- [refine-public-archive-visual-system](../openspec/changes/archive/2026-11-09-refine-public-archive-visual-system/tasks.md)
- [migrate-mysterious-space-to-lab](../openspec/changes/archive/2026-11-09-migrate-mysterious-space-to-lab/tasks.md)
- [add-experimental-train-carriage](../openspec/changes/archive/2026-11-09-add-experimental-train-carriage/tasks.md)
- [optimize-home-and-carriage-loading](../openspec/changes/archive/2026-11-09-optimize-home-and-carriage-loading/tasks.md)
- [add-reading-radio-experiment](../openspec/changes/archive/2026-11-09-add-reading-radio-experiment/tasks.md)
- [add-private-goaccess-diagnostics](../openspec/changes/archive/2026-11-09-add-private-goaccess-diagnostics/tasks.md)
- [add-traffic-geolocation](../openspec/changes/archive/2026-11-09-add-traffic-geolocation/tasks.md)

## 同步处理

- 补齐旧差量遗漏的既有场景，保留结构化摄影/Lab 表单、Markdown 预览和 profile JSON 校验；不恢复已被替代的原始 JSON 工作流。
- 车厢规格按已验收的内容对象、墙上地图、正常场景返回 `/`、异常/移动提示回退 `/blog` 对齐，并保留后续加载优化和有条件的 150ms 意图预取。
- 将已部署的 Mysterious Space 迁移行为补成缺失的 delta；填写主规格 Purpose，修复移动目录后的文档链接。
- 三个未完成变更仅更新 MODIFIED 规格基线，保留后来已验收条款，任务勾选和验收状态不变。

## 保留活动变更

| 变更 | 进度 | 尚未验收 |
| --- | --- | --- |
| [Azure SAS 照片](../openspec/changes/archive/2026-11-20-support-azure-sas-photo-references/tasks.md) | 27/29 | 真实合规 blob 只读 SAS 的上传/图库/原图；SAS 轮换、重发布、自愈及失败保留 |
| [发现、管理与发布](../openspec/changes/archive/2026-11-20-improve-blog-discovery-admin-and-publishing/tasks.md) | 48/50 | GitHub 原始 Markdown 日期修正；完整公开与登录管理浏览器 QA |
| [阅读与首页](../openspec/changes/archive/2026-11-20-improve-reading-experience-and-editorial-home/tasks.md) | 46/51 | 阅读交互与 DOM 接管测试；完整浏览器、键盘/焦点和原生 200% 缩放验收；后续发布回滚证据映射 |

后续功能的局部验收不能替代上述原始验收条件。未执行 OOM/超时故障注入的既有局限仍保留于流量诊断证据。

## 归档验证

- 先在独立目录演练顺序同步与归档，检查后续变更不会覆盖新主规格。
- 正式归档后运行 `openspec validate --all --strict`，检查 9 个主规格与 3 个活动变更。
- 核对 10 个归档目录、完整任务勾选、3 个保留变更计数及文档链接；运行 `git diff --check`。
