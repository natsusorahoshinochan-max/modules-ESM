# `fold_all_atom`

> `POST /api/v1/fold_all_atom`

- 来源：[Biohub API Reference](https://biohub.ai/api-reference/fold_all_atom)
- 快照信息及共用约定见[快照入口](../README.md)。

## 用途

(ESMFold2) Folds molecular complexes containing proteins, dna, rna, and ligands. Defaults to esmfold2-fast-2026-05 if no model is given

## JSON 请求体

| 字段 | 类型 | 必填 | 默认值 | 约束 |
| --- | --- | --- | --- | --- |
| `model` | `string \| null` | 否 | — | 枚举: `esmfold2-fast-2026-05`<br>`esmfold2-2026-05`<br>`null` |
| `potential_sequence_of_concern` | `boolean` | 否 | `false` | — |
| `sequence` | `string \| null` | 否 | — | — |
| `msa` | `MSA \| null` | 否 | — | — |
| `msa.sequences` | `array[string]` | 是 | — | — |
| `msa.deletions` | `array[array[number]] \| null` | 否 | — | — |
| `num_loops` | `integer` | 否 | `20` | 范围: `[0, 20]` |
| `num_sampling_steps` | `integer` | 否 | `100` | 范围: `[1, 100]` |
| `lm_dropout` | `number` | 否 | `0.3` | 范围: `[0, 1]` |
| `lm_mask_pct` | `number` | 否 | `0` | 范围: `[0, 1]` |
| `msa_max_depth` | `integer \| null` | 否 | `1024` | 范围: `[1, 16384]` |
| `msa_column_mask_rate` | `number` | 否 | `0.1` | 范围: `[0, 1]` |
| `include_distogram` | `boolean` | 否 | `false` | — |
| `include_pae` | `boolean` | 否 | `false` | — |
| `include_pair_chains_iptm` | `boolean` | 否 | `false` | — |
| `all_atom_input` | `FoldAllAtomInput \| null` | 否 | — | — |
| `all_atom_input.sequences` | `array[ProteinInput \| RNAInput \| DNAInput \| LigandInput]` | 是 | — | 元素以 `type` 区分蛋白/RNA/DNA/配体 |
| `all_atom_input.sequences[].type` | `string` | 是 | — | 区分单体类型（蛋白/RNA/DNA/配体） |
| `all_atom_input.sequences[].id` | `string \| array[string] \| null` | 否 | — | — |
| `all_atom_input.sequences[].sequence` | `string` | 是（蛋白/RNA/DNA） | — | — |
| `all_atom_input.sequences[].msa` | `MSA \| null` | 否（蛋白） | — | — |
| `all_atom_input.sequences[].msa.sequences` | `array[string]` | 是（提供 `msa` 时） | — | — |
| `all_atom_input.sequences[].msa.deletions` | `array[array[number]] \| null` | 否（蛋白） | — | — |
| `all_atom_input.sequences[].modifications` | `array[Modification] \| null` | 否（蛋白/RNA/DNA） | — | — |
| `all_atom_input.sequences[].modifications[].position` | `integer` | 是（提供 `modifications` 时） | — | 0-based |
| `all_atom_input.sequences[].modifications[].ccd` | `string` | 是（提供 `modifications` 时） | — | — |
| `all_atom_input.sequences[].smiles` | `string \| null` | 否（配体） | — | — |
| `all_atom_input.sequences[].ccd` | `array[string] \| null` | 否（配体） | — | — |
| `all_atom_input.covalent_bonds` | `array[CovalentBond] \| null` | 否 | — | — |
| `all_atom_input.covalent_bonds[].chain_id1` | `string` | 是 | — | — |
| `all_atom_input.covalent_bonds[].res_idx1` | `integer` | 是 | — | — |
| `all_atom_input.covalent_bonds[].atom_idx1` | `integer` | 是 | — | — |
| `all_atom_input.covalent_bonds[].chain_id2` | `string` | 是 | — | — |
| `all_atom_input.covalent_bonds[].res_idx2` | `integer` | 是 | — | — |
| `all_atom_input.covalent_bonds[].atom_idx2` | `integer` | 是 | — | — |
| `all_atom_input.pocket` | `PocketConditioning \| null` | 否 | — | — |
| `all_atom_input.pocket.binder_chain_id` | `string` | 是 | — | — |
| `all_atom_input.pocket.contacts` | `array[array[tuple]]` | 是 | — | — |
| `all_atom_input.distogram_conditioning` | `array[DistogramConditioning] \| null` | 否 | — | — |
| `all_atom_input.distogram_conditioning[].chain_id` | `string` | 是 | — | — |
| `include_embeddings` | `boolean` | 否 | `false` | — |

## 来源语义说明

- 未提供 `model` 时，页面声明默认使用 `esmfold2-fast-2026-05`。
- `lm_mask_pct` 的表格默认值为 `0`，说明文字与固定 SDK（`_resolve_lm_mask_pct`）则写明 FAST 模型缺省为 `0.1`、非 FAST ESMFold2 为 `0.0`。
- `all_atom_input` 支持 protein、RNA、DNA 与 ligand；一旦提供，页面说明会忽略顶层 `sequence` 与 `msa`。
- Protein/RNA/DNA modification 的 `position` 明确为 0-based；`ccd` 是 Chemical Component Dictionary code。
- 复合物还可提供跨链共价键、binder pocket contacts 与按 chain 指定的 distogram conditioning。
- `include_distogram`、`include_pae`、`include_pair_chains_iptm` 与 `include_embeddings` 控制相应内容是否返回；其中固定 SDK 拒绝 `include_distogram=true` 且 all-atom 请求未传递 `include_pair_chains_iptm`。
