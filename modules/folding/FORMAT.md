# Prediction data packages

The prediction module consumes the [sequence format](../sequence_io/FORMAT.md). Consumers of prediction results read only package files and need no producer installation.

## workbench.prediction

Each prediction batch or result import is assigned a new entry key of the form `predictions/<uuid>.json`, distinct from every attachment key. Continuation preserves the entry from the accepted partial result. Cross-project adoption preserves the entry and attachments.

The JSON entry contains `objects` and `tool`. Each object has its own independently allocated `id`, the complete input `sequence`, optional `label`, and `structure: {"file": "structure.pdb", "format": "pdb"}` or mmCIF equivalent. `file` is a package file key. Each object names its own file keys; examples use `structure.pdb` for the first object and `objects/1/structure.pdb` for the second. `input`, when present, is the complete original sequence object, including its identity, source and supplied positions. Prediction execution includes it without rewriting. Its positions describe the input sequence and its explicit source correspondence; positions in the generated structure are read from the generated structure file. A supplied input sequence must match the prediction sequence. Imported results may omit `input` when that relationship was not supplied. The structure file preserves chain identifiers, residue numbers and insertion codes; sequence order corresponds to the protein chain in the predicted file. The batch produces one object per completed request in input order. A failed or cancelled node can deliver a completed prefix for explicit viewing, export or input selection; its node status records that the batch is incomplete.

Confidence is optional for tools that do not produce it. When present, `confidence.plddt` is `{"file":"confidence.json","scale":"0-1"}`; that JSON contains `{"plddt":[0.8,0.9,0.7]}` with exactly one value per input residue in order. `confidence.ptm` is the native whole-prediction pTM on a 0–1 scale. ESMFold2 requires both outputs. These are prediction confidence, with no independent evaluation relation.

Optional `supplementary: {"file":"supplementary.json"}` names a JSON file of native output fields, such as `pae` (sequence-order square matrix in Å), `distogram`, `pair_chains_iptm`, `output_embedding_sequence` and `output_embedding_pair_pooled`. Values retain the provider's axes and numeric values; omitted native outputs are absent. No synthetic scores are generated.

`tool` contains the selected implementation `id` and user `parameters`; omitted controls use the adapter's documented defaults. Deployment settings and credentials are excluded. All referenced files are included in the package. Consumers needing a different format must use an explicit conversion node.

## Import prediction node

In the canvas, add **Import prediction**, choose the manifest and select the attachment for each listed package key. The node binds these original files as its input (`workbench.prediction_files`), then delivers a `workbench.prediction` result at its output. The node preserves every declared attachment key. The input entry uses the selected manifest filename, prefixed with `input/` as many times as needed to keep it distinct from the attachments. Consumers open the result manifest using the delivered package entry.

`workbench.prediction` packages preserve the original manifest bytes, existing object IDs, sequences, tool parameters, confidence scales and values, numeric results, any supplied input relationship, and explicit package-key-to-file bindings. Downstream consumers validate their own structural requirements at run time, and ZIP exports retain the package files with the archive index described in [module authoring](../../docs/module-authoring.md#交付文件).
