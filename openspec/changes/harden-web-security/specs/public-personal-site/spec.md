# Spec Delta

## ADDED Requirements

### Requirement: Markdown image attributes remain data

公开文章和站主预览 SHALL 使用一致的图片安全规则。受支持的图片属性 SHALL 作为数据输出，且不得改变图片元素之外的 HTML 结构。

#### Scenario: Image includes ordinary punctuation and accessible text
- **WHEN** 合法图片的说明含引号、符号或非 ASCII 字符
- **THEN** 预览、文章数据和预渲染页面都保留说明文本和原有页面结构

#### Scenario: Image markup contains an unsupported attribute or URL
- **WHEN** 输入包含事件属性或不受支持的 URL 协议
- **THEN** 页面不会输出该事件属性或生成对应的活动图片链接
