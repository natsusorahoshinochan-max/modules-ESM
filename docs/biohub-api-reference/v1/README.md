# Biohub 官方接口快照

- 请求字段、类型、默认值及约束：[api-reference.json](api-reference.json)。
- 来源链接、抓取时间、页面发布标识：[manifest.json](manifest.json)。
- 各端点说明：`endpoints/`。

## 共用约定

- 鉴权：`Authorization: Bearer <API_KEY>`。
- 请求媒体类型：`application/json`。
- 模型访问权限按账户授权配置。
- 来源未公开响应状态码、响应媒体类型、响应 body schema 和服务 base URL。
- `response.schema: null` 表示来源未公开响应 schema。
- `fold.md` 与 `fold_all_atom.md` 中 `lm_mask_pct` 的表格默认值为 `0`，而来源说明文字为 FAST 模型缺省 `0.1`、非 FAST ESMFold2 为 `0.0`（见各端点“来源语义说明”）。
- `fold_all_atom.md` 的 `all_atom_input.sequences[]` 仅列出实际请求字段路径（以 `type` 区分单体类型，不含文档渲染器使用的变体展示标签）。
