# Spec Delta

## ADDED Requirements

### Requirement: Article metadata is parsed as YAML data

读取本地或 GitHub Markdown 文件时，系统 SHALL 仅接受 YAML 格式的文章元数据，且 SHALL 在调用解析器前拒绝其他语言声明。

#### Scenario: Existing article is readable
- **WHEN** 文章使用既有 YAML 元数据
- **THEN** 站主读取和构建流程按既有规范得到文章字段与正文

#### Scenario: Article declares another metadata language
- **WHEN** 文章声明非 YAML 元数据语言
- **THEN** 读取返回可定位到该文章的受控错误，且该内容不会交给可执行解析器
