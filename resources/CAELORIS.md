# Caeloris 轨迹与星空

杂物间通过普通链接进入独立文档 `/lab/caeloris/`。地图、海拔剖面和星图复用 Caeloris。静态发布包含所需脚本、星表、银河影像和许可，在线地形与底图由原数据供应方提供。

在内容后台的 **Caeloris** 栏选择 GPX、KML、KMZ、FIT、TCX 或 GeoJSON 文件（每个最多 16 MiB），确认本批文件的源坐标系后点 **上传并公开**。同批文件应采用同一坐标系。标签、分类和文件内的路线备注会公开。重复原件按 SHA-256 去重。撤下文件会一并移除其全部路线与原件。

公开列表与单条详情分别读取 `GET /api/caeloris/routes`、`GET /api/caeloris/routes/:id`。列表只含缩略路径和摘要统计。后台上传、撤下在现有站主会话及变更凭据检查之后处理。一次上传在单个 SQLite 事务中写入原件、列表和明细，成功后立即对访客可见。

私有 SQLite 位于 `LOCAL_MEDIA_ROOT` 同级的 `caeloris-private/tracks.sqlite`，随持久化数据备份；备份运行中数据库时使用 SQLite 在线备份。首次上传前公开库为空。原 Caeloris 的个人数据库不参与构建或初始化。发布需同时提供博客 API 和静态资源。

验证包括 `npm run check`、`npm test`（含 `tests/caeloris.test.ts`）以及桌面和手机浏览器从杂物间进入、站主上传、访客选择轨迹、切换观测时间和撤下。
