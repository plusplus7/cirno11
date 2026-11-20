# 安全加固验收记录

## 请求与依赖

- 应用依赖树解析为 Express 4.22.3、body-parser 1.20.9、proxy-addr 2.0.8 和 qs 6.16.2。保留 Express 4 及现有路由语义，使用限定在 Express 下的 overrides 锁定两项传递依赖。站主 API 的信任范围为 loopback。仓库 nginx 样例将真实对端附加到转发链。留言通过受信回环和 nginx 覆盖的 `X-Real-IP` 限流，代码没有使用 Express 的 `req.ip` 进行留言限流。
- 回归使用正常的未压缩或 gzip 编码 JSON，以及常规权限和限流输入。测试覆盖匿名与 CSRF 拒绝优先级、登录限流、有效预览、压缩、错误类型、超限、无效 JSON、留言正常提交及私有接口。
- 以 `src/guestbook/` 和现有两个共享文件制作独立临时包，分别解析锁文件与依赖树。独立包确认 Express、body-parser、proxy-addr 版本与上述一致，并在 Node 22.12.0 加载原生 SQLite，配置入口返回 HTTP 200。

## 内容、媒体与会话

- YAML 隐式与显式元数据、无元数据、非 YAML 声明，以及中文、引号、替换符号、代码示例、安全图片属性与普通预览均有回归覆盖。Markdown-it 为 14.3.3，linkify-it 为 5.0.2，gray-matter 下的 js-yaml 为 3.15.2。
- Multer 2.5.0 与 Sharp 0.35.5 在 macOS arm64 / Node 22.12.0 通过本地上传、Azure 下载、封面、EXIF 和 AVIF 原图 HTTP 内容类型测试。Rocky Linux 8 x64 用户态用 QEMU 和 Node 22.23.4 验证 glibc 2.28 上 Sharp 0.35.5 / libvips 8.18.7，JPEG、PNG、WebP、AVIF 均成功解码和转换，普通 SVG 被拒绝。该检查覆盖 Sharp 原生加载与格式策略，线上已编译的 SQLite 模块需在目标主机单独核对。
- nginx 样例的媒体映射在隔离 nginx 1.28 容器通过语法和 HTTP 检查。响应验证了 AVIF、HEIF、HEIC、JPEG 和 WebP 的 MIME 类型。生产 nginx 版本和有效配置需另行核对。
- 站主会话用进程内有效记录，退出立即撤销当前会话，过期项在查找和后续登录时回收。切换版本和重启后需要重新登录。历史激活脚本的只读健康检查改用活动进程的回环登录及退出，`bash -n` 通过。该脚本未在线上执行。

## 集成与复核

- Node 22.12.0 上 `npm run check` 通过，`npm test` 通过 59 个测试文件和 511 项测试。修改涉及的 Prettier 文件检查、shell 与内嵌模块语法检查、`git diff --check` 均通过。
- 在隔离目录先构建静态站，再使用现有公开快照构建完整预览。预览包含 36 篇文章和 11 张照片，`verifyRelease` 通过。预览保留公开快照的原始 HTML 和媒体引用，Markdown 新渲染器另外由本地静态构建和回归测试覆盖。
- 独立代码复核提出了登录解析后的并发限流检查、媒体 MIME、留言源码隔离和解码前限制。修订后复核无待解决的严重或重要发现。

## 依赖公告

- 仓库 `npm audit --omit=dev` 报告 0 项。全量审计报告 10 个包条目，8 高、1 中、1 低。Vite、Vitest 及 mock 相关公告涉及开发或测试服务和不受信输入，按开发工具链更新处理。Picomatch、fdir、tinyglobby 涉及文件匹配输入，PostCSS 和 source-map-js 涉及样式构建及 source map，nanoid 涉及非标准生成参数。已检查它们与本次匿名入口的关系，留待独立工具链更新。仓库及独立留言包涉及的 esbuild 公告适用于 Windows 开发服务器，本项目部署以 Linux 运行 Node 及构建静态站。
- 独立留言依赖锁的生产审计报告 1 项低危，来自 tsx 的 esbuild。受影响场景为 Windows 开发服务器，独立包只是通过 tsx 启动 Linux 留言进程。

## 部署前核对

1. 分别在站主 API 与独立留言候选的实际目录核对依赖锁与安装树。独立留言包从自己的锁文件安装，包含既有共享配置源码和目标 ABI 的 SQLite 模块。确认 body-parser 1.20.9、proxy-addr 2.0.8，以及后台 Sharp 0.35.5、Multer 2.5.0。
2. 核对生效 nginx 配置和访问路径。确认后台和留言保持回环监听，私有留言路径不对外，留言入口的 16 KiB、限流及真实 IP 覆盖生效，`/media/` 返回正确 MIME 类型。核对后台现有上传请求的 nginx 限制。示例的 location 级 types 会替换继承的映射，套用前对照现有媒体清单并保留额外的有效旧映射。
3. 在目标 Node、x64 和 glibc 下分别加载原生模块。复核真实照片源、缩略图及 EXIF，检查完整构建后能在预发布环境登录、预览、退出，并浏览文章及照片和正常提交留言。
4. 保留旧源码、依赖锁、独立留言包和静态产物，记录源和产物版本。回滚旧后端会恢复旧解析及会话规则，并可能重新接受尚未到期的 v1 Cookie，切换过程中应让站主重新登录，并核对服务和静态产物是否处于同一候选版本。

## 生产上线

已上线 `20261118-web-security-dirty`，两个运行进程、完整静态发布和公网边界已核实。详细执行结果与回滚入口见 [生产部署记录](../../../../resources/DEPLOY_2026-11-18_WEB_SECURITY.md)。
