# 归档测试

`tests.tar.gz` 保存归档时的 Python 与前端测试、辅助代码和数据（包括已移出活跃测试目录的 `tests/fixtures/sequence_conditions.py`），具体清单见同目录 `manifest.json`。原始研究数据保留在 `tests/fixtures/real_comparisons/`。

归档内容不作为当前行为规范，也不参与测试发现。需要查看归档时，解压到测试目录以外的位置：

```sh
mkdir -p /tmp/protein-workbench-archived-tests
tar -xzf test-archives/2026-10-27-before-studio-direct-edit/tests.tar.gz -C /tmp/protein-workbench-archived-tests
```
