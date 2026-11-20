## ADDED Requirements

### Requirement: Explicit public not-found experience
The public site SHALL distinguish unsupported routes from the homepage and SHALL provide a not-found document and recovery navigation.

#### Scenario: Visitor opens an unknown route
- **WHEN** a visitor opens a URL that does not match a supported public page, published article, or published Lab detail in a release that supports complete route documents
- **THEN** the document request returns HTTP 404 and the visitor sees a not-found state with a way to navigate back

#### Scenario: Older release is restored
- **WHEN** SRE rolls back to a retained release without generated Lab detail documents
- **THEN** its published Lab detail pages remain available through the compatibility fallback, and missing article URLs still return HTTP 404

### Requirement: Per-route article loading state
The public article route SHALL display deliberate loading and failure states while fetching its partitioned payload.

#### Scenario: Article payload cannot be loaded
- **WHEN** a published-looking article route has a missing or unreadable payload
- **THEN** the system displays a recoverable error without exposing draft or admin content

## MODIFIED Requirements

### Requirement: Public blog tag filtering
The system SHALL allow visitors to filter public blog posts by tag and SHALL represent the active tag in a shareable URL.

#### Scenario: Visitor selects a tag
- **WHEN** a visitor selects a tag on the blog page
- **THEN** the system displays only published posts containing that tag and updates the browser URL

#### Scenario: Visitor opens a tag URL
- **WHEN** a visitor opens a supported tag-filter URL directly
- **THEN** the matching tag is active and only matching published posts are displayed

### Requirement: Public blog detail
The system SHALL provide a public detail page for each published blog post using a separately loaded rendered payload and post metadata.
The visible article header SHALL show an available summary only when it adds text distinct from the opening paragraphs.

#### Scenario: Visitor opens a published post
- **WHEN** a visitor opens a published post detail route
- **THEN** the system displays the post title, date, tags, distinct summary when available, rendered Markdown body, and adjacent or related navigation

#### Scenario: Visitor opens an unpublished post route
- **WHEN** a visitor opens a route for an unpublished post
- **THEN** the system MUST not expose the post metadata or content in HTML, generated manifests, search artifacts, or article payloads

#### Scenario: 摘要与开头重复或部分相似
- **WHEN** 同一篇文章通过静态 HTML 直达或客户端导航打开
- **THEN** 如果摘要全文与正文开头一个或多个完整段落仅有空白差异，保留完整正文并省略页首重复摘要；如果仅部分相似或是独立导语，则保留摘要和正文
- **AND** 列表预览与文章描述元数据仍可使用摘要

#### Scenario: 文章请求乱序
- **WHEN** 读者从相邻文章返回，且先前请求稍后才响应
- **THEN** 当前地址、标题、页面描述和可见正文继续对应当前文章

#### Scenario: 文章异步脚本加载失败
- **WHEN** 文章页面脚本或阅读增强脚本加载失败
- **THEN** 页面脚本失败时保留站点导航和重试操作，直达文章的静态正文仍可阅读
- **AND** 阅读增强脚本失败时保留已加载的完整正文和文章导航
