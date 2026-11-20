# Spec Delta

## ADDED Requirements

### Requirement: Owner session revocation

服务端 SHALL 在站主退出时撤销当前会话，并继续执行既有的会话有效期及写入 CSRF 校验。旧格式会话 SHALL 在切换后失效。

#### Scenario: Logout invalidates the session
- **WHEN** 站主成功退出
- **THEN** 浏览器 Cookie 被清除，服务端也拒绝已撤销的会话

#### Scenario: Owner signs in after the session format changes
- **WHEN** 客户端带着旧格式会话访问后台
- **THEN** 客户端进入原有登录流程，站主能正常重新登录

### Requirement: Photo decoding accepts only supported raster formats

服务端 SHALL 按实际文件内容限制上传和外部图片解码，拒绝 SVG 和其他不受支持的格式。接受的本地照片 SHALL 保留原图和生成的缩略图，公开原图 SHALL 使用与文件内容一致的扩展名和媒体类型。

#### Scenario: Photo uses a supported raster format
- **WHEN** 站主上传符合大小和像素限制的受支持照片
- **THEN** 服务保留原图并生成可用缩略图

#### Scenario: Photo format is unsuitable or metadata disagrees
- **WHEN** 输入为不受支持的格式，或声明的媒体类型与文件内容不一致
- **THEN** 服务拒绝该输入，且不留下新的公开媒体文件
