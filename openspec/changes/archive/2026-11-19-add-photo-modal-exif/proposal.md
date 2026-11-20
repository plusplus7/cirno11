# Proposal

## Why

摄影页原图弹层需要小字拍摄参数。首版浏览器读取已上线；站主进一步要求服务端保存提取结果，避免每次访问重新读取原图。当前方案改为发布时提取和持久化，前端只显示公开结果。

## What Changes

- 发布时服务端提取并持久化 EXIF，公开照片数据携带格式化文本；前端不再读取原图 EXIF。
- 标题下方显示相机型号、焦距、光圈、快门和 ISO，按此顺序用间隔点分隔；保留原有地点和日期。
- 缺失或无效字段跳过；无可用字段或读取失败时隐藏整行。
- 服务端有界读取，成功/空结果跨发布复用；来源变化、文件替换或显式刷新时重算。
- 验证本地原图和 Azure 原图的元数据及浏览器可读性，明确 CORS 或来源不可用时的降级。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `public-personal-site`: 增加原图弹层的可选 EXIF 展示、按需读取和失败降级要求。

## Impact

- 涉及 `src/client/public/pages/Photos.tsx`、独立的 EXIF 读取/格式化模块及 `src/client/styles/public.css`。
- 拟增加按需加载的 `exifr` 依赖及相应测试、浏览器验证。
- PhotoEntry 新增可选 exif 文本；缩略图、列表、首页、文章图片及实验页面不增加展示。
- 增加构建期提取与私有持久缓存，不增加访客接口或代理；前端 EXIF 不再依赖 Azure CORS。本轮先本地实现验证。
