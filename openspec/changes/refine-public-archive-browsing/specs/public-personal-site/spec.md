# 公开作品浏览体验

## ADDED Requirements

### Requirement: 按作品数量编排摄影日期组
相册 SHALL 按拍摄日倒序陈列公开作品，将日期信息置于照片上方，使单张和双张风景照充分利用画廊宽度。

#### Scenario: 桌面比较同日两张风景照
- **WHEN** 在 1440×900 CSS 像素下浏览同日同地的《脚凳峰》和《库克山 日照金山》
- **THEN** 两张照片并排，各自图像宽度至少 420 CSS 像素，组头只出现一次日期和共用地点，每张作品都有自己的标题

#### Scenario: 单张、竖幅与较大日期组
- **WHEN** 某日只有一张照片，或同日有三张以上、不同画幅或不同地点的照片
- **THEN** 单张横幅使用独立大图位，在上述桌面视口图像宽度至少 640 CSS 像素；竖幅完整呈现；多张作品按序排布，每张作品与其实际地点对应

#### Scenario: 手机浏览
- **WHEN** 在 390 CSS 像素宽度浏览任一日期组
- **THEN** 照片按单列展示，按原比例呈现完整画面，标题和地点可换行，页面没有横向滚动

### Requirement: 照片有可直达的作品地址
首页摄影缩略图和相册作品 SHALL 使用包含稳定公开照片 ID 的地址打开同一张原图。普通相册入口仍为 `/photos`。

#### Scenario: 首页点图、分享或刷新
- **WHEN** 点击首页《库克山 日照金山》、在新标签页打开其链接或刷新 `/photos?photo=<id>`
- **THEN** 相册打开指定 ID 的弹层，呈现该作品的标题、地点、日期和原图；存在已发布 EXIF 时按当前顺序显示，缺失时省略该行

#### Scenario: 失效链接
- **WHEN** 链接的照片 ID 为空、不存在或未公开
- **THEN** 显示可浏览的公开相册或既有空状态，既不打开其他照片，也不请求该 ID 的原图

#### Scenario: 浏览器后退与前进
- **WHEN** 在相册列表打开一张照片后按浏览器后退，再按前进
- **THEN** 后退回到刚才的列表位置，前进重新打开同一作品
- **AND** 从首页直接点图后按浏览器后退，返回首页

### Requirement: 原图弹层的键盘操作
原图弹层 SHALL 管理焦点，使访客能在当前作品上完成打开、查看、关闭和继续浏览。

#### Scenario: 键盘打开与关闭
- **WHEN** 在相册聚焦缩略图并按 Enter
- **THEN** 可见焦点移到弹层内，Tab 与 Shift+Tab 均留在弹层中，背景列表不可操作
- **AND** 按 Escape 或激活有可访问名称的关闭按钮，回到列表中同一缩略图，焦点可见

#### Scenario: 直接进入或原图加载失败
- **WHEN** 从首页或分享链接进入弹层，或原图尚在加载、加载失败
- **THEN** 关闭按钮始终可用，关闭后地址恢复为相册列表，同一作品的缩略图进入视野并获得焦点

### Requirement: 杂物间优先展示可体验的实验
杂物间 SHALL 在配置项目之前展示旅行车厢和沿途阅读电台。每个入口有真实界面预览、中文名称、一句玩法说明和可直接打开的链接。

#### Scenario: 桌面发现两个实验
- **WHEN** 打开桌面版 `/lab`
- **THEN** 可从实验区分别进入 `/lab/carriage` 和 `/lab/reading-radio`；仅浏览入口页只加载轻量预览，实验场景资源在进入后加载

#### Scenario: 手机选择实验
- **WHEN** 在 390 CSS 像素宽度打开杂物间
- **THEN** 电台排在车厢前面，阅读及键盘顺序一致，车厢入口在点击前提示更适合电脑浏览

#### Scenario: 普通项目与空状态
- **WHEN** 启用项目列表有内容或为空
- **THEN** 有内容时显示项目名、描述及能说明去向的动作，保留外链、站内独立工具和详情页各自的导航行为；访客文案使用自然语言表达目的地
- **AND** 列表为空时仅在普通项目区显示空状态，两项实验仍可进入

### Requirement: 手机首页首屏同时呈现作者和最新文章
手机首页 SHALL 保留“我是加七”和完整可点击的红狼车窗插画，精简重复自介，将文章、标签、照片、Lab 数量与最近更新移近归档入口。

#### Scenario: 首页采用精简版排版
- **WHEN** 读者打开首页
- **THEN** 自介和三个栏目直接显示中文标题，省略重复英文副标；车窗插画和栏目之间用留白分组，同一列表的相邻条目保留细线，归档入口使用一条淡线

#### Scenario: 用走查时的真实标题验收
- **WHEN** 使用《新西兰南岛六日：从风暴峡湾到库克山的星空》作为最新文章，在 390×844 CSS 像素、默认字号、滚动位置为零打开首页
- **THEN** 完整插画和完整可点击标题均在可视区内；插画仍可进入旅行车厢，归档处的统计可达且与已发布数据一致

#### Scenario: 更长标题、大字号或空归档
- **WHEN** 换用更长标题、增大字号或没有公开文章
- **THEN** 有文章时标题自然换行并可滚动读完；空归档显示现有写作空状态；插画保持比例，导航可操作

### Requirement: 写作预览提供干净的摘要
首页写作区和文章列表 SHALL 优先使用作者摘要，缺省时使用正文摘录，并从展示文本中排除历史文章分隔符。

#### Scenario: 历史文章含有分隔符
- **WHEN** 预览文本由含独立分隔标记的文章生成，例如《Clawclamp 技术白皮书》预览里露出的 `!-- more --` 或原始 `<!-- more -->`
- **THEN** 两个页面都呈现可读预览，正常文本、代码示例里的字面内容和原文保留

## MODIFIED Requirements

### Requirement: Public blog detail
The system SHALL provide a public detail page for each published blog post using rendered Markdown content and post frontmatter metadata. The visible article header SHALL show an available summary only when it adds text distinct from the opening paragraphs.

#### Scenario: Visitor opens a published post
- **WHEN** a visitor opens a published post detail route
- **THEN** the system displays the post title, date, tags, distinct summary when available, and rendered Markdown body

#### Scenario: Visitor opens an unpublished post route
- **WHEN** a visitor opens a route for an unpublished post
- **THEN** the system MUST not expose the post content in the public site

#### Scenario: 摘要与开头重复或部分相似
- **WHEN** 同一篇文章通过静态 HTML 直达或客户端导航打开
- **THEN** 如果摘要全文与正文开头一个或多个完整段落仅有空白差异，保留完整正文并省略页首重复摘要；如果仅部分相似或是独立导语，则保留摘要和正文
- **AND** 列表预览与文章描述元数据仍可使用摘要
