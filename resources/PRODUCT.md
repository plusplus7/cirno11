# Product Notes

- Personal site for `plusplus7 / 加七`.
- Public areas: home, blog archive, photo archive, lab links, and about page.
- 摄影页原图弹层在标题下方以较小文字按顺序显示相机型号、焦距、光圈、快门、ISO。EXIF 在发布时由服务端提取并持久化，前端直接使用已发布照片数据；刷新、切换和重新打开无需额外请求或解析原图。缺失字段跳过；无数据或提取失败隐藏整行，保留地点和日期；列表、缩略图、首页和其他查看器不增加 EXIF。
- 摄影页按拍摄日倒序编排作品。共用地点写入组头，异地作品各自注明地点。桌面单张横图独占一行，同日双图并排，手机单列保留完整构图。首页与相册缩略图都可通过 `/photos?photo=<编码后的作品 ID>` 打开对应原图。返回列表时恢复作品焦点，列表打开的弹层支持浏览器前进、后退。
- 杂物间以同级大图卡片依次展示旅行车厢、Caeloris、按配置排序的已启用项目和沿途阅读电台。桌面双列、手机单列；车厢在手机上提示适合电脑。独立工具保留原目的地址。
- 手机首页将站主简介、完整车窗插画和最近文章连续展示，归档统计靠近归档入口。桌面统计位于简介下方。
- 首页与文章列表使用已清理历史分隔符的预览，作者摘要优先。文章静态页与客户端共用导语判定。摘要全文重复开头连续完整段落时，读者在正文中阅读这段文字，页面描述与订阅仍可使用作者摘要。
- The header brand includes the owner's supplied red-wolf avatar (`src/client/assets/fox-header-avatar.webp`, derived from `~/Downloads/icon.jpeg`) at 28px to the left of `plusplus7`, preserving the existing 61px header height. Narrow screens tighten brand/navigation spacing to avoid overflow.
- Blog posts and photos shown to visitors must be published content only.
- Blog detail pages render Markdown as HTML and keep posts ordered newest first in archive views.
- Visitors can search published article text, browse year/month archives, share tag/search filters, and follow adjacent or related article links.
- Public builds provide article-specific metadata, canonical URLs, sitemap, robots policy, Atom feed, explicit 404 output, and independently loaded article payloads.
- Ordinary public headers offer a native “RSS 订阅” link immediately after “关于”; footers show the same `/atom.xml` link immediately after “ECS & Azure”, following the author credit, without additional explanatory text. The Atom feed contains published article titles, dates, summaries and canonical links; it does not include full article bodies. Public HTML advertises the feed for automatic discovery. No subscription account is needed.
- The home page is an editorial overview with recent writing, photography and Lab highlights, public counts, and section-specific empty states.
- Homepage archive navigation places small animated carriage/radio SVG links after the article/photo/about links, replacing the two long experimental entry sentences. Hover/focus reveals each experiment's name; 44px targets retain keyboard/native modified-link access. Icons pause offscreen or in hidden documents and remain static for reduced motion, without loading experiment artwork before entry. The hero carriage entrance remains available.
- The home introduction uses a single panoramic AI illustration (`src/client/assets/home-window-fox-lap-preview.jpg`, approved final image): the owner's persimmon-colored red-wolf character sits relaxed at a train window, watching mountains and a lake, with a notebook, pen, and camera. Both hands rest in the lap, naturally hidden behind the table. Preserve the reference character's red eyes, red neckerchief, brown cape, and cream fur markings. Display the complete composition through the responsive hero-image pipeline; keep published photographs in the photography section. See the [image brief and generation prompt](HOME_HERO_IMAGE.md).
- Article pages include stable heading links, desktop/mobile outlines, reading progress, word count and reading time, code and heading-link copy actions, focused image viewing, and contained technical content.
- Search keeps query/tag/year/month URLs shareable while showing index loading and safely highlighted matches.
- Published article route HTML contains a readable sanitized body before JavaScript; client enhancement replaces it only after the matching payload is ready.
- Admin area is owner-only and supports sign-in, Markdown preview, draft editing, local photo upload, Azure Blob SAS photo references, and publish triggering.
- Azure-backed photography keeps the original in Azure and stores only a deterministic 800px WebP thumbnail on the site host. The SAS URL is public content: gallery and home cards prefer the local WebP, while the focused view loads the Azure original.
- If an Azure-backed thumbnail cannot be displayed, public cards try the original once and then settle on an unavailable-image state without requesting a server-side write.
- Configured article covers appear in home writing entries, the article archive, and article headers (including static article HTML); absent or failed covers do not block reading.
- Home writing entries place article covers below the date, title, excerpt, and any tags.
- The archive sidebar groups its profile, navigation, statistics, and friend links with whitespace, without repeated horizontal rules inside the sidebar.
- Post editing includes summary and cover metadata, validated identity updates, unsaved-change protection, publish logs, release history, and rollback.
- Publishing creates a verified static release before switching the active release.
- Public visitors do not load the owner editor/release workspace; it is fetched as an asynchronous admin-only bundle.

- Experimental `/lab/carriage` is a desktop-first content-curated red-wolf carriage. Meaningful objects open exact articles/photos; the newest post/photo sit on the table, the next three articles are shelf artifacts and the next ten real photographs are directly visible on the wall. Older articles remain in complete lower collections. Hover/focus contours follow actual object alpha; no permanent outlines or four category hotspots. A physical return ticket exits to the blog; physical console/album objects retain Lab and gallery access. Scene data and generated photo display copies are validated and public-only, with curation evidence kept out of runtime output. Lake/snow/sea, rail jolts and subtle character animation respect reading/hidden/reduced-motion states. Phones receive guidance to the canonical blog. Refresh workflow: [content curation](CARRIAGE_CURATION.md); assets/motion/map: [experiment](CARRIAGE_EXPERIMENT.md).

- The carriage character sits close to the table with only the upper body visible. A wall world map displays red visited-location pins beside an irregular real-photo wall. Explicit owner-published `config/carriage-trips.json` records can add a visit without an article/photo; JSON-only rebuilds update both wall and full map, and refresh-carriage preserves those records.

- The successful carriage experience is a fixed viewport app without page scrolling or surrounding navigation. Workspaces scroll internally. Its map uses a1920–1950 atlas-inspired paper/ink style, and tabletop props have matched perspective/contact shadows. Loading/error/empty/mobile states retain readable exits; leaving the app restores normal document scrolling.

- 内容后台的“旅行地图”管理墙图/展开地图共用的坐标与文章、摄影关联，可新增独立出行记录并控制日期/公开状态。保存后通过“发布”生效；无关联作品的公开出行仍保留红点。
- 窗景使用单张未镜像的加宽风景缓慢往返移动，避免重复拼接；近处铁路杆具有粗杆身、横担、绝缘子和斜撑。

- 博客首页仍为主要入口。介绍区原有狼狼车窗插画作为可点击入口，窗景缓慢往返、偶尔眨眼；悬停或键盘聚焦显示“点击进入车厢”，点击进入 `/lab/carriage`。首页没有电线杆、抖动或完整房间交互；减少动态效果时保留原静态图。

- Experimental `/lab/reading-radio` offers a carriage-inspired vintage reading tuner. Visitors choose theme and text-reading time for a finite real-content journey, directly open full writing/original photos, browse the complete searchable catalogue, share URL state and keep a browser-local pocket. It is an independent experimental branch/local preview rather than a homepage replacement or production deployment. See [reading-radio intent and QA](READING_RADIO.md).

- `/guestbook` collects anonymous plain-text discussions and article-associated messages. Published article footers show only their discussions; flat replies inherit source. Verified submissions publish immediately; nicknames do not establish identity. Owner moderation and failure behavior: [GUESTBOOK.md](GUESTBOOK.md).
